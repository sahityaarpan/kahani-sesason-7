import { details } from "../src/config/validation.ts";
import { beforeAll, afterAll, it, expect, vi } from "vitest";
import { csv, query, schedule, type Row } from "../scripts/report";
import { setup } from "./db";
import worker from "../backend/src/index";
import { processNotifications } from "../backend/src/notifications";
import { unzipSync, strFromU8 } from "fflate";
import { sundays, label, start } from "../src/config/event";
const origin = "https://sahityaarpan.github.io";
let app: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => {
  app = await setup();
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) =>
    Response.json({
      success: (init.body as URLSearchParams).get("response") === "good",
      action: "register",
      hostname: new URL(origin).hostname,
    }),
  );
}, 30000);
afterAll(async () => {
  vi.unstubAllGlobals();
  await app?.close();
});
const person = {
  name: "अनु शर्मा",
  email: "test@example.com",
  country: "IN",
  phone: "9876543210",
  consent: true,
};
const data = (i = 0, role = "storyteller", n = i) => ({
  role,
  date: sundays[i],
  details: {
    ...person,
    email: "p" + n + "@example.com",
    phone: String(9876543200 + n),
  },
  key: crypto.randomUUID(),
  token: "good",
});
const call = (path: string, body?: unknown, from = origin, env = app.env) =>
  worker.fetch(
    new Request("https://example.workers.dev/api/" + path, {
      headers: { Origin: from, "Content-Type": "application/json" },
      ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
    }),
    env,
  );
const post = (b: unknown) => call("register", b);
it("Sunday boundaries and UTC instant", () => {
  expect(sundays).toHaveLength(52);
  expect(sundays[0]).toBe("2027-01-03");
  expect(sundays.at(-1)).toBe("2027-12-26");
  expect(label(sundays[0], "hi")).toContain("रविवार");
  expect(label(sundays[0], "en")).toContain("Sunday");
  expect(start(sundays[0]).toISOString()).toBe("2027-01-03T15:30:00.000Z");
});
it("seed is repeatable", async () =>
  expect(
    await app.env.DB.prepare("SELECT count(*) n FROM event_slots").first("n"),
  ).toBe(104));
