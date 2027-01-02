/* Staff dashboard — home, visit page, samples, bookings, money, partners,
   inventory and the other pages added after the first version. Uses the
   helpers that js/staff.js shares on window.LabApp. */
(function () {
  "use strict";
  var L = window.LabApp;
  if (!L) return;
  var sb = L.sb, $ = L.$, $$ = L.$$, h = L.h, money = L.money, num = L.num, fmtDate = L.fmtDate, toast = L.toast, errText = L.errText;

  var PAY_AR = { cash: "نقدي", instapay: "إنستاباي", wallet: "محفظة إلكترونية", card: "فيزا / كارت", bank: "تحويل بنكي", cod: "دفع عند الاستلام", other: "أخرى" };
  var EXP_AR = { supplies: "كواشف ومستلزمات", salary: "مرتبات", rent: "إيجار", bills: "كهرباء ومياه ونت", maintenance: "صيانة", transport: "مواصلات وسحب منزلي", tea: "بوفيه وضيافة", other: "أخرى" };
  var TL_AR = {
    "order.create": "التسجيل", "print.labels": "طباعة الباركود", "print.receipt": "طباعة الإيصال", "print.envelope": "طباعة الظرف",
    "sample.receive": "استلام العينة", "sample.unreceive": "إلغاء استلام عينة", "tests.finished": "إدخال النتيجة", "tests.finished.undo": "إلغاء «خِلص»",
    "tests.verified": "مراجعة النتيجة", "tests.verified.undo": "إلغاء المراجعة", "result.upload": "رفع ملف النتيجة",
    "tests.printed": "طباعة التقرير", "tests.printed.undo": "إلغاء «اتطبع»", "tests.delivered": "تسليم النتيجة", "tests.delivered.undo": "إلغاء التسليم",
    "print.report": "طباعة التقرير", "order.money": "تعديل الخصم أو الدكتور"
  };
  var TL_IC = { "order.create": "users", "print.labels": "list", "sample.receive": "flaskbig", "tests.finished": "clipboard", "tests.verified": "check",
    "result.upload": "sheet", "tests.printed": "print", "tests.delivered": "check", "order.status": "check" };

  function icon(name) {
    var s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("aria-hidden", "true");
    var u = document.createElementNS("http://www.w3.org/2000/svg", "use"); u.setAttribute("href", "#i-" + name); s.appendChild(u); return s;
  }
  function dayStart(d) { var x = d ? new Date(d) : new Date(); x.setHours(0, 0, 0, 0); return x; }
  function dayInput(d) { return L.toLocalInput(d || new Date()).slice(0, 10); }
  function time(d) { return new Date(d).toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Cairo" }); }
  function pageHead(box, title, sub, acts) {
    box.appendChild(h("div", { class: "pagehead" },
      h("div", null, h("h1", { class: "view__title" }, title), sub ? h("p", { class: "pagehead__sub" }, sub) : null),
      acts ? h("div", { class: "pagehead__acts" }, acts) : null));
  }
  function btn(label, ic, onclick, cls) {
    return h("button", { type: "button", class: "btn " + (cls || "btn--ghost"), onclick: onclick }, ic ? icon(ic) : null, label);
  }
  function tableOf(heads, rows, cls) {
    var t = h("table", { class: "table " + (cls || "") }, h("thead", null, h("tr", null, heads.map(function (x) { return h("th", null, x); }))));
    var tb = h("tbody"); rows.forEach(function (r) { tb.appendChild(r); }); t.appendChild(tb);
    return h("div", { class: "table-wrap" }, t);
  }
  function emptyP(text) { return h("p", { class: "empty" }, text); }
  function kpi(label, value, sub, color, ic) {
    return h("div", { class: "kpi" }, h("span", { class: "kpi__ic kpi__ic--" + color }, icon(ic)),
      h("div", null, h("small", null, label), h("b", null, String(value)), sub ? h("span", null, sub) : null));
  }
  function stepState(tests) {
    var n = (tests || []).length, c = {};
    L.STEPS.forEach(function (s) { c[s] = (tests || []).filter(function (t) { return t[s + "_at"]; }).length; });
    c.n = n; return c;
  }
  function logPrint(id, what) { sb.rpc("log_print", { p_order: id, p_what: what }).then(function () {}); }
  L.logPrint = logPrint;

  /* ---- new visit: live count of chosen tests ---- */
  (function () {
    var lines = document.getElementById("lines"), cnt = document.getElementById("nvCount");
    if (!lines || !cnt) return;
    function upd() { cnt.textContent = lines.querySelectorAll("tr").length; }
    new MutationObserver(upd).observe(lines, { childList: true }); upd();
  })();

  /* ---- buttons with data-go ---- */
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-go]"); if (!b) return;
    if (b.dataset.step) { L.go("orders"); var s = $("#oStep"); if (s) { s.value = b.dataset.step; s.dispatchEvent(new Event("change")); } return; }
    L.go(b.dataset.go);
  });

  /* ================= QUICK SEARCH (Ctrl+K, voice) ================= */
  var qTimer;
  function quickSearch(input, list) {
    var term = input.value.trim(), d = L.digits(term);
    clearTimeout(qTimer);
    if (term.length < 2) { list.hidden = true; return; }
    qTimer = setTimeout(function () {
      var q = sb.from("orders").select("id,code,created_at,status,patients!inner(id,patient_no,full_name,phone)").order("created_at", { ascending: false }).limit(12);
      if (d && d.length === term.replace(/\s/g, "").length) {
        if (d.length === 8) q = q.eq("code", d);
        else if (d.length <= 7) q = q.or("patient_no.eq." + d + (d.length >= 4 ? ",phone.like.*" + d + "*" : ""), { foreignTable: "patients" });
        else q = q.like("patients.phone", "%" + d + "%");
      } else q = q.ilike("patients.full_name", "%" + term.replace(/[%_,()]/g, " ") + "%");
      q.then(function (r) {
        list.innerHTML = "";
        if (r.error) { list.hidden = true; return; }
        if (!r.data.length) { list.appendChild(h("li", { class: "muted" }, "مفيش نتايج بالبحث ده.")); list.hidden = false; return; }
        r.data.forEach(function (o, i) {
          list.appendChild(h("li", { "data-i": i, onmousedown: function (e) { e.preventDefault(); list.hidden = true; input.value = ""; L.go("visit/" + o.id); } },
            h("b", null, o.patients.full_name), h("small", null, fmtDate(o.created_at) + " • " + L.STATUS_AR[o.status]),
            h("span", { class: "mono", dir: "ltr" }, o.code)));
        });
        list.hidden = false;
      });
    }, 250);
  }
  function wireSearch(input, list) {
    input.addEventListener("input", function () { quickSearch(input, list); });
    input.addEventListener("blur", function () { setTimeout(function () { list.hidden = true; }, 150); });
    input.addEventListener("keydown", function (e) {
      var items = $$("li[data-i]", list); if (!items.length) return;
      var i = items.findIndex(function (x) { return x.classList.contains("is-active"); });
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault(); i = e.key === "ArrowDown" ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
        items.forEach(function (x, k) { x.classList.toggle("is-active", k === i); });
      } else if (e.key === "Enter" && i > -1) { e.preventDefault(); items[i].dispatchEvent(new MouseEvent("mousedown")); }
    });
  }
  wireSearch($("#homeSearch"), $("#homeResults"));
  function openQuick() {
    L.go("home");
    setTimeout(function () { $("#homeSearch").focus(); }, 30);
  }
  $("#quickBtn").addEventListener("click", openQuick);
  // voice search (Chrome / Edge)
  var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (Rec) {
    var mic = $("#homeMic"); mic.hidden = false;
    mic.addEventListener("click", function () {
      var r = new Rec(); r.lang = "ar-EG"; r.interimResults = false;
      mic.classList.add("is-on");
      r.onresult = function (e) { var t = e.results[0][0].transcript; $("#homeSearch").value = t; quickSearch($("#homeSearch"), $("#homeResults")); };
      r.onend = function () { mic.classList.remove("is-on"); };
      r.onerror = function () { mic.classList.remove("is-on"); toast("مقدرتش أسمع، جرّب تاني.", true); };
      r.start();
    });
  }

  /* ---- keyboard shortcuts ---- */
  var KEYS = [
    ["Ctrl + K", "بحث سريع عن مريض أو زيارة", function () { openQuick(); }],
    ["F2", "زيارة جديدة", function () { L.go("new"); }],
    ["F3", "الزيارات والنتايج", function () { L.go("orders"); }],
    ["F4", "المرضى", function () { L.go("patients"); }],
    ["F6", "تتبع العينات", function () { L.go("samples"); }],
    ["F8", "الخزينة", function () { L.go("treasury"); }],
    ["F9", "الرئيسية", function () { L.go("home"); }]
  ];
  document.addEventListener("keydown", function (e) {
    if ($("#app").hidden) return;
    if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) { e.preventDefault(); openQuick(); return; }
    if (document.querySelector("dialog[open]")) return;
    var k = KEYS.filter(function (x) { return x[0] === e.key; })[0];
    if (k) { e.preventDefault(); k[2](); }
  });
  L.VIEWS.keys = function () {
    var box = $("#keysBody"); box.innerHTML = "";
    pageHead(box, "اختصارات الكيبورد", "اشتغل أسرع من غير الماوس");
    box.appendChild(h("div", { class: "panel narrow" }, tableOf(["الاختصار", "بيعمل إيه"], KEYS.map(function (k) {
      return h("tr", null, h("td", null, h("kbd", { class: "kbd" }, k[0])), h("td", null, k[1]));
    }).concat([h("tr", null, h("td", null, h("kbd", { class: "kbd" }, "Esc")), h("td", null, "يقفل القايمة أو النافذة المفتوحة"))]))));
  };

  /* ================= HOME ================= */
  var homeTab = "all", homeData = [];
  var HOME_TABS = [["all", "الكل"], ["enter", "بانتظار النتايج"], ["review", "للمراجعة"], ["approve", "للاعتماد"], ["deliver", "جاهزة للتسليم"]];
  function homeBucket(o) {
    var c = stepState(o.order_tests);
    if (o.status === "released") return c.delivered < c.n ? "deliver" : "done";
    if (c.finished < c.n) return "enter";
    if (c.verified < c.n) return "review";
    return "approve";
  }
  L.VIEWS.home = function () {
    $("#homeDate").textContent = new Date().toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Cairo" });
    var from = dayStart().toISOString();
    var year = new Date(Date.now() - 365 * 86400000).toISOString();
    Promise.all([
      sb.from("orders").select("id,code,status,created_at,print_at,due_at,net,paid,patient_id,patients!inner(id,patient_no,full_name),order_tests(id,name,test_key,finished_at,verified_at,printed_at,delivered_at)")
        .gte("created_at", from).neq("status", "cancelled").eq("hidden", false).order("created_at", { ascending: false }),
      sb.from("orders").select("id,status,created_at,print_at,due_at,net,paid").neq("status", "cancelled").eq("hidden", false).gte("created_at", year).limit(10000),
      sb.from("patients").select("id", { count: "exact", head: true })
    ]).then(function (r) {
      if (r[0].error) { toast(errText(r[0].error), true); return; }
      var today = r[0].data, all = r[1].data || [];
      homeData = today;
      var pts = {}; today.forEach(function (o) { pts[o.patient_id] = 1; });
      var pending = all.filter(function (o) { return o.status === "registered" || o.status === "ready"; });
      var late = pending.filter(L.isLate);
      var due = all.reduce(function (s, o) { return s + Math.max(Number(o.net) - Number(o.paid), 0); }, 0);
      $("#kVisits").textContent = today.length;
      $("#kVisitsSub").textContent = today.length ? "آخر تسجيل " + time(today[0].created_at) : "فتح تسجيل زيارة";
      $("#kPatients").textContent = Object.keys(pts).length;
      $("#kPatientsSub").textContent = "إجمالي المرضى: " + (r[2].count || 0);
      $("#kPending").textContent = pending.length;
      $("#kPendingSub").textContent = "النهارده " + today.filter(function (o) { return o.status !== "released"; }).length + " • متأخرة " + late.length;
      $("#kDue").textContent = money(due);
      $("#kDueSub").textContent = "إجمالي المتبقّي على كل الزيارات";
      renderHomeTable();
      renderAttention(late, all);
      renderStatus(true);
    }, function () { renderStatus(false); });
  };
  function renderHomeTable() {
    var tabs = $("#homeTabs"); tabs.innerHTML = "";
    HOME_TABS.forEach(function (t) {
      var n = t[0] === "all" ? homeData.length : homeData.filter(function (o) { return homeBucket(o) === t[0]; }).length;
      tabs.appendChild(h("button", { type: "button", role: "tab", "aria-selected": homeTab === t[0] ? "true" : "false",
        onclick: function () { homeTab = t[0]; renderHomeTable(); } }, t[1], h("b", null, String(n))));
    });
    var rows = homeData.filter(function (o) { return homeTab === "all" || homeBucket(o) === homeTab; });
    var tb = $("#homeTable tbody"); tb.innerHTML = "";
    $("#homeEmpty").hidden = rows.length > 0;
    $("#homeEmpty").textContent = homeData.length ? "مفيش زيارات في القسم ده." : "مفيش زيارات النهارده لسه. سجّل زيارة جديدة أو دوّر في الزيارات القديمة.";
    var LBL = { enter: ["بانتظار النتايج", "warn"], review: ["للمراجعة", "info"], approve: ["للاعتماد", "info"], deliver: ["جاهزة للتسليم", "ok"], done: ["اتسلّمت", "ok"] };
    rows.forEach(function (o) {
      var b = homeBucket(o), lb = LBL[b];
      var act = b === "enter" ? "إدخال النتايج" : b === "review" || b === "approve" ? "مراجعة" : "فتح الزيارة";
      tb.appendChild(h("tr", { class: "rowlink", onclick: function () { L.go("visit/" + o.id); } },
        h("td", null, h("b", null, o.patients.full_name), h("small", { class: "muted", dir: "ltr" }, " #" + o.code)),
        h("td", { class: "tests-cell" }, o.order_tests.map(function (t) { return L.shortName(t); }).join(" • ")),
        h("td", null, h("span", { class: "pill pill--" + lb[1] }, lb[0])),
        h("td", { class: "muted" }, time(o.created_at)),
        h("td", null, h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function (e) {
          e.stopPropagation();
          if (b === "enter" && L.canResults()) { sb.from("orders").select(L.withBirth(L.ORDER_SELECT)).eq("id", o.id).single().then(function (r) { if (!r.error) L.enterValues(r.data); }); }
          else L.go("visit/" + o.id);
        } }, act))));
    });
  }
  function attnBtn(ic, title, sub, onclick, bad) {
    return h("button", { type: "button", class: bad ? "is-bad" : null, onclick: onclick }, h("i", null, icon(ic)), h("span", null, h("b", null, title), h("small", null, sub)));
  }
  function renderAttention(late, all) {
    var box = $("#homeAttn"); box.innerHTML = "";
    var items = [];
    if (late.length) items.push(attnBtn("hourglass", late.length + " زيارة نتايجها متأخرة", "عدّى ميعاد الطباعة ولسه ما اتعتمدتش", function () { L.go("orders"); $("#oRange").value = "0"; $("#oStatus").value = "registered"; L.loadOrders(); }, true));
    var waiting = homeData.filter(function (o) { return o.status !== "released"; }).length;
    if (waiting) items.push(attnBtn("flaskbig", waiting + " زيارة النهارده بانتظار النتايج", "راجع التحاليل المتبقية لزيارات النهارده", function () { homeTab = "enter"; renderHomeTable(); }));
    var unpaid = all.filter(function (o) { return o.status === "released" && Number(o.net) > Number(o.paid); }).length;
    if (unpaid) items.push(attnBtn("cash", unpaid + " نتيجة معتمدة وعليها باقي", "المريض مش هيقدر يفتح نتيجته لحد ما يدفع", function () { L.go("treasury"); }));
    box.appendChild(h("div", { class: "attn" }, items));
    Promise.all([
      sb.from("inventory_items").select("name,qty,min_qty").eq("active", true),
      sb.from("bookings").select("id,kind,at,status").gte("at", dayStart().toISOString()).lt("at", new Date(dayStart().getTime() + 86400000).toISOString()).in("status", ["new", "confirmed"])
    ]).then(function (r) {
      var low = (r[0].data || []).filter(function (x) { return Number(x.qty) <= Number(x.min_qty); });
      if (low.length) box.firstChild.appendChild(attnBtn("box", low.length + " صنف في المخزن قرّب يخلص", low.slice(0, 3).map(function (x) { return x.name; }).join("، "), function () { L.go("inventory"); }, true));
      var bk = r[1].data || [];
      if (bk.length) box.firstChild.appendChild(attnBtn("calendar", bk.length + " حجز النهارده", bk.filter(function (x) { return x.kind === "home"; }).length + " منهم سحب منزلي", function () { L.go("bookings"); }));
      if (!box.firstChild.children.length) box.firstChild.appendChild(h("p", null, "كله تمام. مفيش حاجة متأخرة دلوقتي ✓"));
    });
  }
  function renderStatus(ok) {
    var bar = $("#statusBar"); bar.innerHTML = "";
    bar.appendChild(h("span", null, h("i", { class: "dot" + (ok ? "" : " is-bad") }), ok ? "قاعدة البيانات متصلة" : "مش قادر أوصل لقاعدة البيانات"));
    bar.appendChild(h("span", null, icon("refresh"), "آخر تحديث للقايمة: " + time(new Date())));
    if (L.isAdmin()) L.lastBackup().then(function (d) {
      bar.appendChild(h("span", null, icon("db"), d ? "آخر نسخة احتياطية: " + fmtDate(d.toISOString()) : "لسه ما نزلتش نسخة احتياطية"));
    });
  }
  $("#homeRefresh").addEventListener("click", function () { L.VIEWS.home(); });

  /* ================= VISIT PAGE ================= */
  var VISIT_SELECT = L.ORDER_SELECT.replace("order_tests(id,name,price,test_key,", "order_tests(id,name,price,test_key,not_drawn,") +
    ",weight,height,prescription_path,hidden,pay_method,discount_code,patients(address),payments(id,amount,method,at,staff:by_staff(full_name)),order_samples(tube,received_at)";
  VISIT_SELECT = VISIT_SELECT.replace(",patients(address)", "").replace("patients!inner(id,patient_no,full_name,phone,sex,birth_year,email)", "patients!inner(id,patient_no,full_name,phone,sex,birth_year,email,address)");
  L.VISIT_SELECT = VISIT_SELECT;
  L.VIEW_TITLES.visit = "الزيارة";
  L.VIEWS.visit = function (id) {
    var box = $("#visitBody"); box.innerHTML = "";
    if (!id) { L.go("orders"); return; }
    box.appendChild(h("p", { class: "muted" }, "بنحمّل الزيارة…"));
    sb.from("orders").select(L.withBirth(VISIT_SELECT)).eq("id", id).single().then(function (r) {
      box.innerHTML = "";
      if (r.error) { box.appendChild(h("p", { class: "alert" }, errText(r.error))); return; }
      renderVisit(box, r.data);
    });
  };
  function reloadVisit(id) { if (!$("#v-visit").hidden) L.VIEWS.visit(id); }
  function renderVisit(box, o) {
    var p = o.patients, rest = Math.max(Number(o.net) - Number(o.paid), 0);
    // action bar
    var acts = h("div", { class: "vbar no-print" });
    acts.appendChild(btn("زيارة جديدة", "plus", function () { L.go("new"); }, "btn--primary"));
    if (L.canResults() && o.status !== "cancelled") acts.appendChild(btn("إدخال القيم", "clipboard", function () { L.enterValues(o); }, "btn--green"));
    if (L.canResults() && o.status === "registered") acts.appendChild(btn("رفع ملف النتيجة", "sheet", function () { L.uploadResult(o); }));
    if (L.canResults() && o.status !== "cancelled" && (o.status !== "released" || L.isAdmin()) && window.LabWritten && window.LabWritten.writtenTests(o).length) {
      acts.appendChild(btn("نتايج مكتوبة", "clipboard", function () { window.LabWritten.open(o, function () { reloadVisit(o.id); }); }, "btn--green"));
    }
    if (L.hasValues(o)) acts.appendChild(btn("تقرير النتيجة", "print", function () { L.openReport(o); }, o.status === "released" ? "" : "btn--primary"));
    if (L.canResults() && L.canRelease(o)) acts.appendChild(btn("اعتماد النتيجة", "check", function (e) {
      if (!confirm("اعتماد نتيجة " + p.full_name + "؟ بعد الاعتماد المريض يقدر يفتحها أونلاين.")) return;
      L.releaseResult(o, e.currentTarget); setTimeout(function () { reloadVisit(o.id); }, 1200);
    }, "btn--green"));
    acts.appendChild(btn("الزيارات", "list", function () { L.go("orders"); }));
    acts.appendChild(btn("طباعة باركود", "list", function () { L.openLabels(o); }));
    acts.appendChild(btn("إيصال A4", "print", function () { L.openReceipt(o.id); }));
    acts.appendChild(btn("إيصال حراري", "print", function () { printThermal(o); }, "btn--dark"));
    acts.appendChild(btn("ظرف", "sheet", function () { L.printEnvelope(o); }));
    acts.appendChild(btn("استلام العينات", "flaskbig", function () { receiveSamples(o, function () { reloadVisit(o.id); }); }));
    acts.appendChild(btn("تتبع العينة", "route", function () { showTimeline(o); }));
    acts.appendChild(btn("حالة التحاليل", "check", function () { L.openStatus(o); }));
    acts.appendChild(btn("شرح مبسّط للمريض", "chat", function () { explainForPatient(o); }));
    if (o.status === "released") acts.appendChild(h("a", { class: "btn btn--wa", target: "_blank", rel: "noopener", href: L.resultWa(o) }, "ابعت للمريض"));
    else acts.appendChild(h("a", { class: "btn btn--wa", target: "_blank", rel: "noopener", href: L.waTo(p.phone, "أهلاً " + p.full_name.split(" ")[0] + "، زيارتك في معمل الراعي الصالح اتسجلت. كود الزيارة " + o.code + ".") }, "واتساب"));
    if (L.isAdmin()) acts.appendChild(btn(o.hidden ? "إظهار الزيارة" : "إخفاء الزيارة", "eyeoff", function () {
      sb.from("orders").update({ hidden: !o.hidden }).eq("id", o.id).then(function (r) { if (r.error) toast(errText(r.error), true); else { toast(o.hidden ? "الزيارة رجعت تظهر." : "الزيارة اتخفت من القوايم."); reloadVisit(o.id); } });
    }));
    box.appendChild(acts);

    // patient card
    var info = [
      ["اسم المريض", L.titled(p)], ["كود المريض", String(p.patient_no || "—")], ["السن / النوع", [L.ageText(p), L.sexText(p)].filter(Boolean).join(" • ") || "—"],
      ["الطبيب المحوّل", o.doctors ? L.drName(o.doctors) : "جاي لوحده"], ["نوع الحساب", L.accountText(o) || "فردي (Individual)"], ["الموبايل", p.phone],
      ["تاريخ الطلب", fmtDate(o.created_at, true)], ["استلام العينة", fmtDate(o.sample_at || o.created_at, true)],
      ["الطباعة", o.print_at ? fmtDate(o.print_at, true) : "—"], ["استلام النتيجة", o.due_at ? L.fmtDue(o.due_at) : "—"]
    ];
    if (o.weight || o.height) info.push(["الوزن / الطول", [o.weight ? o.weight + " كجم" : "", o.height ? o.height + " سم" : ""].filter(Boolean).join(" • ")]);
    if (p.address) info.push(["العنوان", p.address]);
    if (o.discount_code) info.push(["كود الخصم", o.discount_code]);
    var clin = L.clinicalText(o.clinical); if (clin) info.push(["قبل السحب", clin]);
    var head = h("div", { class: "panel vcard" },
      h("div", { class: "vcard__top" },
        h("div", null, h("span", { class: "codebadge", dir: "ltr" }, o.code), h("h1", null, p.full_name),
          h("p", { class: "muted" }, fmtDate(o.created_at, true) + " • " + p.phone)),
        h("div", { class: "vcard__right" }, h("span", { class: "badge badge--" + o.status }, L.STATUS_AR[o.status]), o.hidden ? h("span", { class: "pill pill--warn" }, "مخفية") : null, barcodeEl(o.code))),
      h("dl", { class: "infogrid" }, info.map(function (x) { return h("div", null, h("dt", null, x[0]), h("dd", null, x[1])); })));
    if (o.prescription_path) {
      var rx = h("button", { type: "button", class: "linkbtn", onclick: function () {
        sb.storage.from("prescriptions").createSignedUrl(o.prescription_path, 300).then(function (s) { if (s.error) toast(errText(s.error), true); else window.open(s.data.signedUrl, "_blank", "noopener"); });
      } }, "عرض صورة الروشتة");
      head.appendChild(h("p", null, icon("sheet"), " ", rx));
    }
    box.appendChild(head);

    // account
    var acc = h("div", { class: "panel" }, h("div", { class: "panel__head" }, h("h2", null, icon("cash"), "بيانات الحساب")));
    acc.appendChild(h("div", { class: "moneycards" },
      mcard("الإجمالي", o.total), mcard("الخصم", o.discount), mcard("بعد الخصم", o.net), mcard("المدفوع", o.paid), mcard("المتبقّي", rest, rest > 0 ? "bad" : "ok")));
    if (rest > 0 && o.status !== "cancelled") {
      var amt = h("input", { type: "number", min: 0, step: 1, inputmode: "numeric", value: rest, "aria-label": "المبلغ المراد دفعه" });
      var meth = h("select", { "aria-label": "طريقة الدفع" }, Object.keys(PAY_AR).map(function (k) { return h("option", { value: k }, PAY_AR[k]); }));
      meth.value = o.pay_method || "cash";
      function pay(v, b) {
        v = num(v); if (v <= 0) { toast("اكتب المبلغ.", true); return; }
        L.busy(b, true);
        sb.from("orders").update({ paid: Number(o.paid) + v, pay_method: meth.value }).eq("id", o.id).then(function (x) {
          L.busy(b, false);
          if (x.error) { toast(errText(x.error), true); return; }
          L.okPop("تم تسجيل الدفع بنجاح", [["مدفوع الآن", money(v)], ["المتبقّي", money(Math.max(rest - v, 0))]]);
          reloadVisit(o.id);
        });
      }
      acc.appendChild(h("div", { class: "payrow" },
        h("label", null, h("span", null, "المبلغ المراد دفعه الآن"), amt),
        h("label", null, h("span", null, "طريقة الدفع"), meth),
        h("div", { class: "payrow__btns" },
          h("button", { type: "button", class: "btn btn--green", onclick: function (e) { pay(amt.value, e.currentTarget); } }, icon("cash"), "دفع"),
          h("button", { type: "button", class: "btn btn--dark", onclick: function (e) { pay(rest, e.currentTarget); } }, "المتبقّي كاملاً"),
          h("button", { type: "button", class: "btn btn--amber", onclick: function () { discountDialog(o, rest); } }, icon("tag"), "تطبيق خصم"))));
    } else if (o.status !== "cancelled") {
      acc.appendChild(h("p", { class: "okline" }, icon("check"), "تم سداد الحساب بالكامل — مفيش متبقّي على المريض"));
    }
    var pays = (o.payments || []).slice().sort(function (a, b) { return a.at < b.at ? -1 : 1; });
    if (pays.length) acc.appendChild(h("details", { class: "payhist" }, h("summary", null, "سجل المدفوعات (" + pays.length + ")"),
      tableOf(["الوقت", "المبلغ", "الطريقة", "الموظف"], pays.map(function (x) {
        return h("tr", null, h("td", null, fmtDate(x.at, true)), h("td", { class: Number(x.amount) < 0 ? "neg" : null }, money(x.amount)), h("td", null, PAY_AR[x.method] || x.method), h("td", null, x.staff ? x.staff.full_name : "—"));
      }))));
    box.appendChild(acc);

    // معمل تاني: قاعدة البيانات بترجّع المحاليل لو اتعلّم عليه، وبتخصم لو اتشال
    function outToggle(t) {
      var oc = h("input", { type: "checkbox", "aria-label": "بيتعمل في معمل تاني: " + t.name }); oc.checked = !!t.outsourced;
      oc.addEventListener("change", function () {
        oc.disabled = true;
        sb.from("order_tests").update({ outsourced: oc.checked }).eq("id", t.id).then(function (x) {
          oc.disabled = false;
          if (x.error) { toast(errText(x.error), true); oc.checked = !oc.checked; return; }
          t.outsourced = oc.checked;
          toast(oc.checked ? "اتسجل إنه في معمل تاني، والمحاليل رجعت المخزن." : "اتسجل إنه عندنا، والمحاليل اتخصمت.");
        });
      });
      return h("label", { class: "check check--sm outlab" }, oc, h("span", null, "في معمل تاني"));
    }
    // tests
    var tp = h("div", { class: "panel" }, h("div", { class: "panel__head" }, h("h2", null, icon("flaskbig"), "تحاليل الزيارة ", h("span", { class: "countb" }, String(o.order_tests.length)))));
    var recv = {}; (o.order_samples || []).forEach(function (s) { recv[s.tube] = s.received_at; });
    var rows = o.order_tests.slice().sort(function (a, b) { return a.id - b.id; }).map(function (t, i) {
      var cb = h("input", { type: "checkbox", checked: !!t.not_drawn, "aria-label": "لم تُسحب عينة " + t.name });
      var tr = h("tr", { class: t.not_drawn ? "is-notdrawn" : null },
        h("td", null, String(i + 1)),
        h("td", null, h("b", null, t.name), t.not_drawn ? h("span", { class: "pill pill--bad" }, "لم تُسحب العينة") : null),
        h("td", null, money(t.price)),
        h("td", null, h("label", { class: "check check--sm" }, cb, h("span", null, "لم تُسحب العينة")), L.hasOut() ? outToggle(t) : null),
        h("td", null, h("span", { class: "fvpd" }, L.STEPS.map(function (s) { return h("b", { class: t[s + "_at"] ? "is-done" : null, title: L.STEP_AR[s] }, s[0].toUpperCase()); }))));
      cb.addEventListener("change", function () {
        sb.from("order_tests").update({ not_drawn: cb.checked }).eq("id", t.id).then(function (x) {
          if (x.error) { toast(errText(x.error), true); cb.checked = !cb.checked; return; }
          t.not_drawn = cb.checked; tr.classList.toggle("is-notdrawn", cb.checked);
          var pill = tr.children[1].querySelector(".pill");
          if (cb.checked && !pill) tr.children[1].appendChild(h("span", { class: "pill pill--bad" }, "لم تُسحب العينة"));
          if (!cb.checked && pill) pill.remove();
        });
      });
      return tr;
    });
    tp.appendChild(tableOf(["#", "التحليل", "السعر", "العينة", "F V P D"], rows, "vtests"));
    var tubes = L.tubesOf(o.order_tests);
    tp.appendChild(h("div", { class: "tubes" }, h("b", null, "الأنابيب: "), tubes.map(function (tb) {
      return h("span", { class: "tube" + (recv[tb.key] ? " is-ok" : "") }, tb.label + (recv[tb.key] ? " ✓ اتستلمت " + time(recv[tb.key]) : " — لسه"));
    })));
    box.appendChild(tp);
    if (o.notes) box.appendChild(h("div", { class: "panel" }, h("h2", null, "ملاحظات"), h("p", null, o.notes)));
  }
  /* ---- plain-language explanation of out-of-range values (rule based, no diagnosis) ---- */
  var EXPLAIN = {
    hgb: ["الهيموجلوبين", "ممكن يكون في أنيميا (فقر دم)", "أعلى من المعتاد، وده ساعات بيحصل مع الجفاف أو التدخين"],
    wbc: ["كرات الدم البيضا", "مناعة أقل من المعتاد", "ممكن تكون في عدوى أو التهاب"],
    plt: ["الصفايح الدموية", "الصفايح قليلة، ولازم الدكتور يشوفها", "الصفايح عالية، والدكتور هيحدد السبب"],
    fbs: ["سكر الصايم", "السكر واطي، كُل حاجة مسكّرة لو حاسس بدوخة", "السكر عالي، محتاج متابعة مع الدكتور والأكل الصحي"],
    rbs: ["السكر العشوائي", "السكر واطي", "السكر عالي، محتاج متابعة"],
    hba1c: ["السكر التراكمي", "", "متوسط السكر آخر ٣ شهور أعلى من الطبيعي"],
    chol: ["الكوليسترول", "", "الكوليسترول عالي، قلّل الدهون والسمن وزوّد المشي"],
    tg: ["الدهون الثلاثية", "", "الدهون الثلاثية عالية، قلّل السكريات والنشويات"],
    ldl: ["الكوليسترول الضار", "", "الكوليسترول الضار عالي، ودي حاجة مهمة للقلب"],
    hdl: ["الكوليسترول النافع", "النافع أقل من المطلوب، الرياضة بتساعد ترفعه", ""],
    creat: ["الكرياتينين (وظائف الكلى)", "", "ممكن الكلى محتاجة متابعة، اشرب ميه كفاية وراجع الدكتور"],
    urea: ["اليوريا", "", "ممكن تكون من قلة الميه أو الكلى، الدكتور هيحدد"],
    uric: ["حمض اليوريك", "", "عالي، قلّل اللحوم الحمرا والمشروبات الغازية"],
    alt: ["إنزيم الكبد ALT", "", "إنزيمات الكبد عالية، الدكتور هيشوف السبب"],
    ast: ["إنزيم الكبد AST", "", "إنزيمات الكبد عالية، الدكتور هيشوف السبب"],
    tsh: ["هرمون الغدة TSH", "ممكن الغدة نشطة زيادة", "ممكن الغدة كسلانة"],
    vitd: ["فيتامين د", "فيتامين د ناقص، الشمس والمكملات بتساعد بعد استشارة الدكتور", ""],
    ferritin: ["مخزون الحديد", "مخزون الحديد قليل", "مخزون الحديد عالي، الدكتور هيحدد السبب"],
    crp: ["CRP (علامة التهاب)", "", "في علامة التهاب في الجسم"],
    esr: ["سرعة الترسيب", "", "عالية، ودي علامة عامة على وجود التهاب"]
  };
  function explainForPatient(o) {
    sb.from("result_values").select("analyte_id,value,ref_low,ref_high").eq("order_id", o.id).then(function (r) {
      if (r.error) { toast(errText(r.error), true); return; }
      var A = L.ANALYTE, items = [];
      r.data.forEach(function (x) {
        var f = L.flagOf(Number(x.value), x.ref_low, x.ref_high);
        if (!f || f === "N") return;
        var a = A[x.analyte_id] || { code: x.analyte_id, name_ar: x.analyte_id, unit: "" }, e = EXPLAIN[x.analyte_id];
        var low = f === "L" || f === "LL";
        var name = e ? e[0] : a.name_ar, text = e ? (low ? e[1] : e[2]) : "";
        if (!text) text = low ? "أقل من المعدل الطبيعي" : "أعلى من المعدل الطبيعي";
        items.push({ f: f, name: name, line: name + ": " + x.value + " " + (a.unit || "") + " (الطبيعي " + (x.ref_low != null ? x.ref_low : "") + " – " + (x.ref_high != null ? x.ref_high : "") + ") — " + text + "." });
      });
      var box = h("div", { class: "explain" });
      if (!r.data.length) box.appendChild(h("p", null, "لسه مفيش قيم متسجلة للزيارة دي. سجّل القيم الأول من «إدخال القيم»."));
      else if (!items.length) box.appendChild(h("p", { class: "okline" }, icon("check"), "كل القيم المتسجلة في المعدل الطبيعي."));
      items.forEach(function (it) { box.appendChild(h("div", { class: "explain__item is-" + it.f }, h("b", null, it.name), h("span", null, it.line.split(" — ")[1]), h("small", { class: "muted", dir: "auto" }, it.line.split(" — ")[0]))); });
      box.appendChild(h("p", { class: "explain__note" }, "الشرح ده تبسيط للقيم بس ومش تشخيص. لازم المريض يعرض النتيجة على الدكتور المعالج."));
      var first = o.patients.full_name.split(" ")[0];
      var msg = "أهلاً " + first + "، ده شرح مبسّط لنتيجتك من معمل الراعي الصالح:\n" +
        (items.length ? items.map(function (it) { return "• " + it.line; }).join("\n") : "كل القيم في المعدل الطبيعي ✓") +
        "\n\nالشرح ده للتوضيح بس ومش تشخيص، اعرض النتيجة على دكتورك.";
      if (r.data.length) box.appendChild(h("a", { class: "btn btn--wa", target: "_blank", rel: "noopener", href: L.waTo(o.patients.phone, msg) }, "ابعت الشرح للمريض واتساب"));
      L.infoDialog("شرح مبسّط للمريض — " + o.patients.full_name, box);
    });
  }
  function mcard(label, v, tone) {
    return h("div", { class: "mcard" + (tone ? " mcard--" + tone : "") }, h("small", null, label), h("b", null, money(v)));
  }
  function barcodeEl(code) { var d = h("div", { class: "vcard__bc" }); if (window.LabBarcode) d.appendChild(window.LabBarcode.svg(code)); return d; }
  function discountDialog(o, rest) {
    L.formDialog("تطبيق خصم على " + o.patients.full_name, [
      { name: "kind", label: "نوع الخصم", type: "select", options: [["amount", "مبلغ"], ["pct", "نسبة %"]] },
      { name: "value", label: "القيمة", type: "number", attrs: { min: 0, step: 1, inputmode: "numeric", required: true } }
    ], function (d) {
      var v = num(d.value); if (v <= 0) return "اكتب قيمة الخصم.";
      var add = d.kind === "pct" ? Math.round(Number(o.total) * v / 100) : v;
      var nd = Math.min(Number(o.discount) + add, Number(o.total));
      return sb.from("orders").update({ discount: nd }).eq("id", o.id).then(function (x) {
        if (x.error) throw x.error;
        L.okPop("تم حفظ الخصم", [["الخصم", money(nd)], ["بعد الخصم", money(Number(o.total) - nd)], ["المتبقّي", money(Math.max(Number(o.total) - nd - Number(o.paid), 0))]]);
        reloadVisit(o.id);
      });
    }, "حفظ الخصم");
  }

  /* ---- thermal receipt (80 mm) with QR ---- */
  function qrEl(text) {
    var d = h("div", { class: "qr" });
    if (window.qrcode) { var q = window.qrcode(0, "M"); q.addData(text); q.make(); d.innerHTML = q.createSvgTag({ cellSize: 3, margin: 0, scalable: true }); }
    return d;
  }
  function printThermal(o) {
    var p = o.patients, link = L.siteUrl("result.html?code=" + o.code), rest = Math.max(Number(o.net) - Number(o.paid), 0);
    var sheet = $("#thermalSheet"); if (!sheet) { sheet = h("div", { id: "thermalSheet", class: "thermal-print", "aria-hidden": "true" }); document.body.appendChild(sheet); }
    sheet.innerHTML = "";
    sheet.appendChild(h("div", { class: "th" },
      h("div", { class: "th__lab" }, h("strong", null, "معمل الراعي الصالح للتحاليل الطبية"), h("small", null, (L.LAB.address && L.LAB.address.ar) || ""), h("small", { dir: "ltr" }, L.LAB.phone || "")),
      h("div", { class: "th__box" }, h("small", null, "استلام النتايج — كود الزيارة"), h("b", { dir: "ltr" }, o.code), barcodeEl(o.code)),
      h("dl", { class: "th__meta" },
        [["الاسم", L.titled(p)], ["كود المريض", String(p.patient_no || "")], ["السن / النوع", [L.ageText(p), L.sexText(p)].filter(Boolean).join(" • ")],
          ["الطبيب", o.doctors ? L.drName(o.doctors) : "—"], ["التاريخ", fmtDate(o.created_at, true)], ["طريقة الدفع", PAY_AR[o.pay_method] || "نقدي"],
          o.due_at ? ["استلام النتيجة", L.fmtDue(o.due_at)] : null, o.account_type !== "individual" ? ["الحساب", L.accountText(o)] : null]
          .filter(Boolean).map(function (x) { return h("div", null, h("dt", null, x[0] + ":"), h("dd", null, x[1])); })),
      h("table", { class: "th__tests" }, h("thead", null, h("tr", null, h("th", null, "التحليل"), h("th", null, "السعر"))),
        h("tbody", null, o.order_tests.map(function (t) { return h("tr", null, h("td", { dir: "ltr" }, L.shortName(t)), h("td", null, money(t.price))); }))),
      h("dl", { class: "th__sum" }, [["المجموع", o.total], ["الخصم", o.discount], ["الإجمالي", o.net], ["المدفوع", o.paid], ["المتبقّي", rest]].map(function (x) {
        return h("div", { class: x[0] === "المتبقّي" && rest > 0 ? "is-due" : null }, h("dt", null, x[0] + ":"), h("dd", null, money(x[1])));
      })),
      h("div", { class: "th__qr" }, qrEl(link), h("small", null, "امسح الكود لعرض النتايج"), h("small", null, "واكتب آخر ٤ أرقام من موبايلك")),
      h("p", { class: "th__thanks" }, "شكراً لزيارتكم — نتمنى لكم دوام الصحة")));
    var st = $("#labelPageStyle"); if (!st) { st = h("style", { id: "labelPageStyle" }); document.head.appendChild(st); }
    st.textContent = "@media print { @page { size: 80mm auto; margin: 3mm; } }";
    document.body.classList.add("printing-thermal");
    logPrint(o.id, "receipt");
    setTimeout(function () { window.print(); }, 60);
  }
  window.addEventListener("afterprint", function () {
    if (!document.body.classList.contains("printing-thermal")) return;
    document.body.classList.remove("printing-thermal");
    var st = $("#labelPageStyle"); if (st) st.textContent = "";
  });
  L.printThermal = printThermal;

  /* ---- receive samples per tube ---- */
  function receiveSamples(o, done) {
    var tubes = L.tubesOf(o.order_tests);
    sb.from("order_samples").select("tube,received_at").eq("order_id", o.id).then(function (r) {
      if (r.error) { toast(errText(r.error), true); return; }
      var have = {}; r.data.forEach(function (x) { have[x.tube] = x.received_at; });
      var box = h("div", { class: "recv" }, h("p", { class: "muted" }, "زيارة رقم " + o.code + " — المريض: " + o.patients.full_name));
      var toggles = tubes.map(function (t) {
        var cb = h("input", { type: "checkbox", class: "switch", checked: !!have[t.key], "aria-label": t.label });
        box.appendChild(h("label", { class: "recv__row" }, h("span", null, h("b", null, t.label), h("small", null, have[t.key] ? "اتستلمت " + fmtDate(have[t.key], true) : "لسه ما اتستلمتش"), h("small", { dir: "ltr" }, t.tests.join(", "))), cb));
        return { t: t, cb: cb };
      });
      function save(all) {
        if (all) toggles.forEach(function (x) { x.cb.checked = true; });
        var ins = toggles.filter(function (x) { return x.cb.checked && !have[x.t.key]; }).map(function (x) { return { order_id: o.id, tube: x.t.key }; });
        var del = toggles.filter(function (x) { return !x.cb.checked && have[x.t.key]; }).map(function (x) { return x.t.key; });
        var jobs = [];
        if (ins.length) jobs.push(sb.from("order_samples").insert(ins));
        if (del.length) jobs.push(sb.from("order_samples").delete().eq("order_id", o.id).in("tube", del));
        Promise.all(jobs).then(function (rs) {
          var e = rs.map(function (x) { return x.error; }).filter(Boolean)[0];
          if (e) { toast(errText(e), true); return; }
          $("#infoDlg").close(); toast("تم حفظ استلام العينات بنجاح");
          if (done) done();
        });
      }
      box.appendChild(h("div", { class: "recv__acts" },
        h("button", { type: "button", class: "btn btn--amber", onclick: function () { save(false); } }, "حفظ"),
        h("button", { type: "button", class: "btn btn--green", onclick: function () { save(true); } }, icon("check"), "استلام الجميع")));
      L.infoDialog("استلام العينات", box);
    });
  }
  L.receiveSamples = receiveSamples;

  /* ---- sample timeline ---- */
  function showTimeline(o) {
    sb.rpc("order_timeline", { p_order: o.id }).then(function (r) {
      if (r.error) { toast(errText(r.error), true); return; }
      var ev = r.data.map(function (x) {
        var a = x.action;
        if (a === "order.status") {
          var to = x.details && x.details.to;
          if (to === "released") return { at: x.at, label: "اعتماد النتيجة", ic: "check", by: x.actor_name };
          if (to === "cancelled") return { at: x.at, label: "إلغاء الزيارة", ic: "alert", by: x.actor_name };
          return null;
        }
        if (!TL_AR[a]) return null;
        var extra = a.indexOf("sample.") === 0 && x.details && x.details.tube ? " — " + (L.TUBES[x.details.tube] || x.details.tube) : "";
        return { at: x.at, label: TL_AR[a] + extra, ic: TL_IC[a] || "check", by: x.actor_name, undo: /undo|unreceive/.test(a) };
      }).filter(Boolean);
      // count repeated prints
      var counted = [];
      ev.forEach(function (e) {
        var last = counted[counted.length - 1];
        if (last && last.label === e.label && /طباعة/.test(e.label)) { last.times = (last.times || 1) + 1; last.at = e.at; } else counted.push(e);
      });
      var box = h("div", { class: "tl" }, h("div", { class: "tl__head" }, h("div", null, h("small", null, "كود الزيارة"), h("b", { dir: "ltr" }, o.code)), h("div", null, h("small", null, "اسم المريض"), h("b", null, o.patients.full_name))));
      var ol = h("ol", { class: "tl__list" });
      counted.forEach(function (e) {
        ol.appendChild(h("li", { class: e.undo ? "is-undo" : null }, h("i", null, icon(e.ic)),
          h("div", null, h("b", null, e.label), h("span", null, new Date(e.at).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", dateStyle: "medium", timeStyle: "short" })),
            h("small", null, "بواسطة: " + (e.by || "—") + (e.times ? " (" + e.times + " مرات)" : "")))));
      });
      if (!counted.length) ol.appendChild(h("li", null, h("div", null, h("b", null, "مفيش حركات مسجّلة لسه"))));
      box.appendChild(ol);
      L.infoDialog("تفاصيل تتبع العينة", box);
    });
  }
  L.showTimeline = showTimeline;

  /* ================= SAMPLE TRACKING PAGE ================= */
  var sDay = null, sFilter = "";
  L.VIEWS.samples = function () {
    var box = $("#samplesBody"); box.innerHTML = "";
    sDay = sDay || dayInput();
    var day = h("input", { type: "date", value: sDay, "aria-label": "التاريخ" });
    var st = h("select", { "aria-label": "الحالة" }, [["", "الكل"], ["registered", "مسجلة"], ["received", "تم الاستلام"], ["entered", "تم الإدخال"], ["approved", "معتمدة"]].map(function (x) { return h("option", { value: x[0] }, x[1]); }));
    st.value = sFilter;
    pageHead(box, "تتبع العينات", "متابعة مراحل العينة من التسجيل لحد طباعة التقرير", [btn("تحديث", "refresh", function () { L.VIEWS.samples(); }, "btn--ghost btn--sm")]);
    var kp = h("div", { class: "kpis" }); box.appendChild(kp);
    box.appendChild(h("div", { class: "filters" }, h("label", { class: "inline" }, h("span", null, "التاريخ"), day), h("label", { class: "inline" }, h("span", null, "الحالة"), st),
      h("button", { type: "button", class: "btn btn--dark btn--sm", onclick: function () { sDay = dayInput(); sFilter = ""; L.VIEWS.samples(); } }, "مسح الفلاتر")));
    day.addEventListener("change", function () { sDay = day.value || dayInput(); L.VIEWS.samples(); });
    st.addEventListener("change", function () { sFilter = st.value; L.VIEWS.samples(); });
    var wrap = h("div"); box.appendChild(wrap);
    var from = new Date(sDay + "T00:00:00"), to = new Date(from.getTime() + 86400000);
    sb.from("orders").select(L.withBirth(VISIT_SELECT)).gte("created_at", from.toISOString()).lt("created_at", to.toISOString()).neq("status", "cancelled").eq("hidden", false).order("created_at").then(function (r) {
      if (r.error) { wrap.appendChild(h("p", { class: "alert" }, errText(r.error))); return; }
      function stage(o) {
        if (o.status === "released") return "approved";
        var c = stepState(o.order_tests);
        if (c.finished === c.n && c.n) return "entered";
        if ((o.order_samples || []).length) return "received";
        return "registered";
      }
      var all = r.data, cnt = { registered: 0, received: 0, entered: 0, approved: 0 };
      all.forEach(function (o) { cnt[stage(o)]++; });
      kp.appendChild(kpi("إجمالي العينات", all.length, "", "blue", "clipboard"));
      kp.appendChild(kpi("مسجلة", cnt.registered, "مستنية السحب أو الاستلام", "pink", "users"));
      kp.appendChild(kpi("تم الإدخال", cnt.entered + cnt.received, "منها " + cnt.received + " اتستلمت ولسه بتتعمل", "amber", "clipboard"));
      kp.appendChild(kpi("معتمدة", cnt.approved, "", "green", "check"));
      var rows = all.filter(function (o) { return !sFilter || stage(o) === sFilter; });
      var LB = { registered: ["مسجلة", "info"], received: ["تم الاستلام", "warn"], entered: ["تم الإدخال", "warn"], approved: ["معتمدة", "ok"] };
      wrap.appendChild(rows.length ? tableOf(["#", "كود الزيارة", "اسم المريض", "الحالة", "الاستلام", "الإدخال", "الاعتماد", "إجراءات"], rows.map(function (o, i) {
        var c = stepState(o.order_tests), s = stage(o);
        var recvAt = (o.order_samples || []).map(function (x) { return x.received_at; }).sort()[0];
        var fin = o.order_tests.map(function (t) { return t.finished_at; }).filter(Boolean).sort().pop();
        return h("tr", null,
          h("td", null, String(i + 1)),
          h("td", null, h("a", { href: "#visit/" + o.id, class: "plink", dir: "ltr", onclick: function (e) { e.preventDefault(); L.go("visit/" + o.id); } }, o.code)),
          h("td", null, h("b", null, o.patients.full_name), h("small", { class: "muted", dir: "ltr" }, " " + o.patients.phone)),
          h("td", null, h("span", { class: "pill pill--" + LB[s][1] }, LB[s][0])),
          h("td", null, recvAt ? time(recvAt) : "—"),
          h("td", null, fin ? time(fin) + " (" + c.finished + "/" + c.n + ")" : "—"),
          h("td", null, o.released_at ? time(o.released_at) : "—"),
          h("td", null, h("div", { class: "row-btns" },
            h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { showTimeline(o); }, "aria-label": "تتبع " + o.code }, icon("route"), "تتبع"),
            h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { receiveSamples(o, function () { L.VIEWS.samples(); }); } }, icon("flaskbig"), "استلام"))));
      })) : emptyP(all.length ? "مفيش عينات بالحالة دي." : "مفيش زيارات في اليوم ده."));
    });
  };

  /* expose for part two */
  L.more = { icon: icon, pageHead: pageHead, btn: btn, tableOf: tableOf, emptyP: emptyP, kpi: kpi, dayStart: dayStart, dayInput: dayInput, time: time, PAY_AR: PAY_AR, EXP_AR: EXP_AR, stepState: stepState, qrEl: qrEl };
})();

