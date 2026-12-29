# شناسه و بارکد اختصاصی آیینه

تاریخ: 2026-12-29  
دامنه: فقط آرایشگاه‌ها، آرایشگران، رزروها و سفارش‌ها  
محیط اجرا: staging؛ بدون تغییر در production

## قالب شناسه‌ها

| موجودیت | پیشوند | نمونه قالب |
|---|---|---|
| آرایشگاه / پروفایل آرایشگر مستقل | AY-S- | AY-S-XXXXXXXXXXXX |
| آرایشگر عضو تیم | AY-A- | AY-A-XXXXXXXXXXXX |
| رزرو | AY-R- | AY-R-XXXXXXXXXXXX |
| سفارش | AY-O- | AY-O-XXXXXXXXXXXX |

بخش تصادفی ۱۲ رقم هگزادسیمال است. شناسه‌ها به صورت تصادفی تولید می‌شوند و شناسه عددی داخلی پایگاه داده یا اطلاعات شخصی را افشا نمی‌کنند. روی هر چهار ستون شاخص یکتای دیتابیس وجود دارد.

## کد اختصاصی و QR

- شناسه متنی تصادفی با پیشوند متناسب با نوع رکورد و ۱۲ رقم هگزادسیمال.
- QR مربعی، در محل‌هایی که نمایش آن مجاز است، لینک مستقیم آیینه را همراه شناسه در پارامتر `code` باز می‌کند.
- کپی شناسه و جست‌وجوی دستی از طریق API نقش‌محور؛ QR از نوبت‌ها و بخش رشد/اشتراک حذف شده است.

## کنترل دسترسی

- کد آرایشگاه فقط برای سالن تأییدشده به صورت عمومی قابل جست‌وجو است.
- کد آرایشگر فقط برای مالک همان سالن یا مدیر کل قابل جست‌وجو است.
- کد رزرو فقط برای مشتری صاحب رزرو، مالک سالن مربوط یا مدیر کل قابل جست‌وجو است.
- کد سفارش فقط برای مالک سفارش یا مدیر کل قابل جست‌وجو است.
- در پاسخ جست‌وجو شماره تلفن و اطلاعات هویتی غیرضروری بازگردانده نمی‌شود.

## مهاجرت و پشتیبان

- پیش از مهاجرت، خروجی کامل D1 staging با وضعیت complete تهیه شد.
- مهاجرت migrations/20261229_public_identifiers.sql فقط ستون‌های جدید و شاخص‌های یکتا اضافه می‌کند و برای داده‌های موجود کد تصادفی می‌سازد.
- کنترل read-only پس از مهاجرت: تمام رکوردهای موجود در هر چهار جدول کد دارند؛ تعداد کدهای یکتا با تعداد رکوردها برابر است و قالب هر گروه معتبر است.
- هیچ تغییری در D1 یا Worker نسخه اصلی انجام نشده است.

## آزمون نقش‌ها

اسکریپت scripts/test-api-role-regression.mjs با سه حساب آزمایشی، نقش‌ها را جداگانه وارد می‌کند، مسیرهای owner/admin/customer و دسترسی نقش‌محور به کدهای عمومی را بررسی می‌کند. رمزها فقط از متغیرهای محیطی محلی خوانده می‌شوند و نباید در Git یا پیام گفتگو قرار گیرند. اسکریپت به طور پیش‌فرض فقط staging را می‌پذیرد و هیچ رزرو یا سفارشی ایجاد نمی‌کند. برای جلوگیری از نتیجه سبز کاذب، وجود داده آزمایشی واقعی برای هر چهار نوع شناسه (سالن تأییدشده، رزرو مشتری، سفارش مالک و آرایشگر تیم) الزامی است؛ در صورت نبود هرکدام، آزمون متوقف می‌شود. همچنین دسترسی ناشناس به کدهای خصوصی، رد کد نامعتبر، کد عمومی ناشناخته، پذیرش حروف کوچک، و منع دسترسی مشتری به کدهای سفارش/آرایشگر بررسی می‌شود. برای اجرا در PowerShell، متغیرهای `AYENEH_CUSTOMER_PHONE`، `AYENEH_CUSTOMER_PASSWORD`، `AYENEH_OWNER_PHONE`، `AYENEH_OWNER_PASSWORD`، `AYENEH_ADMIN_PHONE` و `AYENEH_ADMIN_PASSWORD` را فقط در نشست محلی تنظیم کنید؛ سپس `node .\scripts\test-api-role-regression.mjs` را اجرا کنید. اعتبارنامه‌ها را در Git یا چت قرار ندهید.

