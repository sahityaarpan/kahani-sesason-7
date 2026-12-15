import { zipSync, strToU8 } from "fflate";
import { event, label, start } from "../../src/config/event";
import { query, schedule, type Row } from "../../scripts/report";
import type { Env } from "./index";
import { googleReady, whatsappReady } from "./notification-providers";

const escape = (value: unknown) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ]!,
  );

const columns = [
  ["date", "Sunday"],
  ["anchor_name", "Anchor"],
  ["anchor_email", "Anchor email"],
  ["anchor_phone", "Anchor phone"],
  ["anchor_status", "Anchor status"],
  ["anchor_ref", "Anchor reference"],
  ["storyteller_name", "Storyteller"],
  ["storyteller_email", "Storyteller email"],
  ["storyteller_phone", "Storyteller phone"],
  ["storyteller_status", "Storyteller status"],
  ["storyteller_ref", "Storyteller reference"],
] as const;

export function excel(rows: ReturnType<typeof schedule>) {
  // Inline strings preserve phone prefixes and keep participant data separate from formulas.
  const xmlRows = [
    columns.map(([, heading]) => heading),
    ...rows.map((row) => columns.map(([key]) => row[key])),
  ];
  const sheet = xmlRows
    .map(
      (row, r) =>
        `<row r="${r + 1}">${row
          .map(
            (value, c) =>
              `<c r="${String.fromCharCode(65 + c)}${r + 1}" t="inlineStr"><is><t xml:space="preserve">${escape(value)}</t></is></c>`,
          )
          .join("")}</row>`,
    )
    .join("");
  const sheetNs = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const relNs =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const packageRelNs =
    "http://schemas.openxmlformats.org/package/2006/relationships";
  const xml = (body: string) =>
    strToU8('<?xml version="1.0" encoding="UTF-8"?>' + body);
  return zipSync({
    "[Content_Types].xml": xml(
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    ),
    "_rels/.rels": xml(
      `<Relationships xmlns="${packageRelNs}"><Relationship Id="rId1" Type="${relNs}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    "xl/workbook.xml": xml(
      `<workbook xmlns="${sheetNs}" xmlns:r="${relNs}"><sheets><sheet name="Sunday schedule" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": xml(
      `<Relationships xmlns="${packageRelNs}"><Relationship Id="rId1" Type="${relNs}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    ),
    "xl/worksheets/sheet1.xml": xml(
      `<worksheet xmlns="${sheetNs}"><cols><col min="1" max="1" width="15" customWidth="1"/><col min="2" max="11" width="25" customWidth="1"/></cols><sheetData>${sheet}</sheetData><autoFilter ref="A1:K${xmlRows.length}"/></worksheet>`,
    ),
  });
}

async function authenticated(request: Request, password: string) {
  const auth = request.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Basic ") || auth.length > 1024) return false;
  let supplied: string;
  try {
    supplied = atob(auth.slice(6));
  } catch {
    return false;
  }
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
  const expected = encoder.encode("organizer:" + password);
  const signature = await crypto.subtle.sign("HMAC", key, expected);
  return crypto.subtle.verify("HMAC", key, signature, encoder.encode(supplied));
}

const removePath = "/admin/cancel";
const adminStyles = `
*{box-sizing:border-box}body{margin:0;background:#fff7ed;color:#202037;font:16px/1.5 system-ui,sans-serif}header{background:#202037;color:#fff7ed;padding:1.4rem 5%}
main{width:min(1100px,94%);margin:1.5rem auto}h1{margin:0;font-size:clamp(1.4rem,4vw,2.2rem)}p{margin:.3rem 0 1rem}
a,button{display:inline-block;padding:.65rem 1rem;border-radius:.55rem;background:#a32e43;color:white;font:inherit;font-weight:700;text-decoration:none;border:0;cursor:pointer}
a:focus-visible,button:focus-visible,.scroll:focus-visible{outline:3px solid #2279b1;outline-offset:3px}.summary{display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-bottom:1rem}
.scroll{overflow:auto;border-radius:.75rem;border:1px solid #ead9cb;background:white}table{width:100%;border-collapse:collapse;min-width:490px}
th,td{padding:.75rem;text-align:left;vertical-align:top;border-bottom:1px solid #ead9cb}thead{background:#f5e4db}tbody tr:nth-child(even){background:#fffcf9}small{display:block;overflow-wrap:anywhere}.empty{text-transform:capitalize;color:#596071}
.remove-button,.back{background:white;color:#892a41;border:1px solid #c98d97;margin-top:.45rem;font-size:.875rem}
.confirmation{max-width:620px;padding:1.5rem;border:1px solid #ead9cb;border-radius:.75rem;background:white}.confirmation form{display:flex;align-items:baseline;gap:.75rem;flex-wrap:wrap}
.notice{padding:.75rem 1rem;border:1px solid #87b89b;border-radius:.5rem;background:#edf6ef}
`;

function page(title: string, content: string, headers: Headers, status = 200) {
  headers.set("Content-Type", "text/html; charset=utf-8");
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)}</title>
<style>${adminStyles}</style></head><body><header><h1>${escape(title)}</h1></header>
<main>${content}</main></body></html>`,
    { headers, status },
  );
}

async function cancelBooking(
  request: Request,
  env: Env,
  url: URL,
  headers: Headers,
) {
  if (request.headers.get("Origin") !== url.origin) {
    return new Response("Use the organizer page to manage bookings.", {
      status: 403,
      headers,
    });
  }
  if (
    request.headers.get("Content-Type")?.split(";")[0] !==
      "application/x-www-form-urlencoded" ||
    Number(request.headers.get("Content-Length") ?? 0) > 256
  ) {
    return new Response("Invalid request.", { status: 400, headers });
  }
  const body = await request.text();
  const form = new URLSearchParams(body);
  const reference = form.get("reference") ?? "";
  const intent = form.get("intent");
  if (
    body.length > 256 ||
    form.getAll("reference").length !== 1 ||
    form.getAll("intent").length !== 1 ||
    !/^KATHA\d{2}-(?:ST|AN)-[0-9A-F]{16}$/.test(reference) ||
    (intent !== "preview" && intent !== "remove")
  ) {
    return new Response("Invalid booking request.", { status: 400, headers });
  }
  const bookableSlot = `SELECT slot_id FROM event_slots WHERE is_blocked=0 AND event_date||' '||?>CURRENT_TIMESTAMP`;
  const unavailable = () =>
    page(
      "Booking no longer eligible",
      '<p>This booking has already been removed, or the session can no longer be reopened.</p><a href="/admin">Back to schedule</a>',
      headers,
      409,
    );
  if (intent === "preview") {
    const booking = await env.DB.prepare(
      `SELECT r.full_name name,s.event_date date,s.role
      FROM registrations r JOIN event_slots s ON s.slot_id=r.slot_id
      WHERE r.booking_reference=? AND r.status='confirmed' AND r.slot_id IN (${bookableSlot})`,
    )
      .bind(reference, event.utc)
      .first<{ name: string; date: string; role: "anchor" | "storyteller" }>();
    if (!booking) return unavailable();
    const role = booking.role === "anchor" ? "Anchor" : "Storyteller";
    return page(
      "Remove booking and reopen slot",
      `<section class="confirmation">
      <p><strong>${escape(booking.name)}</strong> · ${role} · ${escape(label(booking.date, "en"))}</p>
      <p>This removes the participant from the active schedule and frees the ${role.toLowerCase()} slot for that Sunday.</p>
      <form method="post" action="${removePath}">
        <input type="hidden" name="reference" value="${escape(reference)}">
        <button name="intent" value="remove">Confirm removal</button>
        <a class="back" href="/admin">Keep booking</a>
      </form></section>`,
      headers,
    );
  }
  const removed = await env.DB.prepare(
    `UPDATE registrations
    SET status='cancelled',cancelled_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP
    WHERE booking_reference=? AND status='confirmed' AND slot_id IN (${bookableSlot})
    RETURNING registration_id`,
  )
    .bind(reference, event.utc)
    .first("registration_id");
  if (!removed) return unavailable();
  headers.set("Location", "/admin?removed=1");
  return new Response(null, { status: 303, headers });
}

export async function admin(request: Request, env: Env, url: URL) {
  const headers = new Headers({
    "Cache-Control": "no-store, private",
    "Content-Type": "text/plain; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy":
      "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  });
  const isDashboard =
    request.method === "GET" &&
    (url.pathname === "/admin" || url.pathname === "/admin/schedule.xlsx");
  const isCancel = request.method === "POST" && url.pathname === removePath;
  if (url.protocol !== "https:" || (!isDashboard && !isCancel)) {
    return new Response("Not found.", { status: 404, headers });
  }
  if (
    !env.ADMIN_PASSWORD ||
    !/^[!-~]{24,128}$/.test(env.ADMIN_PASSWORD) ||
    !env.LIMIT
  ) {
    return new Response("Organizer access is awaiting setup.", {
      status: 503,
      headers,
    });
  }
  if (!(await authenticated(request, env.ADMIN_PASSWORD))) {
    if (
      !(
        await env.LIMIT.limit({
          key:
            "admin:" + (request.headers.get("CF-Connecting-IP") || "unknown"),
        })
      ).success
    ) {
      return new Response("Try again in a minute.", { status: 429, headers });
    }
    headers.set("WWW-Authenticate", 'Basic realm="Kahaniyan organizer"');
    return new Response("Organizer login required.", { status: 401, headers });
  }
  if (isCancel) return cancelBooking(request, env, url, headers);
  const { results } = await env.DB.prepare(query).all<Row>();
  const rows = schedule(results);
  if (url.pathname.endsWith(".xlsx")) {
    headers.set(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    headers.set(
      "Content-Disposition",
      `attachment; filename="kahaniyan-${event.year}-sundays.xlsx"`,
    );
    return new Response(excel(rows).slice().buffer, { headers });
  }
  const delivery = await env.DB.prepare(
    `SELECT count(*) failed FROM notification_jobs j
    JOIN registrations r ON r.registration_id=j.registration_id WHERE j.status='failed' AND r.status='confirmed'`,
  ).first<number>("failed");
  const now = Date.now();
  const participant = (
    row: (typeof rows)[number],
    role: "anchor" | "storyteller",
  ) => {
    const name = row[role + "_name"];
    if (!name)
      return `<span class="empty">${escape(row[role + "_status"])}</span>`;
    const removeButton =
      start(String(row.date)).getTime() > now
        ? `<form method="post" action="${removePath}">
        <input type="hidden" name="reference" value="${escape(row[role + "_ref"])}">
        <button class="remove-button" name="intent" value="preview" aria-label="Remove ${role} booking for ${escape(label(String(row.date), "en"))}">Remove and reopen</button>
      </form>`
        : "";
    return `<strong>${escape(name)}</strong><small>${escape(row[role + "_email"])}</small><small>${escape(row[role + "_phone"])}</small>${removeButton}`;
  };
  const count = (role: "anchor" | "storyteller") =>
    rows.filter((row) => row[role + "_status"] === "booked").length;
  return page(
    `Kahaniyan ${event.year} organizer schedule`,
    `${url.searchParams.get("removed") === "1" ? '<p class="notice" role="status">Booking removed. The slot was released for registration.</p>' : ""}
<div class="summary"><strong>${count("anchor")} anchors booked · ${count("storyteller")} storytellers booked</strong>
<a href="/admin/schedule.xlsx">Download Excel</a></div>
<p>Gmail and Calendar ${googleReady(env) ? "configured" : "awaiting setup"} · WhatsApp ${whatsappReady(env) ? "configured" : "awaiting setup"} · ${delivery ?? 0} notifications need review</p>
<div class="scroll" tabindex="0" role="region" aria-label="Sunday schedule"><table><thead><tr>
<th scope="col">Sunday</th><th scope="col">Anchor</th><th scope="col">Storyteller</th></tr></thead><tbody>
${rows.map((row) => `<tr><th scope="row">${escape(label(String(row.date), "en"))}</th><td>${participant(row, "anchor")}</td><td>${participant(row, "storyteller")}</td></tr>`).join("")}
</tbody></table></div>`,
    headers,
  );
}
