import { booking, holdRequest } from "../../src/config/validation.ts";
import { event, roles, type Role, type Slot } from "../../src/config/event";
import { releaseSlot, reserveSlot } from "./holds";
import { admin } from "./admin";
import { processNotifications } from "./notifications";
import type { Providers } from "./notification-providers";
import type {
  D1Database,
  RateLimit,
  ExecutionContext,
} from "@cloudflare/workers-types";
export interface Env extends Providers {
  ADMIN_PASSWORD?: string;
  DB: D1Database;
  LIMIT: RateLimit;
  HOLD_LIMIT?: RateLimit;
  TURNSTILE_SECRET: string;
}
const prod = "https://sahityaarpan.github.io";
const hash = async (s: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
async function verify(token: string, secret: string, hostname: string) {
  const response = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(8000),
    },
  );
  const result = (await response.json()) as {
    success: boolean;
    hostname: string;
    action: string;
  };
  return (
    response.ok &&
    result.success &&
    result.hostname === hostname &&
    result.action === "register"
  );
}
async function read(req: Request) {
  if (
    req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    !req.body
  )
    return null;
  const reader = req.body.getReader();
  const bytes = new Uint8Array(8192);
  let offset = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (offset + value.length > bytes.length) {
      await reader.cancel();
      return null;
    }
    bytes.set(value, offset);
    offset += value.length;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes.slice(0, offset)));
  } catch {
    return null;
  }
}
export default {
  async scheduled(_event: unknown, env: Env) {
    await processNotifications(env);
  },
  async fetch(req: Request, env: Env, ctx?: ExecutionContext) {
    const url = new URL(req.url),
      origin = req.headers.get("Origin") || "";
    const dev = ["localhost", "127.0.0.1"].includes(url.hostname);
    const allowed =
      origin === prod ||
      (dev && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin));
    const headers = new Headers({
      "Cache-Control": "no-store",
      Vary: "Origin",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
      "Referrer-Policy": "no-referrer",
      "Strict-Transport-Security": "max-age=31536000",
    });
    if (allowed) {
      headers.set("Access-Control-Allow-Origin", origin);
      headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      headers.set("Access-Control-Allow-Headers", "Content-Type");
    }
    const reply = (data: unknown, status = 200) =>
      Response.json(data, { status, headers });
    const fail = (error: string, status: number) => reply({ error }, status);
    try {
      if (url.pathname.startsWith("/admin")) return await admin(req, env, url);
      if ((!dev && url.protocol !== "https:") || (origin && !allowed))
        return fail("security", 403);
      if (req.method === "OPTIONS")
        return new Response(null, { status: 204, headers });
      const db = env.DB;
      if (req.method === "GET" && url.pathname === "/api/config")
        return reply({
          ...event,
          open: !!(await db
            .prepare("SELECT opened FROM settings")
            .first("opened")),
        });
      if (req.method === "GET" && url.pathname === "/api/availability") {
        const role = url.searchParams.get("role") as Role;
        if (!roles.includes(role)) return fail("invalid", 400);
        const { results: slots } = await db
          .prepare(
            `SELECT event_date date,role,s.updated_at updated,
 CASE WHEN registration_id IS NOT NULL THEN 'booked' WHEN is_blocked THEN 'blocked'
 WHEN event_date||' '||?<=CURRENT_TIMESTAMP THEN 'elapsed'
 WHEN h.slot_id IS NOT NULL THEN 'held' ELSE 'available' END status
 FROM event_slots s
 LEFT JOIN registrations r ON r.slot_id=s.slot_id AND r.status='confirmed'
 LEFT JOIN slot_holds h ON h.slot_id=s.slot_id AND h.expires_at>unixepoch()
 WHERE role=? ORDER BY event_date`,
          )
          .bind(event.utc, role)
          .all<Slot>();
        const counts = {
          total: slots.length,
          booked: 0,
          blocked: 0,
          available: 0,
          elapsed: 0,
          held: 0,
        };
        for (const s of slots) counts[s.status]++;
        return reply({ slots, counts });
      }
      if (
        req.method === "POST" &&
        (url.pathname === "/api/hold" || url.pathname === "/api/hold/release")
      ) {
        const release = url.pathname.endsWith("/release");
        const limiter = release ? env.LIMIT : (env.HOLD_LIMIT ?? env.LIMIT);
        if (!allowed || !limiter) return fail("security", 403);
        const input = holdRequest.safeParse(await read(req));
        if (!input.success) return fail("invalid", 400);
        if (
          !(
            await limiter.limit({
              key: "hold:" + (req.headers.get("CF-Connecting-IP") || "unknown"),
            })
          ).success
        )
          return fail("limit", 429);
        const tokenHash = await hash(input.data.holdToken);
        if (release) {
          await releaseSlot(db, input.data, tokenHash);
          return reply({ released: true });
        }
        const hold = await reserveSlot(db, input.data, tokenHash);
        if (hold) return reply(hold);
        if (!(await db.prepare("SELECT opened FROM settings").first("opened")))
          return fail("closed", 409);
        return fail("heldElsewhere", 409);
      }
      if (req.method !== "POST" || url.pathname !== "/api/register")
        return fail("missing", 404);
      if (!allowed || !env.TURNSTILE_SECRET || !env.LIMIT)
        return fail("security", 403);
      if (
        !(
          await env.LIMIT.limit({
            key: req.headers.get("CF-Connecting-IP") || "unknown",
          })
        ).success
      )
        return fail("limit", 429);
      const input = booking.safeParse(await read(req));
      if (!input.success) return fail("invalid", 400);
      const { details: d, date, role, key, token, holdToken } = input.data;
      const fingerprint = await hash(JSON.stringify([key, date, role, d]));
      const id = await hash(key);
      const replay = async () => {
        const row = await db
          .prepare(
            "SELECT booking_reference,fingerprint,status FROM registrations WHERE idempotency_key=?",
          )
          .bind(id)
          .first();
        if (row)
          return row.fingerprint === fingerprint && row.status === "confirmed"
            ? reply({ reference: row.booking_reference })
            : fail("invalid", 409);
      };
      if (
        !(await verify(token, env.TURNSTILE_SECRET, new URL(origin).hostname))
      )
        return fail("security", 403);
      const previous = await replay();
      if (previous) return previous;
      const holdHash = holdToken ? await hash(holdToken) : null;
      const reference =
        "KATHA" +
        String(event.year).slice(-2) +
        "-" +
        role.slice(0, 2).toUpperCase() +
        "-" +
        crypto.randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase();
      try {
        const result = await db
          .prepare(
            `INSERT INTO registrations(booking_reference,slot_id,full_name,country_iso_code,country_dial_code,phone_e164,email,normalized_email,consent_given,privacy_policy_version,idempotency_key,fingerprint,whatsapp_reminders)
 SELECT ?,s.slot_id,?,?,?,?,?,?,1,?,?,?,? FROM event_slots s
 LEFT JOIN slot_holds h ON h.slot_id=s.slot_id AND h.expires_at>unixepoch()
 WHERE s.role=? AND s.event_date=? AND ((? IS NULL AND h.slot_id IS NULL) OR h.token_hash=?)`,
          )
          .bind(
            reference,
            d.name,
            d.country,
            d.dial,
            d.phone,
            d.email,
            d.email,
            event.policy,
            id,
            fingerprint,
            Number(d.whatsappReminders === true),
            role,
            date,
            holdHash,
            holdHash,
          )
          .run();
        if (result.meta.changes > 0) {
          ctx?.waitUntil(
            processNotifications(env, reference).catch(() => undefined),
          );
          return reply({ reference }, 201);
        }
        return fail(holdToken ? "holdExpired" : "heldElsewhere", 409);
      } catch (e) {
        const retry = await replay();
        if (retry) return retry;
        if (!(await db.prepare("SELECT opened FROM settings").first("opened")))
          return fail("closed", 409);
        if (/normalized_email|phone_e164/.test(String(e)))
          return fail("duplicate", 409);
        if (/unavailable|registrations.slot_id/.test(String(e)))
          return fail("conflict", 409);
        throw e;
      }
    } catch {
      return fail("network", 500);
    }
  },
};
