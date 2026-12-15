import type { D1Database } from "@cloudflare/workers-types";
import {
  deliver,
  googleReady,
  googleToken,
  ProviderError,
  whatsappReady,
  type Delivery,
  type Providers,
} from "./notification-providers";
export async function processNotifications(
  env: Providers & { DB: D1Database },
  reference?: string,
) {
  const google = googleReady(env);
  const whatsapp = whatsappReady(env);
  if (!google && !whatsapp) return;
  const db = env.DB;
  await db
    .prepare(
      `UPDATE notification_jobs SET
    status=CASE WHEN kind='calendar' AND attempts<5 THEN 'pending' ELSE 'failed' END,
    last_error='interrupted'
    WHERE status='sending' AND claimed_at<datetime('now','-10 minutes')`,
    )
    .run();
  const { results: jobs } = await db
    .prepare(
      `SELECT j.registration_id,j.kind,s.event_date date,s.role,
    r.email,r.phone_e164 phone,r.full_name name,r.booking_reference reference
    FROM notification_jobs j JOIN registrations r ON r.registration_id=j.registration_id
    JOIN event_slots s ON s.slot_id=r.slot_id
    WHERE j.status='pending' AND j.due_at<=CURRENT_TIMESTAMP AND j.expires_at>CURRENT_TIMESTAMP
    AND r.status='confirmed' AND s.is_blocked=0 AND (? IS NULL OR r.booking_reference=?)
    AND ((j.kind='whatsapp_reminder' AND ? AND r.whatsapp_reminders=1)
      OR (j.kind<>'whatsapp_reminder' AND ?))
    ORDER BY j.due_at, j.registration_id, j.kind LIMIT 8`,
    )
    .bind(
      reference ?? null,
      reference ?? null,
      Number(whatsapp),
      Number(google),
    )
    .all<Delivery>();
  let token: Promise<string> | undefined;
  for (const job of jobs) {
    const claim = await db
      .prepare(
        `UPDATE notification_jobs SET status='sending', attempts=attempts+1, claimed_at=CURRENT_TIMESTAMP
      WHERE registration_id=? AND kind=? AND status='pending' AND expires_at>CURRENT_TIMESTAMP
      AND EXISTS(SELECT 1 FROM registrations WHERE registration_id=? AND status='confirmed'
        AND (?<>'whatsapp_reminder' OR whatsapp_reminders=1))
      RETURNING attempts`,
      )
      .bind(job.registration_id, job.kind, job.registration_id, job.kind)
      .first<{ attempts: number }>();
    if (!claim) continue;
    try {
      let access: string | undefined;
      if (job.kind !== "whatsapp_reminder") {
        try {
          access = await (token ??= googleToken(env));
        } catch (error) {
          if (error instanceof ProviderError) throw error;
          throw new ProviderError("google_auth_unavailable", true);
        }
      }
      await deliver(env, job, access);
      await db
        .prepare(
          "UPDATE notification_jobs SET status='sent',last_error=NULL WHERE registration_id=? AND kind=?",
        )
        .bind(job.registration_id, job.kind)
        .run();
    } catch (error) {
      const failure =
        error instanceof ProviderError
          ? error
          : new ProviderError("delivery_state_unknown", false);
      await db
        .prepare(
          `UPDATE notification_jobs SET status=?,last_error=?,due_at=datetime('now','+10 minutes')
        WHERE registration_id=? AND kind=? AND status='sending'`,
        )
        .bind(
          failure.retryable && claim.attempts < 5 ? "pending" : "failed",
          failure.code,
          job.registration_id,
          job.kind,
        )
        .run();
    }
  }
}