/* ---------- part two: bookings, money, codes, offers, partners, inventory ---------- */
(function () {
  "use strict";
  var L = window.LabApp;
  if (!L || !L.more) return;
  var M = L.more, sb = L.sb, $ = L.$, h = L.h, money = L.money, num = L.num, fmtDate = L.fmtDate, toast = L.toast, errText = L.errText;
  var icon = M.icon, pageHead = M.pageHead, btn = M.btn, tableOf = M.tableOf, emptyP = M.emptyP, kpi = M.kpi;
  function fail(box, e) { box.appendChild(h("p", { class: "alert" }, errText(e))); }
  function errOr(r) { if (r.error) throw r.error; return r; }
  function sel(opts, value, label) {
    var s = h("select", { "aria-label": label }, opts.map(function (o) { return h("option", { value: o[0] }, o[1]); })); if (value != null) s.value = value; return s;
  }
  function body(id) { var b = $("#" + id + "Body"); b.innerHTML = ""; return b; }
  function testsList(text) { return (text || "").split(/[,،\n]+/).map(function (x) { return x.trim(); }).filter(Boolean); }

  /* ================= BOOKINGS ================= */
  var BK_AR = { new: ["جديد", "info"], confirmed: ["متأكد", "warn"], done: ["اتعمل", "ok"], cancelled: ["اتلغى", "bad"] };
  var bkDay = null;
  L.VIEWS.bookings = function () {
    var box = body("bookings");
    bkDay = bkDay || M.dayInput();
    var day = h("input", { type: "date", value: bkDay, "aria-label": "اليوم" });
    pageHead(box, "الحجوزات والزيارات المنزلية", "مواعيد المرضى والسحب من البيت", [btn("حجز جديد", "plus", function () { bookingDialog(); }, "btn--primary")]);
    box.appendChild(h("div", { class: "filters" }, h("label", { class: "inline" }, h("span", null, "اليوم"), day),
      btn("النهارده", null, function () { bkDay = M.dayInput(); L.VIEWS.bookings(); }, "btn--ghost btn--sm"),
      btn("بكرة", null, function () { bkDay = M.dayInput(new Date(Date.now() + 86400000)); L.VIEWS.bookings(); }, "btn--ghost btn--sm")));
    day.addEventListener("change", function () { bkDay = day.value || M.dayInput(); L.VIEWS.bookings(); });
    var wrap = h("div"); box.appendChild(wrap);
    var from = new Date(bkDay + "T00:00:00");
    sb.from("bookings").select("*,staff:assigned_to(full_name)").gte("at", from.toISOString()).lt("at", new Date(from.getTime() + 86400000).toISOString()).order("at").then(function (r) {
      if (r.error) return fail(wrap, r.error);
      if (!r.data.length) { wrap.appendChild(emptyP("مفيش حجوزات في اليوم ده.")); return; }
      wrap.appendChild(tableOf(["الميعاد", "المريض", "النوع", "التحاليل", "الحالة", ""], r.data.map(function (b) {
        var st = sel(Object.keys(BK_AR).map(function (k) { return [k, BK_AR[k][0]]; }), b.status, "حالة الحجز");
        st.addEventListener("change", function () {
          sb.from("bookings").update({ status: st.value }).eq("id", b.id).then(function (x) { if (x.error) toast(errText(x.error), true); else toast("اتحفظت حالة الحجز."); });
        });
        return h("tr", null,
          h("td", null, h("b", null, M.time(b.at))),
          h("td", null, h("b", null, b.full_name), h("small", { class: "muted", dir: "ltr" }, " " + b.phone), b.address ? h("div", { class: "muted" }, b.address) : null),
          h("td", null, h("span", { class: "pill pill--" + (b.kind === "home" ? "warn" : "info") }, b.kind === "home" ? "سحب منزلي" : "في المعمل"), b.staff ? h("div", { class: "muted" }, b.staff.full_name) : null),
          h("td", { class: "tests-cell" }, b.tests || "—"),
          h("td", null, st),
          h("td", null, h("div", { class: "row-btns" },
            h("a", { class: "btn btn--sm btn--wa", target: "_blank", rel: "noopener", href: L.waTo(b.phone, "أهلاً " + b.full_name.split(" ")[0] + "، بنأكد حجزك في معمل الراعي الصالح يوم " + fmtDate(b.at) + " الساعة " + M.time(b.at) + (b.kind === "home" ? " (سحب من البيت)." : ".")) }, "تأكيد"),
            b.order_id ? btn("الزيارة", null, function () { L.go("visit/" + b.order_id); }, "btn--sm btn--ghost")
              : btn("تسجيل زيارة", "plus", function () { startVisitFrom(b); }, "btn--sm btn--primary"),
            btn("تعديل", null, function () { bookingDialog(b); }, "btn--sm btn--ghost"))));
      })));
    });
  };
  function bookingDialog(b) {
    b = b || {};
    var staffOpts = [["", "—"]];
    sb.from("staff").select("id,full_name").eq("active", true).order("full_name").then(function (s) {
      (s.data || []).forEach(function (x) { staffOpts.push([x.id, x.full_name]); });
      var at = b.at ? new Date(b.at) : new Date(new Date(bkDay + "T10:00:00"));
      L.formDialog(b.id ? "تعديل الحجز" : "حجز جديد", [
        { name: "kind", label: "النوع", type: "select", value: b.kind || "lab", options: [["lab", "في المعمل"], ["home", "سحب منزلي"]] },
        { name: "full_name", label: "اسم المريض", required: true, value: b.full_name },
        { name: "phone", label: "الموبايل", type: "tel", required: true, value: b.phone, attrs: { dir: "ltr", inputmode: "tel", placeholder: "01xxxxxxxxx" } },
        { name: "address", label: "العنوان (للسحب المنزلي)", value: b.address },
        { name: "at", label: "الميعاد", type: "datetime-local", required: true, value: L.toLocalInput(at) },
        { name: "tests", label: "التحاليل المطلوبة", type: "textarea", value: b.tests },
        { name: "assigned_to", label: "مين هيروح (للسحب المنزلي)", type: "select", value: b.assigned_to || "", options: staffOpts },
        { name: "notes", label: "ملاحظات", type: "textarea", value: b.notes }
      ], function (d) {
        var phone = L.digits(d.phone);
        if (!/^01[0125][0-9]{8}$/.test(phone)) return "رقم الموبايل لازم يكون ١١ رقم ويبدأ بـ 01.";
        if (d.kind === "home" && !d.address) return "اكتب العنوان للسحب المنزلي.";
        var row = { kind: d.kind, full_name: d.full_name, phone: phone, address: d.address || null, at: new Date(d.at).toISOString(), tests: d.tests || null, notes: d.notes || null, assigned_to: d.assigned_to || null };
        var q = b.id ? sb.from("bookings").update(row).eq("id", b.id) : sb.from("bookings").insert(row);
        return q.then(errOr).then(function () { L.okPop(b.id ? "اتحفظ الحجز" : "تم تسجيل الحجز", [["المريض", d.full_name], ["الميعاد", fmtDate(row.at, true)]]); bkDay = d.at.slice(0, 10); L.VIEWS.bookings(); });
      }, "حفظ الحجز");
    });
  }
  function startVisitFrom(b) {
    L.go("new");
    var f = $("#newForm");
    f.phone.value = b.phone; f.phone.dispatchEvent(new Event("input"));
    setTimeout(function () {
      if (!f.full_name.value) f.full_name.value = b.full_name;
      if (b.address && !f.address.value) f.address.value = b.address;
      if (b.notes) f.notes.value = b.notes;
      f.dataset.booking = b.id;
    }, 600);
    if (b.tests) toast("التحاليل المطلوبة: " + b.tests);
  }
  // link the booking to the new visit after save
  document.addEventListener("lab:visit-saved", function (e) {
    var f = $("#newForm"), id = f && f.dataset.booking; if (!id) return;
    delete f.dataset.booking;
    sb.from("bookings").update({ order_id: e.detail.order_id, status: "done" }).eq("id", id).then(function () {});
  });

  /* ================= HIDDEN VISITS ================= */
  L.VIEWS.hidden = function () {
    var box = body("hidden");
    pageHead(box, "الزيارات المخفية", "الزيارات دي مش بتظهر في القوايم ولا في الرئيسية. تقدر ترجّعها في أي وقت.");
    var wrap = h("div"); box.appendChild(wrap);
    sb.from("orders").select("id,code,created_at,net,status,patients!inner(full_name,phone)").eq("hidden", true).order("created_at", { ascending: false }).limit(300).then(function (r) {
      if (r.error) return fail(wrap, r.error);
      if (!r.data.length) { wrap.appendChild(emptyP("مفيش زيارات مخفية.")); return; }
      wrap.appendChild(tableOf(["الكود", "المريض", "التاريخ", "الصافي", "الحالة", ""], r.data.map(function (o) {
        return h("tr", null, h("td", { dir: "ltr" }, o.code), h("td", null, o.patients.full_name), h("td", null, fmtDate(o.created_at)), h("td", null, money(o.net)), h("td", null, L.STATUS_AR[o.status]),
          h("td", null, h("div", { class: "row-btns" }, btn("فتح", null, function () { L.go("visit/" + o.id); }, "btn--sm btn--ghost"),
            btn("إظهار", "eyeoff", function () { sb.from("orders").update({ hidden: false }).eq("id", o.id).then(function (x) { if (x.error) toast(errText(x.error), true); else { toast("الزيارة رجعت تظهر."); L.VIEWS.hidden(); } }); }, "btn--sm btn--primary"))));
      })));
    });
  };

  /* ================= FOLLOW-UP MESSAGES ================= */
  var FU = [
    ["hba1c", "السكر التراكمي", 90], ["lipid", "دهون الدم", 180], ["tsh", "الغدة الدرقية", 180], ["vitd", "فيتامين د", 90],
    ["ferritin", "مخزون الحديد", 90], ["cbc", "صورة الدم", 180], ["creat", "وظائف الكلى", 180], ["alt", "وظائف الكبد", 180], ["psa", "البروستاتا", 365], ["uric", "حمض اليوريك", 180]
  ];
  L.VIEWS.followup = function () {
    var box = body("followup");
    pageHead(box, "رسايل المتابعة", "مرضى جه ميعاد إعادة تحاليلهم. ابعتلهم رسالة تذكير بضغطة.");
    box.appendChild(h("p", { class: "hint" }, "المدد: " + FU.map(function (x) { return x[1] + " كل " + (x[2] >= 365 ? "سنة" : Math.round(x[2] / 30) + " شهور"); }).join("، ") + "."));
    var wrap = h("div"); box.appendChild(wrap);
    var since = new Date(Date.now() - 400 * 86400000).toISOString();
    sb.from("order_tests").select("test_key,orders!inner(id,created_at,status,patient_id,patients!inner(id,full_name,phone))")
      .in("test_key", FU.map(function (x) { return x[0]; })).gte("orders.created_at", since).neq("orders.status", "cancelled").limit(10000).then(function (r) {
        if (r.error) return fail(wrap, r.error);
        var last = {};
        r.data.forEach(function (x) {
          var k = x.orders.patient_id + "|" + x.test_key;
          if (!last[k] || last[k].orders.created_at < x.orders.created_at) last[k] = x;
        });
        var per = {};
        Object.keys(last).forEach(function (k) {
          var x = last[k], fu = FU.filter(function (f) { return f[0] === x.test_key; })[0];
          var days = Math.floor((Date.now() - new Date(x.orders.created_at)) / 86400000);
          if (days < fu[2] || days > fu[2] + 60) return;
          var p = x.orders.patients;
          (per[p.id] = per[p.id] || { p: p, items: [] }).items.push({ name: fu[1], at: x.orders.created_at });
        });
        var rows = Object.keys(per).map(function (k) { return per[k]; });
        if (!rows.length) { wrap.appendChild(emptyP("مفيش مرضى عليهم إعادة دلوقتي.")); return; }
        wrap.appendChild(tableOf(["المريض", "التحاليل اللي عليها إعادة", "آخر مرة", ""], rows.map(function (x) {
          var names = x.items.map(function (i) { return i.name; });
          var msg = "أهلاً " + x.p.full_name.split(" ")[0] + "، معاك معمل الراعي الصالح. جه ميعاد إعادة تحليل " + names.join(" و") +
            " اللي عملته عندنا. تقدر تيجي في أي وقت من ٩ الصبح لـ ٩ بالليل (ما عدا الأحد)، أو تحجز سحب من البيت. نتمنالك دوام الصحة.";
          return h("tr", null, h("td", null, h("b", null, x.p.full_name), h("small", { class: "muted", dir: "ltr" }, " " + x.p.phone)),
            h("td", null, names.join("، ")), h("td", null, fmtDate(x.items[0].at)),
            h("td", null, h("a", { class: "btn btn--sm btn--wa", target: "_blank", rel: "noopener", href: L.waTo(x.p.phone, msg) }, "ابعت تذكير")));
        })));
      });
  };

  /* ================= TREASURY ================= */
  var tDay = null;
  L.VIEWS.treasury = function () {
    var box = body("treasury");
    tDay = tDay || M.dayInput();
    var day = h("input", { type: "date", value: tDay, "aria-label": "اليوم" });
    pageHead(box, "الخزينة", "الإيرادات والمصروفات اليومية", [btn("مصروف جديد", "plus", function () { expenseDialog(); }, "btn--primary"), btn("طباعة", "print", function () { window.print(); })]);
    box.appendChild(h("div", { class: "filters" }, h("label", { class: "inline" }, h("span", null, "اليوم"), day), btn("النهارده", null, function () { tDay = M.dayInput(); L.VIEWS.treasury(); }, "btn--ghost btn--sm")));
    day.addEventListener("change", function () { tDay = day.value || M.dayInput(); L.VIEWS.treasury(); });
    var kp = h("div", { class: "kpis" }), wrap = h("div", { class: "grid2 grid2--top" }), dueWrap = h("div"); box.appendChild(kp); box.appendChild(wrap); box.appendChild(dueWrap);
    var from = new Date(tDay + "T00:00:00"), to = new Date(from.getTime() + 86400000);
    Promise.all([
      sb.from("payments").select("id,amount,method,at,orders(id,code,patients(full_name)),staff:by_staff(full_name)").gte("at", from.toISOString()).lt("at", to.toISOString()).order("at"),
      sb.from("expenses").select("id,category,amount,note,created_at,staff:by_staff(full_name)").eq("day", tDay).order("created_at")
    ]).then(function (r) {
      if (r[0].error) return fail(box, r[0].error);
      var pays = r[0].data, exps = r[1].data || [];
      var inc = pays.reduce(function (s, x) { return s + Number(x.amount); }, 0), out = exps.reduce(function (s, x) { return s + Number(x.amount); }, 0);
      var byM = {}; pays.forEach(function (x) { byM[x.method] = (byM[x.method] || 0) + Number(x.amount); });
      var cash = byM.cash || 0;
      kp.appendChild(kpi("الإيرادات", money(inc), pays.length + " عملية دفع", "green", "cash"));
      kp.appendChild(kpi("المصروفات", money(out), exps.length + " مصروف", "pink", "wallet"));
      kp.appendChild(kpi("الصافي", money(inc - out), "", "blue", "trend"));
      kp.appendChild(kpi("الكاش في الدرج", money(cash - out), "نقدي " + money(cash) + " − مصروفات", "amber", "wallet"));
      var methods = Object.keys(byM).map(function (k) { return M.PAY_AR[k] + ": " + money(byM[k]); }).join(" • ");
      wrap.appendChild(h("div", { class: "panel" }, h("h2", null, "الإيرادات"), methods ? h("p", { class: "muted" }, methods) : null,
        pays.length ? tableOf(["الوقت", "المريض", "المبلغ", "الطريقة", "الموظف"], pays.map(function (x) {
          return h("tr", { class: x.orders ? "rowlink" : null, onclick: function () { if (x.orders) L.go("visit/" + x.orders.id); } },
            h("td", null, M.time(x.at)), h("td", null, x.orders ? x.orders.patients.full_name : "—"),
            h("td", { class: Number(x.amount) < 0 ? "neg" : null }, money(x.amount)), h("td", null, M.PAY_AR[x.method] || x.method), h("td", null, x.staff ? x.staff.full_name : "—"));
        })) : emptyP("مفيش مدفوعات في اليوم ده.")));
      wrap.appendChild(h("div", { class: "panel" }, h("h2", null, "المصروفات"),
        exps.length ? tableOf(["البند", "المبلغ", "ملاحظة", "الموظف", ""], exps.map(function (x) {
          return h("tr", null, h("td", null, M.EXP_AR[x.category] || x.category), h("td", null, money(x.amount)), h("td", null, x.note || ""), h("td", null, x.staff ? x.staff.full_name : "—"),
            h("td", null, L.isAdmin() ? h("button", { type: "button", class: "x", "aria-label": "امسح المصروف", onclick: function () {
              if (!confirm("تمسح المصروف ده؟")) return;
              sb.from("expenses").delete().eq("id", x.id).then(function (d) { if (d.error) toast(errText(d.error), true); else L.VIEWS.treasury(); });
            } }, "×") : null));
        })) : emptyP("مفيش مصروفات في اليوم ده.")));
    });
    // outstanding balances
    sb.from("orders").select("id,code,net,paid,created_at,patients!inner(full_name,phone)").neq("status", "cancelled").order("created_at", { ascending: false }).limit(2000).then(function (r) {
      if (r.error) return;
      var due = r.data.filter(function (o) { return Number(o.net) > Number(o.paid); });
      if (!due.length) return;
      var total = due.reduce(function (s, o) { return s + Number(o.net) - Number(o.paid); }, 0);
      dueWrap.appendChild(h("div", { class: "panel" }, h("h2", null, "باقي على المرضى (" + due.length + " زيارة • " + money(total) + ")"),
        tableOf(["الكود", "المريض", "التاريخ", "الباقي", ""], due.slice(0, 100).map(function (o) {
          return h("tr", null, h("td", { dir: "ltr" }, o.code), h("td", null, o.patients.full_name), h("td", null, fmtDate(o.created_at)), h("td", { class: "neg" }, money(Number(o.net) - Number(o.paid))),
            h("td", null, btn("تحصيل", "cash", function () { L.go("visit/" + o.id); }, "btn--sm btn--ghost")));
        }))));
    });
  };
  function expenseDialog() {
    L.formDialog("مصروف جديد", [
      { name: "category", label: "البند", type: "select", value: "supplies", options: Object.keys(M.EXP_AR).map(function (k) { return [k, M.EXP_AR[k]]; }) },
      { name: "amount", label: "المبلغ", type: "number", required: true, attrs: { min: 1, step: 1, inputmode: "numeric" } },
      { name: "day", label: "اليوم", type: "date", value: tDay || M.dayInput() },
      { name: "note", label: "ملاحظة", type: "textarea" }
    ], function (d) {
      if (num(d.amount) <= 0) return "اكتب المبلغ.";
      return sb.from("expenses").insert({ category: d.category, amount: num(d.amount), day: d.day || M.dayInput(), note: d.note || null }).then(errOr).then(function () {
        L.okPop("تم تسجيل المصروف", [["المبلغ", money(d.amount)]]); tDay = d.day || tDay; L.VIEWS.treasury();
      });
    }, "حفظ");
  }

  /* ================= FINANCE REPORT ================= */
  var fFrom = null, fTo = null;
  L.VIEWS.finance = function () {
    var box = body("finance");
    var now = new Date();
    fFrom = fFrom || M.dayInput(new Date(now.getFullYear(), now.getMonth(), 1)); fTo = fTo || M.dayInput();
    var a = h("input", { type: "date", value: fFrom, "aria-label": "من" }), b = h("input", { type: "date", value: fTo, "aria-label": "لحد" });
    pageHead(box, "التقارير المالية", "الإيراد والخصومات والمصروفات وأكتر التحاليل", [btn("طباعة", "print", function () { window.print(); })]);
    box.appendChild(h("div", { class: "filters" }, h("label", { class: "inline" }, h("span", null, "من"), a), h("label", { class: "inline" }, h("span", null, "لحد"), b),
      btn("عرض", null, function () { fFrom = a.value; fTo = b.value; L.VIEWS.finance(); }, "btn--primary btn--sm")));
    var kp = h("div", { class: "kpis" }), wrap = h("div", { class: "grid2 grid2--top" }); box.appendChild(kp); box.appendChild(wrap);
    var from = new Date(fFrom + "T00:00:00"), to = new Date(new Date(fTo + "T00:00:00").getTime() + 86400000);
    Promise.all([
      sb.from("orders").select("id,total,discount,net,paid,account_type,account_name,doctor_id,discount_code,order_tests(name,test_key,price)").gte("created_at", from.toISOString()).lt("created_at", to.toISOString()).neq("status", "cancelled").limit(10000),
      sb.from("payments").select("amount,method").gte("at", from.toISOString()).lt("at", to.toISOString()).limit(20000),
      sb.from("expenses").select("amount,category").gte("day", fFrom).lte("day", fTo).limit(5000)
    ]).then(function (r) {
      if (r[0].error) return fail(box, r[0].error);
      var os = r[0].data, pays = r[1].data || [], exps = r[2].data || [];
      function sum(a, k) { return a.reduce(function (s, x) { return s + Number(x[k] || 0); }, 0); }
      var gross = sum(os, "total"), disc = sum(os, "discount"), net = sum(os, "net"), coll = sum(pays, "amount"), out = sum(exps, "amount");
      kp.appendChild(kpi("الإجمالي قبل الخصم", money(gross), os.length + " زيارة", "blue", "chart"));
      kp.appendChild(kpi("الخصومات", money(disc), gross ? Math.round(disc * 100 / gross) + "% من الإجمالي" : "", "pink", "percent"));
      kp.appendChild(kpi("المحصّل فعلاً", money(coll), "الباقي على المرضى " + money(Math.max(net - sum(os, "paid"), 0)), "green", "cash"));
      kp.appendChild(kpi("الربح بعد المصروفات", money(coll - out), "مصروفات " + money(out), "amber", "trend"));
      function group(list, keyFn, valFn) { var m = {}; list.forEach(function (x) { var k = keyFn(x); if (k == null) return; m[k] = m[k] || { n: 0, v: 0 }; m[k].n++; m[k].v += valFn(x); }); return Object.keys(m).map(function (k) { return { k: k, n: m[k].n, v: m[k].v }; }).sort(function (a, b) { return b.v - a.v; }); }
      var tests = []; os.forEach(function (o) { o.order_tests.forEach(function (t) { tests.push(t); }); });
      var top = group(tests, function (t) { return t.name; }, function (t) { return Number(t.price); }).slice(0, 15);
      wrap.appendChild(h("div", { class: "panel" }, h("h2", null, "أكتر التحاليل إيراداً"), top.length ? tableOf(["التحليل", "العدد", "الإيراد"], top.map(function (x) { return h("tr", null, h("td", null, x.k), h("td", null, String(x.n)), h("td", null, money(x.v))); })) : emptyP("مفيش بيانات.")));
      var acc = group(os, function (o) { return L.ACCOUNT_AR[o.account_type] + (o.account_name ? " — " + o.account_name : ""); }, function (o) { return Number(o.net); });
      wrap.appendChild(h("div", { class: "panel" }, h("h2", null, "حسب نوع الحساب"), tableOf(["الحساب", "الزيارات", "الصافي"], acc.map(function (x) { return h("tr", null, h("td", null, x.k), h("td", null, String(x.n)), h("td", null, money(x.v))); }))));
      var pm = group(pays, function (p) { return M.PAY_AR[p.method] || p.method; }, function (p) { return Number(p.amount); });
      wrap.appendChild(h("div", { class: "panel" }, h("h2", null, "حسب طريقة الدفع"), pm.length ? tableOf(["الطريقة", "العمليات", "المبلغ"], pm.map(function (x) { return h("tr", null, h("td", null, x.k), h("td", null, String(x.n)), h("td", null, money(x.v))); })) : emptyP("مفيش مدفوعات.")));
      var ex = group(exps, function (e) { return M.EXP_AR[e.category] || e.category; }, function (e) { return Number(e.amount); });
      wrap.appendChild(h("div", { class: "panel" }, h("h2", null, "المصروفات حسب البند"), ex.length ? tableOf(["البند", "العدد", "المبلغ"], ex.map(function (x) { return h("tr", null, h("td", null, x.k), h("td", null, String(x.n)), h("td", null, money(x.v))); })) : emptyP("مفيش مصروفات.")));
      var codes = group(os.filter(function (o) { return o.discount_code; }), function (o) { return o.discount_code; }, function (o) { return Number(o.discount); });
      if (codes.length) wrap.appendChild(h("div", { class: "panel" }, h("h2", null, "أكواد الخصم المستخدمة"), tableOf(["الكود", "مرات الاستخدام", "إجمالي الخصم"], codes.map(function (x) { return h("tr", null, h("td", { dir: "ltr" }, x.k), h("td", null, String(x.n)), h("td", null, money(x.v))); }))));
    });
  };

  /* ================= DISCOUNT CODES ================= */
  L.VIEWS.codes = function () {
    var box = body("codes");
    pageHead(box, "أكواد الخصم", "كود للحملات أو العملاء المميزين. الكود بيتكتب في تسجيل الزيارة.", [btn("كود جديد", "plus", function () { codeDialog(); }, "btn--primary")]);
    var wrap = h("div"); box.appendChild(wrap);
    sb.from("discount_codes").select("*").order("created_at", { ascending: false }).then(function (r) {
      if (r.error) return fail(wrap, r.error);
      if (!r.data.length) { wrap.appendChild(emptyP("لسه مفيش أكواد.")); return; }
      wrap.appendChild(tableOf(["الكود", "الخصم", "ساري لحد", "الاستخدام", "الحالة", ""], r.data.map(function (c) {
        return h("tr", null, h("td", { dir: "ltr" }, h("b", null, c.code)), h("td", null, c.kind === "pct" ? c.value + "%" : money(c.value)),
          h("td", null, c.valid_until ? fmtDate(c.valid_until) : "مفتوح"), h("td", null, c.uses + (c.max_uses ? " / " + c.max_uses : "")),
          h("td", null, h("span", { class: "pill pill--" + (c.active ? "ok" : "bad") }, c.active ? "شغال" : "موقوف")),
          h("td", null, h("div", { class: "row-btns" }, btn("تعديل", null, function () { codeDialog(c); }, "btn--sm btn--ghost"),
            btn(c.active ? "إيقاف" : "تشغيل", null, function () { sb.from("discount_codes").update({ active: !c.active }).eq("code", c.code).then(function (x) { if (x.error) toast(errText(x.error), true); else L.VIEWS.codes(); }); }, "btn--sm btn--ghost"))));
      })));
    });
  };
  function codeDialog(c) {
    c = c || {};
    L.formDialog(c.code ? "تعديل الكود " + c.code : "كود خصم جديد", [
      { name: "code", label: "الكود (حروف إنجليزي وأرقام)", required: true, value: c.code, attrs: { dir: "ltr", maxlength: 20, readonly: c.code ? true : null, placeholder: "EID10" } },
      { name: "kind", label: "نوع الخصم", type: "select", value: c.kind || "pct", options: [["pct", "نسبة %"], ["amount", "مبلغ ثابت"]] },
      { name: "value", label: "القيمة", type: "number", required: true, value: c.value, attrs: { min: 1, step: 1 } },
      { name: "valid_until", label: "ساري لحد (اختياري)", type: "date", value: c.valid_until },
      { name: "max_uses", label: "أقصى عدد استخدام (اختياري)", type: "number", value: c.max_uses, attrs: { min: 1, step: 1 } },
      { name: "note", label: "ملاحظة", value: c.note }
    ], function (d) {
      var code = d.code.toUpperCase();
      if (!/^[A-Z0-9_-]{2,20}$/.test(code)) return "الكود لازم يكون حروف إنجليزي أو أرقام (من ٢ لـ ٢٠).";
      if (d.kind === "pct" && num(d.value) > 100) return "النسبة مينفعش تزيد عن ١٠٠٪.";
      var row = { kind: d.kind, value: num(d.value), valid_until: d.valid_until || null, max_uses: d.max_uses ? parseInt(d.max_uses, 10) : null, note: d.note || null };
      var q = c.code ? sb.from("discount_codes").update(row).eq("code", c.code) : sb.from("discount_codes").insert(Object.assign({ code: code }, row));
      return q.then(errOr).then(function () { L.okPop("اتحفظ الكود", [["الكود", code]]); L.VIEWS.codes(); });
    });
  }

  /* ================= OFFERS ================= */
  L.VIEWS.offers = function () {
    var box = body("offers");
    pageHead(box, "العروض والباقات", "حط سعر عرض لأي مجموعة تحاليل لمدة محددة. السعر بيتطبق لوحده في تسجيل الزيارة.", [btn("مجموعات التحاليل", "layers", function () { L.go("groups"); })]);
    var wrap = h("div"); box.appendChild(wrap);
    sb.from("test_groups").select("*").order("sort_order").order("name").then(function (r) {
      if (r.error) return fail(wrap, r.error);
      if (!r.data.length) { wrap.appendChild(emptyP("لسه مفيش مجموعات. اعمل مجموعة من «التحاليل والمجموعات» الأول.")); return; }
      var today = M.dayInput();
      wrap.appendChild(tableOf(["المجموعة", "عدد التحاليل", "السعر العادي", "سعر العرض", "لحد", "الحالة", ""], r.data.map(function (g) {
        var full = (g.items || []).reduce(function (s, x) { return s + (x.key ? L.priceOf(x.key, x.price) : Number(x.price || 0)); }, 0);
        var on = g.offer_price != null && (!g.valid_until || g.valid_until >= today);
        return h("tr", null, h("td", null, h("b", null, g.name)), h("td", null, String((g.items || []).length)), h("td", null, money(full)),
          h("td", null, g.offer_price != null ? h("b", null, money(g.offer_price)) : "—"), h("td", null, g.valid_until ? fmtDate(g.valid_until) : g.offer_price != null ? "مفتوح" : "—"),
          h("td", null, g.offer_price != null ? h("span", { class: "pill pill--" + (on ? "ok" : "bad") }, on ? "شغال" : "خلص") : ""),
          h("td", null, h("div", { class: "row-btns" },
            btn(g.offer_price != null ? "تعديل العرض" : "عمل عرض", "tag", function () { offerDialog(g, full); }, "btn--sm btn--ghost"),
            g.offer_price != null ? btn("إلغاء", null, function () { sb.from("test_groups").update({ offer_price: null, valid_until: null }).eq("id", g.id).then(function (x) { if (x.error) toast(errText(x.error), true); else L.VIEWS.offers(); }); }, "btn--sm btn--ghost") : null)));
      })));
    });
  };
  function offerDialog(g, full) {
    L.formDialog("عرض على «" + g.name + "»", [
      { name: "note", type: "note", label: "السعر العادي " + money(full) + ". العرض بيتطبق لما كل تحاليل المجموعة تتضاف مع بعض." },
      { name: "offer_price", label: "سعر العرض", type: "number", required: true, value: g.offer_price, attrs: { min: 0, step: 1 } },
      { name: "valid_until", label: "لحد يوم (اختياري)", type: "date", value: g.valid_until }
    ], function (d) {
      return sb.from("test_groups").update({ offer_price: num(d.offer_price), valid_until: d.valid_until || null }).eq("id", g.id).then(errOr).then(function () { L.okPop("اتحفظ العرض", [["السعر", money(d.offer_price)]]); L.VIEWS.offers(); });
    });
  }

  /* ================= PRICE LISTS ================= */
  L.VIEWS.pricelists = function () {
    var box = body("pricelists");
    pageHead(box, "قوايم الأسعار", "أسعار خاصة للمعامل اللي بتبعت عينات وللتعاقدات. اربط القايمة بالجهة من «جهات التعاقد».", [btn("قايمة جديدة", "plus", function () {
      L.formDialog("قايمة أسعار جديدة", [{ name: "name", label: "اسم القايمة", required: true }, { name: "pct", label: "خصم على الأسعار العادية % (اختياري)", type: "number", attrs: { min: 0, max: 90, step: 1 } }], function (d) {
        return sb.from("price_lists").insert({ name: d.name }).select("id").single().then(errOr).then(function (r) {
          var pct = num(d.pct); if (!(pct > 0)) return;
          var rows = L.TESTS.filter(function (t) { return t.price; }).map(function (t) { return { list_id: r.data.id, test_key: t.id, price: Math.round(t.price * (100 - pct) / 100) }; });
          return rows.length ? sb.from("price_list_items").insert(rows).then(errOr) : null;
        }).then(function () { L.okPop("اتعملت القايمة", [["الاسم", d.name]]); L.VIEWS.pricelists(); });
      });
    }, "btn--primary")]);
    var wrap = h("div"); box.appendChild(wrap);
    sb.from("price_lists").select("id,name,active,price_list_items(count)").order("name").then(function (r) {
      if (r.error) return fail(wrap, r.error);
      if (!r.data.length) { wrap.appendChild(emptyP("لسه مفيش قوايم أسعار.")); return; }
      wrap.appendChild(tableOf(["القايمة", "عدد التحاليل", ""], r.data.map(function (pl) {
        var n = pl.price_list_items && pl.price_list_items[0] ? pl.price_list_items[0].count : 0;
        return h("tr", null, h("td", null, h("b", null, pl.name)), h("td", null, String(n)),
          h("td", null, h("div", { class: "row-btns" }, btn("الأسعار", "tag", function () { editList(pl); }, "btn--sm btn--ghost"),
            btn("مسح", null, function () { if (confirm("تمسح قايمة «" + pl.name + "»؟")) sb.from("price_lists").delete().eq("id", pl.id).then(function (x) { if (x.error) toast(errText(x.error), true); else L.VIEWS.pricelists(); }); }, "btn--sm btn--ghost"))));
      })));
    });
  };
  function editList(pl) {
    sb.from("price_list_items").select("test_key,price").eq("list_id", pl.id).then(function (r) {
      if (r.error) { toast(errText(r.error), true); return; }
      var cur = {}; r.data.forEach(function (x) { cur[x.test_key] = Number(x.price); });
      var q = h("input", { type: "search", placeholder: "ابحث عن تحليل…", "aria-label": "بحث" });
      var tb = h("tbody"), box = h("div", { class: "plist" }, q, h("div", { class: "table-wrap plist__table" }, h("table", { class: "table" }, h("thead", null, h("tr", null, h("th", null, "التحليل"), h("th", null, "العادي"), h("th", null, "في القايمة"))), tb)));
      function render() {
        var t = L.norm(q.value); tb.innerHTML = "";
        L.TESTS.filter(function (x) { return !t || x._n.indexOf(t) > -1; }).slice(0, 120).forEach(function (x) {
          var inp = h("input", { type: "number", min: 0, step: 1, value: cur[x.id] != null ? cur[x.id] : "", placeholder: "زي العادي", "aria-label": "سعر " + x.code });
          inp.addEventListener("change", function () {
            var v = inp.value === "" ? null : num(inp.value);
            var op = v == null ? sb.from("price_list_items").delete().eq("list_id", pl.id).eq("test_key", x.id) : sb.from("price_list_items").upsert({ list_id: pl.id, test_key: x.id, price: v });
            op.then(function (s) { if (s.error) { toast(errText(s.error), true); return; } if (v == null) delete cur[x.id]; else cur[x.id] = v; inp.classList.add("is-saved"); setTimeout(function () { inp.classList.remove("is-saved"); }, 900); });
          });
          tb.appendChild(h("tr", null, h("td", null, h("b", { dir: "ltr" }, x.code), " ", x.ar), h("td", null, x.price ? money(x.price) : "—"), h("td", null, inp)));
        });
      }
      q.addEventListener("input", render); render();
      L.infoDialog("أسعار «" + pl.name + "»", box);
    });
  }

  /* ================= PARTNERS ================= */
  L.VIEWS.partners = function () {
    var box = body("partners");
    pageHead(box, "جهات التعاقد والمعامل", "المعامل اللي بتبعت عينات (Lab to Lab) والشركات المتعاقدة", L.isAdmin() ? [btn("جهة جديدة", "plus", function () { partnerDialog(); }, "btn--primary")] : null);
    var wrap = h("div"); box.appendChild(wrap);
    var since = new Date(Date.now() - 31 * 86400000).toISOString();
    Promise.all([
      sb.from("partners").select("*,price_lists(name)").order("kind").order("name"),
      sb.from("orders").select("account_type,account_name,net,paid").in("account_type", ["lab", "contract"]).neq("status", "cancelled").limit(10000),
      sb.from("orders").select("account_type,account_name").in("account_type", ["lab", "contract"]).gte("created_at", since).neq("status", "cancelled").limit(10000)
    ]).then(function (r) {
      if (r[0].error) return fail(wrap, r[0].error);
      var bal = {}, month = {};
      (r[1].data || []).forEach(function (o) { var k = o.account_type + "|" + o.account_name; bal[k] = (bal[k] || 0) + Number(o.net) - Number(o.paid); });
      (r[2].data || []).forEach(function (o) { var k = o.account_type + "|" + o.account_name; month[k] = (month[k] || 0) + 1; });
      if (!r[0].data.length) { wrap.appendChild(emptyP("لسه مفيش جهات.")); return; }
      wrap.appendChild(tableOf(["الجهة", "النوع", "قايمة الأسعار", "الدفع", "زيارات آخر شهر", "الباقي عليها", ""], r[0].data.map(function (p) {
        var k = p.kind + "|" + p.name;
        return h("tr", { class: p.active ? null : "is-off" }, h("td", null, h("b", null, p.name), p.phone ? h("small", { class: "muted", dir: "ltr" }, " " + p.phone) : null),
          h("td", null, p.kind === "lab" ? "معمل لمعمل" : "تعاقد"), h("td", null, p.price_lists ? p.price_lists.name : "الأسعار العادية"),
          h("td", null, p.terms === "credit" ? "آجل" : "كاش"), h("td", null, String(month[k] || 0)), h("td", { class: bal[k] > 0 ? "neg" : null }, money(bal[k] || 0)),
          h("td", null, L.isAdmin() ? btn("تعديل", null, function () { partnerDialog(p); }, "btn--sm btn--ghost") : null));
      })));
    });
  };
  function partnerDialog(p) {
    p = p || {};
    sb.from("price_lists").select("id,name").order("name").then(function (r) {
      L.formDialog(p.id ? "تعديل " + p.name : "جهة جديدة", [
        { name: "kind", label: "النوع", type: "select", value: p.kind || "lab", options: [["lab", "معمل لمعمل"], ["contract", "تعاقد"]] },
        { name: "name", label: "الاسم", required: true, value: p.name },
        { name: "phone", label: "الموبايل", value: p.phone, attrs: { dir: "ltr", inputmode: "tel" } },
        { name: "price_list_id", label: "قايمة الأسعار", type: "select", value: p.price_list_id || "", options: [["", "الأسعار العادية"]].concat((r.data || []).map(function (x) { return [x.id, x.name]; })) },
        { name: "terms", label: "طريقة الدفع", type: "select", value: p.terms || "cash", options: [["cash", "كاش"], ["credit", "آجل (حساب آخر الشهر)"]] },
        { name: "active", label: "شغالة", type: "checkbox", value: p.id ? p.active : true },
        { name: "notes", label: "ملاحظات", type: "textarea", value: p.notes }
      ], function (d) {
        var row = { kind: d.kind, name: d.name, phone: d.phone || null, price_list_id: d.price_list_id ? Number(d.price_list_id) : null, terms: d.terms, active: d.active, notes: d.notes || null };
        var q = p.id ? sb.from("partners").update(row).eq("id", p.id) : sb.from("partners").insert(row);
        return q.then(errOr).then(function () { L.okPop("اتحفظت الجهة", [["الاسم", d.name]]); L.loadPartners(); L.VIEWS.partners(); });
      });
    });
  }

  /* ================= INVENTORY ================= */
  L.VIEWS.inventory = function () {
    var box = body("inventory");
    pageHead(box, "المخزن", "الكواشف والمستهلكات. الكمية بتنقص لوحدها مع كل تحليل مربوط بيها، واللي بيتعمل في معمل تاني بيخصم المستهلكات بس.", [
      btn("وارد / صرف", "swap", function () { moveDialog(); }, "btn--primary"),
      L.isAdmin() ? btn("صنف جديد", "plus", function () { itemDialog(); }) : null]);
    var kp = h("div", { class: "kpis" }), wrap = h("div"); box.appendChild(kp); box.appendChild(wrap);
    Promise.all([
      sb.from("inventory_items").select("*,test_consumption(test_key,qty)").order("name"),
      sb.from("inventory_moves").select("id,delta,reason,note,at,inventory_items(name,unit),staff:by_staff(full_name)").order("at", { ascending: false }).limit(30)
    ]).then(function (r) {
      if (r[0].error) return fail(wrap, r[0].error);
      var items = r[0].data, low = items.filter(function (x) { return x.active && Number(x.qty) <= Number(x.min_qty); });
      kp.appendChild(kpi("الأصناف", items.length, "", "blue", "box"));
      kp.appendChild(kpi("قرّب يخلص", low.length, low.slice(0, 2).map(function (x) { return x.name; }).join("، "), low.length ? "pink" : "green", "alert"));
      wrap.appendChild(h("div", { class: "panel" }, items.length ? tableOf(["الصنف"].concat(L.hasOut() ? ["النوع"] : [], ["الكمية", "حد الطلب", "مربوط بـ", ""]), items.map(function (it) {
        var isLow = Number(it.qty) <= Number(it.min_qty);
        return h("tr", { class: it.active ? null : "is-off" }, h("td", null, h("b", null, it.name)), it.kind ? h("td", null, h("span", { class: "pill pill--" + (it.kind === "supply" ? "info" : "ok") }, KIND_AR[it.kind])) : L.hasOut() ? h("td", null, "—") : null,
          h("td", { class: isLow ? "neg" : null }, L.fmtNum ? L.fmtNum(it.qty) + " " + it.unit : it.qty + " " + it.unit, isLow ? h("span", { class: "pill pill--bad" }, "اطلب") : null),
          h("td", null, it.min_qty + " " + it.unit),
          h("td", { class: "tests-cell" }, (it.test_consumption || []).map(function (c) { var t = L.TEST_BY[c.test_key]; return (t ? t.code : c.test_key) + " × " + c.qty; }).join("، ") || "—"),
          h("td", null, h("div", { class: "row-btns" }, btn("وارد / صرف", null, function () { moveDialog(it); }, "btn--sm btn--ghost"),
            L.isAdmin() ? btn("تعديل", null, function () { itemDialog(it); }, "btn--sm btn--ghost") : null)));
      })) : emptyP("لسه مفيش أصناف. ضيف الكواشف والأنابيب والمستهلكات.")));
      var moves = r[1].data || [];
      var RS = { in: "وارد", use: "استهلاك تحليل", adjust: "تسوية جرد", waste: "هالك / منتهي" };
      if (moves.length) wrap.appendChild(h("div", { class: "panel" }, h("h2", null, "آخر الحركات"), tableOf(["الوقت", "الصنف", "الكمية", "النوع", "الموظف", "ملاحظة"], moves.map(function (m) {
        return h("tr", null, h("td", null, fmtDate(m.at, true)), h("td", null, m.inventory_items ? m.inventory_items.name : ""), h("td", { class: m.delta < 0 ? "neg" : null, dir: "ltr" }, (m.delta > 0 ? "+" : "") + m.delta),
          h("td", null, RS[m.reason] || m.reason), h("td", null, m.staff ? m.staff.full_name : "—"), h("td", null, m.note || ""));
      }))));
    });
  };
  var KIND_AR = { reagent: "محلول", supply: "مستهلك" };
  function itemDialog(it) {
    it = it || {};
    var cons = (it.test_consumption || []).map(function (c) { var t = L.TEST_BY[c.test_key]; return (t ? t.code : c.test_key) + "=" + c.qty; }).join(", ");
    L.formDialog(it.id ? "تعديل " + it.name : "صنف جديد", [
      { name: "name", label: "اسم الصنف", required: true, value: it.name },
      L.hasOut() ? { name: "kind", label: "النوع", type: "select", value: it.kind || "", options: (it.kind ? [] : [["", "— اختار —"]]).concat([["reagent", "محلول / كاشف (مايتخصمش لو التحليل في معمل تاني)"], ["supply", "مستهلك: أنابيب، سرنجات… (بيتخصم دايمًا)"]]) } : null,
      { name: "unit", label: "الوحدة", value: it.unit || "قطعة" },
      it.id ? null : { name: "qty", label: "الكمية الموجودة دلوقتي", type: "number", value: 0, attrs: { min: 0, step: "any" } },
      { name: "min_qty", label: "حد الطلب (نبّهني لما يوصل لـ)", type: "number", value: it.min_qty || 0, attrs: { min: 0, step: "any" } },
      { name: "cons", label: "بيتصرف مع تحاليل (اكتب كود التحليل = الكمية، وافصل بفاصلة). مثال: CBC=1, ESR=1", value: cons, attrs: { dir: "ltr" } },
      { name: "active", label: "شغال", type: "checkbox", value: it.id ? it.active : true }
    ].filter(Boolean), function (d) {
      var pairs = [], bad = [];
      testsList(d.cons).forEach(function (x) {
        var m = /^(.+?)\s*[=:×x*]\s*([0-9.]+)$/i.exec(x); var code = m ? m[1].trim() : x.trim();
        var t = L.TESTS.filter(function (y) { return y.code.toLowerCase() === code.toLowerCase() || y.id === code.toLowerCase(); })[0];
        if (!t) bad.push(code); else pairs.push({ test_key: t.id, qty: m ? Number(m[2]) : 1 });
      });
      if (bad.length) return "مش لاقي التحاليل دي: " + bad.join("، ");
      if (L.hasOut() && !d.kind) return "اختار نوع الصنف: محلول ولا مستهلك.";
      var row = { name: d.name, unit: d.unit || "قطعة", min_qty: num(d.min_qty), active: d.active };
      if (L.hasOut()) row.kind = d.kind;
      var q = it.id ? sb.from("inventory_items").update(row).eq("id", it.id).select("id").single() : sb.from("inventory_items").insert(row).select("id").single();
      return q.then(errOr).then(function (r) {
        var id = r.data.id, jobs = [sb.from("test_consumption").delete().eq("item_id", id)];
        return Promise.all(jobs).then(function () {
          var extra = [];
          if (pairs.length) extra.push(sb.from("test_consumption").insert(pairs.map(function (p) { return { item_id: id, test_key: p.test_key, qty: p.qty }; })));
          if (!it.id && num(d.qty) > 0) extra.push(sb.from("inventory_moves").insert({ item_id: id, delta: num(d.qty), reason: "in", note: "رصيد أول" }));
          return Promise.all(extra);
        }).then(function (rs) { rs.forEach(errOr); });
      }).then(function () { L.okPop("اتحفظ الصنف", [["الصنف", d.name]]); L.VIEWS.inventory(); });
    });
  }
  function moveDialog(it) {
    sb.from("inventory_items").select("id,name,unit").eq("active", true).order("name").then(function (r) {
      var items = r.data || [];
      if (!items.length) { toast("ضيف صنف الأول.", true); return; }
      L.formDialog("وارد / صرف من المخزن", [
        { name: "item_id", label: "الصنف", type: "select", value: it ? it.id : items[0].id, options: items.map(function (x) { return [x.id, x.name + " (" + x.unit + ")"]; }) },
        { name: "reason", label: "النوع", type: "select", value: "in", options: [["in", "وارد (اشتريت)"], ["waste", "هالك / منتهي"], ["adjust", "تسوية جرد (+ أو −)"]] },
        { name: "qty", label: "الكمية", type: "number", required: true, attrs: { step: "any" } },
        { name: "note", label: "ملاحظة (المورد، رقم الفاتورة…)" }
      ], function (d) {
        var q = num(d.qty); if (!q) return "اكتب الكمية.";
        var delta = d.reason === "in" ? Math.abs(q) : d.reason === "waste" ? -Math.abs(q) : q;
        return sb.from("inventory_moves").insert({ item_id: Number(d.item_id), delta: delta, reason: d.reason, note: d.note || null }).then(errOr).then(function () { L.okPop("اتسجلت الحركة", [["الكمية", (delta > 0 ? "+" : "") + delta]]); L.VIEWS.inventory(); });
      });
    });
  }

  /* ================= QUOTE ================= */
  var qLines = [];
  L.VIEWS.quote = function () {
    var box = body("quote");
    pageHead(box, "عرض سعر", "احسب سعر تحاليل لمريض أو جهة واطبعه أو ابعته واتساب", [btn("طباعة", "print", function () { if (!qLines.length) { toast("ضيف تحاليل الأول.", true); return; } document.body.classList.add("printing-quote"); window.print(); }), btn("مسح", null, function () { qLines = []; L.VIEWS.quote(); })]);
    var search = h("input", { type: "search", placeholder: "ابحث بالاسم أو الاختصار…", autocomplete: "off", "aria-label": "ابحث عن تحليل" });
    var list = h("ul", { class: "picker__list", hidden: true });
    var name = h("input", { placeholder: "اسم المريض أو الجهة (اختياري)", "aria-label": "الاسم" });
    var phone = h("input", { type: "tel", dir: "ltr", placeholder: "01xxxxxxxxx", "aria-label": "الموبايل" });
    var discount = h("input", { type: "number", min: 0, max: 100, step: 1, value: 0, "aria-label": "خصم %" });
    var tb = h("tbody"), sumEl = h("div", { class: "qsum" });
    var sheet = h("div", { class: "panel quote-sheet" },
      h("div", { class: "quote-head" }, h("img", { src: "../images/brand/emblem.png", alt: "", width: 48, height: 48 }), h("div", null, h("strong", null, "معمل الراعي الصالح للتحاليل الطبية"), h("small", null, "عرض سعر — " + new Date().toLocaleDateString("ar-EG")))),
      h("div", { class: "grid2 no-print" }, h("label", null, h("span", null, "الاسم"), name), h("label", null, h("span", null, "الموبايل"), phone)),
      h("p", { class: "quote-for" }),
      h("div", { class: "picker no-print" }, search, list),
      h("table", { class: "lines" }, h("thead", null, h("tr", null, h("th", null, "التحليل"), h("th", null, "السعر"), h("th", null, "التحضير"), h("th", null, ""))), tb),
      h("label", { class: "inline no-print" }, h("span", null, "خصم %"), discount), sumEl,
      h("p", { class: "muted quote-note" }, "الأسعار سارية وقت عرض السعر ومواعيد المعمل كل يوم من ٩ الصبح لـ ٩ بالليل ماعدا الأحد."),
      h("div", { class: "no-print" }, h("a", { class: "btn btn--wa", target: "_blank", rel: "noopener", id: "quoteWa" }, "ابعت واتساب")));
    box.appendChild(sheet);
    function render() {
      tb.innerHTML = "";
      qLines.forEach(function (t, i) {
        tb.appendChild(h("tr", null, h("td", null, h("b", { dir: "ltr" }, t.code), " ", t.ar), h("td", null, money(t.price || 0)),
          h("td", { class: "muted" }, (t.fast && t.fast !== "none" && window.TEST_FASTING[t.fast]) ? window.TEST_FASTING[t.fast].ar : ""),
          h("td", { class: "no-print" }, h("button", { type: "button", class: "x", "aria-label": "شيل " + t.code, onclick: function () { qLines.splice(i, 1); render(); } }, "×"))));
      });
      var total = qLines.reduce(function (s, t) { return s + (t.price || 0); }, 0), d = Math.round(total * Math.min(num(discount.value), 100) / 100);
      sumEl.innerHTML = "";
      sumEl.appendChild(h("dl", null, h("div", null, h("dt", null, "الإجمالي"), h("dd", null, money(total))), d ? h("div", null, h("dt", null, "خصم"), h("dd", null, "− " + money(d))) : null, h("div", { class: "is-big" }, h("dt", null, "المطلوب"), h("dd", null, money(total - d)))));
      sheet.querySelector(".quote-for").textContent = name.value ? "مقدّم إلى: " + name.value : "";
      var msg = "معمل الراعي الصالح — عرض سعر\n" + qLines.map(function (t) { return "• " + t.code + " " + t.ar + ": " + money(t.price || 0); }).join("\n") + "\nالإجمالي: " + money(total) + (d ? "\nبعد الخصم: " + money(total - d) : "");
      var a = sheet.querySelector("#quoteWa"); a.href = L.waTo(L.digits(phone.value) || "", msg);
    }
    search.addEventListener("input", function () {
      var t = L.norm(search.value); list.innerHTML = "";
      if (!t) { list.hidden = true; return; }
      L.TESTS.filter(function (x) { return x._n.indexOf(t) > -1; }).slice(0, 12).forEach(function (x) {
        list.appendChild(h("li", { onmousedown: function (e) { e.preventDefault(); if (!qLines.some(function (y) { return y.id === x.id; })) qLines.push(x); search.value = ""; list.hidden = true; render(); } },
          h("b", null, x.code), " ", x.ar, x.price ? h("small", null, money(x.price)) : null));
      });
      list.hidden = !list.children.length;
    });
    search.addEventListener("blur", function () { setTimeout(function () { list.hidden = true; }, 150); });
    [name, phone, discount].forEach(function (x) { x.addEventListener("input", render); });
    render();
  };
  window.addEventListener("afterprint", function () { document.body.classList.remove("printing-quote"); });
})();