## وضعیت

- [x] کدهای یکتای تصادفی برای داده‌های موجود در staging
- [x] API جست‌وجوی نقش‌محور و محدودیت نرخ
- [x] QR مربعی و نمایش کد در محل‌های مجاز
- [x] دانلود SVG کد QR و کپی شناسه
- [x] برچسب مستقل برای آرایشگر مستقل و آرایشگاه کامل
- [x] توسعه اسکریپت آزمون برای بررسی دسترسی مجاز/غیرمجاز، قالب نامعتبر، کد ناشناخته و نرمال‌سازی حروف کوچک
- [ ] اجرای واقعی آزمون‌های فوق با سه حساب آزمایشی
- [x] تطابق HTML عمومی با HTML جاسازی‌شده در Worker
- [x] بررسی نحوی Worker و JavaScript پنل
- [x] استقرار اولیه Worker staging v36 با ترافیک ۱۰۰٪؛ D1 و secret bindings قبلی حفظ شدند
- [x] بررسی نحوی Worker و JavaScript پنل پس از اصلاح برچسب و برابری دقیق HTML جاسازی‌شده با فایل عمومی
- [ ] بررسی نحوی نسخه به‌روزشده اسکریپت regression با Node و اجرای واقعی آزمون سه نقش
- [ ] آزمون HTTP واقعی؛ از محیط اجرای فعلی به دامنه staging دسترسی شبکه برقرار نشد
- [ ] اجرای آزمون سه نقش با اعتبارنامه‌های محلی؛ نیازمند دسترسی به سیستم و حساب‌های آزمایشی
- [ ] بازبینی نهایی و تصمیم جداگانه درباره production

شناسه پشتیبان staging پیش از مهاجرت: 00000035-00000000-0000514f-ebe42b5c23db35ef0a8d94111a5c29c0. نسخه Worker آزمایشی فعال: 91add1d7-841d-4626-859b-c88a39e58fd4 (v37)، استقرار: 4b21e995-26de-427f-9010-af541acdbc92. نسخه اخیر اسکریپت آزمون برای جلوگیری از عبور با داده ناقص سخت‌گیرانه‌تر شده و سناریوهای قالب نامعتبر، کد ناشناخته و نرمال‌سازی را نیز پوشش می‌دهد. این سند اثبات نمی‌کند که همه سناریوهای runtime تأیید شده‌اند؛ موارد باقی‌مانده در بالا باید جداگانه اجرا شوند.

## بازبینی مستقل تکمیلی

- [x] وضعیت استقرار مجدداً از Cloudflare خوانده شد: Worker نسخه v37 با شناسه `91add1d7-841d-4626-859b-c88a39e58fd4` و deployment `4b21e995-26de-427f-9010-af541acdbc92` همچنان ۱۰۰٪ ترافیک staging را دریافت می‌کند.
- [x] بررسی مجدد کد مسیر `/api/identifier`: کد سالن فقط اطلاعات عمومی محدود را برمی‌گرداند؛ کد آرایشگر، رزرو و سفارش نیازمند ورود و کنترل مالکیت/نقش هستند.
- [x] بررسی نحوی مستقل Worker، JavaScript پنل و اسکریپت regression موفق بود.
- [x] برابری دقیق HTML جاسازی‌شده در Worker با `public/index.html` تأیید شد.
- [x] آزمون تولید SVG برای QR و payload لینک مستقیم انجام شد؛ این آزمون جایگزین آزمون اسکنر فیزیکی نیست.
- [x] کنترل read-only مجدد D1 staging: تمام کدها در چهار جدول موجود، یکتا و مطابق پیشوند و طول مورد انتظارند؛ کد نامعتبر صفر.
- [ ] آزمون HTTP و regression واقعی با سه حساب همچنان اجرا نشده است؛ محیط فعلی به دامنه staging دسترسی HTTP نداشت و اعتبارنامه‌ها در دسترس نیستند.
- [ ] تصمیم جداگانه درباره ادغام PR و هرگونه انتشار production لازم است؛ هیچ‌کدام در این بازبینی انجام نشد.



