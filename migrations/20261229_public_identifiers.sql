-- Unique public identifiers for salons, stylists, bookings and orders; QR rendering is handled by the application UI.
-- Additive migration: existing records receive opaque random codes; internal integer IDs remain private.
ALTER TABLE salons ADD COLUMN public_code TEXT;
ALTER TABLE salon_staff ADD COLUMN public_code TEXT;
ALTER TABLE bookings ADD COLUMN public_code TEXT;
ALTER TABLE orders ADD COLUMN public_code TEXT;
UPDATE salons SET public_code='AY-S-'||substr(hex(randomblob(8)),1,12) WHERE public_code IS NULL;
UPDATE salon_staff SET public_code='AY-A-'||substr(hex(randomblob(8)),1,12) WHERE public_code IS NULL;
UPDATE bookings SET public_code='AY-R-'||substr(hex(randomblob(8)),1,12) WHERE public_code IS NULL;
UPDATE orders SET public_code='AY-O-'||substr(hex(randomblob(8)),1,12) WHERE public_code IS NULL;
CREATE UNIQUE INDEX salons_public_code_unique ON salons(public_code);
CREATE UNIQUE INDEX salon_staff_public_code_unique ON salon_staff(public_code);
CREATE UNIQUE INDEX bookings_public_code_unique ON bookings(public_code);
CREATE UNIQUE INDEX orders_public_code_unique ON orders(public_code);
