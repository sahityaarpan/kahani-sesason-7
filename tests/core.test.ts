import { details } from "../src/config/validation.ts";
import { beforeAll, afterAll, it, expect, vi } from "vitest";
import { csv, query, schedule, type Row } from "../scripts/report";
import { setup } from "./db";
import worker from "../backend/src/index";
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
