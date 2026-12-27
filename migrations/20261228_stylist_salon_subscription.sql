-- Optional stylist-first onboarding and salon subscription gate.
-- Existing salons remain full salons and are grandfathered (subscription_required=0).
ALTER TABLE salons ADD COLUMN business_type TEXT NOT NULL DEFAULT 'salon' CHECK(business_type IN ('individual','salon'));
ALTER TABLE salons ADD COLUMN subscription_required INTEGER NOT NULL DEFAULT 0 CHECK(subscription_required IN (0,1));

INSERT OR IGNORE INTO catalog_items(slug,title,description,category,item_type,price_toman,billing_period,billing_unit,duration_days,content_text,active,sort_order,created_at)
VALUES('salon-full-monthly','اشتراک سالن کامل','فعال‌سازی مدیریت سالن زیبایی یا آرایشگاه کامل؛ شامل مدیریت تیم، خدمات و گزارش‌های مدیریتی.','اشتراک سالن','subscription',299000,'monthly','per_salon',30,'اشتراک ماهانه مدیریت سالن کامل؛ قیمت نمونه و قابل ویرایش در پنل مدیر.',1,5,unixepoch()*1000);
