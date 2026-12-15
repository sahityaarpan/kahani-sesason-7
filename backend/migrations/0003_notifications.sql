ALTER TABLE registrations ADD COLUMN whatsapp_reminders INTEGER NOT NULL DEFAULT 0 CHECK(whatsapp_reminders IN (0,1));
CREATE TABLE notification_jobs (
  registration_id INTEGER NOT NULL REFERENCES registrations(registration_id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('confirmation','calendar','email_reminder','whatsapp_reminder')),
  due_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sending','sent','failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  claimed_at TEXT,
  last_error TEXT,
  PRIMARY KEY(registration_id, kind)
);
CREATE INDEX notification_pending ON notification_jobs(status,due_at);
CREATE TRIGGER enqueue_registration_notifications AFTER INSERT ON registrations
WHEN NEW.status='confirmed' BEGIN
  INSERT INTO notification_jobs(registration_id,kind,due_at,expires_at)
  SELECT NEW.registration_id, types.kind,
    CASE WHEN types.kind IN ('confirmation','calendar') THEN CURRENT_TIMESTAMP
      ELSE date(s.event_date,'-5 days')||' 15:30:00' END,
    CASE WHEN types.kind IN ('confirmation','calendar') THEN s.event_date||' 15:30:00'
      ELSE date(s.event_date,'-5 days')||' 18:30:00' END
  FROM event_slots s CROSS JOIN (
    SELECT 'confirmation' kind UNION ALL SELECT 'calendar'
    UNION ALL SELECT 'email_reminder' UNION ALL SELECT 'whatsapp_reminder'
  ) types
  WHERE s.slot_id=NEW.slot_id AND (types.kind<>'whatsapp_reminder' OR NEW.whatsapp_reminders=1);
END;
INSERT INTO notification_jobs(registration_id,kind,due_at,expires_at)
SELECT r.registration_id,'email_reminder',date(s.event_date,'-5 days')||' 15:30:00',date(s.event_date,'-5 days')||' 18:30:00'
FROM registrations r JOIN event_slots s ON r.slot_id=s.slot_id
WHERE r.status='confirmed' AND date(s.event_date,'-5 days')||' 18:30:00'>CURRENT_TIMESTAMP;