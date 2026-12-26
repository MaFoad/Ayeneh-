# آیینه
## راه‌اندازی (داشبورد Cloudflare)
1. D1 بسازید با نام ayeneh و محتوای schema.sql را در Console آن اجرا کنید.
2. شناسه پایگاه داده را در wrangler.toml جای REPLACE_WITH_YOUR_D1_ID بگذارید.
3. پوشه را در GitHub بارگذاری و در Workers & Pages به مخزن وصل و Deploy کنید.
4. در سایت ثبت‌نام کنید، سپس برای مدیر شدن در Console اجرا کنید:
   UPDATE users SET role='admin' WHERE phone='شماره خودتان';
