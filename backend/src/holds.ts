import type { D1Database } from "@cloudflare/workers-types";
import { event, holdSeconds } from "../../src/config/event";
import type { HoldRequest } from "../../src/config/validation";

export async function reserveSlot(
  db: D1Database,
  request: HoldRequest,
  tokenHash: string,
) {
  const { role, date } = request;
  // The date, role and conflict checks run in the same write transaction.
  return db
    .prepare(
      `
    INSERT INTO slot_holds(slot_id,token_hash,expires_at)
    SELECT s.slot_id,?1,min(unixepoch()+?2,unixepoch(s.event_date||' '||?3))
    FROM event_slots s
    WHERE s.role=?4 AND s.event_date=?5 AND s.is_blocked=0
      AND s.event_date||' '||?3>CURRENT_TIMESTAMP
      AND (SELECT opened FROM settings WHERE id=1)=1
      AND NOT EXISTS(SELECT 1 FROM registrations r WHERE r.slot_id=s.slot_id AND r.status='confirmed')
    ON CONFLICT(slot_id) DO UPDATE SET
      token_hash=excluded.token_hash,
      expires_at=CASE WHEN slot_holds.token_hash=excluded.token_hash THEN slot_holds.expires_at ELSE excluded.expires_at END
    WHERE (slot_holds.expires_at>unixepoch() AND slot_holds.token_hash=excluded.token_hash)
       OR (slot_holds.expires_at<=unixepoch() AND slot_holds.token_hash<>excluded.token_hash)
    RETURNING expires_at-unixepoch() AS remainingSeconds`,
    )
    .bind(tokenHash, holdSeconds, event.utc, role, date)
    .first<{ remainingSeconds: number }>();
}

export async function releaseSlot(
  db: D1Database,
  request: HoldRequest,
  tokenHash: string,
) {
  await db
    .prepare(
      `DELETE FROM slot_holds WHERE token_hash=? AND slot_id IN (
    SELECT slot_id FROM event_slots WHERE role=? AND event_date=?
  )`,
    )
    .bind(tokenHash, request.role, request.date)
    .run();
}
