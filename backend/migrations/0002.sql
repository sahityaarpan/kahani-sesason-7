WITH RECURSIVE sundays(d) AS (SELECT date('2027-01-01','weekday 0') UNION ALL SELECT date(d,'+7 days') FROM sundays WHERE date(d,'+7 days')<'2028-01-01')
INSERT OR IGNORE INTO event_slots(event_date,role) SELECT d,role FROM sundays CROSS JOIN (SELECT 'storyteller' role UNION ALL SELECT 'anchor');