## تغییر نمایش کدها — QR مربعی
- نمایش کدهای اختصاصی به QR مربعی با سطح تصحیح خطای H تغییر می‌کند؛ مقدار رمزگذاری‌شده همان شناسه عمومی AY است.
- کپی شناسه بدون تغییر باقی می‌ماند؛ دانلود QR به‌صورت SVG از سرویس تولید QR انجام می‌شود.
- تولید تصویر QR به سرویس بیرونی `api.qrserver.com` وابسته است؛ در صورت قطع سرویس یا محدودیت شبکه، شناسه متنی همچنان قابل کپی و ورود دستی است.
- این تغییر در شاخه آزمایشی است و به‌تنهایی مجوز ادغام یا انتشار production نیست.


## QR deep-link correction
- QR payload is an absolute Ayeneh URL on the current deployment origin with the public identifier in the `code` query parameter; scanning opens Ayeneh rather than sending the raw identifier to a web search engine.
- The application resolves the incoming code through the existing role-scoped `/api/identifier` endpoint. Private booking/order/stylist details remain protected by authentication and ownership checks; the code remains in the URL after an unauthenticated attempt so it can be checked again after login.
- QR image generation still uses the external QR image service, but the encoded content is the Ayeneh deep link.


## Staging v39 — QR opens Ayeneh
- QR data now contains `https://<current-origin>/?code=<public-code>` instead of the bare `AY-...` identifier.
- Opening the QR URL runs the existing identifier lookup in the app. Public salon codes resolve without exposing private data; private identifiers still require authentication and ownership authorization.
- On a successful lookup, the `code` query parameter is removed from the address bar. If login is required, the parameter is retained so lookup can retry after login.
- v39 deployment ID: `a9fb3a2a-0317-4480-b7b8-e1d183e822f5`; version ID: `5d8e336a-52a7-4e4d-b71d-2adf01760e5d`.
- D1 binding and both existing secret bindings were verified after deployment. Production remains unchanged.


## تأیید دستی QR — 2026-12-29
- کاربر تأیید کرد اسکن QR اصلاح‌شده اکنون رفتار مورد انتظار دارد و به‌جای جست‌وجوی متن کد در گوگل، آیینه را باز می‌کند.
- این تأیید فقط مربوط به مسیر QR و بازشدن لینک است؛ جایگزین آزمون جامع نقش‌ها، مالکیت کدهای خصوصی یا آزمون خودکار end-to-end نیست.


## آزمون خودکار مسیر QR
- اسکریپت `scripts/test-public-identifiers.mjs` اکنون علاوه بر وجود QR renderer، payload واقعی تولیدشده را نیز بررسی می‌کند: باید لینک مستقیم staging با `?code=...` باشد، نه شناسه خام.
- بررسی وجود resolver خودکار و اجرای آن پس از بارگذاری اولیه نیز به قرارداد تست اضافه شد.
- syntax اسکریپت و تطابق HTML جاسازی‌شده در Worker دوباره بررسی شد؛ اجرای کامل اسکریپت Node در محیط فعلی انجام نشده است.


