/*
 * لوحة المعمل — Staff dashboard
 * Talks to Supabase directly with the logged-in user's token. Every permission
 * is enforced in the database (supabase/schema.sql), not here; hiding buttons
 * in this file is only for a tidy screen.
 */
(function () {
  "use strict";

  var LAB = window.LAB;
  var cfg = LAB.supabase || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  if (!cfg.url || !cfg.anonKey) { $("#setup").hidden = false; return; }

  var sb = window.supabase.createClient(cfg.url, cfg.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: "lab-staff-auth" }
  });

  var ROLE_AR = { admin: "المدير", reception: "استقبال", tech: "أخصائي / فني" };
  var STATUS_AR = { registered: "مستني النتيجة", ready: "النتيجة اترفعت", released: "اتبعتت للمريض", cancelled: "ملغية" };
  var me = null;
  var doctors = [];

  /* ---------------- helpers ---------------- */
  function h(tag, attrs) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === "text") n.textContent = v;
      else if (k === "class") n.className = v;
      else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      n.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
    }
    return n;
  }
  function money(n) { return Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 }) + " ج"; }
  function num(v) { var x = parseFloat(String(v).replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); })); return isFinite(x) ? x : 0; }
  function digits(v) { return String(v || "").replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); }).replace(/\D/g, ""); }
  function phone(v) {
    var d = digits(v);
    if (d.indexOf("0020") === 0) d = d.slice(4);
    else if (d.indexOf("20") === 0 && d.length === 12) d = d.slice(2);
    if (d.length === 10 && d[0] === "1") d = "0" + d;
    return d;
  }
  function validPhone(p) { return /^01[0125]\d{8}$/.test(p); }
  function waTo(p, text) { return "https://wa.me/2" + p + "?text=" + encodeURIComponent(text); }
  function fmtDate(iso, withTime) {
    var o = { timeZone: "Africa/Cairo", day: "numeric", month: "short", year: "numeric" };
    if (withTime) { o.hour = "numeric"; o.minute = "2-digit"; }
    return new Date(iso).toLocaleString("ar-EG-u-nu-latn", o);
  }
  function cairoMonth(d) {
    var p = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit" }).formatToParts(d || new Date());
    var y = p.find(function (x) { return x.type === "year"; }).value, m = p.find(function (x) { return x.type === "month"; }).value;
    return y + "-" + m;
  }
  function siteUrl(path) { return new URL("../" + path, location.href).href; }
  function norm(s) {
    return String(s || "").toLowerCase().replace(/[\u064B-\u0652\u0640]/g, "")
      .replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  }
  function errText(e) {
    var m = (e && (e.message || e.error_description || e.error)) || "حصلت مشكلة";
    if (/Invalid login credentials/i.test(m)) return "الإيميل أو كلمة السر غلط.";
    if (/row-level security|permission denied|42501/i.test(m)) return "مش مسموح لك بالعملية دي.";
    if (/Failed to fetch|NetworkError/i.test(m)) return "مفيش اتصال بالإنترنت. جرّب تاني.";
    if (/patients_phone_check/.test(m)) return "رقم الموبايل لازم يكون ١١ رقم ويبدأ بـ 01.";
    if (/duplicate key/.test(m)) return "البيان ده متسجل قبل كده.";
    return m;
  }
  function showErr(el, e) { el.textContent = typeof e === "string" ? e : errText(e); el.hidden = false; }
  var toastTimer;
  function toast(msg, bad) {
    var t = $("#toast"); t.textContent = msg; t.className = "toast" + (bad ? " toast--bad" : ""); t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 3500);
  }
  function busy(btn, on) { if (!btn) return; btn.disabled = on; btn.classList.toggle("is-busy", on); }
  function isAdmin() { return me && me.role === "admin"; }
  function canResults() { return me && (me.role === "admin" || me.role === "tech"); }

  /* Generic form dialog: fields = [{name,label,type,value,options,required,attrs}] */
  function formDialog(title, fields, onSubmit, okText) {
    var dlg = $("#formDlg"), body = $("#formDlgBody"), err = $("#formDlgError"), form = $("#formDlgForm");
    $("#formDlgTitle").textContent = title;
    $("#formDlgOk").textContent = okText || "حفظ";
    err.hidden = true; body.innerHTML = "";
    fields.forEach(function (f) {
      var input;
      if (f.type === "select") {
        input = h("select", { name: f.name });
        f.options.forEach(function (o) { input.appendChild(h("option", { value: o[0], selected: String(o[0]) === String(f.value) }, o[1])); });
      } else if (f.type === "textarea") {
        input = h("textarea", { name: f.name, rows: 3 }); input.value = f.value || "";
      } else if (f.type === "checkbox") {
        body.appendChild(h("label", { class: "check" }, h("input", { type: "checkbox", name: f.name, checked: !!f.value }), h("span", null, f.label)));
        return;
      } else if (f.type === "note") {
        body.appendChild(h("p", { class: "hint" }, f.label)); return;
      } else {
        input = h("input", Object.assign({ name: f.name, type: f.type || "text", required: f.required }, f.attrs || {}));
        if (f.value != null) input.value = f.value;
      }
      body.appendChild(h("label", null, h("span", null, f.label), input));
    });
    form.onsubmit = function (e) {
      e.preventDefault();
      var data = {};
      fields.forEach(function (f) {
        var el = form.elements[f.name]; if (!el) return;
        data[f.name] = f.type === "checkbox" ? el.checked : f.type === "file" ? el.files[0] : el.value.trim();
      });
      var ok = $("#formDlgOk"); busy(ok, true); err.hidden = true;
      Promise.resolve(onSubmit(data)).then(function (res) {
        busy(ok, false);
        if (res === false) return;
        if (typeof res === "string") { showErr(err, res); return; }
        dlg.close();
      }, function (e2) { busy(ok, false); showErr(err, e2); });
    };
    dlg.showModal();
    var first = body.querySelector("input,select,textarea"); if (first) first.focus();
  }
  function infoDialog(title, content) {
    $("#infoDlgTitle").textContent = title;
    var b = $("#infoDlgBody"); b.innerHTML = ""; b.appendChild(content);
    $("#infoDlg").showModal();
  }
  $$("dialog [data-close]").forEach(function (b) { b.addEventListener("click", function () { b.closest("dialog").close(); }); });

  /* ---------------- auth ---------------- */
  $("#loginForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target, err = $("#loginError"), btn = f.querySelector("button");
    err.hidden = true;
    if (!f.email.value || !f.password.value) { showErr(err, "اكتب الإيميل وكلمة السر."); return; }
    busy(btn, true);
    sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value }).then(function (r) {
      busy(btn, false);
      if (r.error) { showErr(err, r.error); return; }
      f.password.value = "";
      start(r.data.user);
    });
  });
  $("#logout").addEventListener("click", function () {
    sb.auth.signOut().then(function () { location.reload(); });
  });

  function showLogin() { $("#app").hidden = true; $("#login").hidden = false; $("#loginForm").email.focus(); }

  function start(user) {
    sb.from("staff").select("*").eq("id", user.id).maybeSingle().then(function (r) {
      if (r.error || !r.data || !r.data.active) {
        sb.auth.signOut();
        showLogin();
        showErr($("#loginError"), r.data && !r.data.active ? "الحساب ده موقوف. كلم مدير المعمل." : "الحساب ده مش متسجل كموظف. كلم مدير المعمل.");
        return;
      }
      me = r.data;
      $("#login").hidden = true; $("#app").hidden = false;
      $("#meName").textContent = me.full_name;
      $("#meRole").textContent = ROLE_AR[me.role];
      document.body.dataset.role = me.role;
      loadDoctors().then(function () { go(location.hash.slice(1) || "new"); checkBackup(); });
    });
  }

  sb.auth.getSession().then(function (r) {
    var s = r.data && r.data.session;
    if (s) start(s.user); else showLogin();
  });

  /* ---------------- navigation ---------------- */
  var VIEWS = { new: initNew, orders: loadOrders, doctors: renderDoctors, report: loadReport, staff: loadStaff, me: initMe };
  function go(view) {
    if (!VIEWS[view]) view = "new";
    var btn = $('.tabs [data-view="' + view + '"]');
    if (btn && btn.dataset.role === "admin" && !isAdmin()) view = "new";
    $$(".view").forEach(function (v) { v.hidden = v.id !== "v-" + view; });
    $$("[data-view]").forEach(function (b) { b.setAttribute("aria-current", b.dataset.view === view ? "page" : "false"); });
    if (location.hash.slice(1) !== view) history.replaceState(null, "", "#" + view);
    VIEWS[view]();
    window.scrollTo(0, 0);
  }
  $$("[data-view]").forEach(function (b) { b.addEventListener("click", function () { go(b.dataset.view); }); });

  /* ---------------- doctors data ---------------- */
  function loadDoctors() {
    var q = sb.from("doctors").select("*").order("name");
    return q.then(function (r) {
      doctors = r.data || [];
      if (!isAdmin()) return;
      return sb.from("doctor_rates").select("doctor_id,percent").then(function (rr) {
        var map = {}; (rr.data || []).forEach(function (x) { map[x.doctor_id] = x.percent; });
        doctors.forEach(function (d) { d.percent = map[d.id]; });
      });
    }).then(fillDoctorSelect);
  }
  function fillDoctorSelect(keep) {
    var sel = $("#doctorSelect"), cur = typeof keep === "string" ? keep : sel.value;
    sel.innerHTML = "";
    sel.appendChild(h("option", { value: "" }, "بدون دكتور (جاي لوحده)"));
    doctors.filter(function (d) { return d.active; }).forEach(function (d) {
      sel.appendChild(h("option", { value: d.id }, d.name + (d.specialty ? " – " + d.specialty : "")));
    });
    sel.value = cur || "";
  }

  /* ================= NEW VISIT ================= */
  var lines = [];
  var patientId = null;
  var newInit = false;
  TESTS.forEach(function (t) { t._n = norm([t.code, t.ar, t.en, (t.aka || []).join(" ")].join(" ")); });

  function initNew() {
    if (newInit) return; newInit = true;
    var f = $("#newForm");

    f.phone.addEventListener("input", function () {
      var p = phone(f.phone.value);
      patientId = null; $("#patientHint").hidden = true;
      var box = $("#matches"); box.hidden = true; box.innerHTML = "";
      if (!validPhone(p)) return;
      sb.from("patients").select("id,full_name,sex,birth_year").eq("phone", p).order("created_at").then(function (r) {
        if (phone(f.phone.value) !== p || !r.data || !r.data.length) return;
        box.appendChild(h("span", { class: "muted" }, "متسجل قبل كده على الرقم ده:"));
        r.data.forEach(function (pt) {
          box.appendChild(h("button", { type: "button", class: "chip", onclick: function () { pickPatient(pt); } }, pt.full_name));
        });
        box.appendChild(h("button", { type: "button", class: "chip chip--ghost", onclick: function () { pickPatient(null); } }, "مريض جديد على نفس الرقم"));
        box.hidden = false;
      });
    });
    function pickPatient(pt) {
      $("#matches").hidden = true;
      patientId = pt ? pt.id : null;
      f.full_name.value = pt ? pt.full_name : "";
      f.sex.value = pt && pt.sex || "";
      f.age.value = pt && pt.birth_year ? new Date().getFullYear() - pt.birth_year : "";
      [f.full_name, f.sex, f.age].forEach(function (x) { x.disabled = !!pt; });
      var hint = $("#patientHint");
      hint.textContent = pt ? "مريض متسجل: " + pt.full_name + " — هتتسجل الزيارة على ملفه." : "";
      hint.hidden = !pt;
      if (!pt) f.full_name.focus();
    }
    f.full_name.addEventListener("input", function () { if (patientId) pickPatient(null); });

    $("#quickDoctor").addEventListener("click", function () {
      formDialog("دكتور جديد", [
        { name: "name", label: "اسم الدكتور", required: true },
        { name: "specialty", label: "التخصص" },
        { name: "phone", label: "الموبايل", type: "tel", attrs: { dir: "ltr" } }
      ], function (d) {
        if (d.name.length < 2) return "اكتب اسم الدكتور.";
        return sb.from("doctors").insert({ name: d.name, specialty: d.specialty || null, phone: d.phone || null }).select().single().then(function (r) {
          if (r.error) throw r.error;
          doctors.push(r.data); doctors.sort(function (a, b) { return a.name.localeCompare(b.name, "ar"); });
          fillDoctorSelect(r.data.id);
          toast("اتضاف " + r.data.name + (isAdmin() ? ". حدد نسبته من صفحة الدكاترة." : ""));
        });
      }, "إضافة");
    });

    var search = $("#testSearch"), list = $("#testResults"), active = -1, shown = [];
    function renderResults() {
      var q = norm(search.value); list.innerHTML = ""; active = -1;
      if (!q) { list.hidden = true; return; }
      var words = q.split(" ");
      shown = TESTS.filter(function (t) { return words.every(function (w) { return t._n.indexOf(w) > -1; }); }).slice(0, 8);
      shown.forEach(function (t, i) {
        list.appendChild(h("li", { role: "option", id: "opt" + i, onmousedown: function (e) { e.preventDefault(); addTest(t); } },
          h("b", null, t.code), " ", t.ar, t.price ? h("small", null, money(t.price)) : null));
      });
      list.appendChild(h("li", { role: "option", class: "free", id: "opt" + shown.length, onmousedown: function (e) { e.preventDefault(); addFree(); } },
        "+ إضافة «" + search.value.trim() + "» كتحليل تاني"));
      list.hidden = false;
    }
    function move(d) {
      var items = $$("li", list); if (!items.length) return;
      active = (active + d + items.length) % items.length;
      items.forEach(function (li, i) { li.classList.toggle("is-active", i === active); });
      search.setAttribute("aria-activedescendant", "opt" + active);
    }
    function addTest(t) {
      if (lines.some(function (l) { return l.key === t.id; })) { toast("التحليل ده متضاف بالفعل"); return; }
      lines.push({ key: t.id, name: t.code + " – " + t.ar, price: t.price || 0 });
      search.value = ""; list.hidden = true; renderLines(true);
    }
    function addFree() {
      var name = search.value.trim(); if (!name) return;
      lines.push({ key: "", name: name, price: 0 });
      search.value = ""; list.hidden = true; renderLines(true);
    }
    search.addEventListener("input", renderResults);
    search.addEventListener("blur", function () { list.hidden = true; });
    search.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
      else if (e.key === "Enter") {
        e.preventDefault();
        if (active > -1 && active < shown.length) addTest(shown[active]);
        else if (active === shown.length || (search.value.trim() && !shown.length)) addFree();
        else if (shown.length) addTest(shown[0]);
      } else if (e.key === "Escape") { list.hidden = true; }
    });

    f.discount.addEventListener("input", sums);
    f.paid.addEventListener("input", function () { f.paid.dataset.touched = "1"; });

    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var err = $("#newError"); err.hidden = true;
      var p = phone(f.phone.value);
      if (!validPhone(p)) { showErr(err, "رقم الموبايل لازم يكون ١١ رقم ويبدأ بـ 01."); f.phone.focus(); return; }
      if (!patientId && f.full_name.value.trim().length < 2) { showErr(err, "اكتب اسم المريض."); f.full_name.focus(); return; }
      if (!lines.length) { showErr(err, "اختار تحليل واحد على الأقل."); search.focus(); return; }
      var total = sumTotal(), disc = num(f.discount.value);
      if (disc > total) { showErr(err, "الخصم أكبر من الإجمالي."); f.discount.focus(); return; }
      var age = parseInt(digits(f.age.value), 10);
      var btn = f.querySelector('button[type="submit"]'); busy(btn, true);
      var doctorId = f.doctor_id.value || null;
      sb.rpc("register_visit", {
        p_patient_id: patientId,
        p_patient: { full_name: f.full_name.value.trim(), phone: p, sex: f.sex.value, birth_year: isFinite(age) && age > 0 ? String(new Date().getFullYear() - age) : "" },
        p_doctor_id: doctorId,
        p_discount: disc,
        p_paid: f.paid.value === "" ? total - disc : num(f.paid.value),
        p_notes: f.notes.value,
        p_tests: lines.map(function (l) { return { key: l.key, name: l.name, price: num(l.price) }; })
      }).then(function (r) {
        busy(btn, false);
        if (r.error) { showErr(err, r.error); return; }
        var row = r.data && r.data[0];
        toast("اتسجلت الزيارة — الكود " + row.order_code);
        resetNew();
        openReceipt(row.order_id);
      });
    });
    fillDoctorSelect();
    renderLines();
  }

  function sumTotal() { return lines.reduce(function (s, l) { return s + num(l.price); }, 0); }
  function sums() {
    var f = $("#newForm"), total = sumTotal(), net = Math.max(total - num(f.discount.value), 0);
    $("#sumTotal").textContent = money(total);
    $("#sumNet").textContent = money(net);
    if (!f.paid.dataset.touched) f.paid.placeholder = String(net);
  }
  function renderLines(focusLast) {
    var tb = $("#lines"); tb.innerHTML = "";
    lines.forEach(function (l, i) {
      var price = h("input", { type: "number", min: 0, step: 1, inputmode: "numeric", value: l.price, "aria-label": "سعر " + l.name });
      price.addEventListener("input", function () { l.price = price.value; sums(); });
      tb.appendChild(h("tr", null,
        h("td", null, l.name),
        h("td", null, price),
        h("td", null, h("button", { type: "button", class: "x", "aria-label": "شيل " + l.name, onclick: function () { lines.splice(i, 1); renderLines(); } }, "×"))));
      if (focusLast && i === lines.length - 1 && !l.price) setTimeout(function () { price.focus(); price.select(); });
    });
    $("#linesEmpty").hidden = lines.length > 0;
    sums();
  }
  function resetNew() {
    var f = $("#newForm");
    f.reset(); delete f.paid.dataset.touched; patientId = null; lines = [];
    [f.full_name, f.sex, f.age].forEach(function (x) { x.disabled = false; });
    $("#matches").hidden = true; $("#patientHint").hidden = true;
    fillDoctorSelect(""); renderLines();
  }

  /* ---------------- receipt ---------------- */
  var ORDER_SELECT = "id,code,status,total,discount,net,paid,notes,created_at,result_path,released_at,result_expires_at,doctor_id," +
    "patients!inner(full_name,phone),doctors(name),order_tests(name,price)";

  function openReceipt(id) {
    sb.from("orders").select(ORDER_SELECT).eq("id", id).single().then(function (r) {
      if (r.error) { toast(errText(r.error), true); return; }
      var o = r.data, link = siteUrl("result.html?code=" + o.code);
      var b = $("#receiptBody"); b.innerHTML = "";
      b.appendChild(h("header", { class: "receipt__head" },
        h("img", { src: "../images/brand/emblem.png", alt: "", width: 56, height: 56 }),
        h("div", null, h("strong", null, "معمل الراعي الصالح للتحاليل الطبية"), h("small", null, LAB.address.ar), h("small", { dir: "ltr" }, LAB.phone))));
      b.appendChild(h("div", { class: "receipt__meta" },
        h("div", null, h("span", null, "المريض"), h("b", null, o.patients.full_name)),
        h("div", null, h("span", null, "التاريخ"), h("b", null, fmtDate(o.created_at, true))),
        o.doctors ? h("div", null, h("span", null, "تحويل من"), h("b", null, o.doctors.name)) : null));
      var t = h("table", { class: "receipt__tests" });
      o.order_tests.forEach(function (x) { t.appendChild(h("tr", null, h("td", null, x.name), h("td", null, money(x.price)))); });
      t.appendChild(h("tr", { class: "sum" }, h("td", null, "الإجمالي"), h("td", null, money(o.total))));
      if (Number(o.discount)) t.appendChild(h("tr", null, h("td", null, "خصم"), h("td", null, "− " + money(o.discount))));
      t.appendChild(h("tr", { class: "sum" }, h("td", null, "الصافي"), h("td", null, money(o.net))));
      t.appendChild(h("tr", null, h("td", null, "المدفوع"), h("td", null, money(o.paid))));
      var rest = Number(o.net) - Number(o.paid);
      if (rest > 0) t.appendChild(h("tr", { class: "due" }, h("td", null, "الباقي"), h("td", null, money(rest))));
      b.appendChild(t);
      b.appendChild(h("div", { class: "receipt__code" },
        h("span", null, "استلم نتيجتك أونلاين"),
        h("strong", { dir: "ltr" }, o.code.slice(0, 4) + " " + o.code.slice(4)),
        h("small", null, "ادخل على موقع المعمل ← «نتيجتك» واكتب الكود ده وآخر ٤ أرقام من موبايلك."),
        h("small", { dir: "ltr", class: "url" }, siteUrl("result.html").replace(/^https?:\/\//, ""))));
      $("#receiptWa").href = waTo(o.patients.phone,
        "أهلاً " + o.patients.full_name.split(" ")[0] + "، اتسجلت زيارتك في معمل الراعي الصالح.\n" +
        "كود النتيجة: " + o.code + "\n" +
        "أول ما النتيجة تجهز هنبعتلك رسالة، وتقدر تفتحها من هنا بالكود وآخر ٤ أرقام من موبايلك:\n" + link);
      $("#receipt").showModal();
    });
  }
  $("#printReceipt").addEventListener("click", function () { document.body.classList.add("printing-receipt"); window.print(); });
  window.addEventListener("afterprint", function () { document.body.classList.remove("printing-receipt"); });

  /* ================= ORDERS ================= */
  var ordersInit = false, searchTimer;
  function loadOrders() {
    if (!ordersInit) {
      ordersInit = true;
      $("#oSearch").addEventListener("input", function () { clearTimeout(searchTimer); searchTimer = setTimeout(loadOrders, 300); });
      ["#oStatus", "#oRange"].forEach(function (s) { $(s).addEventListener("change", loadOrders); });
      $("#oRefresh").addEventListener("click", loadOrders);
    }
    var q = sb.from("orders").select(ORDER_SELECT).order("created_at", { ascending: false }).limit(200);
    var term = $("#oSearch").value.trim(), d = digits(term);
    if (term) {
      if (/^\d{8}$/.test(d)) q = q.eq("code", d);
      else if (d.length >= 4 && d.length === term.replace(/\s/g, "").length) q = q.like("patients.phone", "%" + d + "%");
      else q = q.ilike("patients.full_name", "%" + term.replace(/[%_,()]/g, " ") + "%");
    }
    var st = $("#oStatus").value; if (st) q = q.eq("status", st);
    var days = +$("#oRange").value;
    if (days && !(term && /^\d{8}$/.test(d))) {
      var from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - (days - 1));
      q = q.gte("created_at", from.toISOString());
    }
    q.then(function (r) {
      var tb = $("#ordersTable tbody"); tb.innerHTML = "";
      if (r.error) { toast(errText(r.error), true); return; }
      $("#ordersEmpty").hidden = r.data.length > 0;
      r.data.forEach(function (o) { tb.appendChild(orderRow(o)); });
    });
  }

  function orderRow(o) {
    var rest = Number(o.net) - Number(o.paid);
    var acts = h("div", { class: "acts" });
    acts.appendChild(h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { openReceipt(o.id); } }, "الإيصال"));
    if (o.status !== "cancelled") {
      if (canResults() && o.status !== "released") {
        acts.appendChild(h("button", { type: "button", class: "btn btn--sm " + (o.result_path ? "btn--ghost" : "btn--primary"), onclick: function () { uploadResult(o); } },
          o.result_path ? "تغيير الملف" : "رفع النتيجة"));
      }
      if (o.result_path) acts.appendChild(h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { viewResult(o); } }, "عرض"));
      if (canResults() && o.status === "ready") {
        acts.appendChild(h("button", { type: "button", class: "btn btn--sm btn--primary", onclick: function (e) { releaseResult(o, e.target); } }, "اعتماد"));
      }
      if (o.status === "released") {
        acts.appendChild(h("a", { class: "btn btn--sm btn--wa", target: "_blank", rel: "noopener", href: resultWa(o) }, "ابعت للمريض"));
      }
      if (rest > 0) acts.appendChild(h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { collect(o); } }, "تحصيل"));
    }
    acts.appendChild(h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { orderDetails(o); } }, "تفاصيل"));

    return h("tr", { class: o.status === "cancelled" ? "is-cancelled" : null },
      h("td", { dir: "ltr", class: "mono" }, o.code),
      h("td", null, fmtDate(o.created_at, true)),
      h("td", null, h("b", null, o.patients.full_name), h("small", { dir: "ltr" }, o.patients.phone)),
      h("td", null, o.doctors ? o.doctors.name : h("span", { class: "muted" }, "—")),
      h("td", null, money(o.net), rest > 0 ? h("small", { class: "due" }, "باقي " + money(rest)) : null),
      h("td", null, h("span", { class: "badge badge--" + o.status }, STATUS_AR[o.status]),
        o.status === "released" && o.result_expires_at ? h("small", null, "متاحة لحد " + fmtDate(o.result_expires_at)) : null),
      h("td", null, acts));
  }

  function resultWa(o) {
    return waTo(o.patients.phone,
      "أهلاً " + o.patients.full_name.split(" ")[0] + "، نتيجة تحاليلك في معمل الراعي الصالح جاهزة ✅\n" +
      "افتحها من هنا: " + siteUrl("result.html?code=" + o.code) + "\n" +
      "اكتب آخر ٤ أرقام من موبايلك. النتيجة متاحة " + (LAB.resultDays || 30) + " يوم.\n" +
      "لو عندك أي سؤال عن الأرقام، ابعتلنا هنا.");
  }

  function uploadResult(o) {
    formDialog("رفع نتيجة " + o.patients.full_name + " (" + o.code + ")", [
      { name: "file", label: "ملف النتيجة (PDF أو صورة)", type: "file", required: true, attrs: { accept: "application/pdf,image/*" } },
      { name: "note", type: "note", label: "بعد الرفع راجع الملف واضغط «اعتماد» عشان يوصل للمريض." }
    ], function (d) {
      var file = d.file;
      if (!file) return "اختار الملف.";
      if (file.size > 15 * 1024 * 1024) return "الملف أكبر من ١٥ ميجا.";
      var ext = (file.name.split(".").pop() || "pdf").toLowerCase().replace(/[^a-z0-9]/g, "") || "pdf";
      var path = o.id + "/" + Date.now() + "." + ext;
      return sb.storage.from("results").upload(path, file, { contentType: file.type || "application/pdf", upsert: false }).then(function (u) {
        if (u.error) throw u.error;
        return sb.from("orders").update({ result_path: path }).eq("id", o.id).select("id").single();
      }).then(function (r) {
        if (r.error) throw r.error;
        toast("اترفعت النتيجة. راجعها واضغط «اعتماد».");
        loadOrders();
      });
    }, "رفع");
  }

  function viewResult(o) {
    var w = window.open("", "_blank");
    sb.storage.from("results").createSignedUrl(o.result_path, 120).then(function (r) {
      if (r.error) { if (w) w.close(); toast(errText(r.error), true); return; }
      if (w) w.location.href = r.data.signedUrl; else location.href = r.data.signedUrl;
    });
  }

  function releaseResult(o, btn) {
    busy(btn, true);
    sb.from("orders").update({ status: "released" }).eq("id", o.id).select(ORDER_SELECT).single().then(function (r) {
      busy(btn, false);
      if (r.error) { toast(errText(r.error), true); return; }
      toast("اتعتمدت. اضغط «ابعت للمريض» عشان تبعتله اللينك على واتساب.");
      var row = btn.closest("tr"); row.replaceWith(orderRow(r.data));
    });
  }

  function collect(o) {
    var rest = Number(o.net) - Number(o.paid);
    formDialog("تحصيل من " + o.patients.full_name, [
      { name: "amount", label: "المبلغ (الباقي " + money(rest) + ")", type: "number", value: rest, attrs: { min: 0, step: 1, inputmode: "numeric" } }
    ], function (d) {
      var a = num(d.amount); if (a <= 0) return "اكتب المبلغ.";
      return sb.from("orders").update({ paid: Number(o.paid) + a }).eq("id", o.id).select("id").single().then(function (r) {
        if (r.error) throw r.error; toast("اتسجل التحصيل."); loadOrders();
      });
    }, "تسجيل");
  }

  function orderDetails(o) {
    var box = h("div", { class: "details" });
    box.appendChild(h("dl", { class: "kv" },
      h("dt", null, "الكود"), h("dd", { dir: "ltr" }, o.code),
      h("dt", null, "المريض"), h("dd", null, o.patients.full_name + " – ", h("span", { dir: "ltr" }, o.patients.phone)),
      h("dt", null, "الدكتور"), h("dd", null, o.doctors ? o.doctors.name : "—"),
      h("dt", null, "التحاليل"), h("dd", null, o.order_tests.map(function (t) { return t.name + " (" + money(t.price) + ")"; }).join("، ")),
      h("dt", null, "الإجمالي / الخصم / الصافي"), h("dd", null, money(o.total) + " / " + money(o.discount) + " / " + money(o.net)),
      h("dt", null, "المدفوع"), h("dd", null, money(o.paid)),
      o.notes ? h("dt", null, "ملاحظات") : null, o.notes ? h("dd", null, o.notes) : null));
    var actions = h("div", { class: "acts" });
    box.appendChild(actions);

    if (isAdmin()) {
      sb.from("order_commissions").select("percent,amount").eq("order_id", o.id).maybeSingle().then(function (r) {
        if (r.data) box.querySelector(".kv").append(h("dt", null, "نسبة الدكتور"), h("dd", null, r.data.percent + "% = " + money(r.data.amount)));
      });
      if (o.status !== "cancelled") {
        actions.appendChild(h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () {
          $("#infoDlg").close();
          editOrderMoney(o);
        } }, "تعديل الخصم أو الدكتور"));
        actions.appendChild(h("button", { type: "button", class: "btn btn--sm btn--danger", onclick: function () {
          if (!confirm("إلغاء زيارة " + o.code + "؟ مش هتتحسب في حساب الدكتور.")) return;
          sb.from("orders").update({ status: "cancelled" }).eq("id", o.id).select("id").single().then(function (r) {
            if (r.error) { toast(errText(r.error), true); return; }
            $("#infoDlg").close(); toast("اتلغت الزيارة."); loadOrders();
          });
        } }, "إلغاء الزيارة"));
      }
      sb.from("audit_log").select("at,action,details,staff:actor(full_name)").eq("order_id", o.id).order("at").then(function (r) {
        if (!r.data || !r.data.length) return;
        var ACT = { "order.create": "تسجيل", "result.upload": "رفع نتيجة", "order.status": "تغيير الحالة", "order.money": "تعديل حساب", "result.lookup": "المريض فتح الصفحة" };
        var ul = h("ul", { class: "log" });
        r.data.forEach(function (x) {
          var extra = x.action === "order.status" ? " ← " + (STATUS_AR[x.details.to] || x.details.to) : "";
          ul.appendChild(h("li", null, h("time", null, fmtDate(x.at, true)), " ", ACT[x.action] || x.action, extra, x.staff ? " — " + x.staff.full_name : ""));
        });
        box.appendChild(h("h3", null, "السجل"));
        box.appendChild(ul);
      });
    }
    infoDialog("زيارة " + o.code, box);
  }

  function editOrderMoney(o) {
    var opts = [["", "بدون دكتور"]].concat(doctors.map(function (d) { return [d.id, d.name]; }));
    formDialog("تعديل زيارة " + o.code, [
      { name: "doctor_id", label: "الدكتور", type: "select", options: opts, value: o.doctor_id || "" },
      { name: "discount", label: "الخصم", type: "number", value: o.discount, attrs: { min: 0, step: 1 } },
      { name: "note", type: "note", label: "لو غيّرت الدكتور، هتتحسب نسبة الدكتور الجديد الحالية." }
    ], function (d) {
      if (num(d.discount) > Number(o.total)) return "الخصم أكبر من الإجمالي.";
      return sb.from("orders").update({ doctor_id: d.doctor_id || null, discount: num(d.discount) }).eq("id", o.id).select("id").single().then(function (r) {
        if (r.error) throw r.error; toast("اتعدلت الزيارة."); loadOrders();
      });
    });
  }

  /* ================= DOCTORS ================= */
  var doctorsInit = false;
  function renderDoctors() {
    if (!doctorsInit) {
      doctorsInit = true;
      $("#doctorForm").addEventListener("submit", function (e) {
        e.preventDefault();
        var f = e.target, btn = f.querySelector("button");
        if (f.name.value.trim().length < 2) { toast("اكتب اسم الدكتور.", true); f.name.focus(); return; }
        busy(btn, true);
        sb.from("doctors").insert({ name: f.name.value.trim(), specialty: f.specialty.value.trim() || null, phone: f.phone.value.trim() || null, clinic: f.clinic.value.trim() || null })
          .select().single().then(function (r) {
            if (r.error) throw r.error;
            if (isAdmin() && f.percent.value !== "") {
              return sb.from("doctor_rates").upsert({ doctor_id: r.data.id, percent: num(f.percent.value) }).then(function (rr) { if (rr.error) throw rr.error; });
            }
          }).then(function () {
            busy(btn, false); f.reset(); toast("اتضاف الدكتور."); return loadDoctors().then(renderDoctors);
          }, function (err) { busy(btn, false); toast(errText(err), true); });
      });
    }
    var tb = $("#doctorsTable tbody"); tb.innerHTML = "";
    doctors.forEach(function (d) {
      var tr = h("tr", { class: d.active ? null : "is-cancelled" },
        h("td", null, h("b", null, d.name)),
        h("td", null, d.specialty || "—"),
        h("td", { dir: "ltr" }, d.phone || "—"),
        h("td", null, d.clinic || "—"));
      if (isAdmin()) {
        var pct = h("input", { type: "number", min: 0, max: 100, step: 0.5, value: d.percent != null ? d.percent : "", class: "pct", "aria-label": "نسبة " + d.name });
        var save = h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () {
          if (pct.value === "" || num(pct.value) < 0 || num(pct.value) > 100) { toast("النسبة من 0 لـ 100.", true); return; }
          busy(save, true);
          sb.from("doctor_rates").upsert({ doctor_id: d.id, percent: num(pct.value) }).then(function (r) {
            busy(save, false);
            if (r.error) { toast(errText(r.error), true); return; }
            d.percent = num(pct.value); toast("اتحفظت نسبة " + d.name + ": " + d.percent + "% (للزيارات الجديدة)");
          });
        } }, "حفظ");
        tr.appendChild(h("td", null, h("div", { class: "pct-cell" }, pct, h("span", null, "%"), save)));
        tr.appendChild(h("td", null, d.active ? "نشط" : "موقوف"));
        tr.appendChild(h("td", null, h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { editDoctor(d); } }, "تعديل")));
      }
      tb.appendChild(tr);
    });
    if (!doctors.length) tb.appendChild(h("tr", null, h("td", { colspan: 7, class: "muted" }, "لسه مفيش دكاترة. ضيف أول دكتور من فوق.")));
  }
  function editDoctor(d) {
    formDialog("تعديل " + d.name, [
      { name: "name", label: "الاسم", value: d.name, required: true },
      { name: "specialty", label: "التخصص", value: d.specialty },
      { name: "phone", label: "الموبايل", value: d.phone, attrs: { dir: "ltr" } },
      { name: "clinic", label: "العيادة", value: d.clinic },
      { name: "notes", label: "ملاحظات (الاتفاق مثلاً)", type: "textarea", value: d.notes },
      { name: "active", label: "نشط (يظهر في قايمة التسجيل)", type: "checkbox", value: d.active }
    ], function (v) {
      if (v.name.length < 2) return "اكتب الاسم.";
      return sb.from("doctors").update({ name: v.name, specialty: v.specialty || null, phone: v.phone || null, clinic: v.clinic || null, notes: v.notes || null, active: v.active })
        .eq("id", d.id).select().single().then(function (r) {
          if (r.error) throw r.error; toast("اتحفظ."); return loadDoctors().then(renderDoctors);
        });
    });
  }

  /* ================= MONTHLY REPORT ================= */
  var reportInit = false, reportRows = [];
  function loadReport() {
    if (!isAdmin()) return;
    var m = $("#rMonth");
    if (!reportInit) {
      reportInit = true; m.value = cairoMonth();
      m.addEventListener("change", loadReport);
      $("#rPrint").addEventListener("click", function () { window.print(); });
      $("#rCsv").addEventListener("click", reportCsv);
    }
    if (!m.value) m.value = cairoMonth();
    sb.from("doctor_month_report").select("*").eq("month", m.value + "-01").order("commission", { ascending: false }).then(function (r) {
      var tb = $("#reportTable tbody"); tb.innerHTML = "";
      if (r.error) { toast(errText(r.error), true); return; }
      reportRows = r.data;
      $("#reportEmpty").hidden = r.data.length > 0;
      var tv = 0, tb2 = 0, tc = 0, tp = 0;
      r.data.forEach(function (x) {
        tv += x.visits; tb2 += Number(x.base_total); tc += Number(x.commission); tp += Number(x.paid_amount || 0);
        var changed = x.paid_amount != null && Number(x.paid_amount) !== Number(x.commission);
        var pay = x.paid_amount != null
          ? h("span", { class: "badge badge--released" }, "اتدفع " + money(x.paid_amount), h("small", null, fmtDate(x.paid_at)))
          : h("button", { type: "button", class: "btn btn--sm btn--primary", onclick: function () { markPaid(x); } }, "تسجيل الدفع");
        tb.appendChild(h("tr", null,
          h("td", null, h("b", null, x.doctor_name)),
          h("td", null, x.visits),
          h("td", null, money(x.base_total)),
          h("td", null, h("b", null, money(x.commission))),
          h("td", null, pay, changed ? h("small", { class: "due" }, "الحساب اتغير بعد الدفع") : null,
            x.paid_amount != null ? h("button", { type: "button", class: "linkbtn no-print", onclick: function () { unpay(x); } }, "تراجع") : null),
          h("td", { class: "no-print" }, h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { reportDetails(x); } }, "الزيارات"))));
      });
      if (r.data.length) {
        tb.appendChild(h("tr", { class: "total" }, h("td", null, "الإجمالي"), h("td", null, tv), h("td", null, money(tb2)), h("td", null, money(tc)), h("td", null, "اتدفع " + money(tp)), h("td", { class: "no-print" })));
      }
      var cards = $("#rSummary"); cards.innerHTML = "";
      [["زيارات من دكاترة", tv], ["إجمالي الصافي", money(tb2)], ["إجمالي النسب", money(tc)], ["المتبقي للدفع", money(tc - tp)]].forEach(function (c) {
        cards.appendChild(h("div", { class: "card" }, h("span", null, c[0]), h("strong", null, c[1])));
      });
    });
  }
  function markPaid(x) {
    formDialog("دفع حساب " + x.doctor_name + " – " + $("#rMonth").value, [
      { name: "amount", label: "المبلغ", type: "number", value: x.commission, attrs: { min: 0, step: 0.01 } },
      { name: "note", label: "ملاحظة", type: "text" }
    ], function (d) {
      return sb.from("commission_payouts").insert({ doctor_id: x.doctor_id, month: $("#rMonth").value + "-01", amount: num(d.amount), note: d.note || null }).then(function (r) {
        if (r.error) throw r.error; toast("اتسجل الدفع."); loadReport();
      });
    }, "تسجيل");
  }
  function unpay(x) {
    if (!confirm("تشيل تسجيل الدفع لـ " + x.doctor_name + "؟")) return;
    sb.from("commission_payouts").delete().eq("doctor_id", x.doctor_id).eq("month", $("#rMonth").value + "-01").then(function (r) {
      if (r.error) { toast(errText(r.error), true); return; } loadReport();
    });
  }
  function reportDetails(x) {
    sb.from("order_commissions").select("percent,base,amount,orders(code,created_at,patients(full_name))")
      .eq("doctor_id", x.doctor_id).eq("month", $("#rMonth").value + "-01").then(function (r) {
        if (r.error) { toast(errText(r.error), true); return; }
        var rows = r.data.sort(function (a, b) { return a.orders.created_at < b.orders.created_at ? -1 : 1; });
        var t = h("table", { class: "table" }, h("thead", null, h("tr", null, h("th", null, "التاريخ"), h("th", null, "الكود"), h("th", null, "المريض"), h("th", null, "الصافي"), h("th", null, "النسبة"), h("th", null, "المبلغ"))));
        var tb = h("tbody"); t.appendChild(tb);
        rows.forEach(function (c) {
          tb.appendChild(h("tr", null, h("td", null, fmtDate(c.orders.created_at)), h("td", { dir: "ltr" }, c.orders.code), h("td", null, c.orders.patients.full_name),
            h("td", null, money(c.base)), h("td", null, c.percent + "%"), h("td", null, money(c.amount))));
        });
        infoDialog(x.doctor_name + " – " + $("#rMonth").value, h("div", { class: "table-wrap" }, t));
      });
  }
  function reportCsv() {
    var m = $("#rMonth").value;
    sb.from("order_commissions").select("percent,base,amount,doctors(name),orders(code,created_at,patients(full_name))").eq("month", m + "-01").then(function (r) {
      if (r.error) { toast(errText(r.error), true); return; }
      var rows = [["الدكتور", "التاريخ", "الكود", "المريض", "الصافي", "النسبة %", "المبلغ"]];
      r.data.sort(function (a, b) { return (a.doctors.name + a.orders.created_at).localeCompare(b.doctors.name + b.orders.created_at, "ar"); })
        .forEach(function (c) { rows.push([c.doctors.name, fmtDate(c.orders.created_at), c.orders.code, c.orders.patients.full_name, c.base, c.percent, c.amount]); });
      rows.push([]); rows.push(["الملخص"]);
      reportRows.forEach(function (x) { rows.push([x.doctor_name, "", "", x.visits + " زيارة", x.base_total, "", x.commission]); });
      var csv = "\ufeff" + rows.map(function (row) { return row.map(function (v) { v = String(v == null ? "" : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(","); }).join("\r\n");
      var a = h("a", { href: URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })), download: "doctors-" + m + ".csv" });
      document.body.appendChild(a); a.click(); a.remove();
    });
  }

  /* ================= STAFF ================= */
  var staffInit = false;
  function photoUrl(p) { return p ? cfg.url.replace(/\/+$/, "") + "/storage/v1/object/public/staff-photos/" + p : ""; }
  function loadStaff() {
    if (!isAdmin()) return;
    if (!staffInit) { staffInit = true; $("#addStaff").addEventListener("click", addStaff); }
    sb.from("staff").select("*").order("sort_order").order("created_at").then(function (r) {
      var g = $("#staffGrid"); g.innerHTML = "";
      if (r.error) { toast(errText(r.error), true); return; }
      r.data.forEach(function (s) {
        g.appendChild(h("article", { class: "person" + (s.active ? "" : " is-off") },
          s.photo_path ? h("img", { src: photoUrl(s.photo_path), alt: "", width: 72, height: 72 }) : h("span", { class: "avatar" }, s.full_name.trim().charAt(0)),
          h("div", null,
            h("b", null, s.full_name),
            h("small", null, ROLE_AR[s.role] + (s.job_title_ar ? " · " + s.job_title_ar : "")),
            h("div", { class: "tags" },
              s.active ? null : h("span", { class: "badge badge--cancelled" }, "موقوف"),
              s.show_on_site ? h("span", { class: "badge badge--released" }, "يظهر في الموقع") : null,
              s.id === me.id ? h("span", { class: "badge" }, "أنت") : null)),
          h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { editStaff(s); } }, "تعديل")));
      });
    });
  }
  function api(path, body) {
    return sb.auth.getSession().then(function (r) {
      return fetch("../api/" + path, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + r.data.session.access_token },
        body: JSON.stringify(body)
      });
    }).then(function (res) { return res.json().catch(function () { return {}; }).then(function (j) { j._status = res.status; return j; }); });
  }
  var API_ERR = { exists: "الإيميل ده متسجل قبل كده.", weak_password: "كلمة السر لازم ٨ حروف على الأقل.", bad_input: "راجع البيانات.", forbidden: "مسموح للمدير فقط.", not_configured: "السيرفر لسه مش متظبط (راجع README)." };
  function addStaff() {
    formDialog("موظف جديد", [
      { name: "full_name", label: "الاسم", required: true },
      { name: "email", label: "الإيميل (للدخول)", type: "email", required: true, attrs: { dir: "ltr" } },
      { name: "password", label: "كلمة سر مبدئية (٨ حروف على الأقل)", type: "text", required: true, attrs: { dir: "ltr", autocomplete: "off" } },
      { name: "role", label: "الدور", type: "select", value: "reception", options: [["reception", "استقبال — يسجل الزيارات والمرضى"], ["tech", "أخصائي / فني — يرفع النتايج ويعتمدها"], ["admin", "مدير — كل الصلاحيات والحسابات"]] },
      { name: "note", type: "note", label: "ابعت للموظف الإيميل وكلمة السر، وقوله يغيرها من «حسابي» أول ما يدخل." }
    ], function (d) {
      return api("staff", { action: "create", email: d.email, password: d.password, full_name: d.full_name, role: d.role }).then(function (j) {
        if (j._status !== 200) return API_ERR[j.error] || "حصلت مشكلة (" + (j.error || j._status) + ").";
        toast("اتضاف " + d.full_name + "."); loadStaff();
      });
    }, "إضافة");
  }
  function editStaff(s) {
    var self = s.id === me.id;
    var fields = [
      { name: "full_name", label: "الاسم", value: s.full_name, required: true },
      { name: "role", label: "الدور", type: "select", value: s.role, options: [["reception", "استقبال"], ["tech", "أخصائي / فني"], ["admin", "مدير"]] },
      { name: "job_title_ar", label: "الوظيفة (عربي) — تظهر في الموقع", value: s.job_title_ar },
      { name: "job_title_en", label: "الوظيفة (English)", value: s.job_title_en, attrs: { dir: "ltr" } },
      { name: "bio_ar", label: "نبذة قصيرة (عربي)", type: "textarea", value: s.bio_ar },
      { name: "bio_en", label: "نبذة (English)", type: "textarea", value: s.bio_en },
      { name: "phone", label: "الموبايل (داخلي)", value: s.phone, attrs: { dir: "ltr" } },
      { name: "sort_order", label: "الترتيب في الموقع (الأصغر الأول)", type: "number", value: s.sort_order },
      { name: "photo", label: "صورة جديدة (اختياري)", type: "file", attrs: { accept: "image/*" } },
      { name: "show_on_site", label: "يظهر في قسم فريق المعمل في الموقع", type: "checkbox", value: s.show_on_site },
      { name: "active", label: "الحساب نشط (يقدر يدخل)", type: "checkbox", value: s.active },
      { name: "new_password", label: "كلمة سر جديدة (سيبها فاضية لو مش عايز تغيرها)", type: "text", attrs: { dir: "ltr", autocomplete: "off" } }
    ];
    if (self) fields = fields.filter(function (f) { return f.name !== "role" && f.name !== "active" && f.name !== "new_password"; });
    formDialog("تعديل " + s.full_name, fields, function (d) {
      var patch = {
        full_name: d.full_name, job_title_ar: d.job_title_ar || null, job_title_en: d.job_title_en || null,
        bio_ar: d.bio_ar || null, bio_en: d.bio_en || null, phone: d.phone || null,
        sort_order: parseInt(d.sort_order, 10) || 0, show_on_site: d.show_on_site
      };
      if (!self) { patch.role = d.role; patch.active = d.active; }
      if (d.new_password && d.new_password.length < 8) return "كلمة السر لازم ٨ حروف على الأقل.";
      var chain = Promise.resolve();
      if (d.photo) {
        if (d.photo.size > 5 * 1024 * 1024) return "الصورة أكبر من ٥ ميجا.";
        var path = s.id + "/" + Date.now() + "." + ((d.photo.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg");
        chain = sb.storage.from("staff-photos").upload(path, d.photo, { contentType: d.photo.type, upsert: false }).then(function (u) {
          if (u.error) throw u.error; patch.photo_path = path;
        });
      }
      return chain.then(function () {
        return sb.from("staff").update(patch).eq("id", s.id).select().single();
      }).then(function (r) {
        if (r.error) throw r.error;
        if (self) { me = r.data; $("#meName").textContent = me.full_name; }
        if (d.new_password) return api("staff", { action: "password", id: s.id, password: d.new_password }).then(function (j) {
          if (j._status !== 200) throw new Error(API_ERR[j.error] || "اتحفظت البيانات، بس كلمة السر ماتغيرتش.");
        });
      }).then(function () { toast("اتحفظ."); loadStaff(); });
    });
  }

  /* ================= BACKUP (admin) ================= */
  var BACKUP_DAYS = 7;
  function lastBackup() {
    return sb.from("audit_log").select("at").eq("action", "backup.export").order("at", { ascending: false }).limit(1)
      .then(function (r) { return r.data && r.data[0] ? new Date(r.data[0].at) : null; });
  }
  function daysSince(d) { return Math.floor((Date.now() - d.getTime()) / 86400000); }
  function checkBackup() {
    if (!isAdmin()) return;
    Promise.all([lastBackup(), sb.from("orders").select("id", { count: "exact", head: true })]).then(function (x) {
      var last = x[0], count = x[1].count || 0;
      if (!count || (last && daysSince(last) < BACKUP_DAYS)) return;
      $("#backupNagText").textContent = last
        ? "آخر نسخة احتياطية كانت من " + daysSince(last) + " يوم. نزّل نسخة جديدة واحفظها."
        : "لسه ما نزلتش أي نسخة احتياطية من بيانات المعمل.";
      $("#backupNag").hidden = false;
    });
  }
  $("#backupNagClose").addEventListener("click", function () { $("#backupNag").hidden = true; });
  $("#backupNag [data-view]").addEventListener("click", function () { $("#backupNag").hidden = true; });

  function showLast() {
    lastBackup().then(function (d) {
      $("#backupLast").textContent = d ? "آخر نسخة: " + fmtDate(d.toISOString(), true) + " (من " + daysSince(d) + " يوم)" : "لسه ما نزلتش أي نسخة.";
    });
  }
  var meInit = false;
  function initMe() {
    if (!isAdmin()) return;
    showLast();
    if (meInit) return; meInit = true;
    $("#backupBtn").addEventListener("click", makeBackup);
  }

  // Supabase returns at most 1000 rows per request, so page through everything.
  function fetchAll(table, select, order) {
    var all = [], size = 1000;
    function page(from) {
      return sb.from(table).select(select).order(order || "id").range(from, from + size - 1).then(function (r) {
        if (r.error) throw r.error;
        all = all.concat(r.data);
        return r.data.length === size ? page(from + size) : all;
      });
    }
    return page(0);
  }

  function makeBackup() {
    var btn = $("#backupBtn"), err = $("#backupError"); err.hidden = true; busy(btn, true);
    var label = btn.textContent; btn.textContent = "بيتجهز…";
    Promise.all([
      fetchAll("orders", "id,code,status,total,discount,net,paid,notes,created_at,released_at,result_expires_at,created_by,patients(full_name,phone),doctors(name)", "created_at"),
      fetchAll("order_tests", "id,name,price,test_key,orders(code,created_at)", "id"),
      fetchAll("patients", "id,full_name,phone,sex,birth_year,created_at", "created_at"),
      fetchAll("doctors", "id,name,specialty,phone,clinic,notes,active,created_at", "name"),
      fetchAll("doctor_rates", "doctor_id,percent,updated_at", "doctor_id"),
      fetchAll("order_commissions", "order_id,month,base,percent,amount,doctors(name),orders(code,created_at)", "order_id"),
      fetchAll("commission_payouts", "id,month,amount,note,paid_at,doctors(name)", "month"),
      fetchAll("staff", "id,full_name,role,job_title_ar,phone,active,show_on_site,created_at", "created_at")
    ]).then(function (d) {
      var orders = d[0], tests = d[1], patients = d[2], docs = d[3], rates = d[4], comms = d[5], pays = d[6], staff = d[7];
      var who = {}; staff.forEach(function (x) { who[x.id] = x.full_name; });
      var rate = {}; rates.forEach(function (x) { rate[x.doctor_id] = Number(x.percent); });
      var testsBy = {}; tests.forEach(function (t) { var c = t.orders && t.orders.code; (testsBy[c] = testsBy[c] || []).push(t.name); });
      var n = function (v) { return v == null ? "" : Number(v); };
      var day = function (iso) { return iso ? fmtDate(iso, true) : ""; };
      var month = function (m) { return String(m || "").slice(0, 7); };
      var sheets = [
        { name: "معلومات النسخة", rows: [
          ["البيان", "القيمة"],
          ["المعمل", "معمل الراعي الصالح للتحاليل الطبية"],
          ["تاريخ النسخة", fmtDate(new Date().toISOString(), true)],
          ["نزّلها", me.full_name],
          ["عدد الزيارات", orders.length],
          ["عدد المرضى", patients.length],
          ["عدد الدكاترة", docs.length],
          ["ملاحظة", "ملفات النتايج PDF مش جوه الملف ده"]
        ] },
        { name: "الزيارات", rows: [["الكود", "التاريخ", "المريض", "الموبايل", "الدكتور", "التحاليل", "الإجمالي", "الخصم", "الصافي", "المدفوع", "الباقي", "الحالة", "تاريخ الاعتماد", "متاحة لحد", "سجّلها", "ملاحظات"]]
          .concat(orders.map(function (o) {
            return [o.code, day(o.created_at), o.patients && o.patients.full_name, o.patients && o.patients.phone, o.doctors ? o.doctors.name : "",
              (testsBy[o.code] || []).join("، "), n(o.total), n(o.discount), n(o.net), n(o.paid), Number(o.net) - Number(o.paid),
              STATUS_AR[o.status] || o.status, day(o.released_at), day(o.result_expires_at), who[o.created_by] || "", o.notes || ""];
          })) },
        { name: "تحاليل الزيارات", rows: [["كود الزيارة", "التاريخ", "التحليل", "السعر"]]
          .concat(tests.map(function (t) { return [t.orders && t.orders.code, day(t.orders && t.orders.created_at), t.name, n(t.price)]; })) },
        { name: "المرضى", rows: [["الاسم", "الموبايل", "النوع", "سنة الميلاد", "تاريخ التسجيل"]]
          .concat(patients.map(function (p) { return [p.full_name, p.phone, p.sex === "m" ? "ذكر" : p.sex === "f" ? "أنثى" : "", n(p.birth_year), day(p.created_at)]; })) },
        { name: "الدكاترة", rows: [["الاسم", "التخصص", "الموبايل", "العيادة", "النسبة الحالية %", "نشط", "ملاحظات"]]
          .concat(docs.map(function (x) { return [x.name, x.specialty || "", x.phone || "", x.clinic || "", rate[x.id] != null ? rate[x.id] : "", x.active ? "نعم" : "لا", x.notes || ""]; })) },
        { name: "نسب الدكاترة", rows: [["الشهر", "الدكتور", "كود الزيارة", "تاريخ الزيارة", "الصافي", "النسبة %", "المبلغ"]]
          .concat(comms.map(function (c) { return [month(c.month), c.doctors && c.doctors.name, c.orders && c.orders.code, day(c.orders && c.orders.created_at), n(c.base), n(c.percent), n(c.amount)]; })) },
        { name: "مدفوعات الدكاترة", rows: [["الشهر", "الدكتور", "المبلغ", "تاريخ الدفع", "ملاحظة"]]
          .concat(pays.map(function (x) { return [month(x.month), x.doctors && x.doctors.name, n(x.amount), day(x.paid_at), x.note || ""]; })) },
        { name: "الموظفين", rows: [["الاسم", "الدور", "الوظيفة", "الموبايل", "نشط", "يظهر في الموقع", "من تاريخ"]]
          .concat(staff.map(function (x) { return [x.full_name, ROLE_AR[x.role], x.job_title_ar || "", x.phone || "", x.active ? "نعم" : "لا", x.show_on_site ? "نعم" : "لا", day(x.created_at)]; })) }
      ];
      var blob = XlsxLite.build(sheets);
      var stamp = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
      var a = h("a", { href: URL.createObjectURL(blob), download: "lab-backup-" + stamp + ".xlsx" });
      document.body.appendChild(a); a.click(); a.remove();
      return sb.from("audit_log").insert({ actor: me.id, action: "backup.export", details: { orders: orders.length, patients: patients.length } });
    }).then(function (r) {
      busy(btn, false); btn.textContent = label;
      if (r && r.error) console.warn(r.error);
      toast("اتنزلت النسخة. احفظها في مكان آمن.");
      $("#backupNag").hidden = true;
      showLast();
    }, function (e) { busy(btn, false); btn.textContent = label; showErr(err, e); });
  }

  /* ================= ME ================= */
  $("#pwForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target, err = $("#pwError"), btn = f.querySelector("button"); err.hidden = true;
    if (f.password.value.length < 8) { showErr(err, "كلمة السر لازم ٨ حروف على الأقل."); return; }
    if (f.password.value !== f.confirm.value) { showErr(err, "الكلمتين مش زي بعض."); return; }
    busy(btn, true);
    sb.auth.updateUser({ password: f.password.value }).then(function (r) {
      busy(btn, false);
      if (r.error) { showErr(err, r.error); return; }
      f.reset(); toast("اتغيرت كلمة السر.");
    });
  });
})();
