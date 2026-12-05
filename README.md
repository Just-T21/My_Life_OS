# MY LIFE OS

تطبيق ويب متكامل وقابل للتوسع لإدارة العادات اليومية والإنتاجية الشخصية.

## التشغيل محليًا

```bash
npm install
npm run dev
```

## الاختبارات والبناء

```bash
npm test
npm run build
```

## المزامنة السحابية المجانية (اختياري)

1. أنشئ مشروعًا مجانيًا على [Supabase](https://supabase.com).
2. نفّذ ملف `supabase/schema.sql` في **SQL Editor**.
3. انسخ `.env.example` إلى `.env` وضع قيم `VITE_SUPABASE_URL` و `VITE_SUPABASE_ANON_KEY`.
4. أعد تشغيل التطبيق وسجّل الدخول من الإعدادات لتعمل المزامنة بين الكمبيوتر والموبايل.
