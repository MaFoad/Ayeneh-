# آیینه

سامانه فارسی نوبت‌دهی آرایشگاه با Cloudflare Workers و D1.

## استقرار روی Cloudflare

پیکربندی مخزن در `wrangler.toml` شامل Worker، فایل‌های ثابت و اتصال D1 است.

1. با حساب Cloudflare موردنظر احراز هویت کنید:
   `npx wrangler login`
2. برای ایجاد/همگام‌سازی ساختار دیتابیس از فایل schema استفاده کنید:
   `npx wrangler d1 execute ayeneh --remote --file=./schema.sql`
3. Worker و فایل‌های پوشه `public` را منتشر کنید:
   `npx wrangler deploy`

## مدیر سامانه

پس از ثبت‌نام با شماره موبایل خود، برای اعطای نقش مدیر از D1 Console یا Wrangler اجرا کنید:

```sql
UPDATE users SET role='admin' WHERE phone='شماره موبایل مدیر';
```

## API

- `/api/register` و `/api/login`
- `/api/me` و `/api/logout`
- `/api/salons` و `/api/slots`
- `/api/bookings` و `/api/booking-status`
- `/api/my-salon` و `/api/services`
- `/api/admin/salons`