## Staging v40 — Hide QR from bookings and subscriptions
- Booking cards no longer render QR/barcode blocks in customer, owner, or admin booking lists; the booking public identifier and API remain intact for internal compatibility.
- Subscription orders no longer render QR/barcode blocks in either the owner's growth/subscription screen or the global admin order screen. Non-subscription order QR remains available.
- The account and admin order APIs already return `item_type`; the UI condition is based on the actual order type.
- Regression assertions were added for booking rows and both subscription order views.
- Worker and public HTML must remain byte-identical after embedding; staging deployment details recorded after activation.
- Production was not changed.


## Staging v40 — Remove QR from bookings and subscriptions
- Booking lists in customer, owner, and admin views no longer display QR/barcode blocks.
- Subscription orders no longer display QR/barcode blocks in the owner growth/subscription view or admin order list. QR remains available for non-subscription orders and for salon/stylist identifiers.
- Account and admin order APIs already expose `item_type`; conditional rendering uses that field.
- Automated static checks passed: inline JS syntax, Worker syntax, test script syntax, exact embedded HTML parity, and assertions for all three hidden-code locations.
- Staging Worker version: `1377ac99-e528-49f2-9b58-407b2407b32f`; deployment: `cffa4765-3abc-46ed-b7dc-d168376deedd` at 100% traffic (v41).
- Staging D1 and both Kavenegar secret bindings were preserved. No SMS was sent.
- Production remains on deployment `61720c40-20a9-41ef-8547-10c6b24c791e`; no production change was made.

- Owner booking screen's generic code scanner was also removed, so booking view contains neither QR cards nor a code lookup field.


## Staging v42 — حذف کامل QR از رشد و اشتراک
- در بخش رشد/اشتراک پنل آرایشگر، تمام کارت‌های QR و فرم اسکن/جست‌وجوی کد حذف شدند؛ این بخش دیگر هیچ QR یا اسکنری نمایش نمی‌دهد.
- شناسه‌های عمومی و APIهای مرتبط حذف نشده‌اند؛ کنترل‌های دسترسی و کپی شناسه در بخش‌های مجاز مستقل باقی می‌مانند.
- Worker v42: `887d432c-76ab-4662-a50f-01349dcbafb2`؛ deployment: `38a28d58-f40d-4b7c-886e-fc9703fb1c1c` با ۱۰۰٪ ترافیک staging.
- بررسی ایستای پس از اصلاح: syntax جاوااسکریپت‌های HTML، syntax Worker و تطابق بایت‌به‌بایت HTML جاسازی‌شده موفق؛ بررسی بخش رشد نشان داد هیچ فراخوانی `codeCard(` یا `scanCard()` باقی نمانده است.
- کاربر پس از بررسی رابط staging تأیید کرد نمایش ناخواسته برطرف شده است.
- Production، داده‌های اصلی، پرداخت و ارسال پیامک تغییری نکردند.


## وضعیت کنترل نهایی PR و آزمون‌ها
- شناسه آخرین commit شاخه از نمای زنده PR در GitHub قابل مشاهده است؛ برای جلوگیری از کهنه‌شدن سند، SHA در اینجا تکرار نشده است.
- GitHub وضعیت ادغام را در بازخوانی مستقل `clean` و `mergeable=true` گزارش کرد؛ هیچ بررسی خودکار CI یا review ثبت‌شده‌ای وجود ندارد (صفر check-run و صفر review). مطابق خواست کاربر GitHub Actions اضافه یا اجرا نشده است.
- اسکریپت regression فقط با سه اعتبارنامه محلی و fixtureهای کامل قابل اجراست. این گفتگو هیچ اعتبارنامه‌ای در اختیار ندارد؛ بنابراین اجرای آن ادعا نمی‌شود.
- کاربر آزمون زنده ورود سه نقش در نسخه اصلی و رزرو آزمایشی را قبلاً تأیید کرده است؛ این تأیید دستی، جایگزین اجرای اسکریپت regression روی staging نیست.
- v42 همچنان نسخه فعال staging است؛ تغییرات بعدی مستندسازی/توضیحی هستند و نباید باعث اجرای دوباره migration یا انتشار Worker شوند.
- ادغام PR و هر نوع انتشار Production انجام نشده است.