it("validates and normalizes", () => {
  const badContact = details.safeParse({
    ...person,
    email: "participant@",
    phone: "98765432",
  });
  expect(badContact.error?.issues.map((issue) => issue.path[0])).toEqual(
    expect.arrayContaining(["email", "phone"]),
  );
  expect(details.parse({ ...person, phone: "+91 98765-43210" }).phone).toBe(
    "+919876543210",
  );
  expect(
    details.parse({ ...person, country: "AE", phone: "0501234567" }).phone,
  ).toBe("+971501234567");
  for (const bad of [
    { consent: false },
    { email: "bad" },
    { phone: "44" },
    { name: "123" },
    { name: "<script>" },
    { name: "x';DROP TABLE settings;" },
  ])
    expect(details.safeParse({ ...person, ...bad }).success).toBe(false);
});
it("independent roles, private availability, replay and duplicate contacts", async () => {
  const a = data();
  expect((await post(a)).status).toBe(201);
  expect((await post(a)).status).toBe(200);
  expect((await post({ ...a, date: sundays[1] })).status).toBe(409);
  for (const patch of [
    { email: " P0@EXAMPLE.COM " },
    { phone: "+91 98765 43200" },
  ]) {
    const b = data(1, "anchor");
    expect(
      await (await post({ ...b, details: { ...b.details, ...patch } })).json(),
    ).toEqual({ error: "duplicate" });
  }
  expect((await post(data(2, "storyteller", 0))).status).toBe(409);
  expect((await post(data(0, "anchor", 1))).status).toBe(201);
  const result = await call("availability?role=storyteller");
  expect(result.headers.get("access-control-allow-origin")).toBe(origin);
  const schedule = await result.json();
  expect(schedule.counts.booked).toBe(1);
  expect(Object.keys(schedule.slots[0]).sort()).toEqual([
    "date",
    "role",
    "status",
    "updated",
  ]);
});
it("atomic races", async () => {
  for (const pair of [
    [data(5), data(5, "storyteller", 6)],
    [data(7, "anchor"), data(7, "anchor", 8)],
    [data(9), data(10, "anchor", 9)],
  ]) {
    const responses = await Promise.all(pair.map(post));
    expect(responses.map((x) => x.status).sort()).toEqual([201, 409]);
  }
  const same = data(11);
  expect(
    (await Promise.all([post(same), post(same)])).map((x) => x.status).sort(),
  ).toEqual([200, 201]);
});
it("correction uniqueness, cancellation, release, audit and export", async () => {
  const db = app.env.DB;
  const all = (await db.prepare(query).all<Row>()).results;
  expect(schedule(all)).toHaveLength(52);
  const result = csv(schedule(all));
  expect(result.startsWith("\uFEFF")).toBe(true);
  expect(result).toContain("'+91");
  expect(csv([{ value: " =2+2" }])).toContain("' =2+2");
  await expect(
    db
      .prepare(
        "UPDATE registrations SET phone_e164='+919876543200' WHERE normalized_email='p1@example.com'",
      )
      .run(),
  ).rejects.toThrow();
  await db
    .prepare(
      "UPDATE registrations SET status='cancelled' WHERE normalized_email='p1@example.com'",
    )
    .run();
  expect((await post(data(0, "anchor", 1))).status).toBe(201);
  expect(
    await db
      .prepare("SELECT action FROM audit_log WHERE action='cancel'")
      .first("action"),
  ).toBe("cancel");
});
it("cutoff is inclusive at event start", async () => {
  const db = app.env.DB;
  await db.prepare("UPDATE test_time SET now='2027-04-11 15:30:00'").run();
  expect((await post(data(14))).status).toBe(409);
  expect(
    (await (await call("availability?role=anchor")).json()).counts.elapsed,
  ).toBeGreaterThan(0);
  await db.prepare("UPDATE test_time SET now='2026-12-15 00:00:00'").run();
});
it("admin block and close", async () => {
  await app.env.DB.prepare(
    "UPDATE event_slots SET is_blocked=1 WHERE event_date=?",
  )
    .bind(sundays[12])
    .run();
  expect(await (await post(data(12))).json()).toEqual({ error: "conflict" });
  await app.env.DB.prepare("UPDATE settings SET opened=0").run();
  expect(await (await post(data(13))).json()).toEqual({ error: "closed" });
});
it("handles preflight, limits, oversized requests and invalid dates in storage", async () => {
  const preflight = await worker.fetch(
    new Request("https://example.workers.dev/api/register", {
      method: "OPTIONS",
      headers: { Origin: origin },
    }),
    app.env,
  );
  expect(preflight.status).toBe(204);
  expect(preflight.headers.get("Access-Control-Allow-Origin")).toBe(origin);
  const limited = {
    ...app.env,
    LIMIT: { limit: async () => ({ success: false }) },
  };
  expect((await call("register", data(), origin, limited)).status).toBe(429);
  expect((await post({ value: "a".repeat(9000) })).status).toBe(400);
  for (const d of ["2027-02-30", "2027-01-04", "2026-12-27"])
    await expect(
      app.env.DB.prepare(
        "INSERT INTO event_slots(event_date,role) VALUES(?,'anchor')",
      )
        .bind(d)
        .run(),
    ).rejects.toThrow();
});
it("invalid data and security", async () => {
  const input = data();
  for (const contact of [
    { email: "participant@" },
    { phone: "98765432" },
    { phone: "+971 50 123 4567" },
  ]) {
    expect(
      (await post({ ...input, details: { ...input.details, ...contact } }))
        .status,
    ).toBe(400);
  }
  for (const date of ["2027-01-02", "2026-12-27", "2028-01-02"])
    expect((await post({ ...data(), date })).status).toBe(400);
  expect((await post({ ...data(), token: "bad" })).status).toBe(403);
  expect((await call("admin")).status).toBe(404);
  expect((await call("register", data(), "http://localhost:5173")).status).toBe(
    403,
  );
  expect(
    (
      await call("register", data(), origin, {
        ...app.env,
        TURNSTILE_SECRET: "",
      })
    ).status,
  ).toBe(403);
  expect((await post({})).status).toBe(400);
});
it("queues opted-in notifications once, sends them privately and stops after cancellation", async () => {
  const isolated = await setup();
  const env = {
    ...isolated.env,
    GOOGLE_CLIENT_ID: "test",
    GOOGLE_CLIENT_SECRET: "test",
    GOOGLE_REFRESH_TOKEN: "test",
    WHATSAPP_ACCESS_TOKEN: "test",
    WHATSAPP_PHONE_NUMBER_ID: "12345",
    WHATSAPP_GRAPH_VERSION: "v23.0",
    WHATSAPP_TEMPLATE_NAME: "registration_reminder",
    WHATSAPP_TEMPLATE_LANGUAGE: "en",
  };
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  const original = fetch;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.includes("siteverify")) return original(url, init);
    if (url.includes("oauth2.googleapis.com"))
      return Response.json({ access_token: "test-access" });
    sent.push({ url, body: JSON.parse(String(init.body)) });
    return Response.json({ id: "sample" });
  });
  try {
    const makeBooking = async (i: number, whatsappReminders: boolean) => {
      const booking = data(i);
      const response = await call(
        "register",
        { ...booking, details: { ...booking.details, whatsappReminders } },
        origin,
        env,
      );
      expect(response.status).toBe(201);
      return (await response.json()).reference as string;
    };
    const reference = await makeBooking(20, true);
    const optedOut = await makeBooking(21, false);
    const registration = (ref: string) =>
      env.DB.prepare(
        "SELECT registration_id FROM registrations WHERE booking_reference=?",
      )
        .bind(ref)
        .first<number>("registration_id");
    const id = await registration(reference);
    const other = await registration(optedOut);
    const jobs = (
      await env.DB.prepare(
        "SELECT kind,due_at FROM notification_jobs WHERE registration_id=? ORDER BY kind",
      )
        .bind(id)
        .all()
    ).results;
    expect(jobs.map((job) => job.kind)).toEqual([
      "calendar",
      "confirmation",
      "email_reminder",
      "whatsapp_reminder",
    ]);
    const fiveDaysEarlier = new Date(
      start(sundays[20]).getTime() - 5 * 86400000,
    )
      .toISOString()
      .slice(0, 19)
      .replace("T", " ");
    expect(jobs[2].due_at).toBe(fiveDaysEarlier);
    expect(jobs[3].due_at).toBe(fiveDaysEarlier);
    expect(
      await env.DB.prepare(
        "SELECT count(*) n FROM notification_jobs WHERE registration_id=? AND kind='whatsapp_reminder'",
      )
        .bind(other)
        .first("n"),
    ).toBe(0);
    await env.DB.prepare(
      "UPDATE registrations SET status='cancelled' WHERE registration_id=?",
    )
      .bind(other)
      .run();
    await env.DB.prepare(
      "UPDATE notification_jobs SET due_at='2026-12-14 23:59:00', expires_at='2026-12-15 01:00:00'",
    ).run();
    await Promise.all([processNotifications(env), processNotifications(env)]);
    await processNotifications(env);
    expect(sent).toHaveLength(4);
    const calendar = sent.find((item) =>
      item.url.includes("www.googleapis.com/calendar"),
    )!;
    expect(calendar.url).toContain("hindisahityaarpan%40gmail.com");
    expect(calendar.url).toContain("sendUpdates=all");
    expect(calendar.body.attendees).toEqual([{ email: "p20@example.com" }]);
    expect(calendar.body.start).toEqual({
      dateTime: start(sundays[20]).toISOString(),
      timeZone: "Asia/Kolkata",
    });
    const mail = sent.filter((item) =>
      item.url.includes("gmail.googleapis.com"),
    );
    expect(mail).toHaveLength(2);
    for (const item of mail) {
      expect(
        Buffer.from(String(item.body.raw), "base64url").toString(),
      ).toContain("To: p20@example.com");
    }
    const wa = sent.find((item) => item.url.includes("graph.facebook.com"))!;
    expect(wa.body.to).toBe("919876543220");
  } finally {
    vi.stubGlobal("fetch", original);
    await isolated.close();
  }
});

