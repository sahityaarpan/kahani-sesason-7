import { event, roles, type Role } from "../src/config/event.ts";
export const query = `SELECT event_date date,role,booking_reference ref,full_name name,phone_e164 phone,email,
 CASE WHEN registration_id IS NOT NULL THEN 'booked' WHEN is_blocked THEN 'blocked' WHEN event_date||' ${event.utc}'<=CURRENT_TIMESTAMP THEN 'elapsed' ELSE 'available' END status
 FROM event_slots s LEFT JOIN registrations r ON s.slot_id=r.slot_id AND r.status='confirmed' ORDER BY event_date,role DESC`;
export type Row = {
  date: string;
  role: Role;
  ref: string;
  name: string;
  phone: string;
  email: string;
  status: string;
};
export function schedule(rows: Row[]) {
  return [...new Set(rows.map((r) => r.date))].map((date, i) => {
    const result: Record<string, string | number> = {
      no: i + 1,
      date,
      month: date.slice(5, 7),
    };
    for (const role of roles) {
      const entry = rows.find((r) => r.date === date && r.role === role);
      for (const key of ["name", "phone", "email", "status", "ref"] as const)
        result[role + "_" + key] = entry?.[key] || "";
    }
    return result;
  });
}
export function csv(rows: Record<string, unknown>[]) {
  if (!rows.length) throw Error("No results");
  function escape(input: unknown) {
    const s = String(input ?? "").replace(/[\r\n\t]/g, " ");
    return (
      '"' + (/^\s*[=+@-]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"'
    );
  }
  return (
    "\uFEFF" +
    [Object.keys(rows[0]), ...rows.map((r) => Object.values(r))]
      .map((row) => row.map(escape).join(","))
      .join("\r\n")
  );
}
