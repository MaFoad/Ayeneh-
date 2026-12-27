-- Pending registrations only; no existing users or sessions are modified.
CREATE TABLE IF NOT EXISTS registration_otps (
  phone TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('customer','owner')),
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  otp_salt TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  expires INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_sent INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS registration_otps_expiry ON registration_otps(expires);