it("protects the admin schedule and exports an XLSX with both roles", async () => {
  const password = "synthetic-test-password-only";
  const env = { ...app.env, ADMIN_PASSWORD: password };
  const fetchAdmin = (path: string, authenticated: boolean) =>
    worker.fetch(
      new Request("https://example.workers.dev" + path, {
        headers: authenticated
          ? { Authorization: "Basic " + btoa("organizer:" + password) }
          : {},
      }),
      env,
    );
  expect((await fetchAdmin("/admin", false)).status).toBe(401);
  expect((await fetchAdmin("/admin/schedule.xlsx", false)).status).toBe(401);
  const response = await fetchAdmin("/admin", true);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(await response.text()).toContain("Sunday, 3 January 2027");
  const excel = await fetchAdmin("/admin/schedule.xlsx", true);
  expect(excel.headers.get("content-type")).toContain("spreadsheetml");
  const files = unzipSync(new Uint8Array(await excel.arrayBuffer()));
  const worksheet = strFromU8(files["xl/worksheets/sheet1.xml"]);
  expect(worksheet).toContain("Anchor email");
  expect(worksheet).toContain("Storyteller email");
  expect(worksheet.match(/<row r=/g)).toHaveLength(53);
  expect(worksheet).not.toContain("<f>");
});
it("lets the organizer remove one booking and reuse its date and contact details", async () => {
  const isolated = await setup();
  const password = "synthetic-test-password-only";
  const env = { ...isolated.env, ADMIN_PASSWORD: password };
  const adminOrigin = "https://example.workers.dev";
  const book = (booking: ReturnType<typeof data>) =>
    call("register", booking, origin, env);
  const action = (
    reference: string,
    intent: string,
    authenticated = true,
    from = adminOrigin,
  ) =>
    worker.fetch(
      new Request(adminOrigin + "/admin/cancel", {
        method: "POST",
        headers: {
          Origin: from,
          ...(authenticated
            ? { Authorization: "Basic " + btoa("organizer:" + password) }
            : {}),
        },
        body: new URLSearchParams({ reference, intent }),
      }),
      env,
    );
  try {
    const anchor = data(0, "anchor", 18);
    const storyteller = data(0, "storyteller", 19);
    const anchorResult = await book(anchor);
    expect(anchorResult.status).toBe(201);
    expect((await book(storyteller)).status).toBe(201);
    const { reference } = await anchorResult.json();
    expect((await action(reference, "remove", false)).status).toBe(401);
    expect(
      (await action(reference, "remove", true, "https://elsewhere.example"))
        .status,
    ).toBe(403);
    const preview = await action(reference, "preview");
    expect(preview.status).toBe(200);
    expect(await preview.text()).toContain("Confirm removal");
    const availability = async (role: string) =>
      (
        await (
          await call("availability?role=" + role, undefined, origin, env)
        ).json()
      ).slots[0].status;
    expect(await availability("anchor")).toBe("booked");
    const removal = await action(reference, "remove");
    expect(removal.status).toBe(303);
    expect(removal.headers.get("location")).toBe("/admin?removed=1");
    expect(await availability("anchor")).toBe("available");
    expect(await availability("storyteller")).toBe("booked");
    expect(
      await env.DB.prepare(
        "SELECT count(*) n FROM audit_log WHERE action='cancel'",
      ).first("n"),
    ).toBe(1);
    expect((await book({ ...anchor, key: crypto.randomUUID() })).status).toBe(
      201,
    );
    expect((await action(reference, "remove")).status).toBe(409);
    expect(await availability("anchor")).toBe("booked");
  } finally {
    await isolated.close();
  }
});

