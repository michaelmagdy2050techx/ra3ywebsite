# معمل الراعي الصالح للتحاليل الطبية – الكشح

موقع المعمل بالعربي والإنجليزي: الخدمات، الباقات والأسعار، صور المعمل، وطرق التواصل.
Good Shepherd Medical Lab website (Arabic / English).

## تعديل البيانات | Editing the content

كل بيانات المعمل في ملف واحد: **`js/config.js`**
- التليفون وواتساب وفيسبوك والعنوان ورابط الخريطة
- مواعيد العمل
- الباقات وأسعارها، وأسعار التحاليل الفردية
- صور المعمل

> القيم الموجودة حالياً **أمثلة** ولازم تتغير بالبيانات الحقيقية قبل النشر.

### الصور
1. ضع صور المعمل (JPG) في `images/gallery/`
2. اكتب اسم كل صورة ووصفها في `gallery` داخل `js/config.js`

أول صورة تظهر كبيرة. الشعار في `images/logo.svg`.

### النصوص
- النص العربي مكتوب في `index.html`
- الترجمة الإنجليزية في `js/i18n.js`

## التشغيل والنشر | Running and publishing

موقع ثابت (HTML/CSS/JS) بدون أي build. افتح `index.html` في المتصفح، أو:

```bash
python3 -m http.server 8000
```

للنشر مجاناً: GitHub Pages (Settings ← Pages ← Deploy from branch) أو Netlify أو Vercel.
