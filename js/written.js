/* النتايج المكتوبة (مش أرقام): البول، البراز، السائل المنوي، فصيلة الدم، فيدال، المزارع،
   وأي تحليل نتيجته Positive / Negative. بتتحفظ في جدول text_results وبتظهر في التقرير.
   محتاج staff.js قبله (window.LabApp). */
(function () {
  "use strict";
  var L = window.LabApp; if (!L) return;
  var sb = L.sb, h = L.h;

  // o: اختيارات طبيعية، x: اختيارات غير طبيعية، r: الطبيعي (نص)، u: الوحدة
  var NIL = ["Nil"], PLUS = ["Trace", "+", "++", "+++"];
  var TITER = { o: ["< 1/80", "1/80"], x: ["1/160", "1/320", "1/640"], r: "< 1/160" };
  function row(l, o, x, u, r) { return { l: l, o: o || [], x: x || [], u: u || "", r: r || "" }; }
  function pm(l) { return row(l, ["Negative"], ["Positive"], "", "Negative"); }
  var T = {
    urine: [
      row("Color", ["Yellow", "Pale yellow", "Amber"], ["Dark yellow", "Red", "Brown"]),
      row("Appearance", ["Clear"], ["Slightly turbid", "Turbid"]),
      row("Specific gravity", [], [], "", "1.005 – 1.030"),
      row("pH", [], [], "", "5 – 8"),
      row("Protein", NIL, PLUS, "", "Nil"), row("Glucose", NIL, PLUS, "", "Nil"),
      row("Ketones", NIL, ["+", "++", "+++"], "", "Nil"), row("Bilirubin", NIL, ["+", "++"], "", "Nil"),
      row("Urobilinogen", ["Normal"], ["Increased"], "", "Normal"),
      row("Nitrite", ["Negative"], ["Positive"], "", "Negative"),
      row("Blood", NIL, PLUS, "", "Nil"),
      row("Pus cells", ["0-2", "1-3", "2-4"], ["6-8", "10-15", "20-25", "Many"], "/HPF", "0 – 5"),
      row("RBCs", ["Nil", "0-1", "0-2"], ["3-5", "5-10", "Many"], "/HPF", "0 – 2"),
      row("Epithelial cells", ["Few"], ["Moderate", "Many"]),
      row("Casts", NIL, ["Hyaline", "Granular", "RBC casts"], "", "Nil"),
      row("Crystals", NIL, ["Calcium oxalate", "Uric acid", "Amorphous urates", "Phosphates"], "", "Nil"),
      row("Bacteria", ["Nil", "Few"], ["Moderate", "Many"]),
      row("Yeast cells", NIL, ["Seen"], "", "Nil")
    ],
    stool: [
      row("Color", ["Brown", "Yellowish"], ["Black", "Red", "Clay"]),
      row("Consistency", ["Formed", "Semi-formed"], ["Soft", "Liquid", "Mucoid"]),
      row("Mucus", NIL, ["Present"], "", "Nil"), row("Blood", NIL, ["Present"], "", "Nil"),
      row("Pus cells", ["Nil", "0-1", "0-2"], ["3-5", "6-8", "Many"], "/HPF", "0 – 2"),
      row("RBCs", NIL, ["1-3", "3-5", "Many"], "/HPF", "Nil"),
      row("Ova", ["Not seen"], ["Ascaris", "Hookworm", "H. nana", "S. mansoni", "Enterobius"], "", "Not seen"),
      row("Cysts", ["Not seen"], ["E. histolytica", "Giardia lamblia"], "", "Not seen"),
      row("Trophozoites", ["Not seen"], ["E. histolytica", "Giardia lamblia"], "", "Not seen"),
      row("Undigested food", ["Nil", "Few"], ["Many"])
    ],
    semen: [
      row("Volume", [], [], "mL", "≥ 1.4"), row("Liquefaction", ["Complete in 30 min"], ["Delayed", "Incomplete"]),
      row("pH", [], [], "", "7.2 – 8"), row("Sperm concentration", [], [], "million/mL", "≥ 16"),
      row("Total motility", [], [], "%", "≥ 42"), row("Progressive motility", [], [], "%", "≥ 30"),
      row("Normal forms", [], [], "%", "≥ 4"), row("Pus cells", ["0-2", "2-4"], ["5-10", "Many"], "/HPF", "< 5")
    ],
    abo: [row("Blood group", ["A", "B", "AB", "O"]), row("Rh (D)", ["Positive", "Negative"])],
    widal: [
      row("S. typhi O", TITER.o, TITER.x, "", TITER.r), row("S. typhi H", TITER.o, TITER.x, "", TITER.r),
      row("S. paratyphi AH", TITER.o, TITER.x, "", TITER.r), row("S. paratyphi BH", TITER.o, TITER.x, "", TITER.r)
    ],
    brucella: [row("B. abortus", TITER.o, TITER.x, "", TITER.r), row("B. melitensis", TITER.o, TITER.x, "", TITER.r)],
    film: [row("RBCs", ["Normocytic normochromic"], ["Microcytic hypochromic", "Macrocytic", "Anisopoikilocytosis"]),
      row("WBCs", ["Normal count and morphology"], ["Leucocytosis", "Leucopenia", "Atypical lymphocytes", "Blast cells seen"]),
      row("Platelets", ["Adequate"], ["Decreased", "Increased", "Giant platelets"]), row("Comment")],
    rosewaaler: [row("Rose-Waaler", ["Negative"], ["Positive 1/16", "Positive 1/32", "Positive 1/64"], "", "Negative")],
    rhtitre: [row("Rh antibody titre", ["Negative"], ["1/2", "1/4", "1/8", "1/16", "1/32", "1/64"], "", "Negative")],
    prostfluid: [row("Pus cells", ["0-5", "5-10"], ["10-20", "Many"], "/HPF", "< 10"), row("RBCs", ["Nil"], ["Few", "Many"], "/HPF", "Nil"), row("Lecithin bodies", ["Abundant"], ["Decreased"]), row("Bacteria", ["Nil"], ["Seen"], "", "Nil")],
    bonemarrow: [row("Cellularity", ["Normocellular"], ["Hypocellular", "Hypercellular"]), row("M:E ratio", [], [], "", "2 – 4"), row("Erythropoiesis", ["Normoblastic"], ["Megaloblastic", "Micronormoblastic", "Depressed"]),
      row("Granulopoiesis", ["Normal maturation"], ["Left shift", "Depressed"]), row("Megakaryocytes", ["Adequate"], ["Increased", "Decreased"]), row("Blasts", [], [], "%", "< 5"), row("Iron stores", ["Present"], ["Absent", "Increased"]), row("Conclusion")],
    lbc: [row("Result", ["Negative for intraepithelial lesion"], ["ASC-US", "LSIL", "HSIL", "Unsatisfactory"])],
    malaria: [row("Blood film for malaria", ["Not seen"], ["P. falciparum seen", "P. vivax seen"], "", "Not seen")],
    uhcg: [row("Pregnancy test (urine hCG)", ["Negative", "Positive"])]
  };
  var GENE = [row("Result", ["Not detected", "Normal"], ["Detected", "Heterozygous", "Homozygous"])];
  var GENERIC = [row("Result", ["Negative", "Non-reactive", "Not detected", "Normal"], ["Positive", "Reactive", "Detected", "Abnormal"])];
  ["hbsag", "hcv", "hiv", "hbcab", "hbcigm", "hbeag", "havigm", "hevigm", "occult", "hpylori", "sickling", "dct", "ict", "rota", "giardia", "cdiff", "uschisto", "udrug", "tramadol", "ucannabis", "uopiates", "ucocaine", "uamphet", "ubarb", "umdma", "hpbiopsy", "antikeratin"]
    .forEach(function (k) { T[k] = [pm("Result")]; });

  function template(key) {
    if (T[key]) return T[key];
    var t = L.TEST_BY && L.TEST_BY[key];
    if (t && t.cat === "genetic") return GENE;
    return GENERIC;
  }
  function hasNumbers(key) {
    return L.analytes().some(function (a) { return a.active && (a.test_keys || []).indexOf(key) >= 0; });
  }
  // tests of the visit that need a written result
  function writtenTests(o) {
    return (o.order_tests || []).filter(function (t) { return t.test_key && !t.not_drawn && !hasNumbers(t.test_key); });
  }

  function num(s) { var v = parseFloat(String(s).replace(",", ".")); return isFinite(v) && /^\s*[<>≥≤]?\s*-?[\d.,]+\s*$/.test(String(s)) ? v : null; }
  // abnormal: one of the abnormal choices, or a number outside the reference
  function abnormal(r, v) {
    v = String(v || "").trim(); if (!v) return false;
    if (r.x.indexOf(v) >= 0) return true;
    if (r.o.indexOf(v) >= 0) return false;
    var n = num(v); if (n == null || !r.r) return false;
    var m = r.r.match(/^\s*(-?[\d.]+)\s*–\s*(-?[\d.]+)\s*$/);
    if (m) return n < Number(m[1]) || n > Number(m[2]);
    m = r.r.match(/^\s*([≥>]|<|≤)\s*(-?[\d.]+)/);
    if (m) { var b = Number(m[2]); return m[1] === "≥" ? n < b : m[1] === ">" ? n <= b : m[1] === "<" ? n >= b : n > b; }
    return false;
  }

  var dlg = null;
  function ensureDlg() {
    if (dlg) return dlg;
    dlg = h("dialog", { class: "dlg dlg--wide wr", id: "writtenDlg" });
    document.body.appendChild(dlg);
    return dlg;
  }

  function open(o, done) {
    var C = window.LabCulture;
    if (C && (o.order_tests || []).some(function (t) { return C.isCulture(t.test_key); })) {
      C.load().then(function () { show(o, done); }, function (e) { L.toast(L.errText(e), true); });
    } else show(o, done);
  }
  function show(o, done) {
    var tests = writtenTests(o), C = window.LabCulture;
    sb.from("text_results").select("test_key,rows,note").eq("order_id", o.id).then(function (res) {
      if (res.error) { L.toast(L.errText(res.error), true); return; }
      var saved = {}; (res.data || []).forEach(function (x) { saved[x.test_key] = x; });
      // also show tests that already have a written result
      (o.order_tests || []).forEach(function (t) { if (saved[t.test_key] && tests.indexOf(t) < 0) tests.push(t); });
      if (!tests.length) { L.toast("كل تحاليل الزيارة دي ليها قيم رقمية: اكتبها من «إدخال القيم»."); return; }
      var d = ensureDlg(); d.innerHTML = "";
      var form = h("form", { novalidate: "" });
      form.appendChild(h("h2", null, "النتايج المكتوبة — " + o.patients.full_name + " (" + o.code + ")"));
      form.appendChild(h("p", { class: "hint" }, "دوس على الاختيار أو اكتب النتيجة. الاختيارات الحمرا بتتعلّم «غير طبيعي» في التقرير. اللي تسيبه فاضي مش بيظهر."));
      var blocks = [];
      tests.forEach(function (t) {
        var prev = saved[t.test_key], tpl = template(t.test_key);
        if (C && C.isCulture(t.test_key)) {
          var cn = h("textarea", { rows: 2, dir: "auto", placeholder: "ملاحظة على المزرعة (اختياري)" }); cn.value = prev && prev.note || "";
          var cb = C.block(o, t, prev, cn);
          form.appendChild(h("fieldset", { class: "wr__test" }, h("legend", null, t.name), cb.el, h("div", { class: "wr__foot" }, cn)));
          blocks.push({ t: t, culture: cb, note: cn, had: !!prev });
          return;
        }
        var rowsData = tpl.map(function (r) { return { r: r, v: "", a: false }; });
        if (prev) {
          (prev.rows || []).forEach(function (pr) {
            var m = rowsData.filter(function (x) { return x.r.l === pr.l; })[0];
            if (m) { m.v = pr.v || ""; m.a = !!pr.a; }
            else rowsData.push({ r: row(pr.l, [], [], pr.u, pr.r), v: pr.v || "", a: !!pr.a });
          });
        }
        var box = h("fieldset", { class: "wr__test" }, h("legend", null, t.name));
        var tb = h("div", { class: "wr__rows" });
        function addRow(x) {
          var inp = h("input", { value: x.v, dir: "ltr", autocomplete: "off", "aria-label": x.r.l });
          var abn = h("input", { type: "checkbox", "aria-label": "غير طبيعي" }); abn.checked = x.a;
          var touched = x.a !== abnormal(x.r, x.v);
          function sync() { x.v = inp.value.trim(); if (!touched) { x.a = abnormal(x.r, x.v); abn.checked = x.a; } line.classList.toggle("is-abn", x.a && !!x.v); }
          inp.addEventListener("input", sync);
          abn.addEventListener("change", function () { touched = true; x.a = abn.checked; sync(); });
          var chips = h("div", { class: "wr__chips" });
          x.r.o.concat(x.r.x).forEach(function (c) {
            chips.appendChild(h("button", { type: "button", class: "wr__chip" + (x.r.x.indexOf(c) >= 0 ? " is-x" : ""), onclick: function () { inp.value = c; touched = false; sync(); } }, c));
          });
          var line = h("div", { class: "wr__row" },
            h("label", { class: "wr__l", dir: "ltr" }, x.r.l, x.r.u ? h("small", null, " " + x.r.u) : null),
            h("div", { class: "wr__in" }, inp, chips),
            h("span", { class: "wr__ref", dir: "ltr" }, x.r.r || ""),
            h("label", { class: "wr__abn" }, abn, " غير طبيعي"));
          tb.appendChild(line); sync();
        }
        rowsData.forEach(addRow);
        var note = h("textarea", { rows: 2, placeholder: "ملاحظة على التحليل ده (اختياري)" }); note.value = prev && prev.note || "";
        var addBtn = h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () {
          L.formDialog("بند جديد في " + t.name, [
            { name: "l", label: "اسم البند (بالإنجليزي)", required: true },
            { name: "u", label: "الوحدة (اختياري)" },
            { name: "r", label: "الطبيعي (اختياري)" }
          ], function (f) {
            if (!String(f.l || "").trim()) return "اكتب اسم البند.";
            var x = { r: row(f.l.trim(), [], [], (f.u || "").trim(), (f.r || "").trim()), v: "", a: false }; rowsData.push(x); addRow(x);
            return Promise.resolve();
          }, "إضافة");
        } }, "+ بند تاني");
        box.appendChild(tb); box.appendChild(h("div", { class: "wr__foot" }, note, addBtn));
        form.appendChild(box);
        blocks.push({ t: t, rows: rowsData, note: note, had: !!prev });
      });
      var err = h("p", { class: "alert", hidden: "", role: "alert" });
      var save = h("button", { type: "submit", class: "btn btn--primary" }, "حفظ");
      form.appendChild(err);
      form.appendChild(h("div", { class: "dlg__actions" }, save, h("button", { type: "button", class: "btn btn--ghost", onclick: function () { d.close(); } }, "إلغاء")));
      form.addEventListener("click", function () { err.hidden = true; });
      form.addEventListener("submit", function (e) {
        e.preventDefault(); err.hidden = true;
        var miss = blocks.map(function (b) { return b.culture ? b.culture.error() : ""; }).filter(Boolean)[0];
        if (miss) { err.textContent = miss; err.hidden = false; return; }
        L.busy(save, true);
        var ups = [], dels = [];
        blocks.forEach(function (b) {
          var rows = b.culture ? b.culture.rows() : b.rows.filter(function (x) { return x.v; }).map(function (x) {
            return { l: x.r.l, v: x.v, u: x.r.u || "", r: x.r.r || "", a: !!x.a };
          });
          var note = b.note.value.trim() || null;
          if (rows.length || note) ups.push({ order_id: o.id, test_key: b.t.test_key, rows: rows, note: note });
          else if (b.had) dels.push(b.t.test_key);
        });
        var jobs = [];
        if (ups.length) jobs.push(sb.from("text_results").upsert(ups, { onConflict: "order_id,test_key" }));
        if (dels.length) jobs.push(sb.from("text_results").delete().eq("order_id", o.id).in("test_key", dels));
        Promise.all(jobs).then(function (rs) {
          L.busy(save, false);
          var bad = rs.filter(function (r) { return r.error; })[0];
          if (bad) { err.textContent = L.errText(bad.error); err.hidden = false; return; }
          d.close(); L.toast("اتحفظت النتايج المكتوبة.");
          if (done) done();
        }, function (x) { L.busy(save, false); err.textContent = String(x && x.message || x); err.hidden = false; });
      });
      d.appendChild(form);
      d.showModal();
    });
  }

  window.LabWritten = { open: open, writtenTests: writtenTests, template: template, abnormal: abnormal };
})();
