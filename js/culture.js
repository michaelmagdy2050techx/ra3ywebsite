/* المزارع والمضادات الحيوية:
   - LabCulture.block(): شاشة نتيجة المزرعة جوه «النتايج المكتوبة» (ميكروب، عدد، جدول S / I / R باقتراح المضادات).
   - صفحة «المضادات الحيوية»: الدليل + نسب الحساسية في المعمل.
   النتيجة بتتحفظ في text_results.rows، وكل صف ليه نوع k: spec / growth / org / cc / ab.
   محتاج staff.js و staff-more.js قبله. */
(function () {
  "use strict";
  var L = window.LabApp; if (!L || !L.more) return;
  var sb = L.sb, h = L.h, M = L.more;

  var GROUPS = [
    ["ent", "البكتيريا المعوية (E. coli، Klebsiella…)"], ["pse", "Pseudomonas"], ["aci", "Acinetobacter"], ["sal", "Salmonella / Shigella"],
    ["hae", "Haemophilus / Moraxella"], ["gon", "Gonococcus"], ["sta", "Staphylococcus"], ["str", "Streptococcus"], ["enc", "Enterococcus"], ["fun", "Candida (فطريات)"]
  ];
  var TIER = { 1: "أساسي", 2: "بديل", 3: "احتياطي" };
  var FQ = "Fluoroquinolone", TET = "Tetracycline", AG = "Aminoglycoside", PEN = "Penicillin", BLI = "Penicillin + inhibitor", CARB = "Carbapenem", MAC = "Macrolide / Lincosamide", AZ = "Antifungal";
  var C1 = "Cephalosporin 1st gen.", C2 = "Cephalosporin 2nd gen.", C3 = "Cephalosporin 3rd gen.", C4 = "Cephalosporin 4th gen.";
  var MIC = "القرص مش دقيق معاه، محتاج MIC.";

  // المفتاح، الكود، الاسم، العيلة، الدرجة، مجموعات الميكروبات، المكان (u بول بس، x مش للبول، c مش للسائل النخاعي)، أسماء تجارية، ملاحظة
  var BASE = [
    ["ampicillin", "AMP", "Ampicillin", PEN, 1, "ent sal hae str enc", "", "", "نتيجته بتنطبق على Amoxicillin."],
    ["amoxicillin", "AMX", "Amoxicillin", PEN, 1, "", "", "Hiconcil, Ibiamox, Biomox, Ospamox, Amoxil, Emox", "عادةً بيتاخد من نتيجة Ampicillin."],
    ["penicillin", "P", "Penicillin G", PEN, 1, "sta str enc", "", "", ""],
    ["amc", "AMC", "Amoxicillin + Clavulanic acid", BLI, 1, "ent hae", "c", "Augmentin, Curam, Magnabiotic, E-Moxclav, Hibiotic", ""],
    ["sam", "SAM", "Ampicillin + Sulbactam", BLI, 2, "ent aci hae", "", "Unasyn, Unictam, Sulbin, Ampictam", ""],
    ["tzp", "TZP", "Piperacillin + Tazobactam", BLI, 2, "ent pse aci", "", "Tazocin", ""],
    ["cefoxitin", "FOX", "Cefoxitin", C2, 1, "sta", "c", "", "مع الـStaph بيكشف MRSA، مش للعلاج."],
    ["cefazolin", "CZ", "Cefazolin", C1, 1, "ent", "c", "", ""],
    ["cephalexin", "CL", "Cephalexin", C1, 1, "", "c", "Keflex, Ospexin, Ceporex", "عادةً بيتاخد من نتيجة Cefazolin."],
    ["cefadroxil", "CFR", "Cefadroxil", C1, 1, "", "c", "Duricef, Curisafe, Ibidroxil, Biodroxil, Longicef", "عادةً بيتاخد من نتيجة Cefazolin."],
    ["cephradine", "CE", "Cephradine", C1, 1, "", "c", "Velosef, Farcocef, Ultracef", "عادةً بيتاخد من نتيجة Cefazolin."],
    ["cefaclor", "CEC", "Cefaclor", C2, 2, "", "c", "Ceclor, Serviclor, Bacticlor", ""],
    ["cefuroxime", "CXM", "Cefuroxime", C2, 2, "ent hae", "c", "Zinnat, Zinacef", ""],
    ["cefixime", "CFM", "Cefixime", C3, 2, "ent sal hae gon", "c", "Suprax", ""],
    ["cefotaxime", "CTX", "Cefotaxime", C3, 2, "ent sal hae str", "", "Claforan, Cefotax", ""],
    ["ceftriaxone", "CRO", "Ceftriaxone", C3, 2, "ent sal hae str gon", "", "Rocephin, Cefotrix", ""],
    ["ceftazidime", "CAZ", "Ceftazidime", C3, 2, "ent pse aci", "", "Fortum, Cetazime", ""],
    ["cefoperazone", "CFP", "Cefoperazone", C3, 2, "", "", "Cefobid, Cefozone", ""],
    ["scf", "SCF", "Cefoperazone + Sulbactam", C3, 2, "", "", "Sulperazon", ""],
    ["cefepime", "FEP", "Cefepime", C4, 2, "ent pse aci", "", "Maxipime", ""],
    ["aztreonam", "ATM", "Aztreonam", "Monobactam", 2, "ent pse", "", "Azactam", ""],
    ["ertapenem", "ETP", "Ertapenem", CARB, 3, "ent", "c", "Invanz", ""],
    ["imipenem", "IPM", "Imipenem", CARB, 3, "ent pse aci", "", "Tienam", ""],
    ["meropenem", "MEM", "Meropenem", CARB, 3, "ent pse aci", "", "Meronem", ""],
    ["gentamicin", "GEN", "Gentamicin", AG, 1, "ent aci sta", "", "Garamycin, Epigent, Refobacin", ""],
    ["tobramycin", "TOB", "Tobramycin", AG, 2, "ent pse aci", "", "", ""],
    ["amikacin", "AK", "Amikacin", AG, 2, "ent pse aci", "", "Amikin, Likacin", "مع الـPseudomonas: للبول بس حسب CLSI الحديث."],
    ["ciprofloxacin", "CIP", "Ciprofloxacin", FQ, 2, "ent pse aci sal hae sta enc gon", "c", "Ciprofar, Ciprobay, Serviflox, Bactiflox", ""],
    ["levofloxacin", "LEV", "Levofloxacin", FQ, 2, "ent pse aci hae sta str enc", "c", "Tavanic, Levoxin, Unibiotic", ""],
    ["norfloxacin", "NOR", "Norfloxacin", FQ, 2, "ent pse sta enc", "u", "Noroxin, Noracin, Neofloxin", ""],
    ["ofloxacin", "OFX", "Ofloxacin", FQ, 2, "", "c", "Tarivid, Tarivan, Kiroll", ""],
    ["nitrofurantoin", "F", "Nitrofurantoin", "Urinary antiseptic", 1, "ent sta enc", "u", "Uvamin Retard, Macrofuran", "لعدوى المثانة بس."],
    ["fosfomycin", "FOS", "Fosfomycin", "Urinary antiseptic", 1, "ent enc", "u", "Monuril", "حدود القرص معتمدة للـE. coli والـE. faecalis بس."],
    ["sxt", "SXT", "Trimethoprim + Sulfamethoxazole", "Sulfonamide", 1, "ent aci sal hae sta", "", "Septrin, Sutrim, Septazol, Chemotrim", ""],
    ["tetracycline", "TE", "Tetracycline", TET, 2, "ent sta str enc gon", "c", "", "لو حساس له يبقى حساس للـDoxycycline."],
    ["doxycycline", "DO", "Doxycycline", TET, 2, "ent aci sta", "c", "Vibramycin", ""],
    ["tigecycline", "TGC", "Tigecycline", TET, 3, "", "xc", "Tygacil", MIC],
    ["erythromycin", "E", "Erythromycin", MAC, 1, "sta str", "xc", "", ""],
    ["azithromycin", "AZM", "Azithromycin", MAC, 1, "sal hae gon", "xc", "Zithromax, Zithrokan, Xithrone", ""],
    ["clarithromycin", "CLR", "Clarithromycin", MAC, 1, "", "xc", "Klacid, Claribiotic, Klarimix", "عادةً بيتاخد من نتيجة Erythromycin."],
    ["spiramycin", "SP", "Spiramycin", MAC, 2, "", "xc", "Rovamycin, Rovac, Spirex", ""],
    ["clindamycin", "DA", "Clindamycin", MAC, 1, "sta str", "xc", "Dalacin C, Clindam", ""],
    ["lincomycin", "L", "Lincomycin", MAC, 2, "", "xc", "Lincocin", ""],
    ["chloramphenicol", "C", "Chloramphenicol", "Phenicol", 2, "sal hae", "x", "", ""],
    ["rifampicin", "RA", "Rifampicin", "Rifamycin", 3, "sta", "x", "", "مايتاخدش لوحده للعلاج."],
    ["vancomycin", "VA", "Vancomycin", "Glycopeptide", 3, "sta str enc", "", "Vancocin", "مع الـStaph: " + MIC],
    ["teicoplanin", "TEC", "Teicoplanin", "Glycopeptide", 3, "sta enc", "", "Targocid", "مع الـStaph: " + MIC],
    ["linezolid", "LZD", "Linezolid", "Oxazolidinone", 3, "sta str enc", "", "Zyvox", ""],
    ["colistin", "CS", "Colistin", "Polymyxin", 3, "ent pse aci", "", "", MIC],
    ["fluconazole", "FCA", "Fluconazole", AZ, 1, "fun", "", "Diflucan", ""],
    ["itraconazole", "ITC", "Itraconazole", AZ, 2, "", "x", "Sporanox", ""],
    ["voriconazole", "VRC", "Voriconazole", AZ, 2, "fun", "x", "Vfend", ""],
    ["caspofungin", "CAS", "Caspofungin", AZ, 2, "fun", "xc", "Cancidas", ""],
    ["amphotericin", "AMB", "Amphotericin B", AZ, 3, "fun", "", "Fungizone", MIC],
    ["nystatin", "NY", "Nystatin", AZ, 1, "", "xc", "Mycostatin", "للفم والجلد بس."]
  ];
  var DEFAULTS = BASE.map(function (b) {
    return { key: b[0], code: b[1], name: b[2], class: b[3], tier: b[4], groups: b[5] ? b[5].split(" ") : [],
      site: b[6].indexOf("u") > -1 ? "urine" : b[6].indexOf("x") > -1 ? "not_urine" : "", not_csf: b[6].indexOf("c") > -1,
      brands: b[7], note: b[8], zones: {}, active: true };
  });

  // الميكروب، مجموعته، المضادات اللي هو مقاوم لها بطبيعته
  var C12 = "cefazolin cephalexin cefadroxil cephradine cefaclor cefoxitin", AMPC = "ampicillin amoxicillin amc sam " + C12;
  var CEPHS = C12 + " cefuroxime cefixime cefotaxime ceftriaxone ceftazidime cefoperazone cefepime";
  var ORGS = [
    ["Escherichia coli", "ent", ""], ["Klebsiella pneumoniae", "ent", "ampicillin amoxicillin"], ["Klebsiella oxytoca", "ent", "ampicillin amoxicillin"],
    ["Proteus mirabilis", "ent", "nitrofurantoin tetracycline doxycycline tigecycline colistin"],
    ["Proteus vulgaris", "ent", "ampicillin amoxicillin cefazolin cephalexin cefadroxil cephradine cefaclor cefuroxime nitrofurantoin tetracycline doxycycline tigecycline colistin"],
    ["Enterobacter spp.", "ent", AMPC], ["Citrobacter freundii", "ent", AMPC],
    ["Serratia marcescens", "ent", AMPC + " cefuroxime nitrofurantoin colistin"],
    ["Morganella morganii", "ent", "ampicillin amoxicillin amc cefazolin cephalexin cefadroxil cephradine cefaclor cefuroxime nitrofurantoin colistin tigecycline"],
    ["Pseudomonas aeruginosa", "pse", AMPC + " cefuroxime cefixime cefotaxime ceftriaxone ertapenem nitrofurantoin sxt tetracycline doxycycline tigecycline chloramphenicol"],
    ["Acinetobacter baumannii", "aci", "ampicillin amoxicillin amc " + C12 + " aztreonam ertapenem chloramphenicol fosfomycin"],
    ["Salmonella spp.", "sal", ""], ["Shigella spp.", "sal", ""],
    ["Haemophilus influenzae", "hae", ""], ["Moraxella catarrhalis", "hae", ""], ["Neisseria gonorrhoeae", "gon", ""],
    ["Staphylococcus aureus", "sta", "aztreonam colistin"], ["Staphylococcus epidermidis (CoNS)", "sta", "aztreonam colistin"],
    ["Staphylococcus saprophyticus", "sta", "aztreonam colistin fosfomycin"],
    ["Streptococcus pyogenes (Group A)", "str", "aztreonam colistin gentamicin amikacin tobramycin"], ["Streptococcus agalactiae (Group B)", "str", "aztreonam colistin gentamicin amikacin tobramycin"],
    ["Streptococcus pneumoniae", "str", "aztreonam colistin gentamicin amikacin tobramycin"], ["Streptococcus viridans", "str", "aztreonam colistin"],
    ["Enterococcus faecalis", "enc", CEPHS + " clindamycin lincomycin sxt aztreonam colistin gentamicin amikacin tobramycin"],
    ["Enterococcus faecium", "enc", CEPHS + " clindamycin lincomycin sxt aztreonam colistin gentamicin amikacin tobramycin"],
    ["Candida albicans", "fun", ""], ["Candida glabrata", "fun", ""], ["Candida krusei", "fun", "fluconazole"]
  ];
  var ORG = {}; ORGS.forEach(function (o) { ORG[o[0]] = { name: o[0], g: o[1], ir: o[2] ? o[2].split(" ") : [] }; });
  var E = "Escherichia coli", K = "Klebsiella pneumoniae", PR = "Proteus mirabilis", PS = "Pseudomonas aeruginosa", SA = "Staphylococcus aureus", CN = "Staphylococcus epidermidis (CoNS)",
    AC = "Acinetobacter baumannii", GA = "Streptococcus pyogenes (Group A)", GB = "Streptococcus agalactiae (Group B)", PN = "Streptococcus pneumoniae", EF = "Enterococcus faecalis", CA = "Candida albicans", HI = "Haemophilus influenzae";
  // نوع العينة والميكروبات الأشهر فيها
  var SPEC = {
    urine: ["Urine", "بول", [E, K, PR, EF, "Staphylococcus saprophyticus", PS]], stool: ["Stool", "براز", ["Salmonella spp.", "Shigella spp."]],
    blood: ["Blood", "دم", [SA, CN, E, K, "Salmonella spp.", PN, EF, AC]], resp: ["Sputum", "بلغم", [K, PN, HI, PS, SA, "Moraxella catarrhalis", AC]],
    throat: ["Throat swab", "مسحة زور", [GA, SA]], nasal: ["Nasal swab", "مسحة أنف", [SA]], wound: ["Pus / wound", "صديد أو جرح", [SA, PS, E, K, PR, GA]],
    ear: ["Ear swab", "ودن", [PS, SA, PR, PN]], eye: ["Eye swab", "عين", [SA, CN, PN, HI, PS]],
    genital: ["Genital swab", "مسحة تناسلية", [CA, GB, E, EF, SA, "Neisseria gonorrhoeae"]], semen: ["Semen", "سائل منوي", [E, EF, K, CN]],
    milk: ["Breast milk", "لبن الثدي", [SA, CN]], fluid: ["Body fluid", "سائل من الجسم", [E, K, SA, EF, PS]], csf: ["CSF", "سائل نخاعي", [PN, HI, E, GB]],
    tip: ["Catheter tip", "طرف قسطرة", [CN, SA, K, PS, CA]], skin: ["Skin / nail", "جلد أو ضفر", [CA]], other: ["Other", "عينة تانية", [E, K, PS, SA]]
  };
  var TEST_SPEC = { ucult: "urine", ufungi: "urine", scult: "stool", cholera: "stool", bcult: "blood", bcfungal: "blood", swab: "wound", anaerobe: "wound", sputumcult: "resp", sputfungi: "resp",
    throat: "throat", earswab: "ear", eyeswab: "eye", nasal: "nasal", hvs: "genital", gbs: "genital", urethral: "genital", semencult: "semen", fluidcult: "fluid", tipcult: "tip", milkcult: "milk", fungal: "skin", prostcult: "semen", gumcult: "wound" };
  var FUNGAL = { ufungi: 1, bcfungal: 1, sputfungi: 1, fungal: 1 };
  function isCulture(key) { return !!TEST_SPEC[key]; }

  /* ---- الدليل: الأساسي + تعديلات المدير من الجدول ---- */
  var list = DEFAULTS, hasTable = false;
  function load() {
    return sb.from("antibiotics").select("*").then(function (r) {
      hasTable = !r.error;
      if (r.error) { if (!/PGRST205|42P01/.test(r.error.code || "")) throw r.error; list = DEFAULTS; return list; }
      var by = {}; (r.data || []).forEach(function (x) { by[x.key] = x; });
      list = DEFAULTS.map(function (d) { var x = by[d.key]; delete by[d.key]; return x || d; });
      Object.keys(by).forEach(function (k) { list.push(by[k]); });
      return list;
    });
  }
  function find(key) { return list.filter(function (a) { return a.key === key; })[0]; }
  function siteOk(a, spec) {
    if (spec === "urine") return a.site !== "not_urine";
    return a.site !== "urine" && !(spec === "csf" && a.not_csf);
  }
  // المضادات المقترحة لميكروب في عينة، الأساسي الأول
  function suggest(org, group, spec) {
    var ir = org && ORG[org] ? ORG[org].ir : [];
    return list.filter(function (a) { return a.active && a.groups.indexOf(group) > -1 && siteOk(a, spec) && ir.indexOf(a.key) < 0 &&
      !(group === "enc" && spec !== "urine" && (a.class === FQ || a.class === TET)); }) // مع الـEnterococcus دول للبول بس
      .sort(function (a, b) { return a.tier - b.tier; });
  }
  function caution(a, p) {
    var age = p && p.birth_year ? new Date().getFullYear() - p.birth_year : null, out = [];
    if (a.class === FQ) { if (age != null && age < 18) out.push("أقل من ١٨ سنة"); if (p && p.sex === "f" && age >= 15 && age < 50) out.push("حمل"); }
    if (a.class === TET) { if (age != null && age < 8) out.push("أقل من ٨ سنين"); if (p && p.sex === "f" && age >= 15 && age < 50) out.push("حمل"); }
    if (a.class === AG && p && p.sex === "f" && age >= 15 && age < 50) out.push("حمل");
    return out;
  }
  // حدود القرص بالمم اللي المدير كتبها: [حساس من، مقاوم لحد]
  function byZone(a, group, mm) {
    var z = a && a.zones && a.zones[group], n = Number(mm);
    if (!z || mm === "" || !isFinite(n)) return "";
    return n >= z[0] ? "S" : n <= z[1] ? "R" : "I";
  }
  var FULL = { S: "Sensitive", I: "Intermediate", R: "Resistant" }, SHORT = { Sensitive: "S", Intermediate: "I", Resistant: "R" };
  var BETA = [PEN, BLI, C1, C2, C3, C4, CARB, "Monobactam"];

  /* ---- شاشة نتيجة المزرعة ---- */
  var GROWTH = [["none", "مفيش نمو", "No growth after 48 h"], ["flora", "بكتيريا طبيعية بس", "Normal flora only"], ["mixed", "نمو مختلط، نعيد العينة", "Mixed growth, please repeat the sample"], ["yes", "فيه ميكروب", "Growth"]];
  function block(o, t, prev, note) {
    var st = { spec: TEST_SPEC[t.test_key] || "other", growth: "", iso: [], extra: [] };
    (prev && prev.rows || []).forEach(function (r) {
      var i = r.iso || 0;
      function at() { return st.iso[i] = st.iso[i] || { org: "", g: "ent", cc: "", ab: {}, showRes: false }; }
      if (r.k === "spec") Object.keys(SPEC).forEach(function (s) { if (SPEC[s][0] === r.v) st.spec = s; });
      else if (r.k === "growth") GROWTH.forEach(function (g) { if (g[2] === r.v) st.growth = g[0]; });
      else if (r.k === "org") { at().org = r.v; at().g = r.g || "ent"; st.growth = "yes"; }
      else if (r.k === "cc") at().cc = r.v;
      else if (r.k === "ab") at().ab[r.ab] = { v: SHORT[r.v] || "", z: r.z || "", name: r.l, code: r.c };
      else st.extra.push(r); // نتيجة قديمة مكتوبة نص
    });
    st.iso = st.iso.filter(Boolean);
    var brands = (prev && prev.rows || []).some(function (r) { return r.b; });
    var root = h("div", { class: "cu" }), isoBox = h("div");

    function chip(label, on, fn, cls) { return h("button", { type: "button", class: "cu__chip" + (on ? " is-on" : "") + (cls || ""), "aria-pressed": on ? "true" : "false", onclick: fn }, label); }
    function newIso() { return { org: "", g: FUNGAL[t.test_key] ? "fun" : "ent", cc: "", ab: {}, showRes: false }; }

    function paint() {
      root.innerHTML = "";
      var spec = h("select", { "aria-label": "نوع العينة" }, Object.keys(SPEC).map(function (s) { return h("option", { value: s }, SPEC[s][1]); }));
      spec.value = st.spec; spec.addEventListener("change", function () { st.spec = spec.value; paint(); });
      root.appendChild(h("div", { class: "cu__top" }, h("label", null, h("span", null, "العينة"), spec),
        h("div", null, h("span", { class: "cu__l" }, "النتيجة"), h("div", { class: "cu__chips" }, GROWTH.map(function (g) {
          return chip(g[1], st.growth === g[0], function () { st.growth = st.growth === g[0] ? "" : g[0]; if (st.growth === "yes" && !st.iso.length) st.iso.push(newIso()); paint(); });
        })))));
      if (st.growth === "yes") {
        isoBox = h("div"); root.appendChild(isoBox);
        st.iso.forEach(function (x, i) { isoBox.appendChild(isoEl(x, i)); });
        var bx = h("input", { type: "checkbox" }); bx.checked = brands; bx.addEventListener("change", function () { brands = bx.checked; });
        root.appendChild(h("div", { class: "cu__more" }, st.iso.length < 3 ? h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { st.iso.push(newIso()); paint(); } }, "+ ميكروب تاني في نفس المزرعة") : null,
          h("label", { class: "cu__br" }, bx, " اكتب الأسماء التجارية في التقرير")));
      }
      if (st.extra.length) root.appendChild(h("div", { class: "cu__old" }, h("b", null, "مكتوب قبل كده: "), st.extra.map(function (r, i) {
        return h("span", null, r.l + ": " + r.v + " ", h("button", { type: "button", class: "x", "aria-label": "شيل " + r.l, onclick: function () { st.extra.splice(i, 1); paint(); } }, "×"));
      })));
    }

    function isoEl(x, i) {
      var box = h("section", { class: "cu__iso" });
      function redraw() { var n = isoEl(x, i); box.replaceWith(n); return n; }
      function pick(name) { x.org = name; if (ORG[name]) x.g = ORG[name].g; redraw(); }
      var common = FUNGAL[t.test_key] ? [CA, "Candida glabrata", "Candida krusei"] : SPEC[st.spec][2];
      var all = h("select", { "aria-label": "كل الميكروبات" }, h("option", { value: "" }, "ميكروب تاني…"),
        ORGS.map(function (g) { return h("option", { value: g[0] }, g[0]); }), h("option", { value: "*" }, "اكتب اسم مش في القايمة"));
      if (x.org && common.indexOf(x.org) < 0) all.value = ORG[x.org] ? x.org : "*";
      all.addEventListener("change", function () {
        if (all.value === "*") { x.org = ""; x.custom = true; redraw(); } else if (all.value) { x.custom = false; pick(all.value); }
      });
      var custom = x.custom || (x.org && !ORG[x.org]);
      box.appendChild(h("header", null, h("b", null, st.iso.length > 1 ? "الميكروب " + (i + 1) : "الميكروب"),
        st.iso.length > 1 ? h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { st.iso.splice(i, 1); paint(); } }, "شيل الميكروب") : null));
      box.appendChild(h("div", { class: "cu__chips", dir: "ltr" }, common.map(function (n) { return chip(n, x.org === n, function () { x.custom = false; pick(n); }); }), all));
      if (custom) {
        var nm = h("input", { value: x.org, dir: "ltr", placeholder: "Organism name", "aria-label": "اسم الميكروب", class: "cu__name" });
        nm.addEventListener("input", function () { x.org = nm.value.trim(); });
        var gs = h("select", { "aria-label": "مجموعة الميكروب" }, GROUPS.map(function (g) { return h("option", { value: g[0] }, g[1]); })); gs.value = x.g;
        gs.addEventListener("change", function () { x.g = gs.value; redraw(); });
        box.appendChild(h("div", { class: "cu__cust" }, nm, gs));
      }
      var counts = st.spec === "urine" ? ["< 10,000", "10,000 – 100,000", "> 100,000"] : ["Scanty", "Moderate", "Heavy"];
      var cc = h("input", { value: x.cc, dir: "ltr", "aria-label": "عدد المستعمرات", placeholder: st.spec === "urine" ? "CFU/mL" : "Growth" });
      cc.addEventListener("input", function () { x.cc = cc.value.trim(); });
      box.appendChild(h("div", { class: "cu__cc" }, h("span", { class: "cu__l" }, st.spec === "urine" ? "عدد المستعمرات" : "كمية النمو"), cc,
        h("div", { class: "cu__chips", dir: "ltr" }, counts.map(function (c) { return chip(c, false, function () { x.cc = cc.value = c; }); }))));
      if (!x.org && !custom) { box.appendChild(h("p", { class: "hint" }, "اختار الميكروب وهيظهرلك المضادات المناسبة له في العينة دي.")); return box; }

      var sug = suggest(x.org, x.g, st.spec), ir = ORG[x.org] ? ORG[x.org].ir : [];
      var main = sug.filter(function (a) { return a.tier < 3; }), res = sug.filter(function (a) { return a.tier === 3; });
      var rows = main.concat(x.showRes ? res : []);
      Object.keys(x.ab).forEach(function (k) {
        if (rows.some(function (a) { return a.key === k; })) return;
        rows.push(find(k) || { key: k, code: x.ab[k].code || "", name: x.ab[k].name, class: "", tier: 2, groups: [], note: "", brands: "", zones: {} });
      });
      var alerts = h("div", { class: "cu__alerts", "aria-live": "polite" });
      var tb = h("div", { class: "cu__ab" });
      var setters = {};
      rows.forEach(function (a) {
        var cur = x.ab[a.key], btns = {};
        function set(v) {
          x.ab[a.key] = Object.assign({ z: "", name: a.name, code: a.code }, x.ab[a.key], { v: v });
          show(); check();
        }
        function show() { var v = x.ab[a.key] && x.ab[a.key].v || ""; ["S", "I", "R"].forEach(function (k) { btns[k].classList.toggle("is-on", v === k); btns[k].setAttribute("aria-pressed", v === k ? "true" : "false"); }); line.dataset.v = v; }
        var z = h("input", { type: "number", min: 0, max: 60, step: 1, inputmode: "numeric", placeholder: "مم", value: cur && cur.z || "", "aria-label": "قطر " + a.name + " بالمليمتر" });
        z.addEventListener("input", function () {
          var v = byZone(a, x.g, z.value), was = x.ab[a.key] || { v: "" };
          x.ab[a.key] = { v: v || was.v, z: z.value, name: a.name, code: a.code }; show(); check();
        });
        ["S", "I", "R"].forEach(function (k) {
          btns[k] = h("button", { type: "button", class: "cu__b cu__b--" + k, title: { S: "حساس", I: "متوسط", R: "مقاوم" }[k], "aria-label": a.name + " " + FULL[k], onclick: function () { set(x.ab[a.key] && x.ab[a.key].v === k ? "" : k); } }, k);
        });
        var warn = caution(a, o.patients), z0 = a.zones && a.zones[x.g];
        var line = h("div", { class: "cu__row" },
          h("div", { class: "cu__n", dir: "ltr" }, h("b", null, a.name), h("small", null, [a.code, a.class].filter(Boolean).join(" · ")),
            a.note || warn.length || ir.indexOf(a.key) > -1 ? h("small", { class: "cu__w", dir: "rtl" }, [ir.indexOf(a.key) > -1 ? "الميكروب ده مقاوم له بطبيعته" : "", warn.length ? "حذر: " + warn.join("، ") : "", a.note].filter(Boolean).join(" • ")) : null),
          h("span", { class: "kind cu__t cu__t--" + a.tier }, TIER[a.tier]),
          h("div", { class: "cu__z" }, z, z0 ? h("small", { dir: "ltr" }, "S≥" + z0[0] + " R≤" + z0[1]) : null),
          h("div", { class: "cu__sir", dir: "ltr" }, btns.S, btns.I, btns.R));
        setters[a.key] = set; tb.appendChild(line); show();
      });
      box.appendChild(h("p", { class: "cu__sug" }, rows.length ? "المضادات المقترحة للميكروب ده في العينة دي. علّم على اللي جرّبته بس." : "مفيش مضادات مقترحة هنا. ضيف من القايمة."));
      box.appendChild(alerts); box.appendChild(tb);
      if (ir.length) {
        var irn = ir.map(find).filter(Boolean).map(function (a) { return a.name; });
        if (irn.length) box.appendChild(h("details", { class: "cu__ir" }, h("summary", null, "ما اقترحناش " + irn.length + " مضاد لأن الميكروب مقاوم لهم بطبيعته"), h("p", { dir: "ltr" }, irn.join(", "))));
      }
      var add = h("select", { "aria-label": "ضيف مضاد" }, h("option", { value: "" }, "+ ضيف مضاد تاني"),
        list.filter(function (a) { return a.active && !rows.some(function (r) { return r.key === a.key; }); }).map(function (a) { return h("option", { value: a.key }, a.name + " (" + a.code + ")"); }));
      add.addEventListener("change", function () { var a = find(add.value); if (a) { x.ab[a.key] = { v: "", z: "", name: a.name, code: a.code }; redraw(); } });
      box.appendChild(h("div", { class: "cu__more" }, res.length && !x.showRes ? h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { x.showRes = true; redraw(); } }, "ظهّر الاحتياطي (" + res.length + ")") : null, add));

      function val(k) { return x.ab[k] && x.ab[k].v || ""; }
      function say(text, line, act) {
        alerts.appendChild(h("div", { class: "cu__alert" }, h("span", null, text), act || null,
          line && note.value.indexOf(line) < 0 ? h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { note.value = (note.value.trim() ? note.value.trim() + "\n" : "") + line; check(); } }, "اكتبها في التقرير") : null));
      }
      function check() {
        alerts.innerHTML = "";
        if (x.g === "sta" && val("cefoxitin") === "R") {
          var left = rows.filter(function (a) { return BETA.indexOf(a.class) > -1 && val(a.key) && val(a.key) !== "R"; });
          say("Cefoxitin مقاوم: السلالة دي " + (x.org === SA ? "MRSA" : "Methicillin-resistant") + "، وكل البنسلينات ومعظم السيفالوسبورينات تتكتب مقاوم.", (x.org === SA ? "MRSA" : "Methicillin-resistant Staphylococcus") + ": resistant to all penicillins, carbapenems and most cephalosporins.",
            left.length ? h("button", { type: "button", class: "btn btn--sm", onclick: function () { left.forEach(function (a) { setters[a.key]("R"); }); } }, "خليهم مقاوم") : null);
        }
        if ((x.g === "sta" || x.g === "str") && val("erythromycin") === "R" && val("clindamycin") === "S") say("Erythromycin مقاوم وClindamycin حساس: اعمل D-test قبل ما تكتب Clindamycin حساس.");
        if (x.g === "ent" && ["cefotaxime", "ceftriaxone", "ceftazidime"].some(function (k) { return val(k) === "R"; }) && !["imipenem", "meropenem", "ertapenem"].some(function (k) { return val(k) === "R"; }))
          say("مقاوم للسيفالوسبورين الجيل التالت: احتمال ESBL، أكّده باختبار الـESBL.", "Resistant to 3rd generation cephalosporins: possible ESBL producer.");
        if (["ent", "pse", "aci"].indexOf(x.g) > -1 && ["imipenem", "meropenem", "ertapenem"].some(function (k) { return val(k) === "R"; })) say("مقاوم للـCarbapenem: راجع النتيجة وبلّغ الدكتور المعالج.", "Carbapenem-resistant organism.");
        if (x.g === "enc" && val("vancomycin") === "R") say("Enterococcus مقاوم للـVancomycin (VRE): راجع النتيجة وبلّغ الدكتور المعالج.", "Vancomycin-resistant Enterococcus (VRE).");
        ir.forEach(function (k) { if (val(k) === "S" || val(k) === "I") say((find(k) || {}).name + ": الميكروب ده مقاوم له بطبيعته. راجع النتيجة أو اسم الميكروب."); });
        var tested = Object.keys(x.ab).filter(function (k) { return val(k); });
        if (!x.showRes && res.length && tested.length >= 3 && !tested.some(function (k) { return val(k) === "S"; })) say("مفيش ولا مضاد حساس لحد دلوقتي. جرّب الاحتياطي.", null, h("button", { type: "button", class: "btn btn--sm", onclick: function () { x.showRes = true; redraw(); } }, "ظهّر الاحتياطي"));
      }
      check();
      return box;
    }
    paint();

    return {
      el: root,
      // بترجع نص لو فيه حاجة ناقصة
      error: function () {
        if (st.growth === "yes" && (!st.iso.length || st.iso.some(function (x) { return !x.org; }))) return t.name + ": اختار اسم الميكروب.";
        return "";
      },
      rows: function () {
        var out = [];
        if (!st.growth) return st.extra.slice();
        out.push({ l: "Specimen", v: SPEC[st.spec][0], u: "", r: "", a: false, k: "spec" });
        out.push({ l: "Growth", v: GROWTH.filter(function (g) { return g[0] === st.growth; })[0][2], u: "", r: "", a: false, k: "growth" });
        if (st.growth === "yes") st.iso.forEach(function (x, i) {
          out.push({ l: "Organism", v: x.org, u: "", r: "", a: true, k: "org", iso: i, g: x.g });
          if (x.cc) out.push({ l: st.spec === "urine" ? "Colony count" : "Amount of growth", v: x.cc, u: st.spec === "urine" ? "CFU/mL" : "", r: "", a: false, k: "cc", iso: i });
          Object.keys(x.ab).forEach(function (k) {
            var c = x.ab[k], a = find(k); if (!c.v) return;
            var r = { l: a ? a.name : c.name, v: FULL[c.v], u: "", r: "", a: false, k: "ab", iso: i, ab: k, c: a ? a.code : c.code || "" };
            if (c.z) r.z = String(c.z);
            if (brands && a && a.brands) r.b = a.brands;
            out.push(r);
          });
        });
        return out.concat(st.extra);
      }
    };
  }

  /* ================= صفحة المضادات الحيوية ================= */
  var tab = "list", days = 365;
  L.VIEWS.antibiotics = function () {
    var box = L.$("#antibioticsBody"); box.innerHTML = "";
    M.pageHead(box, "المضادات الحيوية", "الدليل اللي المزارع بتقترح منه، ونسب الحساسية في المعمل.",
      [L.isAdmin() && tab === "list" ? M.btn("مضاد جديد", "plus", function () { edit(null); }, "btn--primary") : null].filter(Boolean));
    box.appendChild(h("div", { class: "tabs3 cu__tabs", role: "tablist" }, [["list", "الدليل", "الأسماء والاقتراحات"], ["stats", "نسب الحساسية", "من نتايج المزارع"]].map(function (t) {
      return h("button", { type: "button", role: "tab", "aria-selected": tab === t[0] ? "true" : "false", onclick: function () { tab = t[0]; L.VIEWS.antibiotics(); } }, t[1], h("small", null, t[2]));
    })));
    var wrap = h("div"); box.appendChild(wrap);
    load().then(function () { (tab === "list" ? drawList : drawStats)(wrap); }, function (e) { wrap.appendChild(h("p", { class: "alert" }, L.errText(e))); });
  };

  function drawList(wrap) {
    var q = h("input", { type: "search", placeholder: "ابحث: Augmentin، CIP، Cephalosporin…", "aria-label": "ابحث عن مضاد" });
    var g = h("select", { "aria-label": "الميكروب" }, h("option", { value: "" }, "كل الميكروبات"), GROUPS.map(function (x) { return h("option", { value: x[0] }, x[1]); }));
    wrap.appendChild(h("div", { class: "filters" }, q, g));
    if (!hasTable && L.isAdmin()) wrap.appendChild(h("p", { class: "hint" }, "الدليل شغال. عشان تقدر تعدّل فيه شغّل ملف 034 في Supabase."));
    var out = h("div"); wrap.appendChild(out);
    function draw() {
      out.innerHTML = "";
      var w = q.value.trim().toLowerCase();
      var rows = list.filter(function (a) { return (!g.value || a.groups.indexOf(g.value) > -1) && (!w || [a.name, a.code, a.class, a.brands].join(" ").toLowerCase().indexOf(w) > -1); });
      if (!rows.length) { out.appendChild(M.emptyP("مفيش مضادات بالبحث ده.")); return; }
      out.appendChild(M.tableOf(["الكود", "المضاد", "الدرجة", "بيتقترح مع", "الأسماء التجارية", ""], rows.map(function (a) {
        return h("tr", { class: a.active ? null : "is-off" }, h("td", { dir: "ltr" }, h("b", null, a.code)),
          h("td", null, h("b", { dir: "ltr" }, a.name), h("small", { class: "cu__cls" }, a.class), a.note ? h("small", { class: "cu__w" }, a.note) : null),
          h("td", null, h("span", { class: "kind cu__t cu__t--" + a.tier }, TIER[a.tier])),
          h("td", null, a.groups.map(function (k) { return (GROUPS.filter(function (x) { return x[0] === k; })[0] || [k, k])[1].replace(/ \(.*/, ""); }).join("، ") || "يدوي بس", a.site === "urine" ? h("small", { class: "cu__cls" }, "للبول بس") : a.site === "not_urine" ? h("small", { class: "cu__cls" }, "مش للبول") : null),
          h("td", { dir: "ltr" }, a.brands || "—"),
          h("td", null, L.isAdmin() && hasTable ? h("div", { class: "row-btns" }, M.btn("تعديل", null, function () { edit(a); }, "btn--sm btn--ghost"),
            M.btn(a.active ? "إيقاف" : "تشغيل", null, function () { save(Object.assign({}, a, { active: !a.active })).then(L.VIEWS.antibiotics, function (e) { L.toast(L.errText(e), true); }); }, "btn--sm btn--ghost")) : a.active ? null : "موقوف"));
      })));
    }
    q.addEventListener("input", draw); g.addEventListener("change", draw); draw();
  }

  function save(a) {
    var row = {}; ["key", "code", "name", "class", "tier", "groups", "site", "not_csf", "brands", "note", "zones", "active"].forEach(function (k) { row[k] = a[k]; });
    row.updated_at = new Date().toISOString();
    return sb.from("antibiotics").upsert(row).then(function (r) { if (r.error) throw r.error; });
  }

  function edit(a) {
    if (!hasTable) { L.toast("شغّل ملف 034 في Supabase الأول.", true); return; }
    var isNew = !a; a = a || { code: "", name: "", class: "", tier: 2, groups: [], site: "", not_csf: false, brands: "", note: "", zones: {}, active: true };
    var d = h("dialog", { class: "dlg dlg--wide" }), f = {};
    function inp(k, label, attrs) { f[k] = h("input", Object.assign({ value: a[k] }, attrs || {})); return h("label", null, h("span", null, label), f[k]); }
    function sel(k, label, opts) { f[k] = h("select", null, opts.map(function (o) { return h("option", { value: o[0] }, o[1]); })); f[k].value = String(a[k]); return h("label", null, h("span", null, label), f[k]); }
    var csf = h("input", { type: "checkbox" }); csf.checked = a.not_csf;
    var gr = GROUPS.map(function (g) {
      var on = h("input", { type: "checkbox" }), z = a.zones[g[0]] || ["", ""]; on.checked = a.groups.indexOf(g[0]) > -1;
      var s = h("input", { type: "number", min: 1, max: 60, value: z[0], "aria-label": "حساس من (مم) " + g[1] }), r = h("input", { type: "number", min: 1, max: 60, value: z[1], "aria-label": "مقاوم لحد (مم) " + g[1] });
      return { k: g[0], name: g[1], on: on, s: s, r: r, el: h("tr", null, h("td", null, h("label", { class: "check" }, on, h("span", null, g[1]))), h("td", null, s), h("td", null, r)) };
    });
    var err = h("p", { class: "alert", role: "alert", hidden: "" }), ok = h("button", { type: "submit", class: "btn btn--primary" }, "حفظ");
    var form = h("form", { novalidate: "" }, h("h2", null, isNew ? "مضاد جديد" : a.name),
      h("div", { class: "cu__form" }, inp("name", "الاسم العلمي (بالإنجليزي)", { dir: "ltr" }), inp("code", "الكود", { dir: "ltr", maxlength: 8 }), inp("class", "العيلة", { dir: "ltr" }),
        sel("tier", "الدرجة", [["1", "أساسي"], ["2", "بديل"], ["3", "احتياطي"]]), sel("site", "العينة", [["", "كل العينات"], ["urine", "بول بس"], ["not_urine", "كله ما عدا البول"]]),
        inp("brands", "الأسماء التجارية", { dir: "ltr" }), inp("note", "ملاحظة للأخصائي")),
      h("label", { class: "check" }, csf, h("span", null, "مايتقترحش في السائل النخاعي (CSF)")),
      h("p", { class: "hint" }, "علّم على الميكروبات اللي يتقترح معاها. لو كتبت حدود القرص بالمليمتر من نشرة الأقراص عندك، السيستم هيحدد S / I / R لوحده لما تكتب القطر."),
      h("div", { class: "table-wrap" }, h("table", { class: "table cu__zt" }, h("thead", null, h("tr", null, h("th", null, "يتقترح مع"), h("th", null, "حساس من (مم)"), h("th", null, "مقاوم لحد (مم)"))), h("tbody", null, gr.map(function (g) { return g.el; })))),
      err, h("div", { class: "dlg__actions" }, ok, h("button", { type: "button", class: "btn btn--ghost", onclick: function () { d.close(); } }, "إلغاء")));
    function bad(m) { err.textContent = m; err.hidden = false; }
    form.addEventListener("submit", function (e) {
      e.preventDefault(); err.hidden = true;
      var n = { key: a.key, active: a.active, not_csf: csf.checked, tier: Number(f.tier.value), site: f.site.value, groups: [], zones: {} };
      ["name", "code", "class", "brands", "note"].forEach(function (k) { n[k] = f[k].value.trim(); });
      if (n.name.length < 2) return bad("اكتب اسم المضاد.");
      if (isNew) {
        n.key = n.name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40);
        if (!n.key) return bad("اكتب الاسم بالإنجليزي.");
        if (find(n.key) || list.some(function (x) { return x.name.toLowerCase() === n.name.toLowerCase(); })) return bad("المضاد ده موجود بالفعل.");
      }
      for (var i = 0; i < gr.length; i++) {
        var g = gr[i]; if (g.on.checked) n.groups.push(g.k);
        if (!g.s.value && !g.r.value) continue;
        var s = Number(g.s.value), r = Number(g.r.value);
        if (!(s > 0 && r > 0 && s > r)) return bad(g.name + ": اكتب الحدين، و«حساس من» لازم يكون أكبر من «مقاوم لحد».");
        n.zones[g.k] = [s, r];
      }
      L.busy(ok, true);
      save(n).then(function () { d.close(); L.toast("اتحفظ المضاد."); L.VIEWS.antibiotics(); }, function (x) { L.busy(ok, false); bad(L.errText(x)); });
    });
    d.appendChild(form); d.addEventListener("close", function () { d.remove(); });
    document.body.appendChild(d); d.showModal();
  }

  /* نسب الحساسية: أول عزلة لكل مريض من كل ميكروب في المدة */
  function fetchAll(from, acc, at) {
    return sb.from("text_results").select("order_id,test_key,rows,orders!inner(patient_id,created_at,status)").in("test_key", Object.keys(TEST_SPEC))
      .gte("orders.created_at", from).neq("orders.status", "cancelled").order("order_id").order("test_key").range(at, at + 499).then(function (r) {
        if (r.error) throw r.error;
        acc = acc.concat(r.data); return r.data.length === 500 ? fetchAll(from, acc, at + 500) : acc;
      });
  }
  function tally(data) {
    var seen = {}, orgs = {}, growth = { n: 0, pos: 0 };
    data.sort(function (a, b) { return a.orders.created_at < b.orders.created_at ? -1 : 1; }).forEach(function (x) {
      var g = x.rows.filter(function (r) { return r.k === "growth"; })[0]; if (g) { growth.n++; if (g.v === "Growth") growth.pos++; }
      x.rows.filter(function (r) { return r.k === "org"; }).forEach(function (o) {
        var id = x.orders.patient_id + "|" + o.v; if (seen[id]) return; seen[id] = 1;
        var t = orgs[o.v] = orgs[o.v] || { n: 0, ab: {} }; t.n++;
        x.rows.forEach(function (r) { if (r.k !== "ab" || (r.iso || 0) !== (o.iso || 0)) return; var c = t.ab[r.ab] = t.ab[r.ab] || { name: r.l, n: 0, s: 0 }; c.n++; if (r.v === "Sensitive") c.s++; });
      });
    });
    return { growth: growth, orgs: orgs };
  }
  function drawStats(wrap) {
    var s = h("select", { "aria-label": "المدة" }, [["90", "آخر ٣ شهور"], ["180", "آخر ٦ شهور"], ["365", "آخر سنة"]].map(function (o) { return h("option", { value: o[0] }, o[1]); }));
    s.value = String(days); s.addEventListener("change", function () { days = Number(s.value); L.VIEWS.antibiotics(); });
    wrap.appendChild(h("div", { class: "filters" }, s));
    fetchAll(new Date(Date.now() - days * 864e5).toISOString(), [], 0).then(function (data) {
      var t = tally(data), names = Object.keys(t.orgs).sort(function (a, b) { return t.orgs[b].n - t.orgs[a].n; });
      if (!t.growth.n) { wrap.appendChild(M.emptyP("لسه مفيش مزارع متسجلة في المدة دي. أول ما تسجل نتايج هتلاقي النسب هنا.")); return; }
      wrap.appendChild(h("div", { class: "kpis" }, M.kpi("مزارع متسجلة", t.growth.n, null, "blue", "flask"), M.kpi("فيها ميكروب", t.growth.pos, Math.round(t.growth.pos / t.growth.n * 100) + "٪", "amber", "flask"), M.kpi("أشهر ميكروب", names[0] || "—", names[0] ? t.orgs[names[0]].n + " مريض" : null, "green", "flask")));
      names.forEach(function (n) {
        var o = t.orgs[n], ab = Object.keys(o.ab).map(function (k) { return o.ab[k]; }).sort(function (a, b) { return b.s / b.n - a.s / a.n || b.n - a.n; });
        wrap.appendChild(h("section", { class: "card cu__st" }, h("h2", null, h("bdi", null, n), h("small", null, o.n + " مريض")), o.n < 30 ? h("p", { class: "hint" }, "العدد أقل من ٣٠، فالنسب دي للاسترشاد بس.") : null,
          ab.length ? h("div", { class: "cu__bars", dir: "ltr" }, ab.map(function (a) {
            var p = Math.round(a.s / a.n * 100);
            return h("div", { class: "cu__bar" }, h("span", null, a.name), h("i", null, h("em", { style: "width:" + p + "%" })), h("b", null, p + "%"), h("small", null, a.s + "/" + a.n));
          })) : h("p", { class: "muted" }, "مفيش حساسية متسجلة.")));
      });
    }).catch(function (e) { wrap.appendChild(h("p", { class: "alert" }, L.errText(e))); });
  }

  window.LabCulture = { isCulture: isCulture, load: load, block: block, suggest: suggest, tally: tally, byZone: byZone, organisms: ORGS, defaults: DEFAULTS };
})();
