/*
 * بيانات المعمل — عدّل هنا فقط
 * Lab details — edit this file only.
 *
 * التليفون والعنوان حقيقيين (من الفلاير).
 * المواعيد حقيقية. الباقات والأسعار والصور لسه أمثلة — لازم تتغير.
 */
window.LAB = {
  // ربط قاعدة البيانات (Supabase) — للنتايج أونلاين ولوحة الموظفين وفريق المعمل.
  // من Supabase: Project Settings ← API ← انسخ Project URL و anon public key.
  // المفتاح ده عام وآمن يتحط هنا. أوعى تحط هنا مفتاح service_role.
  supabase: {
    url: "https://cnzjaaywrjfsgwnwsdex.supabase.co",
    anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNuemphYXl3cmpmc2d3bndzZGV4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc2MjgyNjEsImV4cCI6MjExMzIwNDI2MX0.2EJFeUwMTSx-z7b61gWtWyW28aGTT2oWYm4kfQBkqz4"
  },
  // مدة إتاحة النتيجة أونلاين بعد الاعتماد (بالأيام) — للعرض في الرسايل فقط
  resultDays: 30,

  // رقم التليفون كما يظهر، ورقم الاتصال الدولي (من الفلاير)
  phone: "0100 579 4363",
  phoneIntl: "+201005794363",

  // رقم واتساب بالصيغة الدولية بدون + أو مسافات
  // (نفس رقم التليفون — غيّره لو رقم الواتساب مختلف)
  whatsapp: "201005794363",
  whatsappDisplay: "0100 579 4363",
  explainMessage: {
    ar: "أهلاً، عايز حد يشرحلي نتيجة التحليل دي. (هبعت الصورة)",
    en: "Hi, could someone explain my test results? (Sending a photo)"
  },
  whatsappMessage: {
    ar: "مرحباً، أريد الاستفسار عن تحليل في معمل الراعي الصالح",
    en: "Hello, I'd like to ask about a test at Good Shepherd Lab"
  },

  // رابط صفحة الفيسبوك — لو فاضي، سطر الفيسبوك مش هيظهر
  facebook: "",

  address: {
    ar: "الكشح – بجوار الوحدة الصحية القديمة – أعلى صيدلية د. مدحت النجار",
    en: "El Kosheh, next to the old health unit, above Dr. Medhat El Naggar Pharmacy"
  },

  // رابط خرائط جوجل للاتجاهات، وعنوان البحث للخريطة المضمّنة
  // الأفضل: افتح موقع المعمل في خرائط جوجل ← مشاركة ← انسخ الرابط وحطه هنا
  maps: "https://maps.google.com/?q=El+Kosheh,+Dar+El+Salam,+Sohag",
  mapEmbedQuery: "El Kosheh, Dar El Salam, Sohag, Egypt",

  hours: [
    { day: { ar: "الإثنين – السبت", en: "Monday – Saturday" }, time: { ar: "٩ صباحاً – ٩ مساءً", en: "9 am – 9 pm" } },
    { day: { ar: "الأحد", en: "Sunday" }, time: { ar: "إجازة", en: "Closed" } }
  ],

  // السحب المنزلي — المنطقة اللي بتغطوها دلوقتي، والسطر اللي تحتها
  // (لو عايز تشيل سطر "قريباً"، خلي ar و en فاضيين "")
  homeVisitArea: {
    ar: "قرية الكشح فقط حالياً",
    en: "El Kosheh only, for now"
  },
  homeVisitSoon: {
    ar: "وقريباً باقي القرى",
    en: "More villages coming soon"
  },

  // الباقات — featured: true تظهر مميزة
  currency: { ar: "ج.م", en: "EGP" },
  packages: [
    {
      name: { ar: "باقة الفحص الشامل", en: "Full check-up" },
      for: { ar: "للاطمئنان العام مرة في السنة", en: "A yearly general check" },
      price: 950, oldPrice: 1300,
      featured: true,
      tests: {
        ar: ["صورة دم كاملة", "وظائف كبد", "وظائف كلى", "دهون الدم", "سكر صائم وتراكمي", "الغدة الدرقية TSH", "تحليل بول كامل"],
        en: ["CBC", "Liver function", "Kidney function", "Lipid profile", "Fasting sugar & HbA1c", "Thyroid TSH", "Urine analysis"]
      }
    },
    {
      name: { ar: "باقة متابعة السكر", en: "Diabetes follow-up" },
      for: { ar: "لمرضى السكر كل ٣ شهور", en: "For diabetics, every 3 months" },
      price: 380, oldPrice: 500,
      tests: {
        ar: ["سكر صائم", "سكر فاطر", "السكر التراكمي HbA1c", "وظائف كلى", "زلال في البول"],
        en: ["Fasting sugar", "Post-meal sugar", "HbA1c", "Kidney function", "Urine albumin"]
      }
    },
    {
      name: { ar: "باقة ما قبل الزواج", en: "Pre-marriage" },
      for: { ar: "للعروسين قبل كتب الكتاب", en: "For couples before marriage" },
      price: 700, oldPrice: 900,
      tests: {
        ar: ["صورة دم كاملة", "فصيلة الدم", "فيروس سي", "فيروس بي", "HIV", "سكر عشوائي"],
        en: ["CBC", "Blood group", "HCV", "HBsAg", "HIV", "Random sugar"]
      }
    },
    {
      name: { ar: "باقة الحامل", en: "Pregnancy" },
      for: { ar: "متابعة أول الحمل", en: "Early pregnancy follow-up" },
      price: 550, oldPrice: 720,
      tests: {
        ar: ["صورة دم كاملة", "فصيلة الدم", "سكر عشوائي", "تحليل بول كامل", "فيروس بي", "الغدة الدرقية TSH"],
        en: ["CBC", "Blood group", "Random sugar", "Urine analysis", "HBsAg", "Thyroid TSH"]
      }
    }
  ],

  prices: [
    { name: { ar: "صورة دم كاملة CBC", en: "Complete blood count (CBC)" }, price: 120 },
    { name: { ar: "سكر صائم أو فاطر", en: "Fasting or post-meal sugar" }, price: 40 },
    { name: { ar: "السكر التراكمي HbA1c", en: "HbA1c" }, price: 180 },
    { name: { ar: "وظائف كبد", en: "Liver function" }, price: 220 },
    { name: { ar: "وظائف كلى", en: "Kidney function" }, price: 180 },
    { name: { ar: "دهون الدم", en: "Lipid profile" }, price: 250 },
    { name: { ar: "الغدة الدرقية TSH", en: "Thyroid TSH" }, price: 200 },
    { name: { ar: "فيتامين د", en: "Vitamin D" }, price: 450 },
    { name: { ar: "فيروس سي HCV", en: "HCV antibody" }, price: 150 },
    { name: { ar: "تحليل بول كامل", en: "Urine analysis" }, price: 50 }
  ],

  // صور المعمل — ضع الصور في مجلد images/gallery واكتب أسماءها هنا
  gallery: [
    { src: "images/gallery/reception.svg", caption: { ar: "الاستقبال", en: "Reception" } },
    { src: "images/gallery/sampling.svg", caption: { ar: "غرفة سحب العينات", en: "Sample collection room" } },
    { src: "images/gallery/analyzers.svg", caption: { ar: "أجهزة التحليل", en: "Analyzers" } },
    { src: "images/gallery/microscope.svg", caption: { ar: "الفحص الميكروسكوبي", en: "Microscopy" } },
    { src: "images/gallery/team.svg", caption: { ar: "فريق المعمل", en: "Our team" } },
    { src: "images/gallery/waiting.svg", caption: { ar: "صالة الانتظار", en: "Waiting area" } }
  ]
};
