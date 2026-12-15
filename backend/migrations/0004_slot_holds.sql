CREATE TABLE slot_holds (
  slot_id INTEGER PRIMARY KEY REFERENCES event_slots(slot_id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TRIGGER release_hold_after_booking
AFTER INSERT ON registrations WHEN NEW.status='confirmed' BEGIN
  DELETE FROM slot_holds WHERE slot_id=NEW.slot_id;
END;