## Staging security improvement — local QR generation
- بررسی امنیتی نشان داد نسخه قبلی مقدار QR (شناسه عمومی رزرو/سفارش/آرایشگر) را در query string به سرویس ثالث `api.qrserver.com` ارسال می‌کرد؛ با وجود opaque بودن شناسه، این وابستگی غیرضروری بود.
- کتابخانه مستقل QRCode.js با مجوز MIT در `public/vendor/qrcode.min.js` به صورت محلی میزبانی می‌شود؛ Worker مسیر هم‌مبدأ `/vendor/qrcode.min.js` را از همان نسخه ارائه می‌کند.
- QR اکنون در مرورگر ساخته می‌شود و دانلود PNG نیز از canvas محلی انجام می‌شود؛ هیچ payload یا شناسه‌ای برای تولید تصویر به سرویس QR خارجی ارسال نمی‌شود.
- آزمون ایستا به کنترل وجود کتابخانه محلی، تطابق دقیق نسخه Worker با فایل vendored، payload مستقیم Ayeneh و نبود ارجاع به سرویس ثالث توسعه یافت.
- این تغییر فقط در شاخه staging است؛ قبل از ادغام باید syntax و آزمون واقعی مرورگر بررسی شود. هیچ تغییری در production یا D1 انجام نشده است.


## Staging v43 — local QR deployment
- Worker v43 version: `3586f92c-febe-4a22-8f55-007f68bd6fad`; deployment: `1108f922-7a89-431b-99ca-c65c5290afc7` با ۱۰۰٪ ترافیک staging.
- مسیر `/vendor/qrcode.min.js` از همان Worker ارائه می‌شود؛ کتابخانه محلی QRCode.js با مجوز MIT و فایل مجوز در مخزن نگهداری می‌شود.
- پس از استقرار، Cloudflare مجدداً خوانده شد: اتصال D1 staging و دو secret binding مربوط به Kavenegar حفظ شده‌اند؛ هیچ پیامکی ارسال نشده است.
- کنترل ایستا موفق: syntax فایل HTML، Worker، کتابخانه QR و اسکریپت تست؛ تطابق دقیق HTML جاسازی‌شده و QR library جاسازی‌شده با فایل‌های repository؛ نبود دامنه QR ثالث؛ دانلود QR از canvas محلی.
- دیتابیس staging فقط خوانده شد؛ هیچ رزرو، سفارش یا داده کاربری تغییر نکرد.
- آزمون HTTP و مرورگر از نشست فعلی قابل اجرا نبود: دامنه Worker از مسیر مرورگر/وب متصل‌شده قابل دسترسی نیست. برای پوشش بدون credential، اسکریپت `scripts/test-public-http.mjs` اضافه شد؛ این اسکریپت فقط staging را می‌پذیرد و هیچ داده‌ای نمی‌نویسد. آزمون سه نقش همچنان به اعتبارنامه‌های محلی نیاز دارد و نباید در گفتگو ارسال شوند.


## اجرای امن آزمون staging در Windows
- فایل `scripts/run-staging-checks.ps1` ابتدا آزمون HTTP عمومی را اجرا می‌کند و سپس شماره و رمز سه حساب آزمایشی staging را در همان نشست PowerShell دریافت می‌کند.
- رمزها به صورت ورودی مخفی خوانده می‌شوند، در فایل یا Git ذخیره نمی‌شوند و متغیرهای محیطی پس از پایان آزمون پاک می‌شوند.
- فرمان اجرا از ریشه پروژه: `powershell -ExecutionPolicy Bypass -File .\scripts\run-staging-checks.ps1`.
- فقط خروجی PASS/FAIL را می‌توان برای بررسی فرستاد؛ شماره و رمز حساب‌ها را در گفتگو ارسال نکنید.
