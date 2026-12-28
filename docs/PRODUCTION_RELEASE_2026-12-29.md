# گزارش انتشار production آیینه — ۲۹ دسامبر ۲۰۲۶

## نتیجه انتشار

- PR #5 با روش squash ادغام شد.
- Merge commit: `5d498cdf050a2063558c42fa3d4368d3190d9e89`
- سورس Worker: `9f7def8471fc4e96be36d519270c64af50b94fda`
- Worker: `ayeneh`
- نسخه جدید: `7c179d03-13c0-4624-8dbb-443421cf9bc2` (version 9)
- Deployment: `61720c40-20a9-41ef-8547-10c6b24c791e`
- سهم ترافیک نسخه جدید: ۱۰۰٪
- URL: https://ayeneh.minab16000.workers.dev

## پشتیبان‌گیری D1

### قبل از مهاجرت
- Database: `ayeneh`
- Database ID: `a559124d-18b9-470e-b2c4-b0ceff01c4de`
- Export status: `complete`
- Bookmark: `00000020-00000000-0000514f-f54760123bfcaaddd6babfab9ce0361f`
- File: `a559124d-18b9-470e-b2c4-b0ceff01c4de-00000020-00000000-0000514f-f54760123bfcaaddd6babfab9ce0361f.sql`

### بعد از مهاجرت
- Export status: `complete`
- Bookmark: `00000020-00000012-0000514f-3852223f10a4d29a734c2b96b8c0f83c`
- File: `a559124d-18b9-470e-b2c4-b0ceff01c4de-00000020-00000012-0000514f-3852223f10a4d29a734c2b96b8c0f83c.sql`

## مهاجرت‌های اعمال‌شده روی D1 اصلی

همه migrationها از شاخه اصلی GitHub خوانده و جداگانه اجرا شدند؛ پس از هر مرحله read-back انجام شد:

1. `20261227_growth_commerce.sql`
2. `20261227_reviews_feedback.sql`
3. `20261227_order_grants_atomic.sql`
4. `20261228_stylist_salon_subscription.sql`
5. `20261228_salon_staff_seats.sql`
6. `20261228_schedule_controls.sql`
7. `20261228_schedule_update_guard.sql`

جدول `request_limits` از قبل در production وجود داشت؛ migration ایجاد آن دوباره اجرا نشد.

## کنترل‌های پس از مهاجرت

| شاخص | نتیجه |
|---|---:|
| کاربران | ۳ |
| سالن‌ها | ۱ |
| رزروهای موجود | ۲ |
| محصولات کاتالوگ | ۸ |
| سفارش‌های production | ۰ |
| اشتراک‌های production | ۰ |
| رزرو یتیم | ۰ |
| تداخل slot فعال | ۰ |
| اعطای اشتراک تکراری | ۰ |

- سالن موجود با `business_type='salon'` و `subscription_required=0` حفظ شد؛ برای استفاده از سالن موجود خرید اجباری اعمال نشد.
- هیچ رزرو واقعی و هیچ کاربر موجود در migration تغییر داده نشد.
- D1 binding نسخه جدید به همان دیتابیس اصلی `DB` متصل است.
- Compatibility date و usage model قبلی حفظ شدند.
- HTML تعبیه‌شده در Worker با `public/index.html` دقیقاً برابر است؛ فایل HTML به اسکریپت، stylesheet یا تصویر خارجی وابسته نیست.

## بازگشت

نسخه Worker قبلی برای بازگشت کد حفظ شده است:

- Version قبلی: `6f6f20d6-56ea-4045-bcd7-7aa7833679a8`
- Deployment قبلی: `1da1bb49-3547-434e-99ac-cbefd535986d`

بازگرداندن Worker، schema دیتابیس را rollback نمی‌کند. Migrationهای اجراشده افزایشی هستند؛ حذف جدول یا ستون در rollback ممنوع است. در صورت نیاز به بازگشت، ترافیک Worker به نسخه قبلی هدایت می‌شود و schema جدید باقی می‌ماند.

## محدودیت‌ها و آزمون نهایی

- استقرار Cloudflare و تخصیص ۱۰۰٪ ترافیک با API تأیید شد.
- کنترل ساختار و سلامت داده‌ها پس از انتشار موفق بود.
- دسترسی ابزارهای وب به دامنه `workers.dev` برای اجرای HTTP smoke test مسدود بود؛ بنابراین آزمون زنده صفحه و ورود به production از این محیط قابل تأیید مستقل نیست و پذیرش مرورگر production هنوز باید انجام شود.
- پذیرش دستی staging شامل سه پنل، خرید/تأیید اشتراک، رد خرید مشتری و خرید موفق آرایشگر قبلاً توسط کاربر تأیید شده است.
- پیامک/Kavenegar و درگاه بانکی فعال نشده‌اند. پرداخت فعلی همچنان دستی است.
- قیمت‌های کاتالوگ نمونه و قابل ویرایش‌اند؛ تعرفه نهایی تجاری محسوب نمی‌شوند.
