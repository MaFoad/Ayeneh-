-- Salon schedule controls: closures and per-service duration.
CREATE TABLE IF NOT EXISTS closures (
  salon_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  hour REAL NOT NULL DEFAULT -1,
  PRIMARY KEY (salon_id, day, hour)
);
CREATE TABLE IF NOT EXISTS durations (
  service_id INTEGER PRIMARY KEY,
  minutes INTEGER NOT NULL CHECK(minutes BETWEEN 15 AND 480)
);
CREATE TRIGGER IF NOT EXISTS bookings_no_overlap_insert
BEFORE INSERT ON bookings
WHEN NEW.status IN ('pending','confirmed')
BEGIN
  SELECT CASE WHEN NEW.hour*60 + COALESCE((SELECT minutes FROM durations WHERE service_id=NEW.service_id),60) > (SELECT close_h*60 FROM salons WHERE id=NEW.salon_id)
    THEN RAISE(ABORT,'BOOKING_OUTSIDE_HOURS') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM bookings b LEFT JOIN durations d ON d.service_id=b.service_id
    WHERE b.salon_id=NEW.salon_id AND b.day=NEW.day AND b.status IN ('pending','confirmed')
      AND NEW.hour*60 < b.hour*60+COALESCE(d.minutes,60)
      AND b.hour*60 < NEW.hour*60+COALESCE((SELECT minutes FROM durations WHERE service_id=NEW.service_id),60))
    THEN RAISE(ABORT,'BOOKING_OVERLAP') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM closures c WHERE c.salon_id=NEW.salon_id AND c.day=NEW.day
    AND (c.hour=-1 OR (NEW.hour*60 < c.hour*60+60 AND c.hour*60 < NEW.hour*60+COALESCE((SELECT minutes FROM durations WHERE service_id=NEW.service_id),60))))
    THEN RAISE(ABORT,'BOOKING_CLOSED') END;
END;
CREATE TRIGGER IF NOT EXISTS bookings_no_overlap_update
BEFORE UPDATE OF salon_id,day,hour,service_id,status ON bookings
WHEN NEW.status IN ('pending','confirmed')
BEGIN
  SELECT CASE WHEN EXISTS (SELECT 1 FROM bookings b LEFT JOIN durations d ON d.service_id=b.service_id
    WHERE b.id<>NEW.id AND b.salon_id=NEW.salon_id AND b.day=NEW.day AND b.status IN ('pending','confirmed')
      AND NEW.hour*60 < b.hour*60+COALESCE(d.minutes,60)
      AND b.hour*60 < NEW.hour*60+COALESCE((SELECT minutes FROM durations WHERE service_id=NEW.service_id),60))
    THEN RAISE(ABORT,'BOOKING_OVERLAP') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM closures c WHERE c.salon_id=NEW.salon_id AND c.day=NEW.day
    AND (c.hour=-1 OR (NEW.hour*60 < c.hour*60+60 AND c.hour*60 < NEW.hour*60+COALESCE((SELECT minutes FROM durations WHERE service_id=NEW.service_id),60))))
    THEN RAISE(ABORT,'BOOKING_CLOSED') END;
END;
CREATE TRIGGER IF NOT EXISTS closures_no_existing_booking_insert
BEFORE INSERT ON closures
BEGIN
  SELECT CASE WHEN EXISTS (SELECT 1 FROM bookings b LEFT JOIN durations d ON d.service_id=b.service_id
    WHERE b.salon_id=NEW.salon_id AND b.day=NEW.day AND b.status IN ('pending','confirmed')
      AND (NEW.hour=-1 OR (b.hour*60 < NEW.hour*60+60 AND NEW.hour*60 < b.hour*60+COALESCE(d.minutes,60))))
    THEN RAISE(ABORT,'CLOSURE_BOOKING_CONFLICT') END;
END;
CREATE TRIGGER IF NOT EXISTS closures_no_existing_booking_update
BEFORE UPDATE OF salon_id,day,hour ON closures
BEGIN
  SELECT CASE WHEN EXISTS (SELECT 1 FROM bookings b LEFT JOIN durations d ON d.service_id=b.service_id
    WHERE b.salon_id=NEW.salon_id AND b.day=NEW.day AND b.status IN ('pending','confirmed')
      AND (NEW.hour=-1 OR (b.hour*60 < NEW.hour*60+60 AND NEW.hour*60 < b.hour*60+COALESCE(d.minutes,60))))
    THEN RAISE(ABORT,'CLOSURE_BOOKING_CONFLICT') END;
END;