it("holds one role slot for five minutes, rejects competing bookings and releases it on expiry or cancellation", async () => {
  const isolated = await setup();
  const { env } = isolated;
  const owner = { ...data(0), holdToken: crypto.randomUUID() };
  const stranger = {
    ...data(0, "storyteller", 2),
    holdToken: crypto.randomUUID(),
  };
  const anchor = { ...data(0, "anchor", 4), holdToken: crypto.randomUUID() };
  const payload = ({ role, date, holdToken }: typeof owner) => ({
    role,
    date,
    holdToken,
  });
  const acquire = (person: typeof owner) =>
    call("hold", payload(person), origin, env);
  const release = (person: typeof owner) =>
    call("hold/release", payload(person), origin, env);
  const book = (person: typeof owner | ReturnType<typeof data>) =>
    call("register", person, origin, env);
  const status = async (role: string) =>
    (
      await (
        await call("availability?role=" + role, undefined, origin, env)
      ).json()
    ).slots[0].status;
  const clock = (time: string) =>
    env.DB.prepare("UPDATE test_time SET now=?").bind(time).run();

  try {
    const claims = await Promise.all([acquire(owner), acquire(stranger)]);
    expect(claims.map((response) => response.status).sort()).toEqual([
      200, 409,
    ]);
    const winner = claims[0].ok ? owner : stranger;
    const loser = claims[0].ok ? stranger : owner;
    expect(await claims.find((response) => response.ok)!.json()).toEqual({
      remainingSeconds: 300,
    });
    expect(await status("storyteller")).toBe("held");
    expect(await status("anchor")).toBe("available");
    expect((await acquire(anchor)).status).toBe(200);
    expect((await book(loser)).status).toBe(409);
    expect((await book(data(0, "storyteller", 6))).status).toBe(409);
    expect((await release(loser)).status).toBe(200);
    expect(await status("storyteller")).toBe("held");
    expect((await release(anchor)).status).toBe(200);
    expect(await status("anchor")).toBe("available");
    await clock("2026-12-15 00:04:59");
    expect(await (await acquire(winner)).json()).toEqual({
      remainingSeconds: 1,
    });
    await clock("2026-12-15 00:05:00");
    expect(await status("storyteller")).toBe("available");
    expect(await (await book(winner)).json()).toEqual({ error: "holdExpired" });
    expect((await acquire(loser)).status).toBe(200);
    expect((await book(loser)).status).toBe(201);
    expect((await book(loser)).status).toBe(200);
    expect(await status("storyteller")).toBe("booked");
    expect((await acquire(winner)).status).toBe(409);
    await env.DB.prepare(
      "UPDATE registrations SET status='cancelled' WHERE normalized_email=?",
    )
      .bind(loser.details.email)
      .run();
    expect(await status("storyteller")).toBe("available");
  } finally {
    await isolated.close();
  }
});
