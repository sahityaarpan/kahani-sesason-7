CREATE TABLE settings(id INTEGER PRIMARY KEY CHECK(id=1), opened INTEGER NOT NULL CHECK(opened IN(0,1)));
INSERT INTO settings VALUES(1,0);
CREATE TABLE event_slots(
 slot_id INTEGER PRIMARY KEY,
 event_date TEXT NOT NULL CHECK(event_date BETWEEN '2027-01-01' AND '2027-12-31' AND date(event_date,'+0 days') IS event_date AND strftime('%w',event_date)='0'),
 role TEXT NOT NULL CHECK(role IN('storyteller','anchor')),
 is_blocked INTEGER NOT NULL DEFAULT 0 CHECK(is_blocked IN(0,1)), block_reason TEXT,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(event_date,role));
CREATE TABLE registrations(
 registration_id INTEGER PRIMARY KEY AUTOINCREMENT, booking_reference TEXT UNIQUE NOT NULL,
 slot_id INTEGER NOT NULL REFERENCES event_slots(slot_id),
 full_name TEXT NOT NULL, country_iso_code TEXT NOT NULL, country_dial_code TEXT NOT NULL,
 phone_e164 TEXT NOT NULL CHECK(phone_e164 GLOB '+[1-9]*' AND substr(phone_e164,2) NOT GLOB '*[^0-9]*'),
 email TEXT NOT NULL, normalized_email TEXT NOT NULL CHECK(normalized_email=lower(trim(email))),
 status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN('confirmed','cancelled')),
 consent_given INTEGER NOT NULL CHECK(consent_given=1), consent_timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
 privacy_policy_version TEXT NOT NULL,idempotency_key TEXT NOT NULL UNIQUE, fingerprint TEXT NOT NULL,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP,cancelled_at TEXT);
CREATE UNIQUE INDEX active_slot ON registrations(slot_id) WHERE status='confirmed';
CREATE UNIQUE INDEX active_email ON registrations(normalized_email) WHERE status='confirmed';
CREATE UNIQUE INDEX active_phone ON registrations(phone_e164) WHERE status='confirmed';
CREATE TABLE audit_log(id INTEGER PRIMARY KEY, action TEXT, slot_id INTEGER,registration_id INTEGER, at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TRIGGER eligible BEFORE INSERT ON registrations BEGIN
 SELECT RAISE(ABORT,'unavailable') WHERE NOT EXISTS(
 SELECT 1 FROM event_slots,settings WHERE slot_id=NEW.slot_id AND opened=1 AND is_blocked=0
 AND event_date||' 15:30:00'>CURRENT_TIMESTAMP);
END;
CREATE TRIGGER fixed BEFORE UPDATE ON registrations WHEN NEW.slot_id<>OLD.slot_id OR OLD.status='cancelled' BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TRIGGER booked AFTER INSERT ON registrations BEGIN
 UPDATE event_slots SET updated_at=CURRENT_TIMESTAMP WHERE slot_id=NEW.slot_id;
END;
CREATE TRIGGER corrected AFTER UPDATE ON registrations BEGIN
 INSERT INTO audit_log(action,slot_id,registration_id) VALUES(CASE NEW.status WHEN 'cancelled' THEN 'cancel' ELSE 'correct' END,NEW.slot_id,NEW.registration_id);
 UPDATE event_slots SET updated_at=CURRENT_TIMESTAMP WHERE slot_id=NEW.slot_id;
END;
CREATE TRIGGER guard BEFORE UPDATE OF is_blocked ON event_slots WHEN NEW.is_blocked=1 AND EXISTS(SELECT 1 FROM registrations WHERE slot_id=NEW.slot_id AND status='confirmed') BEGIN SELECT RAISE(ABORT,'occupied'); END;
CREATE TRIGGER blocked AFTER UPDATE OF is_blocked ON event_slots BEGIN
 INSERT INTO audit_log(action,slot_id) VALUES(CASE NEW.is_blocked WHEN 1 THEN 'block' ELSE 'reopen' END,NEW.slot_id);
END;
CREATE TRIGGER toggle AFTER UPDATE ON settings BEGIN
 INSERT INTO audit_log(action) VALUES(CASE NEW.opened WHEN 1 THEN 'open' ELSE 'close' END);
END;
CREATE TRIGGER erased AFTER DELETE ON registrations BEGIN
 INSERT INTO audit_log(action,slot_id,registration_id) VALUES('erase',OLD.slot_id,OLD.registration_id);
END;
