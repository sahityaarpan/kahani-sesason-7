import { details } from "../src/config/validation.ts";
import { createInterface } from "node:readline/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { event, roles, sundays, type Role } from "../src/config/event.ts";
import { schedule, csv, query, type Row } from "./report.ts";
const { CF_ACCOUNT, CF_DB, CF_TOKEN } = process.env;
const prompt = createInterface({
  input: process.stdin,
  output: process.stdout,
});
const ask = (s: string) => prompt.question(s + " > ");
async function sql<T = Record<string, unknown>>(
  sql: string,
  ...params: unknown[]
) {
  if (
    !CF_ACCOUNT ||
    !CF_DB ||
    !CF_TOKEN ||
    !/^\w+$/.test(CF_ACCOUNT) ||
    !/^[\da-f-]+$/i.test(CF_DB)
  )
    throw Error();
  const res = await fetch(
    "https://api.cloudflare.com/client/v4/accounts/" +
      CF_ACCOUNT +
      "/d1/database/" +
      CF_DB +
      "/query",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + CF_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ sql, params }),
    },
  );
  const json = (await res.json()) as {
    success: boolean;
    result: { results: T[]; success: boolean; meta: { changes: number } }[];
  };
  if (!json.success || !json.result[0].success) throw Error();
  return json.result[0];
}
async function main() {
  const [action = "summary", arg] = process.argv.slice(2);
  if (action === "audit")
    return console.table(
      (await sql("SELECT * FROM audit_log ORDER BY id DESC")).results,
    );
  if (["open", "close"].includes(action)) {
    if ((await ask("Type " + action + " to change registration")) === action)
      await sql("UPDATE settings SET opened=?", Number(action === "open"));
  } else if (["block", "unblock", "reopen"].includes(action)) {
    const date = await ask("YYYY-MM-DD"),
      role = await ask("storyteller or anchor");
    if (!sundays.includes(date) || !roles.includes(role as Role)) throw Error();
    await sql(
      "UPDATE event_slots SET is_blocked=?, updated_at=CURRENT_TIMESTAMP WHERE event_date=? AND role=?",
      Number(action === "block"),
      date,
      role,
    );
  } else if (["cancel", "correct", "erase"].includes(action)) {
    const ref = await ask("Reference");
    if (action === "correct") {
      const d = details.parse({
        name: await ask("Name"),
        country: await ask("ISO e.g. IN"),
        phone: await ask("Phone"),
        email: await ask("Email"),
        consent: true,
      });
      if (
        !(
          await sql(
            "UPDATE registrations SET full_name=?,country_iso_code=?,country_dial_code=?,phone_e164=?,email=?,normalized_email=?,updated_at=CURRENT_TIMESTAMP WHERE booking_reference=? AND status='confirmed'",
            d.name,
            d.country,
            d.dial,
            d.phone,
            d.email,
            d.email,
            ref,
          )
        ).meta.changes
      )
        throw Error();
    } else if (
      (await ask("Type " + action + " to confirm " + ref)) === action
    ) {
      if (
        !(
          await sql(
            action === "cancel"
              ? "UPDATE registrations SET status='cancelled',cancelled_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE booking_reference=? AND status='confirmed'"
              : "DELETE FROM registrations WHERE booking_reference=? AND status='cancelled'",
            ref,
          )
        ).meta.changes
      )
        throw Error();
    }
  } else if (action === "purge") {
    if (
      (await ask("Delete expired records permanently? Type PURGE")) === "PURGE"
    )
      await sql(
        "DELETE FROM registrations WHERE CURRENT_TIMESTAMP>datetime(?,?)",
        event.year + "-12-31 23:59:59",
        "+" + event.retentionDays + " days",
      );
  }
  const rows = (await sql<Row>(query)).results;
  if (action === "export") {
    const selected =
      arg === "schedule"
        ? schedule(rows)
        : rows.filter(
            (r) => r.status === "booked" && (arg === "all" || arg === r.role),
          );
    const folder = join(homedir(), "Kahaniyan-private");
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const path = join(folder, "schedule-" + Date.now() + ".csv");
    writeFileSync(path, csv(selected), { flag: "wx", mode: 0o600 });
    console.log(path);
    return;
  }
  if (action === "schedule") console.table(schedule(rows));
  if (action === "search") {
    const q = (
        await ask("Name, phone, email or reference (blank for all)")
      ).toLowerCase(),
      month = await ask("Month 01-12 or blank"),
      role = await ask("Role or blank"),
      state = await ask("Status or blank");
    console.table(
      rows.filter(
        (r) =>
          (!month || r.date.slice(5, 7) === month) &&
          (!role || r.role === role) &&
          (!state || r.status === state) &&
          Object.values(r).join(" ").toLowerCase().includes(q),
      ),
    );
  }
  console.table((await sql("SELECT opened FROM settings")).results);
  console.table(
    roles.map((role) => {
      const group = rows.filter((r) => r.role === role);
      return {
        role,
        total: group.length,
        ...Object.fromEntries(
          ["available", "booked", "blocked", "elapsed"].map((k) => [
            k,
            group.filter((r) => r.status === k).length,
          ]),
        ),
      };
    }),
  );
  console.log(
    "Completion",
    (
      (100 * rows.filter((r) => r.status === "booked").length) /
      rows.length
    ).toFixed(1) + "%",
  );
}
try {
  await main();
} catch {
  console.error(
    "Operation failed. Check credentials, input, booking state and uniqueness. Verify the schedule before retrying.",
  );
  process.exitCode = 1;
} finally {
  prompt.close();
}
