CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN('customer','owner','admin')), fails INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS salons(id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL UNIQUE, name TEXT NOT NULL, gender TEXT NOT NULL, city TEXT NOT NULL, area TEXT NOT NULL, open_h INTEGER NOT NULL DEFAULT 9, close_h INTEGER NOT NULL DEFAULT 19, approved INTEGER NOT NULL DEFAULT 0, business_type TEXT NOT NULL DEFAULT 'salon' CHECK(business_type IN ('individual','salon')), subscription_required INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS services(id INTEGER PRIMARY KEY, salon_id INTEGER NOT NULL, name TEXT NOT NULL, price INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS bookings(id INTEGER PRIMARY KEY, salon_id INTEGER NOT NULL, user_id INTEGER NOT NULL, service_id INTEGER NOT NULL, day TEXT NOT NULL, hour INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', staff_id INTEGER);
CREATE UNIQUE INDEX IF NOT EXISTS one_slot ON bookings(salon_id,day,hour) WHERE status IN('pending','confirmed');

-- Ayeneh growth & commerce foundation (additive, safe for existing rows)
-- Prices are editable sample prices in Iranian toman. No payment gateway is connected.
-- staff_id is included in the canonical bookings definition above.

CREATE TABLE IF NOT EXISTS salon_staff (
  id INTEGER PRIMARY KEY,
  salon_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  phone TEXT,
  specialty TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS salon_staff_salon_active ON salon_staff(salon_id,active);

CREATE TABLE IF NOT EXISTS catalog_items (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,
  item_type TEXT NOT NULL CHECK(item_type IN ('subscription','digital','promotion','service')),
  price_toman INTEGER NOT NULL CHECK(price_toman>=0),
  billing_period TEXT NOT NULL DEFAULT 'one_time' CHECK(billing_period IN ('one_time','monthly')),
  billing_unit TEXT NOT NULL DEFAULT 'per_user' CHECK(billing_unit IN ('per_user','per_salon','one_time')),
  duration_days INTEGER NOT NULL DEFAULT 0,
  content_text TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS catalog_active_sort ON catalog_items(active,sort_order,id);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  item_id INTEGER NOT NULL,
  item_title TEXT NOT NULL,
  item_type TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity BETWEEN 1 AND 20),
  unit_price_toman INTEGER NOT NULL,
  total_toman INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','cancelled','refunded')),
  payment_method TEXT NOT NULL DEFAULT 'manual' CHECK(payment_method IN ('manual','gateway')),
  payment_reference TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  paid_at INTEGER
);
CREATE INDEX IF NOT EXISTS orders_user_created ON orders(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_created ON orders(status,created_at DESC);

CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  item_id INTEGER NOT NULL,
  order_id INTEGER NOT NULL,
  plan_title TEXT NOT NULL,
  price_toman INTEGER NOT NULL,
  seat_count INTEGER NOT NULL DEFAULT 1 CHECK(seat_count BETWEEN 1 AND 13),
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','expired','cancelled')),
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS subscriptions_user_status ON subscriptions(user_id,status,ends_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_order_unique ON subscriptions(order_id);

CREATE TABLE IF NOT EXISTS entitlements (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  item_id INTEGER NOT NULL,
  order_id INTEGER NOT NULL UNIQUE,
  title TEXT NOT NULL,
  content_text TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','used','expired','revoked')),
  granted_at INTEGER NOT NULL,
  expires_at INTEGER
);
CREATE INDEX IF NOT EXISTS entitlements_user_status ON entitlements(user_id,status,granted_at DESC);

CREATE TABLE IF NOT EXISTS audit_events (
  id INTEGER PRIMARY KEY,
  actor_id INTEGER,
  actor_role TEXT NOT NULL DEFAULT 'system',
  event_type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_events_created ON audit_events(created_at DESC);
CREATE INDEX IF NOT EXISTS audit_events_entity ON audit_events(entity_type,entity_id,created_at DESC);

INSERT OR IGNORE INTO catalog_items(slug,title,description,category,item_type,price_toman,billing_period,billing_unit,duration_days,content_text,active,sort_order,created_at) VALUES
('plan-basic-monthly','اشتراک پایه','مدیریت پروفایل، خدمات و نوبت‌ها؛ قیمت به‌ازای هر کاربر در ماه.','اشتراک ماهانه','subscription',49000,'monthly','per_user',30,'',1,10,unixepoch()*1000),
('plan-growth-monthly','اشتراک حرفه‌ای','گزارش عملکرد، ابزارهای رشد و امکانات بیشتر؛ قیمت به‌ازای هر کاربر در ماه.','اشتراک ماهانه','subscription',89000,'monthly','per_user',30,'',1,20,unixepoch()*1000),
('plan-pro-monthly','اشتراک ویژه','امکانات پیشرفته و اولویت نمایش؛ قیمت به‌ازای هر کاربر در ماه.','اشتراک ماهانه','subscription',149000,'monthly','per_user',30,'',1,30,unixepoch()*1000),
('profile-boost-7d','ویترین ویژه ۷ روزه','نمایش برجسته‌تر پروفایل سالن در فهرست آرایشگاه‌ها.','تبلیغات و رشد','promotion',79000,'one_time','one_time',7,'دسترسی به جایگاه نمایش ویژه برای ۷ روز پس از تأیید پرداخت.',1,40,unixepoch()*1000),
('content-pack-social','بسته محتوای شبکه اجتماعی','نمونه متن و ایده آماده برای معرفی خدمات و جذب مشتری.','محتوای دیجیتال','digital',39000,'one_time','one_time',0,'بسته محتوایی آیینه: ۱) معرفی خدمات ۲) پیام یادآوری نوبت ۳) پیام تشکر ۴) پیشنهاد بازگشت مشتری ۵) متن معرفی تخفیف.',1,50,unixepoch()*1000),
('salon-growth-course','راهنمای رشد آرایشگاه','محتوای آموزشی مدیریت نوبت، تجربه مشتری و افزایش بازگشت.','آموزش','digital',129000,'one_time','one_time',0,'راهنمای آموزشی آیینه: نظم‌دهی نوبت‌ها، ثبت عملکرد، پیگیری مشتری و بهبود تجربه مراجعه.',1,60,unixepoch()*1000),
('customer-growth-kit','بسته شروع جذب مشتری','خدمات برنامه‌ریزی و محتوای معرفی سالن؛ تحویل پس از تأیید سفارش.','خدمات رشد','service',99000,'one_time','one_time',0,'پس از تأیید پرداخت، درخواست ارائه این خدمت در پنل ثبت می‌شود و تیم آیینه آن را پیگیری می‌کند.',1,70,unixepoch()*1000);


CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY,
  booking_id INTEGER NOT NULL UNIQUE,
  user_id INTEGER NOT NULL,
  salon_id INTEGER NOT NULL,
  rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','published','hidden')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS reviews_salon_status_created ON reviews(salon_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS reviews_user_created ON reviews(user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  category TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
  admin_reply TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS feedback_status_created ON feedback(status,created_at DESC);
CREATE INDEX IF NOT EXISTS feedback_user_created ON feedback(user_id,created_at DESC);

-- Salon management subscription (sample price; editable by admin).
INSERT OR IGNORE INTO catalog_items(slug,title,description,category,item_type,price_toman,billing_period,billing_unit,duration_days,content_text,active,sort_order,created_at)
VALUES('salon-full-monthly','اشتراک سالن کامل','مدیریت سالن زیبایی یا آرایشگاه کامل؛ قیمت ماهانه برای هر عضو فعال تیم، شامل مالک.','اشتراک سالن','subscription',99000,'monthly','per_salon',30,'اشتراک ماهانه مدیریت سالن کامل؛ قیمت نمونه و قابل ویرایش در پنل مدیر.',1,5,unixepoch()*1000);


-- Salon schedule controls (v3.sql compatible, additive).
CREATE TABLE IF NOT EXISTS closures(salon_id INTEGER NOT NULL, day TEXT NOT NULL, hour REAL NOT NULL DEFAULT -1, PRIMARY KEY(salon_id,day,hour));
CREATE TABLE IF NOT EXISTS durations(service_id INTEGER PRIMARY KEY, minutes INTEGER NOT NULL CHECK(minutes BETWEEN 15 AND 480));


-- Keep booking UPDATE guards consistent with INSERT validation.
DROP TRIGGER IF EXISTS bookings_no_overlap_update;
CREATE TRIGGER bookings_no_overlap_update
BEFORE UPDATE OF salon_id,day,hour,service_id,status ON bookings
WHEN NEW.status IN ('pending','confirmed')
BEGIN
  SELECT CASE WHEN NEW.hour*60 + COALESCE((SELECT minutes FROM durations WHERE service_id=NEW.service_id),60) > (SELECT close_h*60 FROM salons WHERE id=NEW.salon_id)
    THEN RAISE(ABORT,'BOOKING_OUTSIDE_HOURS') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM bookings b LEFT JOIN durations d ON d.service_id=b.service_id WHERE b.id<>NEW.id AND b.salon_id=NEW.salon_id AND b.day=NEW.day AND b.status IN ('pending','confirmed') AND NEW.hour*60 < b.hour*60+COALESCE(d.minutes,60) AND b.hour*60 < NEW.hour*60+COALESCE((SELECT minutes FROM durations WHERE service_id=NEW.service_id),60)) THEN RAISE(ABORT,'BOOKING_OVERLAP') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM closures c WHERE c.salon_id=NEW.salon_id AND c.day=NEW.day AND (c.hour=-1 OR (NEW.hour*60 < c.hour*60+60 AND c.hour*60 < NEW.hour*60+COALESCE((SELECT minutes FROM durations WHERE service_id=NEW.service_id),60)))) THEN RAISE(ABORT,'BOOKING_CLOSED') END;
END;
