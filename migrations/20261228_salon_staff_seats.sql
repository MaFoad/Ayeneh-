-- Track the number of paid staff seats for each salon subscription.
ALTER TABLE subscriptions ADD COLUMN seat_count INTEGER NOT NULL DEFAULT 1 CHECK(seat_count BETWEEN 1 AND 13);
UPDATE catalog_items
SET price_toman=99000,
    description='مدیریت سالن زیبایی یا آرایشگاه کامل؛ قیمت ماهانه برای هر عضو فعال تیم، شامل مالک.'
WHERE slug='salon-full-monthly';
