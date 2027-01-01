/* التعليقات الجاهزة على التقرير. القايمة الأساسية هنا، وتعديلات المدير في جدول comment_templates (ملف 036).
   - LabComments.picker(): جوه «ملاحظات على التقرير» (staff/report.html)
   - صفحة «تعليقات التقرير» في السيستم (محتاجة LabApp). */
(function () {
  "use strict";
  // المفتاح، التحاليل اللي بيتقترح معاها (فاضي = عام)، العنوان، عربي، إنجليزي
  var BASE = [
    ["hemolyzed", "", "عينة متكسّرة (Hemolysis)", "العينة بها تكسير في كرات الدم، وقد يؤثر ذلك على بعض النتائج مثل البوتاسيوم وLDH وAST. يُنصح بإعادة السحب.", "The sample is haemolysed, which may affect some results such as potassium, LDH and AST. A repeat sample is recommended."],
    ["lipemic", "", "عينة دهنية (Lipemia)", "العينة بها نسبة دهون عالية، وقد يؤثر ذلك على دقة بعض النتائج. يُنصح بالإعادة بعد صيام ١٢ ساعة.", "The sample is lipaemic, which may affect some results. Repeat after a 12-hour fast is recommended."],
    ["small", "", "كمية العينة قليلة", "كمية العينة لم تكفِ لإتمام كل التحاليل المطلوبة. برجاء إعادة السحب لاستكمال الباقي.", "The sample volume was not enough for all requested tests. Please provide a new sample to complete them."],
    ["nofast", "", "المريض غير صائم", "تم سحب العينة والمريض غير صائم، ويجب مراعاة ذلك عند قراءة نتائج السكر والدهون.", "The sample was taken without fasting. This should be considered when reading glucose and lipid results."],
    ["confirmed", "", "اتراجعت النتيجة مرتين", "تمت إعادة التحليل على نفس العينة وتأكيد النتيجة.", "The test was repeated on the same sample and the result was confirmed."],
    ["repeat", "", "يُنصح بالإعادة", "يُنصح بإعادة التحليل على عينة جديدة للتأكيد.", "Repeating the test on a new sample is recommended for confirmation."],
    ["clinical", "", "تُقرأ مع الحالة", "تُقرأ النتيجة مع الأعراض والكشف عند الطبيب المعالج.", "The result should be interpreted together with the symptoms and examination by the treating doctor."],
    ["pltclump", "cbc pltonly", "تجمّع صفائح", "لوحظ تجمّع في الصفائح الدموية، وقد يكون العدد الحقيقي أعلى من المكتوب. يُنصح بالإعادة على أنبوبة سترات.", "Platelet clumping was seen, so the true count may be higher than reported. Repeat on a citrate tube is recommended."],
    ["microcytic", "cbc", "كرات دم صغيرة وباهتة", "كرات الدم الحمراء صغيرة الحجم وباهتة. يُنصح بعمل مخزون الحديد (Ferritin)، وفصل الهيموجلوبين عند الحاجة.", "Red cells are microcytic and hypochromic. Ferritin is suggested, with haemoglobin electrophoresis if needed."],
    ["warfarin", "pt", "PT مع أدوية السيولة", "لمن يتناول الوارفارين (ماريفان): المستوى المستهدف من INR في أغلب الحالات من ٢ إلى ٣، ومن ٢٫٥ إلى ٣٫٥ في بعض صمامات القلب المعدنية. الطبيب المعالج يحدد المستوى المناسب والجرعة.", "For patients on warfarin, the target INR is usually 2.0–3.0, and 2.5–3.5 for some mechanical heart valves. The treating doctor sets the target and the dose."],
    ["ddimer", "ddimer", "D-dimer", "ارتفاع D-dimer لا يؤكد وجود جلطة وحده، فقد يرتفع مع الالتهابات والحمل والعمليات والسن.", "A raised D-dimer does not confirm a clot on its own. It can also rise with infection, pregnancy, surgery and age."],
    ["fbs", "fbs", "السكر الصائم", "السكر الصائم من ١٠٠ إلى ١٢٥: مرحلة ما قبل السكر. ١٢٦ أو أكثر يحتاج تأكيد بإعادة التحليل أو السكر التراكمي.", "Fasting glucose 100–125 mg/dL: prediabetes range. 126 mg/dL or more needs confirmation by a repeat test or HbA1c."],
    ["hba1c", "hba1c", "السكر التراكمي", "أقل من ٥٫٧٪: طبيعي. من ٥٫٧ إلى ٦٫٤٪: ما قبل السكر. ٦٫٥٪ أو أكثر: في نطاق السكر. النتيجة قد تتأثر بالأنيميا ونقل الدم.", "Below 5.7%: normal. 5.7–6.4%: prediabetes. 6.5% or more: diabetes range. Anaemia and blood transfusion can affect the result."],
    ["tg400", "lipid tg ldl", "TG عالية وLDL", "الدهون الثلاثية أعلى من ٤٠٠، لذلك لا يُعتمد على حساب LDL بالمعادلة. يُنصح بقياس LDL المباشر أو الإعادة بعد صيام ١٢ ساعة.", "Triglycerides are above 400 mg/dL, so calculated LDL is not reliable. Direct LDL or a repeat after a 12-hour fast is suggested."],
    ["creat", "creat kft egfr", "وظائف الكلى", "لتقييم وظائف الكلى يُنصح بالمتابعة بإعادة التحليل، لأن نتيجة واحدة لا تكفي لتشخيص مرض مزمن.", "Follow-up testing is suggested, as a single result is not enough to diagnose chronic kidney disease."],
    ["tsh", "tsh thyprof", "TSH", "عند تغيّر TSH بدرجة بسيطة يُنصح بالإعادة مع Free T4 بعد ٦ إلى ٨ أسابيع. مكملات البيوتين قد تؤثر على النتيجة.", "If TSH is mildly abnormal, repeat with Free T4 after 6–8 weeks is suggested. Biotin supplements can affect the result."],
    ["vitd", "vitd", "فيتامين د", "أقل من ٢٠: نقص. من ٢٠ إلى ٢٩: غير كافٍ. ٣٠ أو أكثر: كافٍ (ng/mL).", "Below 20 ng/mL: deficiency. 20–29: insufficiency. 30 or more: sufficient."],
    ["ferritin", "ferritin", "الفيريتين مع الالتهاب", "الفيريتين قد يرتفع مع الالتهابات وأمراض الكبد حتى مع وجود نقص في الحديد.", "Ferritin can rise with inflammation and liver disease, even when iron is low."],
    ["bhcg", "bhcg", "هرمون الحمل", "عند الشك في حمل مبكر يُنصح بإعادة التحليل الرقمي بعد ٤٨ ساعة لمتابعة الزيادة.", "If early pregnancy is suspected, repeat the quantitative test after 48 hours to follow the rise."],
    ["psa", "psa fpsa", "PSA", "قد يرتفع PSA مع تضخم أو التهاب البروستاتا أو بعد الفحص، ولا يكفي وحده للتشخيص.", "PSA can rise with an enlarged or inflamed prostate or after examination. It is not diagnostic on its own."],
    ["tumor", "cea afp ca125 ca153 ca199", "دلالات الأورام", "دلالات الأورام تُستخدم للمتابعة مع الطبيب، ولا تكفي وحدها لتشخيص أو نفي ورم.", "Tumour markers are used for follow-up with the doctor. They do not confirm or exclude a tumour on their own."],
    ["hcvab", "hcv", "HCV Ab إيجابي", "وجود الأجسام المضادة يعني تعرضاً سابقاً أو حالياً للفيروس. يُنصح بعمل HCV PCR للتأكد من وجود الفيروس نفسه.", "A positive antibody means past or present exposure. HCV PCR is recommended to check for the virus itself."],
    ["hcvpcr", "hcvpcr", "HCV PCR غير مكتشف", "لم يُكتشف الفيروس، أو أن كميته أقل من حد كشف الجهاز.", "The virus was not detected, or is below the detection limit of the assay."],
    ["hbsag", "hbsag", "HBsAg إيجابي", "نتيجة إيجابية لفيروس بي. يُنصح بالمتابعة مع طبيب كبد، وعمل HBeAg وHBV PCR ووظائف الكبد.", "Positive for hepatitis B. Follow-up with a liver specialist, HBeAg, HBV PCR and liver function tests are recommended."],
    ["schisto", "schisto", "أجسام البلهارسيا", "الأجسام المضادة للبلهارسيا قد تستمر بعد العلاج، لذلك تُقرأ النتيجة مع تحليل البول أو البراز للبويضات.", "Schistosoma antibodies can persist after treatment, so read the result with urine or stool examination for eggs."],
    ["widal", "widal", "فيدال", "نتيجة فيدال واحدة لا تكفي لتشخيص التيفود. يُنصح بمزرعة دم، أو إعادة التحليل بعد ٧ إلى ١٠ أيام لمتابعة الارتفاع.", "A single Widal result does not confirm typhoid. Blood culture, or a repeat after 7–10 days to look for a rise, is recommended."],
    ["asot", "asot", "ASOT", "ارتفاع ASOT يدل على إصابة سابقة بالبكتيريا السبحية، ولا يعني وحده وجود حمى روماتيزمية.", "A raised ASOT shows a past streptococcal infection. It does not mean rheumatic fever on its own."],
    ["hpylori", "hpyab", "أجسام جرثومة المعدة", "الأجسام المضادة قد تظل موجودة بعد العلاج. للمتابعة يُنصح بتحليل الأنتيجن في البراز أو اختبار النفس.", "Antibodies can persist after treatment. For follow-up, stool antigen or a breath test is recommended."],
    ["azoo", "semen", "عدم وجود حيوانات منوية", "لم تُرَ حيوانات منوية في العينة حتى بعد الطرد المركزي. يُنصح بإعادة التحليل على عينة أخرى على الأقل للتأكيد.", "No sperm were seen in the sample, even after centrifugation. At least one more sample is recommended for confirmation."],
    ["semen", "semen", "إعادة السائل المنوي", "نتائج السائل المنوي تختلف من عينة لأخرى. يُنصح بالإعادة بعد امتناع من ٢ إلى ٧ أيام.", "Semen results vary between samples. Repeat after 2–7 days of abstinence is suggested."],
    ["contam", "ucult", "مزرعة بول ملوّثة", "النمو مختلط ويرجّح تلوث العينة. يُنصح بإعادة المزرعة على عينة من منتصف البول بعد التنظيف الجيد.", "Mixed growth suggests contamination. Repeat on a clean-catch midstream urine sample is recommended."],
    ["stool3", "stool", "عينات براز متكررة", "نتيجة سلبية واحدة لا تنفي وجود الطفيليات. يُنصح بفحص ٣ عينات في أيام مختلفة عند استمرار الأعراض.", "One negative result does not exclude parasites. Three samples on different days are suggested if symptoms continue."]
  ].map(function (x) { return { key: x[0], tests: x[1] ? x[1].split(" ") : [], title: x[2], ar: x[3], en: x[4], active: true }; });

  var list = BASE.slice(), hasTable = false;
  function load(sb) {
    return sb.from("comment_templates").select("*").then(function (r) {
      hasTable = !r.error;
      var by = {}; (r.data || []).forEach(function (x) { by[x.key] = x; });
      list = BASE.map(function (b) { var x = by[b.key]; delete by[b.key]; return x || b; }).concat(Object.keys(by).map(function (k) { return by[k]; }));
      return list;
    }, function () { return list; });
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  // أزرار فوق خانة الملاحظات: المقترح لتحاليل الزيارة الأول
  function picker(sb, keys, area) {
    var box = el("div", "cm"), lang = "ar";
    var head = el("div", "cm__head"), chips = el("div", "cm__chips"), more = el("button", "", "كل التعليقات"), all = false;
    head.appendChild(el("b", "", "تعليقات جاهزة"));
    [["ar", "عربي"], ["en", "English"]].forEach(function (x) {
      var b = el("button", "", x[1]); b.type = "button"; b.setAttribute("aria-pressed", String(x[0] === lang));
      b.onclick = function () { lang = x[0]; head.querySelectorAll("[aria-pressed]").forEach(function (y) { y.setAttribute("aria-pressed", String(y === b)); }); };
      head.appendChild(b);
    });
    more.type = "button"; more.onclick = function () { all = !all; more.textContent = all ? "المقترح بس" : "كل التعليقات"; draw(); };
    head.appendChild(more); box.appendChild(head); box.appendChild(chips);
    var full = el("p", "cm__full", "الملاحظات وصلت للحد الأقصى (١٠٠٠ حرف)."); full.hidden = true; box.appendChild(full);
    function draw() {
      chips.innerHTML = "";
      var on = list.filter(function (c) { return c.active; }), mine = on.filter(function (c) { return c.tests.some(function (t) { return keys.indexOf(t) > -1; }); });
      var gen = on.filter(function (c) { return !c.tests.length; });
      mine.concat(gen, all ? on.filter(function (c) { return mine.indexOf(c) < 0 && gen.indexOf(c) < 0; }) : []).forEach(function (c) {
        var b = el("button", mine.indexOf(c) > -1 ? "is-mine" : "", c.title); b.type = "button"; b.title = c[lang] || c.ar || c.en;
        b.onclick = function () {
          var t = c[lang] || c.ar || c.en, cur = area.value.trim();
          if (cur.indexOf(t) > -1) return;
          var next = cur ? cur + "\n" + t : t;
          full.hidden = next.length <= 1000; if (!full.hidden) return;
          area.value = next; area.focus();
        };
        chips.appendChild(b);
      });
    }
    draw(); load(sb).then(draw);
    return box;
  }
  window.LabComments = { BASE: BASE, load: load, picker: picker };

  /* ---- صفحة الإدارة ---- */
  var L = window.LabApp; if (!L || !L.more) return;
  var h = L.h, M = L.more, sb = L.sb;
  function codes(c) { return c.tests.map(function (t) { return L.TEST_BY[t] ? L.TEST_BY[t].code : t; }).join(", "); }
  function save(c) {
    return sb.from("comment_templates").upsert({ key: c.key, title: c.title, tests: c.tests, ar: c.ar, en: c.en, active: c.active, updated_at: new Date().toISOString() })
      .then(function (r) { if (r.error) throw r.error; });
  }
  function edit(c) {
    var isNew = !c; c = c || { key: "c" + Date.now(), title: "", tests: [], ar: "", en: "", active: true };
    L.formDialog(isNew ? "تعليق جديد" : "تعديل تعليق", [
      { name: "title", label: "العنوان (للمعمل بس)", value: c.title, required: true, attrs: { maxlength: 60 } },
      { name: "ar", label: "التعليق بالعربي", type: "textarea", value: c.ar },
      { name: "en", label: "التعليق بالإنجليزي (اختياري)", type: "textarea", value: c.en },
      { name: "tests", label: "يتقترح مع (أكواد التحاليل وبينهم فاصلة)", value: codes(c), attrs: { dir: "ltr", placeholder: "CBC, PT" } },
      { name: "note", type: "note", label: "لو سبت التحاليل فاضية، التعليق بيظهر مع كل التقارير." }
    ], function (d) {
      if (d.title.length < 2) return "اكتب العنوان.";
      if (!d.ar && !d.en) return "اكتب نص التعليق.";
      if (d.ar.length > 900 || d.en.length > 900) return "التعليق طويل. خليه أقل من ٩٠٠ حرف.";
      var bad = [], ids = [];
      d.tests.split(/[,،]/).map(function (s) { return s.trim(); }).filter(Boolean).forEach(function (s) {
        var w = s.toLowerCase(), t = L.TESTS.filter(function (x) { return x.id === w || x.code.toLowerCase() === w; })[0];
        if (!t) bad.push(s); else if (ids.indexOf(t.id) < 0) ids.push(t.id);
      });
      if (bad.length) return "مش لاقي تحليل بالكود ده: " + bad.join("، ");
      return save({ key: c.key, title: d.title, tests: ids, ar: d.ar, en: d.en, active: c.active }).then(function () { L.toast("اتحفظ التعليق."); L.VIEWS.comments(); });
    });
  }
  L.VIEW_TITLES.comments = "تعليقات التقرير";
  L.VIEWS.comments = function () {
    if (!L.isAdmin()) return;
    var box = L.$("#commentsBody"); box.innerHTML = "";
    load(sb).then(function () {
      box.innerHTML = "";
      M.pageHead(box, "تعليقات التقرير", "بتختار منها وانت بتكتب «ملاحظات على التقرير».", [hasTable ? M.btn("تعليق جديد", "plus", function () { edit(null); }, "btn--primary") : null].filter(Boolean));
      if (!hasTable) box.appendChild(h("p", { class: "hint" }, "التعليقات شغالة. عشان تقدر تعدّل فيها شغّل ملف 036 في Supabase."));
      box.appendChild(M.tableOf(["العنوان", "النص", "يتقترح مع", ""], list.map(function (c) {
        return h("tr", { class: c.active ? null : "is-off" }, h("td", null, h("b", null, c.title)),
          h("td", null, h("div", null, c.ar), c.en ? h("small", { class: "muted", dir: "ltr", style: "display:block;text-align:left" }, c.en) : null),
          h("td", { dir: c.tests.length ? "ltr" : null }, codes(c) || "كل التقارير"),
          h("td", null, hasTable ? h("div", { class: "row-btns" }, M.btn("تعديل", null, function () { edit(c); }, "btn--sm btn--ghost"),
            M.btn(c.active ? "إيقاف" : "تشغيل", null, function () { save(Object.assign({}, c, { active: !c.active })).then(L.VIEWS.comments, function (e) { L.toast(L.errText(e), true); }); }, "btn--sm btn--ghost")) : null));
      })));
    });
  };
})();
