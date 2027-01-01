/* تحويل الوحدات: صفحة «تحويل الوحدات» + زرار الوحدة جنب القيمة في شاشة إدخال القيم.
   المعامل: قيمتنا × f = القيمة بالوحدة التانية (+ c للسكر التراكمي). متراجعة واحدة واحدة على الكتلة الجزيئية.
   لو المدير غيّر وحدة تحليل، التحويل بيقف له بدل ما يطلّع رقم غلط. */
(function () {
  "use strict";
  // وحدتنا | الأكواد | الوحدات التانية: اسم=معامل
  var DATA = [
    ["mg/dL", "fbs rbs pp ogtt0 ogtt1 ogtt2 gct og100_0 og100_1 og100_2 og100_3 og5_3 og5_4 og5_5 eag", "mmol/L=0.0555"],
    ["mg/dL", "chol ldl hdl nonhdl vldl remnant sdldl", "mmol/L=0.02586"], ["mg/dL", "tg", "mmol/L=0.01129"], ["mg/dL", "totlip", "g/L=0.01"],
    ["mg/dL", "creat", "µmol/L=88.4"], ["mg/dL", "ucreat", "mmol/L=0.0884;g/L=0.01"], ["mg/dL", "urea ureapre ureapost", "mmol/L=0.1665;BUN mg/dL=0.467"],
    ["mg/dL", "uric", "µmol/L=59.48;mmol/L=0.05948"], ["mg/dL", "tbil dbil nbili", "µmol/L=17.1"],
    ["mg/dL", "ca cacorr", "mmol/L=0.2495;mEq/L=0.499"], ["mmol/L", "ica", "mg/dL=4.008"], ["mg/dL", "mg", "mmol/L=0.4114;mEq/L=0.8229"], ["mg/dL", "phos", "mmol/L=0.3229"],
    ["mmol/L", "na k cl hco3 lithium una uk agap", "mEq/L=1"],
    ["g/dL", "alb tp glob ascalb saag hgb mchc", "g/L=10"], ["g/dL", "hgb", "mmol/L=0.6206"], ["%", "hct", "L/L=0.01"],
    ["×10³/µL", "wbc plt", "×10⁹/L=1;/µL=1000"], ["×10⁶/µL", "rbc", "×10¹²/L=1"], ["/µL", "aec", "×10⁹/L=0.001"],
    ["µg/dL", "iron tibc uibc", "µmol/L=0.1791"], ["ng/mL", "ferritin", "µg/L=1;pmol/L=2.247"], ["mg/dL", "transferrin", "g/L=0.01"],
    ["µg/dL", "zinc", "µmol/L=0.153"], ["µg/dL", "copper", "µmol/L=0.1574"], ["mg/dL", "cerulo", "g/L=0.01;mg/L=10"],
    ["µg/L", "selenium", "µmol/L=0.01266"], ["µg/dL", "lead", "µmol/L=0.04826;µg/L=10"], ["µg/L", "mercury", "nmol/L=4.985"], ["µg/L", "aluminium", "µmol/L=0.03706"],
    ["µg/L", "arsenic", "nmol/L=13.35"], ["µg/L", "cadmium", "nmol/L=8.896"], ["µg/L", "chromium", "nmol/L=19.23"], ["µg/L", "cobalt", "nmol/L=16.97"], ["µg/L", "nickel", "nmol/L=17.04"],
    ["%", "hba1c", "mmol/mol (IFCC)=10.93:-23.5"],
    ["µIU/mL", "tsh ntsh", "mIU/L=1"], ["µg/dL", "t4", "nmol/L=12.87"], ["ng/mL", "t3", "nmol/L=1.536;ng/dL=100"], ["ng/dL", "ft4", "pmol/L=12.87;pg/mL=10"], ["pg/mL", "ft3", "pmol/L=1.536;ng/dL=0.1"], ["ng/dL", "rt3", "nmol/L=0.01536"],
    ["µg/dL", "cortisol cortpm dstcort salcort", "nmol/L=27.59"], ["µg/24h", "cort24", "nmol/24h=2.759"],
    ["ng/dL", "testo", "nmol/L=0.0347;ng/mL=0.01"], ["pg/mL", "ftesto", "pmol/L=3.47;ng/dL=0.1"], ["pg/mL", "e2", "pmol/L=3.671"], ["ng/mL", "prog", "nmol/L=3.18"],
    ["ng/mL", "prl", "µIU/mL (mIU/L)=21.2;µg/L=1"], ["mIU/mL", "fsh lh bhcg hbsab epo", "IU/L=1"], ["ng/mL", "amh", "pmol/L=7.14"],
    ["µg/dL", "dheas", "µmol/L=0.02714"], ["ng/mL", "andro", "nmol/L=3.49;ng/dL=100"], ["ng/mL", "ohp17", "nmol/L=3.026;ng/dL=100"], ["ng/dL", "aldo", "pmol/L=27.74"],
    ["pg/mL", "acth", "pmol/L=0.2202"], ["ng/mL", "igf1", "nmol/L=0.1307"], ["pg/mL", "dht", "nmol/L=0.003443;ng/dL=0.1"], ["ng/mL", "estriol", "nmol/L=3.467"],
    ["pg/mL", "pth", "pmol/L=0.106"], ["pg/mL", "calcitonin", "pmol/L=0.2926"], ["ng/mL", "cpep", "nmol/L=0.331;pmol/L=331"],
    ["µIU/mL", "insulin insulinpp ins0 ins1 ins2", "pmol/L=6"], ["pg/mL", "metan", "nmol/L=0.00507"], ["pg/mL", "normetan", "nmol/L=0.00546"],
    ["ng/mL", "vitd", "nmol/L=2.496"], ["pg/mL", "vitd125", "pmol/L=2.4"], ["pg/mL", "b12", "pmol/L=0.738"], ["ng/mL", "folate rbcfol", "nmol/L=2.266"],
    ["µg/dL", "vita", "µmol/L=0.0349"], ["mg/L", "vite", "µmol/L=2.322"], ["mg/dL", "vitc", "µmol/L=56.78"], ["µmol/L", "homocys", "mg/L=0.1352"],
    ["µmol/L", "ammonia", "µg/dL=1.703"], ["mmol/L", "lactate", "mg/dL=9.01"], ["mmol/L", "bhb", "mg/dL=10.41"],
    ["mg/dL", "fib", "g/L=0.01"], ["µg/mL FEU", "ddimer", "ng/mL FEU=1000;ng/mL DDU=500"],
    ["mg/L", "crp hscrp saa", "mg/dL=0.1"], ["mg/dL", "igg iga igm igg4 c3 c4 hapto apoa1 apob a1at alpha2m prealb", "g/L=0.01"], ["mg/dL", "igd", "mg/L=10"], ["IU/mL", "ige", "ng/mL=2.4"],
    ["ng/mL", "trop", "ng/L=1000"], ["ng/L", "hstnt", "ng/mL=0.001"], ["pg/mL", "bnp", "pmol/L=0.1182"], ["pg/mL", "bnp32", "pmol/L=0.2887"],
    ["ng/mL", "psa fpsa cea thyroglob myo pct gh", "µg/L=1"], ["ng/mL", "afp", "IU/mL=0.83"],
    ["ng/mL", "digoxin", "nmol/L=1.281"], ["µg/mL", "phenytoin", "µmol/L=3.964"], ["µg/mL", "carbamazepine", "µmol/L=4.233"], ["µg/mL", "valproate", "µmol/L=6.934"],
    ["µg/mL", "pheno", "µmol/L=4.306"], ["µg/mL", "theo", "µmol/L=5.55"], ["µg/mL", "paracetamol", "µmol/L=6.62"], ["µg/mL", "leve", "µmol/L=5.875"], ["µg/mL", "lamo", "µmol/L=3.905"],
    ["mg/dL", "salicylate", "mmol/L=0.0724"], ["mg/dL", "ethanol", "mmol/L=0.2171"],
    ["mg/g", "acr upcr", "mg/mmol=0.1131"], ["mg/24h", "u24ca", "mmol/24h=0.02495"], ["mg/24h", "u24prot", "g/24h=0.001"], ["mL/min", "ccr", "mL/s=0.01667"]
  ];
  var MAP = {};
  DATA.forEach(function (d) {
    d[1].split(" ").forEach(function (id) {
      var m = MAP[id] = MAP[id] || { unit: d[0], alts: [] };
      d[2].split(";").forEach(function (s) { var i = s.lastIndexOf("="), v = s.slice(i + 1).split(":"); m.alts.push({ u: s.slice(0, i), f: Number(v[0]), c: Number(v[1] || 0) }); });
    });
  });
  var NOTE = {
    insulin: "فيه معامل بتحوّل بـ 6.945 بدل 6. لو الرقم جاي من بره، راجع معدلهم الطبيعي.",
    ddimer: "اتأكد من المعمل التاني إن الوحدة FEU ولا DDU: الفرق الضعف.",
    urea: "BUN غير Urea: الـUrea حوالي ٢٫١٤ ضعف الـBUN.",
    hba1c: "التحويل بين NGSP (%) وIFCC."
  };
  ["insulinpp", "ins0", "ins1", "ins2"].forEach(function (k) { NOTE[k] = NOTE.insulin; }); NOTE.ureapre = NOTE.ureapost = NOTE.urea;
  function tidy(n, dec) { // وحدة المعمل: بعدد أرقامها العشرية، والتانية ٣ أرقام معنوية. القيم الصغيرة ما تبقاش صفر
    if (!isFinite(n)) return "";
    var mag = n === 0 ? 0 : Math.floor(Math.log10(Math.abs(n)));
    return String(Number(n.toFixed(Math.min(8, Math.max(dec || 0, (dec == null ? 2 : 1) - mag)))));
  }
  var U = window.LabUnits = {
    MAP: MAP,
    altsOf: function (a) { var m = a && MAP[a.id]; return m && m.unit === (a.unit || "") ? m.alts : []; },
    toOther: function (v, alt) { return v * alt.f + alt.c; },
    toOurs: function (v, alt) { return (v - alt.c) / alt.f; },
    tidy: tidy
  };

  var L = window.LabApp; if (!L || !L.more) return;
  var h = L.h, M = L.more;
  var parse = L.parseNum; // نفس قراية الأرقام في شاشة القيم (عربي وإنجليزي)

  // خانتين مربوطين ببعض: اكتب في أي واحدة والتانية تتحسب
  U.box = function (a, opts) {
    opts = opts || {};
    var alts = U.altsOf(a), alt = alts[0];
    var mine = h("input", { inputmode: "decimal", autocomplete: "off", dir: "ltr", "aria-label": "القيمة بـ " + a.unit });
    var other = h("input", { inputmode: "decimal", autocomplete: "off", dir: "ltr", "aria-label": "القيمة بالوحدة التانية" });
    var pick = h("select", { dir: "ltr", "aria-label": "الوحدة التانية" }, alts.map(function (x, i) { return h("option", { value: i }, x.u); }));
    var ref = h("p", { class: "muted uc__ref" }), from = other;
    var use = opts.onUse ? h("button", { type: "button", class: "btn btn--primary", disabled: true, onclick: function () { opts.onUse(mine.value); } }, "استخدم القيمة بـ " + a.unit) : null;
    function calc() {
      var v = parse(from.value), to = from === mine ? other : mine;
      if (v == null) to.value = "";
      else if (from === mine) other.value = tidy(U.toOther(v, alt));
      else { var n = U.toOurs(v, alt); mine.value = n < 0 ? "" : tidy(n, a.decimals); }
      from.classList.toggle("is-bad", from.value.trim() !== "" && v == null);
      if (use) use.disabled = parse(mine.value) == null;
    }
    function range() {
      var r = opts.range || L.rangeFor(a, null), c = function (x) { return x == null ? null : tidy(Math.max(0, U.toOther(Number(x), alt))); };
      var lo = c(r.lo), hi = c(r.hi);
      ref.textContent = lo == null && hi == null ? "" : "المعدل الطبيعي بالوحدة دي: ";
      if (ref.textContent) ref.appendChild(h("bdi", { dir: "ltr" }, (lo != null && hi != null ? lo + " – " + hi : hi != null ? "≤ " + hi : "≥ " + lo) + " " + alt.u));
    }
    mine.addEventListener("input", function () { from = mine; calc(); });
    other.addEventListener("input", function () { from = other; calc(); });
    pick.addEventListener("change", function () { alt = alts[Number(pick.value)]; calc(); range(); });
    if (use) [mine, other].forEach(function (i) { i.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); if (!use.disabled) use.click(); } }); });
    range();
    return h("div", { class: "uc" },
      h("div", { class: "uc__row" }, h("label", null, h("span", null, "الوحدة التانية"), h("span", { class: "uc__in" }, other, pick)), h("b", { class: "uc__eq", "aria-hidden": "true" }, "="),
        h("label", null, h("span", null, "وحدة المعمل"), h("span", { class: "uc__in" }, mine, h("i", { dir: "ltr" }, a.unit)))),
      ref, NOTE[a.id] ? h("p", { class: "hint" }, NOTE[a.id]) : null, use);
  };
  U.open = function (a, range, onUse) {
    var d = h("dialog", { class: "dlg" });
    d.appendChild(h("h2", null, "تحويل وحدة ", h("bdi", { dir: "ltr" }, a.code)));
    d.appendChild(h("p", { class: "muted" }, "اكتب الرقم زي ما هو في نتيجة المعمل التاني."));
    d.appendChild(U.box(a, { range: range, onUse: function (v) { d.close(); onUse(v); } }));
    d.appendChild(h("div", { class: "dlg__actions" }, h("button", { type: "button", class: "btn btn--ghost", onclick: function () { d.close(); } }, "إلغاء")));
    d.addEventListener("close", function () { d.remove(); });
    document.body.appendChild(d); d.showModal(); d.querySelector("input").focus();
  };

  L.VIEW_TITLES.units = "تحويل الوحدات";
  L.VIEWS.units = function () {
    var box = L.$("#unitsBody"); box.innerHTML = "";
    M.pageHead(box, "تحويل الوحدات", "لو المريض جاي بنتيجة من معمل تاني أو من بره مصر بوحدة مختلفة.", []);
    var list = L.analytes().filter(function (a) { return a.active && U.altsOf(a).length; });
    var q = h("input", { type: "search", placeholder: "ابحث: سكر، Creat، TSH…", "aria-label": "ابحث عن تحليل" }), out = h("div", { class: "uc__list" });
    box.appendChild(h("div", { class: "filters" }, q)); box.appendChild(out);
    function draw() {
      out.innerHTML = "";
      var w = L.norm(q.value), rows = list.filter(function (a) { return !w || w.split(" ").every(function (x) { return a._n.indexOf(x) > -1; }); });
      if (w) { var rank = function (a) { var c = L.norm(a.code); return c === w ? 0 : c.indexOf(w) === 0 ? 1 : 2; }; rows.sort(function (x, y) { return rank(x) - rank(y); }); }
      if (!rows.length) { out.appendChild(M.emptyP("التحليل ده مالوش تحويل عندنا.")); return; }
      rows.forEach(function (a, i) {
        var det = h("details", { class: "panel uc__item" }, h("summary", null, h("b", { dir: "ltr" }, a.code), " ", a.name_ar, h("small", { dir: "ltr" }, [a.unit].concat(U.altsOf(a).map(function (x) { return x.u; })).join(" ⇄ "))));
        det.addEventListener("toggle", function () { if (det.open && !det.querySelector(".uc")) det.appendChild(U.box(a)); });
        if (w && i === 0) det.open = true;
        out.appendChild(det);
      });
    }
    q.addEventListener("input", draw); draw();
  };
})();
