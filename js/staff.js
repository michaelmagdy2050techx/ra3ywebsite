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

  var OFF = window.LabOffline;
  var sb = window.supabase.createClient(cfg.url, cfg.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: "lab-staff-auth" },
    global: { fetch: OFF.fetch }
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
      if (Array.isArray(c)) { c.forEach(function (x) { if (x != null && x !== false) n.appendChild(typeof x === "string" || typeof x === "number" ? document.createTextNode(String(x)) : x); }); continue; }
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
    var n = OFF.waiting().length;
    if (n && !confirm("فيه " + n + " زيارة على الجهاز لسه ما اترفعتش. هتفضل محفوظة، وهتترفع لما أي موظف يدخل من الجهاز ده.\nتخرج؟")) return;
    var out = function () { OFF.forget(); location.reload(); };
    if (!OFF.online()) { out(); return; }
    sb.auth.signOut().then(out, out);
  });

  function showLogin() { $("#app").hidden = true; $("#login").hidden = false; $("#loginForm").email.focus(); }

  function start(user) {
    sb.from("staff").select("*").eq("id", user.id).maybeSingle().then(function (r) {
      if (OFF.isNetErr(r)) { OFF.down(); startOffline(user); return; }
      if (r.error || !r.data || !r.data.active) {
        sb.auth.signOut();
        OFF.forget();
        showLogin();
        showErr($("#loginError"), r.data && !r.data.active ? "الحساب ده موقوف. كلم مدير المعمل." : "الحساب ده مش متسجل كموظف. كلم مدير المعمل.");
        return;
      }
      OFF.save("me", r.data);
      enter(r.data);
      loadAll().then(function () { go(location.hash.slice(1) || "home"); checkBackup(); OFF.probe(); });
    });
  }
  function loadAll() { return Promise.all([checkBirth(), checkTitle(), loadOutsourced()]).then(function () {
    $("#titleField").hidden = !hasTitle; $("#titleField").parentNode.classList.toggle("has-title", hasTitle);
    return Promise.all([loadDoctors(), loadAnalytes(), loadPrices()]); }); }
  // تاريخ الميلاد اتضاف في ملف 035: بنطلبه بس لو موجود، وبنفتكر ده عشان يشتغل من غير نت
  var hasBirth = false;
  try { hasBirth = localStorage.getItem("ra3y.birth") === "1"; } catch (e) { /* ignore */ }
  function checkBirth() {
    if (hasBirth) return Promise.resolve();
    return sb.from("patients").select("birth_date").limit(1).then(function (r) {
      if (r.error) return;
      hasBirth = true;
      try { localStorage.setItem("ra3y.birth", "1"); } catch (e) { /* ignore */ }
    }, function () { /* offline */ });
  }
  function withBirth(sel) { return sel.replace("birth_year", "birth_year" + (hasBirth ? ",birth_date" : "") + (hasTitle ? ",title" : ""))
      .replace("order_tests(id,name,price,test_key,", "order_tests(id,name,price,test_key," + (hasOut ? "outsourced," : "")); }
  // اللقب (ملف 036): الخانة بتظهر بس لما العمود يبقى موجود
  var hasTitle = false;
  try { hasTitle = localStorage.getItem("ra3y.title") === "1"; } catch (e) { /* ignore */ }
  function checkTitle() {
    if (hasTitle) return Promise.resolve();
    return sb.from("patients").select("title").limit(1).then(function (r) {
      if (r.error) return;
      hasTitle = true;
      try { localStorage.setItem("ra3y.title", "1"); } catch (e) { /* ignore */ }
    }, function () { /* offline */ });
  }
  // تحليل بيتعمل في معمل تاني (ملف 037): مايخصمش من المخزن. OUT = التحاليل اللي دايمًا بتتعمل برّه
  var hasOut = false, OUT = {};
  try { hasOut = localStorage.getItem("ra3y.out") === "1"; } catch (e) { /* ignore */ }
  function loadOutsourced() {
    return sb.from("test_outsource").select("test_key").then(function (r) {
      r = OFF.keep("outsource", r);
      if (r.error) return;
      hasOut = true; OUT = {};
      (r.data || []).forEach(function (x) { OUT[x.test_key] = true; });
      try { localStorage.setItem("ra3y.out", "1"); } catch (e) { /* ignore */ }
    }, function () { /* offline */ });
  }
  var TITLES = [["السيد", "m"], ["السيدة", "f"], ["الآنسة", "f"], ["الطفل", "m"], ["الطفلة", "f"], ["الحاج", "m"], ["الحاجة", "f"], ["الأستاذ", "m"], ["الأستاذة", "f"],
    ["الدكتور", "m"], ["الدكتورة", "f"], ["المهندس", "m"], ["المهندسة", "f"], ["القس", "m"]];
  function titleOptions() { return [["", "—"]].concat(TITLES.map(function (t) { return [t[0], t[0]]; })); }
  function titleSex(t) { var x = TITLES.filter(function (y) { return y[0] === t; })[0]; return x ? x[1] : ""; }
  function titled(p) { return (p.title ? p.title + " / " : "") + p.full_name; }
  function enter(row) {
    me = row;
    $("#login").hidden = true; $("#app").hidden = false;
    $("#meName").textContent = me.full_name;
    $("#meAvatar").textContent = initials(me.full_name);
    var hr = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "numeric", hour12: false }).format(new Date()));
    $("#hello").textContent = (hr < 12 ? "صباح الخير، " : "مساء الخير، ") + me.full_name.split(" ").filter(function (w) { return !/^(د|أ\.?د|دكتور)\.?$/.test(w); })[0];
    $("#meRole").textContent = ROLE_AR[me.role];
    document.body.dataset.role = me.role;
    OFF.render();
  }
  // من غير نت: ندخل بآخر موظف كان داخل على الجهاز، للتسجيل بس. السيرفر بيراجع صلاحيته وقت الرفع.
  function startOffline(user) {
    var row = OFF.load("me");
    if (me) return;
    if (!row || row.id !== user.id) { showLogin(); showErr($("#loginError"), "مفيش اتصال بالإنترنت. أول دخول على الجهاز لازم يكون والنت شغال."); return; }
    enter(row);
    loadAll().then(function () { go(location.hash === "#offline" ? "offline" : "new"); });
  }
  // النت رجع: نتأكد من الحساب ونحدّث الأسعار والدكاترة من غير ما نلمس الفورم المفتوحة
  function backOnline() {
    sb.from("staff").select("*").eq("id", me.id).maybeSingle().then(function (r) {
      if (OFF.isNetErr(r)) return;
      if (r.error && /jwt/i.test(r.error.message || "")) return;
      if (!r.error && (!r.data || !r.data.active)) { OFF.forget(); location.reload(); return; }
      if (r.data) { me = r.data; OFF.save("me", me); }
      loadAll(); loadPartners(); loadGroups().then(renderGroupChips);
    });
  }

  function boot() {
    var user = OFF.storedUser(), settled = false;
    // لو مفيش نت، تجديد الدخول ممكن يفضل يحاول نص دقيقة. منستناش.
    if (user) OFF.probe().then(function (ok) { if (!ok && !settled) { settled = true; startOffline(user); } });
    sb.auth.getSession().then(function (r) {
      if (settled) return; settled = true;
      var s = r.data && r.data.session, u = OFF.storedUser();
      if (s) start(s.user); else if (u && OFF.isNetErr(r)) { OFF.down(); startOffline(u); } else showLogin();
    });
  }
  document.addEventListener("DOMContentLoaded", function () { OFF.init(window.LabApp, backOnline).then(boot, boot); });

  /* ---------------- navigation ---------------- */
  var VIEWS = { new: initNew, orders: loadOrders, work: loadWork, groups: loadGroupsView, patients: loadPatients, doctors: renderDoctors, report: loadReport, staff: loadStaff, ranges: loadRanges, me: initMe };
  function go(view) {
    if (!OFF.online() && view !== "new" && view !== "offline") {
      OFF.probe().then(function (ok) { if (ok) go(view); else toast("الصفحة دي محتاجة نت. التسجيل شغال عادي.", true); });
      return;
    }
    var pm = /^patient\/([0-9a-f-]{36})$/.exec(view || "");
    if (pm) {
      $$(".view").forEach(function (v) { v.hidden = v.id !== "v-patient"; });
      $$("[data-view]").forEach(function (b) { b.setAttribute("aria-current", b.dataset.view === "patients" ? "page" : "false"); });
      if (location.hash.slice(1) !== view) history.pushState(null, "", "#" + view);
      openPatient(pm[1]);
      closeMega(); setTopTitle("patients"); closeSide();
      window.scrollTo(0, 0);
      return;
    }
    var vm = /^visit\/([0-9a-f-]{36})$/.exec(view || "");
    var arg = vm ? vm[1] : null; if (vm) view = "visit";
    if (!VIEWS[view]) view = "home";
    var btn = $('#tabs [data-view="' + view + '"]');
    if (btn && btn.dataset.role === "admin" && !isAdmin()) view = "home";
    $$(".view").forEach(function (v) { v.hidden = v.id !== "v-" + view; });
    $$("[data-view]").forEach(function (b) { b.setAttribute("aria-current", b.dataset.view === view ? "page" : "false"); });
    var hash = arg ? view + "/" + arg : view;
    if (location.hash.slice(1) !== hash) history[arg ? "pushState" : "replaceState"](null, "", "#" + hash);
    closeMega();
    VIEWS[view](arg);
    setTopTitle(view); closeSide();
    window.scrollTo(0, 0);
  }

  /* ---- side menu (drawer on small screens) ---- */
  var VIEW_TITLES = { visit: "الزيارة", me: "حسابي" };
  function setTopTitle(view) {
    var b = $('#tabs [data-view="' + view + '"]');
    var t = VIEW_TITLES[view] || (b ? (b.querySelector("b") || b).textContent.trim() : "");
    $("#topTitle").textContent = t;
    $$("#tabs .mnav__top").forEach(function (x) { x.classList.remove("is-current"); });
    var top = b ? (b.classList.contains("mnav__top") ? b : b.closest(".mnav__item").querySelector(".mnav__top")) : null;
    if (view === "patient") top = $('#tabs [data-view="patients"]').closest(".mnav__item").querySelector(".mnav__top");
    if (view === "visit") top = $('#tabs [data-view="orders"]').closest(".mnav__item").querySelector(".mnav__top");
    if (top) top.classList.add("is-current");
    document.title = (t ? t + " — " : "") + "لوحة المعمل";
  }
  function initials(n) {
    var w = String(n || "").split(" ").filter(function (x) { return x && !/^(د|أ\.?د|دكتور)\.?$/.test(x); });
    return w.slice(0, 2).map(function (x) { return x[0]; }).join(" ");
  }
  /* ---- mega menus ---- */
  function closeMega(except) {
    $$("#tabs .mnav__top[aria-expanded]").forEach(function (t) {
      if (t === except) return;
      t.setAttribute("aria-expanded", "false");
      var m = document.getElementById(t.getAttribute("aria-controls")); if (m) m.hidden = true;
    });
  }
  $$("#tabs .mnav__top[aria-controls]").forEach(function (t) {
    var m = document.getElementById(t.getAttribute("aria-controls"));
    t.addEventListener("click", function (e) {
      e.stopPropagation();
      var open = t.getAttribute("aria-expanded") !== "true";
      closeMega(t);
      t.setAttribute("aria-expanded", open ? "true" : "false"); m.hidden = !open;
      if (open && e.detail === 0) { var f = m.querySelector("button"); if (f) f.focus(); }
    });
    m.addEventListener("keydown", function (e) {
      var items = $$("button", m).filter(function (b) { return b.offsetParent; });
      var i = items.indexOf(document.activeElement);
      if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    });
  });
  document.addEventListener("click", function (e) { if (!e.target.closest(".mnav__item")) closeMega(); });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    var open = $('#tabs .mnav__top[aria-expanded="true"]');
    if (open) { closeMega(); open.focus(); }
  });
  function openSide() {
    document.body.classList.add("side-open"); $("#sideShade").hidden = false;
    $("#menuBtn").setAttribute("aria-expanded", "true");
    var cur = $("#tabs .mnav__top"); if (cur) cur.focus();
  }
  function closeSide() {
    if (!document.body.classList.contains("side-open")) return;
    document.body.classList.remove("side-open"); $("#sideShade").hidden = true;
    $("#menuBtn").setAttribute("aria-expanded", "false");
  }
  $("#menuBtn").addEventListener("click", function () { document.body.classList.contains("side-open") ? closeSide() : openSide(); });
  $("#sideShade").addEventListener("click", closeSide);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && document.body.classList.contains("side-open")) { closeSide(); $("#menuBtn").focus(); } });
  window.addEventListener("popstate", function () { if (me) go(location.hash.slice(1) || "home"); });
  $$("[data-view]").forEach(function (b) { b.addEventListener("click", function () { go(b.dataset.view); }); });

  // Names saved before titles existed may already start with "د." or "أ.د." — don't repeat it.
  var TITLE_RE = /^\s*(?:[أا]\.?\s*د\.?|أستاذ\s+دكتور|استاذ\s+دكتور|د\.|دكتور|دكتوره|دكتورة|dr\.?|prof\.?)\s+/i;
  function bareName(n) { return String(n || "").replace(TITLE_RE, "").trim(); }
  function drName(d) { return d ? (d.title === "prof" ? "أ.د. " : "د. ") + bareName(d.name) : ""; }
  var ACCOUNT_AR = { individual: "فردي (Individual)", lab: "معمل لمعمل (Lab to Lab)", contract: "تعاقدات (Contracts)", free: "مجاني (Free)" };
  function accountText(o) {
    if (!o || !o.account_type || o.account_type === "individual") return "";
    return ACCOUNT_AR[o.account_type] + (o.account_name ? " — " + o.account_name : "");
  }
  function pidText(p) { return p && p.patient_no ? "ID " + p.patient_no : ""; }

  /* ---- TM prices ---- */
  var prices = {};
  function loadPrices() {
    return sb.from("test_prices").select("test_key,price").then(function (r) {
      r = OFF.keep("prices", r);
      if (r.error) { console.warn(r.error); return; }
      prices = {}; (r.data || []).forEach(function (x) { prices[x.test_key] = Number(x.price); });
      TESTS.forEach(function (t) { t.price = prices[t.id] || 0; });
    });
  }

  /* ---------------- doctors data ---------------- */
  function loadDoctors() {
    var q = sb.from("doctors").select("*").order("name");
    return q.then(function (r) {
      r = OFF.keep("doctors", r);
      doctors = r.data || [];
      if (!isAdmin() || r.cached) return;
      return sb.from("doctor_rates").select("doctor_id,percent").then(function (rr) {
        var map = {}; (rr.data || []).forEach(function (x) { map[x.doctor_id] = x.percent; });
        doctors.forEach(function (d) { d.percent = map[d.id]; });
      });
    }).then(fillDoctorSelect);
  }
  function fillDoctorSelect(keep) {
    var sel = $("#doctorSelect"), cur = typeof keep === "string" ? keep : sel.value, title = $("#doctorTitle").value;
    sel.innerHTML = "";
    sel.appendChild(h("option", { value: "" }, "بدون دكتور (جاي لوحده)"));
    doctors.filter(function (d) { return d.active && (!title || (d.title || "dr") === title); }).forEach(function (d) {
      sel.appendChild(h("option", { value: d.id }, drName(d) + (d.specialty ? " – " + d.specialty : "")));
    });
    sel.value = cur || "";
    if (sel.value !== (cur || "")) sel.value = "";
  }

  /* ================= NEW VISIT ================= */
  var lines = [];
  var selectPatient = null;
  var patientId = null, newNo = null, reserving = false;
  var newInit = false;
  TESTS.forEach(function (t) { t._n = norm([t.code, t.ar, t.en, (t.aka || []).join(" ")].join(" ")); });
  var TEST_BY = {}; TESTS.forEach(function (t) { TEST_BY[t.id] = t; });
  var CAT_AR = {}; (window.TEST_CATS || []).forEach(function (c) { CAT_AR[c.id] = c.ar; });
  var groups = [];

  /* ---- pre-sampling questions ---- */
  var MEDS = [["diabetes", "علاج سكر"], ["anticoag", "مسيل للدم"], ["thyroid", "علاج غدة"], ["antibiotic", "مضاد حيوي"],
    ["steroid", "كورتيزون"], ["liver", "علاج كبد"], ["antiviral", "علاج فيروسات"]];
  var CLIN_FLAGS = [["pregnant", "حامل"], ["transfusion", "نقل دم آخر ٣ شهور"], ["contrast", "أشعة بصبغة آخر أسبوع"],
    ["smoker", "مدخّن"]];
  var OUTSIDE = [["blood", "Blood"], ["serum", "Serum"], ["urine", "Urine"], ["stool", "Stool"], ["csf", "CSF"]];
  // Which outside sample a test usually needs, to pre-tick the boxes.
  var SAMPLE_TO_OUT = { edta: "blood", esr: "blood", citrate: "blood", heparin: "blood", bcult: "blood", qft: "blood",
    serum: "serum", fluoride: "serum", urine: "urine", stool: "stool", bloodurine: ["serum", "urine"], bloodstool: ["serum", "stool"], all3: ["serum", "urine", "stool"] };
  function clinicalText(c) {
    c = c || {}; var out = [];
    if (c.fasting) out.push("صايم" + (c.fasting_hours ? " " + c.fasting_hours + " س" : ""));
    else if (c.fasting === false) out.push("مش صايم");
    var m = MEDS.filter(function (x) { return (c.meds || []).indexOf(x[0]) > -1; }).map(function (x) { return x[1]; });
    if (m.length) out.push("بياخد: " + m.join("، "));
    CLIN_FLAGS.forEach(function (x) { if (c[x[0]]) out.push(x[1]); });
    if (c.outside_sample) {
      var os = OUTSIDE.filter(function (x) { return (c.outside_samples || []).indexOf(x[0]) > -1; }).map(function (x) { return x[1]; });
      out.push("عينة من برّه المعمل" + (os.length ? ": " + os.join("، ") : ""));
    }
    return out.join(" • ");
  }

  /* ---- result due time ----
   * Days a section usually takes. Same-day sections are ready 3 hours after the
   * visit; after 8 pm, or on Sunday (closed), it moves to the next working day.
   */
  var DUE_DAYS = { checkup: 0, blood: 0, coag: 0, sugar: 0, liver: 0, kidney: 0, lipids: 0, cardiac: 0, urine: 0,
    thyroid: 1, hormones: 1, vitamins: 1, tumor: 1, infect: 1, immuno: 2, drugs: 2, micro: 3, genetic: 14 };
  function nextOpen(d) { while (d.getDay() === 0) d.setDate(d.getDate() + 1); return d; }
  function dueFor(keys, from) {
    var now = from ? new Date(from) : new Date(), days = 0;
    keys.forEach(function (k) { var t = TEST_BY[k]; var n = t ? DUE_DAYS[t.cat] : 1; if (n == null) n = 1; if (n > days) days = n; });
    var d = new Date(now.getTime());
    if (days === 0) {
      d.setHours(d.getHours() + 3, 0, 0, 0);
      if (d.getHours() >= 20 || d.getDate() !== now.getDate() || now.getDay() === 0) {
        d = new Date(now.getTime()); d.setDate(d.getDate() + 1); d.setHours(12, 0, 0, 0);
      } else if (d.getHours() < 12) d.setHours(12);
    } else {
      d.setDate(d.getDate() + days); d.setHours(18, 0, 0, 0);
    }
    return nextOpen(d);
  }
  function toLocalInput(d) {
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function fmtDue(iso) {
    return new Date(iso).toLocaleString("ar-EG-u-nu-latn", { timeZone: "Africa/Cairo", weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  }
  // Late = not printed/released by the print date (or pickup date for old visits).
  function readyBy(o) { return o.print_at || o.due_at; }
  function isLate(o) { return readyBy(o) && (o.status === "registered" || o.status === "ready") && new Date(readyBy(o)) < new Date(); }
  function datesList(o, short) {
    return [
      ["استلام العينة", o.sample_at || o.created_at],
      ["الطباعة", o.print_at],
      ["استلام النتيجة", o.due_at]
    ].filter(function (x) { return x[1]; }).map(function (x) { return [x[0], short ? fmtDate(x[1], true) : fmtDue(x[1])]; });
  }

  /* ---- tubes for barcode labels ---- */
  var TUBES = {
    edta: "EDTA (دم)", esr: "ESR (دم)", serum: "سيرم", fluoride: "فلوريد (سكر)", citrate: "سترات (سيولة)",
    heparin: "هيبارين", qft: "QuantiFERON", bcult: "مزرعة دم", urine: "بول", stool: "براز", semen: "سائل منوي",
    swab: "مسحة", sputum: "بلغم", fluid: "سائل", scraping: "قشور", saliva: "لعاب", stone: "حصوة", tape: "شريط لاصق", breath: "نفس"
  };
  var SPLIT = { bloodurine: ["serum", "urine"], bloodstool: ["serum", "stool"], all3: ["serum", "urine", "stool"] };
  function shortName(t) { return t.test_key && TEST_BY[t.test_key] ? TEST_BY[t.test_key].code : String(t.name).split(" – ")[0]; }
  function tubesOf(tests) {
    var map = {}, order = [];
    tests.forEach(function (t) {
      var x = t.test_key && TEST_BY[t.test_key];
      var keys = x ? (SPLIT[x.sample] || [x.sample]) : ["other"];
      keys.forEach(function (k) {
        if (k === "skin") return;
        if (!map[k]) { map[k] = { key: k, label: TUBES[k] || (k === "other" ? "عينة" : (TEST_SAMPLES[k] && TEST_SAMPLES[k].ar) || k), tests: [] }; order.push(k); }
        map[k].tests.push(shortName(t));
      });
    });
    return order.map(function (k) { return map[k]; });
  }

  function initNew() {
    if (newInit) return; newInit = true;
    var f = $("#newForm");

    // كود المريض الجديد بيتحجز لوحده أول ما الموبايل يكمل
    function showNewNo() {
      if (patientId || !newNo) return;
      $("#patientNo").textContent = "كود المريض الجديد: " + newNo;
      $("#patientNo").classList.add("is-set");
      if (document.activeElement !== f.patient_no) { f.patient_no.value = newNo; f.patient_no.dataset.auto = "1"; }
    }
    function reserveNo() {
      if (newNo) { showNewNo(); return; }
      if (reserving) return; reserving = true;
      sb.rpc("reserve_patient_no").then(function (r) {
        reserving = false;
        if (r.error || !r.data) return; // لو الخاصية لسه مش متركّبة، يفضل زي الأول
        newNo = String(r.data); showNewNo();
      });
    }

    f.phone.addEventListener("input", function () {
      var p = phone(f.phone.value);
      patientId = null; $("#patientHint").hidden = true;
      var box = $("#matches"); box.hidden = true; box.innerHTML = "";
      if (!validPhone(p)) return;
      sb.from("patients").select(withBirth("id,patient_no,full_name,phone,sex,birth_year")).eq("phone", p).order("created_at").then(function (r) {
        if (phone(f.phone.value) !== p) return;
        if (!r.data || !r.data.length) { reserveNo(); return; }
        box.appendChild(h("span", { class: "muted" }, "متسجل قبل كده على الرقم ده:"));
        r.data.forEach(function (pt) {
          box.appendChild(h("button", { type: "button", class: "chip", onclick: function () { pickPatient(pt); } }, pt.full_name, h("small", { dir: "ltr" }, " " + pidText(pt))));
        });
        box.appendChild(h("button", { type: "button", class: "chip chip--ghost", onclick: function () { pickPatient(null); } }, "مريض جديد على نفس الرقم"));
        box.hidden = false;
      });
    });
    selectPatient = function (pt) {
      f.phone.value = pt.phone;
      f.phone.dispatchEvent(new Event("input"));
      pickPatient(pt);
    };
    function pickPatient(pt) {
      $("#matches").hidden = true;
      patientId = pt ? pt.id : null;
      $("#patientNo").textContent = pt ? "كود المريض: " + pt.patient_no : "مريض جديد — الكود بيطلع بعد التسجيل";
      $("#patientNo").classList.toggle("is-set", !!pt);
      if (pt && document.activeElement !== f.patient_no) f.patient_no.value = pt.patient_no;
      f.full_name.value = pt ? pt.full_name : "";
      f.sex.value = pt && pt.sex || "";
      $("#pregWrap").hidden = f.sex.value === "m";
      var ap = pt && ageParts(pt);
      f.age.value = ap ? ap.n : ""; f.age_unit.value = ap ? ap.unit : "y";
      f.title.value = (pt && pt.title) || "";
      [f.full_name, f.sex, f.age, f.age_unit, f.title].forEach(function (x) { x.disabled = !!pt; });
      var hint = $("#patientHint");
      hint.textContent = pt ? "مريض متسجل: " + pt.full_name + " (كود " + pt.patient_no + ") — هتتسجل الزيارة على ملفه." : "";
      hint.hidden = !pt;
      if (!pt) { if (f.patient_no.dataset.auto || !digits(f.patient_no.value)) { f.patient_no.value = ""; delete f.patient_no.dataset.auto; } if (validPhone(phone(f.phone.value))) reserveNo(); f.full_name.focus(); }
    }
    titleOptions().forEach(function (o) { f.title.appendChild(h("option", { value: o[0] }, o[1])); });
    f.title.addEventListener("change", function () { var s = titleSex(f.title.value); if (s) f.sex.value = s; });
    f.full_name.addEventListener("input", function () { if (patientId) pickPatient(null); });

    // patient ID lookup
    var pidTimer;
    f.patient_no.addEventListener("input", function () {
      clearTimeout(pidTimer);
      delete f.patient_no.dataset.auto;
      var n = digits(f.patient_no.value), err = $("#patientHint");
      if (n && n === newNo && !patientId) { err.hidden = true; return; }
      if (!n) { if (patientId) { f.phone.value = ""; pickPatient(null); } return; }
      pidTimer = setTimeout(function () {
        sb.from("patients").select(withBirth("id,patient_no,full_name,phone,sex,birth_year")).eq("patient_no", n).maybeSingle().then(function (r) {
          if (digits(f.patient_no.value) !== n) return;
          if (OFF.isNetErr(r)) { err.textContent = "البحث بالكود محتاج نت. اكتب الاسم والموبايل."; err.hidden = false; return; }
          if (r.error || !r.data) {
            if (patientId) { f.phone.value = ""; pickPatient(null); f.patient_no.focus(); }
            err.textContent = "مفيش مريض بالكود " + n + "."; err.hidden = false; return;
          }
          f.phone.value = r.data.phone; $("#matches").hidden = true;
          pickPatient(r.data);
        });
      }, 350);
    });

    // account type
    function accountChanged() {
      var acc = f.account_type.value, wrap = $("#accountNameWrap");
      wrap.hidden = acc !== "lab" && acc !== "contract";
      $("#accountNameLabel").textContent = acc === "lab" ? "اسم المعمل اللي باعت العينة" : "اسم الجهة المتعاقدة";
      fillPartnerList(acc); applyPartner();
      var free = acc === "free";
      f.discount.disabled = free; f.paid.disabled = free;
      if (free) { f.paid.value = ""; delete f.paid.dataset.touched; }
      else if (f.discount.dataset.free) { f.discount.value = 0; }
      if (!free) delete f.discount.dataset.free;
      sums();
    }
    $$('input[name="account_type"]', f).forEach(function (r) { r.addEventListener("change", accountChanged); });
    loadPartners();
    f.account_name.addEventListener("change", applyPartner);
    f.account_name.addEventListener("input", function () { clearTimeout(f._pt); f._pt = setTimeout(applyPartner, 400); });
    // discount code
    $("#applyCode").addEventListener("click", function () { applyCode(true); });
    f.discount_code.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); applyCode(true); } });

    $("#doctorTitle").addEventListener("change", function () { fillDoctorSelect(); });

    // TM / TG / CG tabs
    $$("#v-new .tabs3 [data-pane]").forEach(function (b) {
      b.addEventListener("click", function () {
        $$("#v-new .tabs3 [data-pane]").forEach(function (x) { x.setAttribute("aria-selected", x === b ? "true" : "false"); });
        $$("#v-new [data-pane-body]").forEach(function (x) { x.hidden = x.dataset.paneBody !== b.dataset.pane; });
        if (b.dataset.pane === "tm") search.focus();
      });
    });

    $("#quickDoctor").addEventListener("click", function () {
      formDialog("دكتور جديد", [
        { name: "title", label: "اللقب", type: "select", value: $("#doctorTitle").value || "dr", options: [["dr", "د. (دكتور)"], ["prof", "أ.د. (أستاذ دكتور)"]] },
        { name: "name", label: "اسم الدكتور", required: true },
        { name: "specialty", label: "التخصص" },
        { name: "phone", label: "الموبايل", type: "tel", attrs: { dir: "ltr" } }
      ], function (d) {
        if (d.name.length < 2) return "اكتب اسم الدكتور.";
        return sb.from("doctors").insert({ title: d.title || "dr", name: d.name, specialty: d.specialty || null, phone: d.phone || null }).select().single().then(function (r) {
          if (r.error) throw r.error;
          doctors.push(r.data); doctors.sort(function (a, b) { return a.name.localeCompare(b.name, "ar"); });
          if ($("#doctorTitle").value && $("#doctorTitle").value !== r.data.title) $("#doctorTitle").value = r.data.title;
          fillDoctorSelect(r.data.id);
          toast("اتضاف " + drName(r.data) + (isAdmin() ? ". حدد نسبته من صفحة الدكاترة." : ""));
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
          h("b", null, t.code), " ", t.ar, priceOf(t.id) ? h("small", null, money(priceOf(t.id))) : null));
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
      lines.push({ key: t.id, name: t.code + " – " + t.ar, price: priceOf(t.id) });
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
    f.c_fasting.addEventListener("change", function () {
      $("#fastHoursWrap").hidden = !f.c_fasting.checked;
      if (f.c_fasting.checked) f.c_hours.focus();
    });
    f.c_outside.addEventListener("change", function () {
      var on = f.c_outside.checked;
      $("#outsideWrap").hidden = !on;
      if (!on) { OUTSIDE.forEach(function (x) { f["os_" + x[0]].checked = false; }); return; }
      // pre-tick from the tests already picked
      lines.forEach(function (l) {
        var t = l.key && TEST_BY[l.key], k = t && SAMPLE_TO_OUT[t.sample];
        if (t && t.sample === "fluid" && /csf|نخاع/i.test(t.en + " " + t.ar + " " + (t.aka || []).join(" "))) k = "csf";
        [].concat(k || []).forEach(function (x) { f["os_" + x].checked = true; });
      });
    });
    f.sex.addEventListener("change", function () { $("#pregWrap").hidden = f.sex.value === "m"; if (f.sex.value === "m") f.c_pregnant.checked = false; });
    f.due_at.addEventListener("input", function () { f.due_at.dataset.touched = "1"; });
    f.print_at.addEventListener("input", function () { f.print_at.dataset.touched = "1"; updateDue(); });
    f.sample_at.addEventListener("input", function () { f.sample_at.dataset.touched = "1"; updateDue(); });

    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var err = $("#newError"); err.hidden = true;
      var p = phone(f.phone.value);
      if (!validPhone(p)) { showErr(err, "رقم الموبايل لازم يكون ١١ رقم ويبدأ بـ 01."); f.phone.focus(); return; }
      if (!patientId && f.full_name.value.trim().length < 2) { showErr(err, "اكتب اسم المريض."); f.full_name.focus(); return; }
      var ageBad = patientId ? "" : badAge(f.age.value, f.age_unit.value);
      if (ageBad) { showErr(err, ageBad); f.age.focus(); return; }
      if (!lines.length) { showErr(err, "اختار تحليل واحد على الأقل."); search.focus(); return; }
      var total = sumTotal(), acc = f.account_type.value, free = acc === "free";
      var disc = free ? total : num(f.discount.value);
      if (disc > total) { showErr(err, "الخصم أكبر من الإجمالي."); f.discount.focus(); return; }
      if ((acc === "lab" || acc === "contract") && f.account_name.value.trim().length < 2) {
        showErr(err, acc === "lab" ? "اكتب اسم المعمل اللي باعت العينة." : "اكتب اسم الجهة المتعاقدة."); f.account_name.focus(); return;
      }
      if (f.c_outside.checked && !OUTSIDE.some(function (x) { return f["os_" + x[0]].checked; })) {
        showErr(err, "اختار نوع العينة اللي جت من برّه المعمل."); f.os_blood.focus(); return;
      }
      var tS = f.sample_at.value ? new Date(f.sample_at.value) : new Date(), tP = f.print_at.value && new Date(f.print_at.value), tD = f.due_at.value && new Date(f.due_at.value);
      if (f.sample_at.dataset.touched && tS > new Date(Date.now() + 10 * 60000)) { showErr(err, "تاريخ استلام العينة لسه مجاش."); f.sample_at.focus(); return; }
      if (tP && tP < tS) { showErr(err, "تاريخ الطباعة لازم يكون بعد استلام العينة."); f.print_at.focus(); return; }
      if (tD && tD < (tP || tS)) { showErr(err, "تاريخ استلام النتيجة لازم يكون بعد الطباعة."); f.due_at.focus(); return; }
      var born = birthFrom(f.age.value, f.age_unit.value);
      var btn = f.querySelector('button[type="submit"]'); busy(btn, true);
      var doctorId = f.doctor_id.value || null;
      var auto = !(f.sample_at.dataset.touched && f.sample_at.value);
      // وقت الاستلام بالملّي ثانية هو اللي بيمنع تسجيل نفس الزيارة مرتين لو النت قطع في النص
      var at = new Date(auto ? Date.now() : tS.getTime() + Math.floor(Math.random() * 1000));
      if (tP && at > tP) at = tP;
      var args = {
        p_patient_id: patientId,
        p_patient: { full_name: f.full_name.value.trim(), phone: p, sex: f.sex.value, birth_year: born.year ? String(born.year) : "", birth_date: born.date || "", title: f.title.value },
        p_doctor_id: doctorId,
        p_discount: disc,
        p_paid: free ? 0 : f.paid.value === "" ? total - disc : num(f.paid.value),
        p_notes: f.notes.value,
        p_tests: lines.map(function (l) { return { key: l.key, name: l.name, price: num(l.price), out: isOut(l) }; }),
        p_clinical: readClinical(f),
        p_due_at: f.due_at.value ? new Date(f.due_at.value).toISOString() : null,
        p_sample_at: at.toISOString(),
        p_print_at: f.print_at.value ? new Date(f.print_at.value).toISOString() : null,
        p_account_type: acc,
        p_account_name: (acc === "lab" || acc === "contract") ? f.account_name.value.trim() : null,
        p_extra: {
          weight: f.weight.value, height: f.height.value, address: f.address.value.trim(),
          pay_method: f.pay_method.value, discount_code: codeApplied ? codeApplied.code : "",
          patient_no: patientId ? "" : newNo || ""
        }
      };
      function saveHere() {
        return OFF.enqueue(args, f.rx.files && f.rx.files[0], { auto: auto }).then(function (it) {
          busy(btn, false); if (!patientId) newNo = null; resetNew();
          okPop("اتحفظت على الجهاز", [["رقم مؤقت", it.tmp], ["المدفوع", money(args.p_paid)], ["الرفع", "لوحده لما النت يرجع"]], 1300);
          setTimeout(function () { OFF.slip(it); }, 1300);
        }, function (e) { console.warn(e); busy(btn, false); showErr(err, "مفيش نت، والجهاز مرضيش يحفظ الزيارة. متقفلش الصفحة، واكتبها على ورق."); });
      }
      if (!OFF.online()) { saveHere(); return; }
      OFF.send(sb, args, auto).then(function (r) {
        if (OFF.isNetErr(r)) { OFF.down(); saveHere(); return; }
        if (r.error) { busy(btn, false); showErr(err, r.error); return; }
        var row = r.data && r.data[0], file = f.rx.files && f.rx.files[0];
        var up = file ? uploadRx(row.order_id, file) : Promise.resolve();
        return up.then(function () {
          busy(btn, false);
          var paidNow = free ? 0 : f.paid.value === "" ? total - disc : num(f.paid.value);
          document.dispatchEvent(new CustomEvent("lab:visit-saved", { detail: { order_id: row.order_id } }));
          var savedNo = patientId ? null : newNo; if (!patientId) newNo = null;
          resetNew();
          okPop("تم حفظ الزيارة", [["كود الزيارة", row.order_code]].concat(savedNo ? [["كود المريض", savedNo]] : []).concat([ ["الصافي", money(Math.max(total - disc, 0))], ["المدفوع", money(paidNow)]]), 1300);
          go("visit/" + row.order_id);
          setTimeout(function () { openReceipt(row.order_id); }, 1300);
        });
      });
    });
    fillDoctorSelect();
    renderLines();
    loadGroups().then(renderGroupChips);
  }

  function uploadRx(orderId, file) {
    if (file.size > 8 * 1024 * 1024) { toast("صورة الروشتة أكبر من ٨ ميجا، ما اترفعتش.", true); return Promise.resolve(true); }
    var ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "jpg";
    var path = orderId + "/rx-" + Date.now() + "." + ext;
    return sb.storage.from("prescriptions").upload(path, file, { contentType: file.type || "application/octet-stream" }).then(function (r) {
      if (r.error) { toast("الزيارة اتسجلت، بس الروشتة ما اترفعتش: " + errText(r.error), true); return false; }
      return sb.from("orders").update({ prescription_path: path }).eq("id", orderId).then(function (x) { return !x.error; });
    });
  }
  /* ---- success popup ---- */
  function okPop(title, rows, ms) {
    var old = $(".okpop"); if (old) old.remove();
    var card = h("div", { class: "okpop__card", role: "status" },
      h("span", { class: "okpop__ic", "aria-hidden": "true" }, "✓"),
      h("h3", null, title),
      rows && rows.length ? h("dl", { class: "okpop__rows" }, rows.map(function (r) { return h("div", null, h("dt", null, r[0]), h("dd", null, r[1])); })) : null,
      h("p", null, "الرسالة هتختفي لوحدها خلال ثواني…"));
    var pop = h("div", { class: "okpop", onclick: function () { pop.remove(); } }, card);
    document.body.appendChild(pop);
    setTimeout(function () { if (pop.parentNode) pop.remove(); }, ms || 2200);
  }
  function readClinical(f) {
    var c = {};
    if (f.c_fasting.checked) { c.fasting = true; var hrs = parseInt(digits(f.c_hours.value), 10); if (hrs > 0) c.fasting_hours = hrs; }
    var meds = MEDS.filter(function (m) { return f["m_" + m[0]].checked; }).map(function (m) { return m[0]; });
    if (meds.length) c.meds = meds;
    if (f.c_pregnant.checked && f.sex.value !== "m") c.pregnant = true;
    if (f.c_transfusion.checked) c.transfusion = true;
    if (f.c_contrast.checked) c.contrast = true;
    if (f.c_smoker.checked) c.smoker = true;
    if (f.c_outside.checked) {
      c.outside_sample = true;
      c.outside_samples = OUTSIDE.filter(function (x) { return f["os_" + x[0]].checked; }).map(function (x) { return x[0]; });
    }
    return c;
  }

  function loadGroups() {
    return sb.from("test_groups").select("*").order("sort_order").order("name").then(function (r) {
      r = OFF.keep("groups", r);
      if (r.error) { console.warn(r.error); return; }
      groups = r.data || [];
    });
  }
  // CG items can point to a TG group: {group: id, name}. Expand to single tests.
  function expandItems(items, seen) {
    var out = [];
    seen = seen || {};
    (items || []).forEach(function (x) {
      if (x.group) {
        if (seen[x.group]) return; seen[x.group] = 1;
        var g = groups.filter(function (y) { return y.id === x.group; })[0];
        if (g) out = out.concat(expandItems(g.items, seen));
      } else out.push(num(x.price) || !prices[x.key] ? x : { key: x.key, name: x.name, price: prices[x.key] }); // من غير سعر خاص: سعر التحليل نفسه
    });
    return out;
  }
  function groupTotal(g) { return expandItems(g.items).reduce(function (s, x) { return s + num(x.price); }, 0); }
  function renderGroupChips() {
    ["tg", "cg"].forEach(function (kind) {
      var box = $("#" + kind + "Chips"); if (!box) return;
      box.innerHTML = "";
      var act = groups.filter(function (g) { return g.kind === kind && g.active && g.items && g.items.length; });
      if (!act.length) {
        box.appendChild(h("p", { class: "empty" }, kind === "tg"
          ? "لسه مفيش مجموعات تحاليل (TG). المدير يقدر يضيفها من «مجموعات التحاليل»."
          : "لسه مفيش مجموعات خاصة (CG). المدير يقدر يعملها من «مجموعات التحاليل» من تحاليل فردية ومجموعات TG."));
        return;
      }
      act.forEach(function (g) {
        var items = expandItems(g.items);
        box.appendChild(h("button", { type: "button", class: "chip chip--ghost gchip", title: items.map(function (x) { return x.name; }).join("\n"),
          onclick: function () { addGroup(g); } }, g.name, h("small", null, items.length + " تحليل" + (offerOn(g) ? " • عرض " + money(g.offer_price) : groupTotal(g) ? " • " + money(groupTotal(g)) : ""))));
      });
    });
  }
  function offerOn(g) {
    return g.offer_price != null && (!g.valid_until || g.valid_until >= toLocalInput(new Date()).slice(0, 10));
  }
  function addGroup(g) {
    var added = [], items = expandItems(g.items);
    items.forEach(function (x) {
      var dup = lines.some(function (l) { return (x.key && l.key === x.key) || (!x.key && l.name === x.name); });
      if (dup) return;
      var l = { key: x.key || "", name: x.name, price: x.key && listPrices && listPrices[x.key] != null ? listPrices[x.key] : (x.price || 0) };
      lines.push(l); added.push(l);
    });
    // offer: spread the offer price over the tests just added
    if (offerOn(g) && added.length === items.length && !listPrices) {
      var full = added.reduce(function (s, l) { return s + num(l.price); }, 0), left = Number(g.offer_price);
      added.forEach(function (l, i) {
        var p = i === added.length - 1 ? left : full ? Math.round(num(l.price) * g.offer_price / full) : Math.round(g.offer_price / added.length);
        l.price = Math.max(p, 0); left -= l.price;
      });
    }
    renderLines();
    toast(added.length ? "اتضاف " + added.length + " تحليل من «" + g.name + "»" + (offerOn(g) && !listPrices ? " بسعر العرض " + money(g.offer_price) : "") : "تحاليل «" + g.name + "» متضافة بالفعل");
  }

  /* ---- partners, price lists, discount codes ---- */
  var partners = [], listPrices = null;
  function priceOf(key, fallback) {
    if (listPrices && listPrices[key] != null) return listPrices[key];
    var t = TEST_BY[key]; return t ? (t.price || 0) : (fallback || 0);
  }
  function loadPartners() {
    return sb.from("partners").select("id,kind,name,price_list_id,terms,active").eq("active", true).order("name").then(function (r) {
      r = OFF.keep("partners", r);
      partners = r.error ? [] : r.data;
      if (!r.error && !r.cached) keepPriceLists();
      if (r.error && !OFF.isNetErr(r)) {
        // before migration 029: fall back to names typed on old visits
        return sb.from("orders").select("account_type,account_name").not("account_name", "is", null).limit(500).then(function (o) {
          var seen = {};
          (o.data || []).forEach(function (x) { var k = x.account_type + x.account_name; if (!seen[k]) { seen[k] = 1; partners.push({ kind: x.account_type, name: x.account_name }); } });
        });
      }
    }).then(function () { var f = $("#newForm"); if (f) fillPartnerList(f.account_type.value); });
  }
  // أسعار الجهات بتتحفظ على الجهاز عشان السعر يطلع صح من غير نت
  function keepPriceLists() {
    var ids = partners.map(function (p) { return p.price_list_id; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
    ids.reduce(function (p, id) { return p.then(function () { return priceList(id); }); }, Promise.resolve());
  }
  function priceList(id) {
    return sb.from("price_list_items").select("test_key,price").eq("list_id", id).then(function (r) { return OFF.keep("list:" + id, r); });
  }
  function fillPartnerList(acc) {
    var dl = $("#accountNames"); dl.innerHTML = "";
    partners.filter(function (p) { return p.kind === acc; }).forEach(function (p) { dl.appendChild(h("option", { value: p.name })); });
  }
  function applyPartner() {
    var f = $("#newForm"), acc = f.account_type.value, hint = $("#priceListHint");
    var p = (acc === "lab" || acc === "contract") ? partners.filter(function (x) { return x.kind === acc && x.name === f.account_name.value.trim(); })[0] : null;
    var id = p && p.price_list_id;
    if (!id) {
      hint.hidden = !p || p.terms !== "credit"; hint.textContent = p && p.terms === "credit" ? "الجهة دي حسابها آجل." : "";
      if (listPrices) { listPrices = null; repriceLines(); }
      return;
    }
    priceList(id).then(function (r) {
      if (r.error) { toast("أسعار الجهة دي مش متاحة من غير نت. راجع الأسعار بنفسك.", true); return; }
      listPrices = {}; r.data.forEach(function (x) { listPrices[x.test_key] = Number(x.price); });
      repriceLines();
      hint.hidden = false;
      hint.textContent = "بنستخدم قايمة أسعار الجهة دي (" + r.data.length + " تحليل)" + (p.terms === "credit" ? "، وحسابها آجل." : ".");
    });
  }
  function repriceLines() {
    lines.forEach(function (l) {
      if (!l.key) return;
      if (listPrices && listPrices[l.key] != null) { if (l.base == null) l.base = l.price; l.price = listPrices[l.key]; }
      else if (l.base != null) { l.price = l.base; delete l.base; }
    });
    renderLines();
  }
  var codeApplied = null;
  function applyCode(showMsg) {
    var f = $("#newForm"), code = f.discount_code.value.trim().toUpperCase(), hint = $("#codeHint");
    if (!code) { codeApplied = null; hint.hidden = true; return Promise.resolve(); }
    return sb.from("discount_codes").select("*").eq("code", code).maybeSingle().then(function (r) {
      if (r.error) { codeApplied = null; hint.hidden = false; hint.classList.add("is-bad"); hint.textContent = OFF.isNetErr(r) ? "كود الخصم محتاج نت. تقدر تكتب الخصم بإيدك." : errText(r.error); return; }
      var c = r.data, today = toLocalInput(new Date()).slice(0, 10);
      var bad = !c ? "الكود ده مش موجود." : !c.active ? "الكود ده موقوف." : c.valid_until && c.valid_until < today ? "الكود ده انتهى." :
        c.max_uses && c.uses >= c.max_uses ? "الكود ده اتستخدم العدد المسموح." : null;
      hint.hidden = false; hint.classList.toggle("is-bad", !!bad);
      if (bad) { codeApplied = null; hint.textContent = bad; return; }
      codeApplied = c;
      var total = sumTotal(), d = c.kind === "pct" ? Math.round(total * c.value / 100) : Math.min(Number(c.value), total);
      f.discount.value = d; sums();
      hint.textContent = "اتطبّق الكود: خصم " + (c.kind === "pct" ? c.value + "%" : money(c.value)) + " = " + money(d) + ".";
      if (showMsg) toast("اتطبّق كود الخصم.");
    });
  }
  function updateDue() {
    var f = $("#newForm"); if (!f) return;
    if (!f.sample_at.dataset.touched) f.sample_at.value = toLocalInput(new Date());
    var from = f.sample_at.value ? new Date(f.sample_at.value) : new Date();
    if (!f.print_at.dataset.touched) {
      f.print_at.value = lines.length ? toLocalInput(dueFor(lines.map(function (l) { return l.key; }).filter(Boolean), from)) : "";
    }
    if (!f.due_at.dataset.touched) f.due_at.value = f.print_at.value;
  }

  function sumTotal() { return lines.reduce(function (s, l) { return s + num(l.price); }, 0); }
  function sums() {
    var f = $("#newForm"), total = sumTotal();
    if (f.account_type.value === "free") { f.discount.value = total; f.discount.dataset.free = "1"; }
    var net = Math.max(total - num(f.discount.value), 0);
    $("#sumTotal").textContent = money(total);
    $("#sumNet").textContent = money(net);
    if (!f.paid.dataset.touched) f.paid.placeholder = String(net);
    updateDue();
  }
  function isOut(l) { return l.out != null ? l.out : !!OUT[l.key]; }
  function outCheck(l) {
    var cb = h("input", { type: "checkbox", "aria-label": "بيتعمل في معمل تاني: " + l.name }); cb.checked = isOut(l);
    cb.addEventListener("change", function () { l.out = cb.checked; });
    return h("label", { class: "check check--sm outlab", title: "مش هيخصم محاليل. الأنابيب والسرنجات بتتخصم" }, cb, h("span", null, "في معمل تاني"));
  }
  function renderLines(focusLast) {
    var tb = $("#lines"); tb.innerHTML = "";
    lines.forEach(function (l, i) {
      var price = h("input", { type: "number", min: 0, step: 1, inputmode: "numeric", value: l.price, "aria-label": "سعر " + l.name });
      price.addEventListener("input", function () { l.price = price.value; sums(); });
      tb.appendChild(h("tr", null,
        h("td", null, l.name, hasOut ? outCheck(l) : null),
        h("td", null, price),
        h("td", null, h("button", { type: "button", class: "x", "aria-label": "شيل " + l.name, onclick: function () { lines.splice(i, 1); renderLines(); } }, "×"))));
      if (focusLast && i === lines.length - 1 && !l.price) setTimeout(function () { price.focus(); price.select(); });
    });
    $("#linesEmpty").hidden = lines.length > 0;
    sums();
  }
  function resetNew() {
    var f = $("#newForm");
    f.reset(); delete f.paid.dataset.touched; delete f.due_at.dataset.touched; delete f.print_at.dataset.touched; delete f.sample_at.dataset.touched; patientId = null; lines = [];
    $("#fastHoursWrap").hidden = true; $("#pregWrap").hidden = false; $("#outsideWrap").hidden = true;
    [f.full_name, f.sex, f.age, f.age_unit, f.title, f.discount, f.paid].forEach(function (x) { x.disabled = false; });
    delete f.discount.dataset.free;
    $("#accountNameWrap").hidden = true; $("#priceListHint").hidden = true; $("#codeHint").hidden = true;
    listPrices = null; codeApplied = null;
    $("#patientNo").textContent = "مريض جديد — الكود بيطلع بعد التسجيل"; $("#patientNo").classList.remove("is-set");
    $("#matches").hidden = true; $("#patientHint").hidden = true; delete f.patient_no.dataset.auto;
    fillDoctorSelect(""); renderLines();
  }

  /* ---------------- receipt ---------------- */
  var ORDER_SELECT = "id,code,status,total,discount,net,paid,notes,created_at,result_path,released_at,result_expires_at,doctor_id,clinical,sample_at,print_at,due_at,account_type,account_name," +
    "patient_id,patients!inner(id,patient_no,full_name,phone,sex,birth_year,email),doctors(name,title),order_tests(id,name,price,test_key,finished_at,verified_at,printed_at,delivered_at),rv:result_values(count),tx:text_results(count)";

  // Values entered for the visit -> the report can be drawn from them.
  function hasValues(o) { return !!(o && ((o.rv && o.rv[0] && o.rv[0].count > 0) || (o.tx && o.tx[0] && o.tx[0].count > 0))); }
  function canRelease(o) { return o.status === "ready" || (o.status === "registered" && hasValues(o)); }
  function openReport(o, print) {
    window.open(new URL("report.html?id=" + o.id + (print ? "&print=1" : ""), location.href).href, "_blank", "noopener");
  }

  function openReceipt(id) {
    sb.from("orders").select(withBirth(ORDER_SELECT)).eq("id", id).single().then(function (r) {
      if (r.error) { toast(errText(r.error), true); return; }
      var o = r.data, link = siteUrl("result.html?code=" + o.code);
      var b = $("#receiptBody"); b.innerHTML = "";
      b.appendChild(h("header", { class: "receipt__head" },
        h("img", { src: "../images/brand/emblem.png", alt: "", width: 56, height: 56 }),
        h("div", null, h("strong", null, "معمل الراعي الصالح للتحاليل الطبية"), h("small", null, LAB.address.ar), h("small", { dir: "ltr" }, LAB.phone))));
      b.appendChild(h("div", { class: "receipt__meta" },
        h("div", null, h("span", null, "المريض"), h("b", null, o.patients.full_name)),
        h("div", null, h("span", null, "كود المريض"), h("b", { dir: "ltr" }, String(o.patients.patient_no))),
        h("div", null, h("span", null, "التاريخ"), h("b", null, fmtDate(o.created_at, true))),
        o.doctors ? h("div", null, h("span", null, "تحويل من"), h("b", null, drName(o.doctors))) : null,
        accountText(o) ? h("div", null, h("span", null, "نوع الحساب"), h("b", null, accountText(o))) : null,
        h("div", null, h("span", null, "استلام العينة"), h("b", null, fmtDate(o.sample_at || o.created_at, true))),
        o.due_at ? h("div", { class: "receipt__due" }, h("span", null, "استلام النتيجة"), h("b", null, fmtDue(o.due_at))) : null));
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
        (o.due_at ? "ميعاد استلام النتيجة: " + fmtDue(o.due_at) + "\n" : "") +
        "أول ما النتيجة تجهز هنبعتلك رسالة، وتقدر تفتحها من هنا بالكود وآخر ٤ أرقام من موبايلك:\n" + link);
      receiptOrder = o;
      $("#receipt").showModal();
    });
  }
  var receiptOrder = null;
  $("#receiptLabels").addEventListener("click", function () { if (receiptOrder) openLabels(receiptOrder); });
  $("#printReceipt").addEventListener("click", function () { document.body.classList.add("printing-receipt"); window.print(); });
  window.addEventListener("afterprint", function () { document.body.classList.remove("printing-receipt"); });

  /* ================= ORDERS ================= */
  var ordersInit = false, searchTimer;
  function loadOrders() {
    if (!ordersInit) {
      ordersInit = true;
      $("#oSearch").addEventListener("input", function () { clearTimeout(searchTimer); searchTimer = setTimeout(loadOrders, 300); });
      ["#oStatus", "#oRange", "#oStep", "#oAccount"].forEach(function (s) { $(s).addEventListener("change", loadOrders); });
      $("#oRefresh").addEventListener("click", loadOrders);
    }
    var step = $("#oStep").value;
    var q = sb.from("orders").select(withBirth(ORDER_SELECT) + (step ? ",pend:order_tests!inner(id)" : "")).order("created_at", { ascending: false }).limit(200);
    if (step) {
      var prevStep = STEPS[STEPS.indexOf(step) - 1];
      q = q.is("pend." + step + "_at", null).neq("status", "cancelled");
      if (prevStep) q = q.not("pend." + prevStep + "_at", "is", null);
    }
    var acc = $("#oAccount").value; if (acc) q = q.eq("account_type", acc);
    q = q.eq("hidden", false);
    var term = $("#oSearch").value.trim(), d = digits(term);
    if (term) {
      if (/^\d{8}$/.test(d)) q = q.eq("code", d);
      else if (d && d.length <= 7 && d.length === term.replace(/\s/g, "").length) q = q.or("patient_no.eq." + d + (d.length >= 4 ? ",phone.like.*" + d + "*" : ""), { foreignTable: "patients" });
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
    loadTodayBar();
  }

  /* ---- per-test status: F V P D ---- */
  var STEPS = ["finished", "verified", "printed", "delivered"];
  var STEP_AR = { finished: "خِلص", verified: "اتراجع", printed: "اتطبع", delivered: "اتسلّم" };
  var STEP_LETTER = { finished: "F", verified: "V", printed: "P", delivered: "D" };
  var STEP_LATE = { finished: "لم تُدخل", verified: "لم تُراجع", printed: "لم تُطبع", delivered: "لم تُسلّم" };
  function stepAllowed(step) { return step === "printed" || step === "delivered" || canResults(); }
  function progressEl(o) {
    var t = o.order_tests || [], n = t.length;
    if (!n || o.status === "cancelled") return null;
    return h("span", { class: "fvpd", title: STEPS.map(function (s) { return STEP_AR[s] + ": " + t.filter(function (x) { return x[s + "_at"]; }).length + "/" + n; }).join("\n") },
      STEPS.map(function (s) {
        var c = t.filter(function (x) { return x[s + "_at"]; }).length;
        return h("b", { class: c === n ? "is-done" : c ? "is-part" : null, dir: "ltr" }, STEP_LETTER[s] + (c === n ? "" : " " + c + "/" + n));
      }));
  }
  // Which stage is waiting: the first step not done on some test (after the step before it).
  function lateStepsOf(tests) {
    var out = {};
    (tests || []).forEach(function (x) {
      for (var i = 0; i < STEPS.length; i++) {
        if (!x[STEPS[i] + "_at"]) { out[STEPS[i]] = 1; break; }
      }
    });
    return out;
  }
  function setStep(o, ids, step, on) {
    return sb.rpc("set_test_status", { p_order: o.id, p_tests: ids, p_step: step, p_on: on }).then(function (r) {
      if (r.error) throw r.error;
      return sb.from("order_tests").select("id,name,price,test_key," + (hasOut ? "outsourced," : "") + "finished_at,verified_at,printed_at,delivered_at").eq("order_id", o.id).order("id");
    }).then(function (r) { if (r.error) throw r.error; o.order_tests = r.data; return o; });
  }
  function openStatus(o) {
    var box = h("div", { class: "tstatus" });
    function render() {
      box.innerHTML = "";
      box.appendChild(h("p", { class: "hint" }, "F خِلص على الجهاز • V اتراجع • P اتطبع • D اتسلّم للمريض. «خِلص» و«اتراجع» للأخصائي أو المدير."));
      var t = h("table", { class: "table tstatus__t" });
      var head = h("tr", null, h("th", null, "التحليل"));
      STEPS.forEach(function (s) {
        var all = o.order_tests.every(function (x) { return x[s + "_at"]; });
        head.appendChild(h("th", null, h("span", { dir: "ltr" }, STEP_LETTER[s]), " ", STEP_AR[s],
          stepAllowed(s) ? h("button", { type: "button", class: "linkbtn tstatus__all", onclick: function (e) { run(null, s, !all, e.target); } }, all ? "شيل الكل" : "الكل") : null));
      });
      t.appendChild(h("thead", null, head));
      var tb = h("tbody"); t.appendChild(tb);
      o.order_tests.forEach(function (x) {
        var tr = h("tr", null, h("td", null, x.name));
        STEPS.forEach(function (s) {
          var cb = h("input", { type: "checkbox", checked: !!x[s + "_at"], disabled: !stepAllowed(s), "aria-label": STEP_AR[s] + " " + x.name });
          cb.addEventListener("change", function () { run([x.id], s, cb.checked, cb); });
          tr.appendChild(h("td", { class: "tstatus__c" }, cb, x[s + "_at"] ? h("small", null, fmtDate(x[s + "_at"], true)) : null));
        });
        tb.appendChild(tr);
      });
      box.appendChild(h("div", { class: "table-wrap" }, t));
    }
    function run(ids, step, on, el) {
      busy(el, true);
      setStep(o, ids, step, on).then(function () { render(); refreshRow(o); }, function (e) { busy(el, false); toast(errText(e), true); render(); });
    }
    render();
    infoDialog("حالة تحاليل " + o.patients.full_name + " (" + o.code + ")", box);
  }
  function refreshRow(o) {
    var old = $('#ordersTable tr[data-id="' + o.id + '"]'); if (old) old.replaceWith(orderRow(o));
    loadTodayBar();
  }

  /* ---- today's summary bar ---- */
  function loadTodayBar() {
    var bar = $("#todayBar"); if (!bar) return;
    var from = new Date(); from.setHours(0, 0, 0, 0);
    sb.from("orders").select("id,account_type,order_tests(finished_at,verified_at,printed_at,delivered_at)")
      .gte("created_at", from.toISOString()).neq("status", "cancelled").then(function (r) {
      if (r.error) return;
      var late = { finished: 0, verified: 0, printed: 0, delivered: 0 }, acc = {};
      r.data.forEach(function (o) {
        var l = lateStepsOf(o.order_tests); Object.keys(l).forEach(function (k) { late[k]++; });
        acc[o.account_type] = (acc[o.account_type] || 0) + 1;
      });
      bar.innerHTML = "";
      function chip(label, n, on, onclick) {
        return h("button", { type: "button", class: "today__chip" + (on ? " is-on" : "") + (n ? "" : " is-zero"), onclick: onclick }, label, h("b", null, String(n)));
      }
      bar.appendChild(h("span", { class: "today__title" }, "النهارده"));
      bar.appendChild(chip("كل الزيارات", r.data.length, $("#oRange").value === "1" && !$("#oStep").value && !$("#oAccount").value, function () {
        $("#oRange").value = "1"; $("#oStep").value = ""; $("#oAccount").value = ""; loadOrders();
      }));
      STEPS.forEach(function (s) {
        bar.appendChild(chip(STEP_LATE[s], late[s], $("#oStep").value === s, function () {
          $("#oRange").value = "1"; $("#oStep").value = $("#oStep").value === s ? "" : s; loadOrders();
        }));
      });
      ["individual", "lab", "contract", "free"].forEach(function (a) {
        if (!acc[a]) return;
        bar.appendChild(chip(ACCOUNT_AR[a].split(" (")[0], acc[a], $("#oAccount").value === a, function () {
          $("#oRange").value = "1"; $("#oAccount").value = $("#oAccount").value === a ? "" : a; loadOrders();
        }));
      });
    });
  }

  function orderRow(o) {
    var rest = Number(o.net) - Number(o.paid);
    var acts = h("div", { class: "acts" });
    acts.appendChild(h("button", { type: "button", class: "btn btn--sm btn--primary", onclick: function () { go("visit/" + o.id); } }, "فتح الزيارة"));
    acts.appendChild(h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { openReceipt(o.id); } }, "الإيصال"));
    if (o.status !== "cancelled") acts.appendChild(h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { openLabels(o); } }, "استيكرات"));
    if (o.status !== "cancelled") {
      if (canResults() && o.status !== "released") {
        acts.appendChild(h("button", { type: "button", class: "btn btn--sm " + (o.result_path || hasValues(o) ? "btn--ghost" : "btn--primary"), onclick: function () { uploadResult(o); } },
          o.result_path ? "تغيير الملف" : hasValues(o) ? "رفع ملف" : "رفع النتيجة"));
      }
      if (o.result_path) acts.appendChild(h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { viewResult(o); } }, "عرض"));
      if (hasValues(o)) acts.appendChild(h("button", { type: "button", class: "btn btn--sm " + (o.status === "released" ? "btn--ghost" : "btn--primary"), onclick: function () { openReport(o); } }, "التقرير"));
      if (canResults() && canRelease(o)) {
        acts.appendChild(h("button", { type: "button", class: "btn btn--sm btn--primary", onclick: function (e) { releaseResult(o, e.target); } }, "اعتماد"));
      }
      if (o.status === "released") {
        acts.appendChild(h("a", { class: "btn btn--sm btn--wa", target: "_blank", rel: "noopener", href: resultWa(o) }, "ابعت للمريض"));
      }
      if (rest > 0) acts.appendChild(h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { collect(o); } }, "تحصيل"));
    }
    if (o.status !== "cancelled" && canResults() && (o.status !== "released" || isAdmin())) {
      acts.appendChild(h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { enterValues(o); } }, "إدخال القيم"));
      if (window.LabWritten && window.LabWritten.writtenTests(o).length) {
        acts.appendChild(h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { window.LabWritten.open(o, loadOrders); } }, "نتايج مكتوبة"));
      }
    }
    if (o.status !== "cancelled" && (o.order_tests || []).length) acts.appendChild(h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { openStatus(o); } }, "حالة التحاليل"));
    if (o.status !== "cancelled") acts.appendChild(h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { printEnvelope(o); } }, "ظرف"));
    if (o.status === "released") {
      acts.appendChild(h("a", { class: "btn btn--sm btn--ghost", href: smsLink(o) }, "SMS"));
      acts.appendChild(h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { sendEmail(o); } }, "E-mail"));
    }
    acts.appendChild(h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { orderDetails(o); } }, "تفاصيل"));

    return h("tr", { class: o.status === "cancelled" ? "is-cancelled" : null, "data-id": o.id },
      h("td", { dir: "ltr", class: "mono" }, h("a", { class: "plink", href: "#visit/" + o.id, onclick: function (e) { e.preventDefault(); go("visit/" + o.id); } }, o.code)),
      h("td", null, fmtDate(o.created_at, true),
        readyBy(o) && o.status !== "released" && o.status !== "cancelled"
          ? h("small", { class: isLate(o) ? "due" : "muted" }, (isLate(o) ? "متأخرة — الطباعة كانت " : (o.print_at ? "الطباعة " : "النتيجة ")) + fmtDue(readyBy(o))) : null),
      h("td", null, h("a", { class: "plink", href: "#patient/" + o.patient_id, onclick: function (e) { e.preventDefault(); go("patient/" + o.patient_id); } }, o.patients.full_name), h("small", { dir: "ltr" }, o.patients.phone + " · " + pidText(o.patients))),
      h("td", null, o.doctors ? drName(o.doctors) : h("span", { class: "muted" }, "—")),
      h("td", null, money(o.net), accountText(o) ? h("small", { class: "acct" }, accountText(o)) : null, rest > 0 ? h("small", { class: "due" }, "باقي " + money(rest)) : null),
      h("td", null, h("span", { class: "badge badge--" + o.status }, STATUS_AR[o.status]), progressEl(o),
        o.status === "released" && o.result_expires_at ? h("small", null, "متاحة لحد " + fmtDate(o.result_expires_at)) : null,
        o.status === "released" && rest > 0 ? h("small", { class: "due" }, "مقفولة للمريض لحد ما يدفع الباقي") : null),
      h("td", null, acts));
  }

  function resultText(o, plain) {
    var rest = Number(o.net) - Number(o.paid), first = o.patients.full_name.split(" ")[0];
    var url = siteUrl("result.html?code=" + o.code);
    return "أهلاً " + first + "، نتيجة تحاليلك في معمل الراعي الصالح جاهزة.\n" +
      (rest > 0 ? "فيه مبلغ متبقي " + money(rest) + "، ادفعه في المعمل وبعدها النتيجة هتفتح من اللينك: " : "افتحها من هنا: ") + url + "\n" +
      "كود الزيارة " + o.code + "، واكتب آخر ٤ أرقام من موبايلك." + (plain ? "\n\nمعمل الراعي الصالح للتحاليل الطبية – الكشح" : "");
  }
  function smsLink(o) { return "sms:" + o.patients.phone + "?body=" + encodeURIComponent(resultText(o)); }
  function sendEmail(o) {
    function open(mail) {
      location.href = "mailto:" + encodeURIComponent(mail) + "?subject=" + encodeURIComponent("نتيجة تحاليلك – معمل الراعي الصالح (" + o.code + ")") +
        "&body=" + encodeURIComponent(resultText(o, true));
    }
    if (o.patients.email) { open(o.patients.email); return; }
    formDialog("إيميل " + o.patients.full_name, [
      { name: "email", label: "الإيميل", type: "email", attrs: { dir: "ltr", autocomplete: "off", required: true } }
    ], function (d) {
      var m = String(d.email || "").trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) return "اكتب إيميل صحيح.";
      return sb.from("patients").update({ email: m }).eq("id", o.patients.id).select("id").single().then(function (r) {
        if (r.error) throw r.error; o.patients.email = m; open(m);
      });
    }, "حفظ وفتح الإيميل");
  }

  function envBarcode(code) {
    var d = h("div", { class: "envelope__bc" });
    if (window.LabBarcode) d.appendChild(LabBarcode.svg(code));
    return d;
  }
  /* ---- envelope (DL 220 × 110 mm) ---- */
  function printEnvelope(o) {
    var p = o.patients, sheet = $("#envelopeSheet"); sheet.innerHTML = "";
    sheet.appendChild(h("div", { class: "envelope" },
      h("div", { class: "envelope__lab" },
        h("img", { src: "../images/brand/emblem.png", alt: "", width: 56, height: 56 }),
        h("div", null, h("strong", null, "معمل الراعي الصالح للتحاليل الطبية"), h("span", null, "Good Shepherd Medical Lab"),
          h("small", null, (LAB.address && LAB.address.ar) || ""), h("small", { dir: "ltr" }, LAB.phone || ""))),
      h("div", { class: "envelope__to" },
        h("span", { class: "envelope__k" }, "السيد / السيدة"),
        h("strong", null, p.full_name),
        h("div", { class: "envelope__meta" },
          h("span", null, "كود الزيارة ", h("bdi", { dir: "ltr" }, o.code)),
          p.patient_no ? h("span", null, "كود المريض ", h("bdi", { dir: "ltr" }, String(p.patient_no))) : null,
          h("span", null, fmtDate(o.created_at))),
        o.doctors ? h("span", { class: "envelope__dr" }, "تحت إشراف " + drName(o.doctors)) : null,
        envBarcode(o.code)),
      h("p", { class: "envelope__note" }, "نتيجة تحاليل طبية • سرّي")));
    var st = $("#labelPageStyle");
    if (!st) { st = h("style", { id: "labelPageStyle" }); document.head.appendChild(st); }
    st.textContent = "@media print { @page { size: 220mm 110mm; margin: 0; } }";
    document.body.classList.add("printing-envelope");
    setTimeout(function () { window.print(); }, 50);
  }
  window.addEventListener("afterprint", function () {
    if (!document.body.classList.contains("printing-envelope")) return;
    document.body.classList.remove("printing-envelope");
    $("#envelopeSheet").innerHTML = "";
    var st = $("#labelPageStyle"); if (st) st.textContent = "";
  });

  function resultWa(o) {
    var rest = Number(o.net) - Number(o.paid);
    if (rest > 0) return waTo(o.patients.phone,
      "أهلاً " + o.patients.full_name.split(" ")[0] + "، نتيجة تحاليلك في معمل الراعي الصالح جاهزة ✅\n" +
      "فيه مبلغ متبقي " + money(rest) + "، ادفعه في المعمل وبعدها النتيجة هتفتح معاك على طول من هنا: " + siteUrl("result.html?code=" + o.code) + "\n" +
      "اكتب آخر ٤ أرقام من موبايلك. لو عندك أي سؤال، ابعتلنا هنا.");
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
    sb.from("orders").update({ status: "released" }).eq("id", o.id).select(withBirth(ORDER_SELECT)).single().then(function (r) {
      busy(btn, false);
      if (r.error) { toast(errText(r.error), true); return; }
      var due = Number(r.data.net) - Number(r.data.paid);
      toast(due > 0 ? "اتعتمدت، بس فيه باقي " + money(due) + ": المريض مش هيقدر يفتح النتيجة لحد ما يدفعه." : "اتعتمدت. اضغط «ابعت للمريض» عشان تبعتله اللينك على واتساب.");
      var o2 = r.data;
      setStep(o2, null, "verified", true).then(function () { refreshRow(o2); }, function () { refreshRow(o2); });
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
      h("dt", null, "المريض"), h("dd", null, o.patients.full_name + " – ", h("span", { dir: "ltr" }, o.patients.phone + " · " + pidText(o.patients))),
      h("dt", null, "الدكتور"), h("dd", null, o.doctors ? drName(o.doctors) : "—"),
      h("dt", null, "نوع الحساب"), h("dd", null, accountText(o) || ACCOUNT_AR.individual),
      h("dt", null, "التحاليل"), h("dd", null, o.order_tests.map(function (t) { return t.name + " (" + money(t.price) + ")"; }).join("، ")),
      h("dt", null, "الإجمالي / الخصم / الصافي"), h("dd", null, money(o.total) + " / " + money(o.discount) + " / " + money(o.net)),
      h("dt", null, "المدفوع"), h("dd", null, money(o.paid)),
      h("dt", null, "التواريخ"), h("dd", null, h("ol", { class: "dates-ol" }, datesList(o).map(function (x) { return h("li", null, h("b", null, x[0] + ": "), x[1]); }))),
      clinicalText(o.clinical) ? h("dt", null, "قبل السحب") : null, clinicalText(o.clinical) ? h("dd", null, clinicalText(o.clinical)) : null,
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
    var opts = [["", "بدون دكتور"]].concat(doctors.map(function (d) { return [d.id, drName(d)]; }));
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
        sb.from("doctors").insert({ title: f.title.value || "dr", name: f.name.value.trim(), specialty: f.specialty.value.trim() || null, phone: f.phone.value.trim() || null, clinic: f.clinic.value.trim() || null })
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
        h("td", null, h("b", null, drName(d))),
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
    formDialog("تعديل " + drName(d), [
      { name: "title", label: "اللقب", type: "select", value: d.title || "dr", options: [["dr", "د. (دكتور)"], ["prof", "أ.د. (أستاذ دكتور)"]] },
      { name: "name", label: "الاسم", value: d.name, required: true },
      { name: "specialty", label: "التخصص", value: d.specialty },
      { name: "phone", label: "الموبايل", value: d.phone, attrs: { dir: "ltr" } },
      { name: "clinic", label: "العيادة", value: d.clinic },
      { name: "notes", label: "ملاحظات (الاتفاق مثلاً)", type: "textarea", value: d.notes },
      { name: "active", label: "نشط (يظهر في قايمة التسجيل)", type: "checkbox", value: d.active }
    ], function (v) {
      if (v.name.length < 2) return "اكتب الاسم.";
      return sb.from("doctors").update({ title: v.title || "dr", name: v.name, specialty: v.specialty || null, phone: v.phone || null, clinic: v.clinic || null, notes: v.notes || null, active: v.active })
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

  /* ================= RESULT VALUES & PATIENT FOLLOW-UP ================= */
  var ANALYTES = [], ANALYTE = {};
  var FLAG_AR = { L: "أقل من الطبيعي", H: "أعلى من الطبيعي", N: "طبيعي" };
  var STATE = {
    better: { ar: "تحسن", cls: "up" },
    worse:  { ar: "تراجع", cls: "down" },
    normal: { ar: "طبيعي", cls: "ok" },
    same:   { ar: "زي ما هو (برة الطبيعي)", cls: "flat" },
    first:  { ar: "أول مرة", cls: "new" },
    change: { ar: "اتغير", cls: "flat" }
  };

  function loadAnalytes() {
    return sb.from("analytes").select("*").order("sort_order").then(function (r) {
      ANALYTES = r.data || []; ANALYTE = {};
      ANALYTES.forEach(function (a) { ANALYTE[a.id] = a; a._n = norm([a.code, a.name_ar, a.name_en, a.id].join(" ")); });
    });
  }
  function parseNum(v) {
    var s = String(v == null ? "" : v).trim()
      .replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); })
      .replace(/[٫,]/g, ".").replace(/[^\d.\-]/g, "");
    if (s === "" || s === "." || s === "-") return null;
    var x = parseFloat(s); return isFinite(x) ? x : null;
  }
  function fmtNum(v, dec) {
    if (v == null || v === "") return "";
    var x = Number(v); if (!isFinite(x)) return "";
    return x.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: dec == null ? 2 : Math.max(dec, 0) });
  }
  function num0(v) { return v == null || v === "" ? null : Number(v); }
  function flagOf(v, lo, hi) {
    v = Number(v); lo = num0(lo); hi = num0(hi);
    if (lo == null && hi == null) return "";
    if (lo != null && v < lo) return "L";
    if (hi != null && v > hi) return "H";
    return "N";
  }
  function distOf(v, lo, hi) {
    v = Number(v); lo = num0(lo); hi = num0(hi);
    if (lo != null && v < lo) return lo - v;
    if (hi != null && v > hi) return v - hi;
    return 0;
  }
  function rangeText(lo, hi, unit) {
    lo = num0(lo); hi = num0(hi);
    var t = lo != null && hi != null ? fmtNum(lo, 3) + " – " + fmtNum(hi, 3)
      : hi != null ? "أقل من " + fmtNum(hi, 3) : lo != null ? "أكتر من " + fmtNum(lo, 3) : "—";
    return t + (unit && t !== "—" ? " " + unit : "");
  }
  function rangeFor(a, sex) {
    var f = sex === "f";
    return { lo: f && a.ref_low_f != null ? a.ref_low_f : a.ref_low, hi: f && a.ref_high_f != null ? a.ref_high_f : a.ref_high };
  }
  // Compare two readings of the same test. Uses the newer reading's range.
  function compare(oldV, newV, lo, hi) {
    if (oldV == null) return { state: "first" };
    var o = Number(oldV), n = Number(newV), diff = n - o;
    var pct = o !== 0 ? diff / Math.abs(o) * 100 : null;
    var res = { diff: diff, pct: pct };
    if (num0(lo) == null && num0(hi) == null) { res.state = diff === 0 ? "normal" : "change"; return res; }
    var dO = distOf(o, lo, hi), dN = distOf(n, lo, hi);
    if (dO === 0 && dN === 0) res.state = "normal";
    else if (dN < dO) { res.state = "better"; res.closed = dO > 0 ? (dO - dN) / dO * 100 : null; }
    else if (dN > dO) res.state = "worse";
    else res.state = "same";
    return res;
  }
  function pctText(p) { return p == null ? "" : (p > 0 ? "+" : p < 0 ? "−" : "") + fmtNum(Math.abs(p), 1) + "%"; }
  function diffText(d, dec) { return d == null ? "" : (d > 0 ? "+" : d < 0 ? "−" : "") + fmtNum(Math.abs(d), dec); }
  function stateChip(c) {
    var st = STATE[c.state]; if (!st) return "";
    var part = c.state === "better" && c.closed != null && c.closed < 100;
    return h("span", { class: "chip-st chip-st--" + st.cls }, st.ar, part ? h("span", null, " ", h("bdi", { dir: "ltr" }, fmtNum(c.closed, 0) + "%"), " ناحية الطبيعي") : null);
  }
  function flagCell(v, lo, hi, dec) {
    var f = flagOf(v, lo, hi);
    return h("span", { class: "val val--" + (f || "x"), title: FLAG_AR[f] || "" }, fmtNum(v, dec), f === "H" ? " ↑" : f === "L" ? " ↓" : "");
  }

  /* ---- enter values for one visit ---- */
  function enterValues(o) {
    var dlg = $("#valuesDlg"), tb = $("#valuesRows"), err = $("#valuesError");
    err.hidden = true; tb.innerHTML = "";
    $("#valuesTitle").textContent = "قيم نتيجة " + o.patients.full_name + " (" + o.code + ")";
    $("#valuesSub").textContent = "اكتب القيم زي ما طالعة من الجهاز. اللي تسيبه فاضي مش بيتسجل. القيم دي هي اللي بتتعمل بيها المقارنة في ملف المريض.";
    var sex = o.patients.sex;
    var keys = {}; o.order_tests.forEach(function (t) { if (t.test_key) keys[t.test_key] = 1; });
    Promise.all([
      sb.from("result_values").select("analyte_id,value").eq("order_id", o.id),
      sb.from("result_values").select("analyte_id,value,ref_low,ref_high,orders!inner(patient_id,created_at,code)")
        .eq("orders.patient_id", o.patient_id).lt("orders.created_at", o.created_at),
      sb.from("analyte_ranges").select("*"),
      sb.from("patients").select("birth_date").eq("id", o.patient_id).maybeSingle() // العمود من ملف 035
    ]).then(function (r) {
      if (r[0].error || r[1].error) { toast(errText(r[0].error || r[1].error), true); return; }
      // age-specific ranges (most specific match wins)
      var ages = agesAt({ birth_year: o.patients.birth_year, birth_date: r[3].data && r[3].data.birth_date }, o.sample_at || o.created_at), AR = {};
      (r[2].data || []).forEach(function (x) {
        var unit = x.age_unit || "y", age = ages[unit];
        if (age == null || age < x.age_min || age > x.age_max || (x.sex && x.sex !== sex)) return;
        var w = { d: 0, m: 10000, y: 20000 }[unit] + (x.sex ? 0 : 1000) + (x.age_max - x.age_min), old = AR[x.analyte_id];
        if (!old || w < old.w) AR[x.analyte_id] = { lo: x.ref_low, hi: x.ref_high, w: w };
      });
      function rangeOf(a) { var g = AR[a.id]; return g ? { lo: g.lo, hi: g.hi, age: true } : rangeFor(a, sex); }
      var cur = {}; r[0].data.forEach(function (x) { cur[x.analyte_id] = x.value; });
      var prev = {};
      r[1].data.sort(function (a, b) { return a.orders.created_at < b.orders.created_at ? -1 : 1; })
        .forEach(function (x) { prev[x.analyte_id] = x; });
      // الوحدة زرار لو ليها تحويل: القيمة بتتكتب في الخانة بوحدة المعمل
      function unitEl(a, rg, input) {
        if (!window.LabUnits || !window.LabUnits.altsOf(a).length) return h("span", { class: "unit", dir: "ltr" }, a.unit || "");
        return h("button", { type: "button", class: "unit unit--btn", dir: "ltr", tabindex: "-1", title: "حوّل من وحدة تانية", "aria-label": "حوّل " + a.code + " من وحدة تانية", onclick: function () {
          window.LabUnits.open(a, { lo: rg.lo, hi: rg.hi }, function (v) { input.value = v; input.dispatchEvent(new Event("input", { bubbles: true })); if (CALC[a.id]) input.dataset.manual = "1"; input.focus(); });
        } }, a.unit);
      }
      var shown = {};
      function addRow(a) {
        if (shown[a.id]) { var ex = tb.querySelector('[name="' + a.id + '"]'); if (ex) ex.focus(); return; }
        shown[a.id] = 1;
        var rg = rangeOf(a), p = prev[a.id];
        var input = h("input", { name: a.id, inputmode: "decimal", autocomplete: "off", dir: "ltr", "aria-label": a.name_ar });
        if (cur[a.id] != null) input.value = fmtNum(cur[a.id], 6).replace(/,/g, "");
        var cmp = h("td", { class: "vcmp" });
        function upd() {
          cmp.innerHTML = "";
          var v = parseNum(input.value);
          input.classList.toggle("is-bad", input.value.trim() !== "" && v == null);
          if (v == null) return;
          var f = flagOf(v, rg.lo, rg.hi);
          if (f) cmp.appendChild(h("span", { class: "val val--" + f }, FLAG_AR[f]));
          if (p) {
            var c = compare(p.value, v, rg.lo, rg.hi);
            cmp.appendChild(h("bdi", { dir: "ltr", class: "vdelta" }, diffText(c.diff, a.decimals) + " (" + pctText(c.pct) + ")"));
            cmp.appendChild(stateChip(c));
          }
        }
        input.addEventListener("input", upd);
        input.addEventListener("input", function (ev) {
          if (CALC[a.id] && ev.isTrusted) { input.dataset.manual = input.value.trim() ? "1" : ""; }
          recalc();
        });
        if (CALC[a.id]) input.dataset.calc = "1";
        tb.appendChild(h("tr", { "data-tests": (a.test_keys || []).join(" ") },
          h("td", null, h("b", { dir: "ltr" }, a.code), " ", a.name_ar),
          h("td", null, h("div", { class: "vin" }, input, unitEl(a, rg, input))),
          h("td", { class: "muted", dir: "ltr" }, rangeText(rg.lo, rg.hi), rg.age ? h("small", { class: "agetag", dir: "rtl" }, " حسب السن") : null),
          h("td", null, p ? h("span", null, flagCell(p.value, p.ref_low, p.ref_high, a.decimals), h("small", null, fmtDate(p.orders.created_at))) : h("span", { class: "muted" }, "—")),
          cmp));
        upd();
        return input;
      }
      ANALYTES.filter(function (a) { return a.active && (a.test_keys || []).some(function (k) { return keys[k]; }); }).forEach(addRow);
      Object.keys(cur).forEach(function (id) { if (ANALYTE[id]) addRow(ANALYTE[id]); });
      var wt = window.LabWritten ? window.LabWritten.writtenTests(o) : [];
      if (wt.length) {
        $("#valuesSub").appendChild(h("span", { class: "wr__hint" }, " التحاليل دي نتيجتها مكتوبة مش أرقام: " + wt.map(function (t) { return t.name; }).join("، ") + ". ",
          h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { window.LabWritten.open(o); } }, "اكتب نتيجتها")));
      }
      if (!tb.children.length) tb.appendChild(h("tr", { class: "vempty" }, h("td", { colspan: 5, class: "muted" }, "التحاليل دي مالهاش قيم رقمية في القايمة. لو عايز تتابع قيمة، ضيفها من تحت.")));
      // one tab per test of the visit
      var tabs = $("#valuesTabs"); tabs.innerHTML = "";
      var withRows = o.order_tests.filter(function (t) { return t.test_key && tb.querySelector('tr[data-tests~="' + t.test_key + '"]'); });
      tabs.hidden = withRows.length < 2;
      function showTab(key, btn) {
        $$("button", tabs).forEach(function (b) { b.setAttribute("aria-selected", b === btn ? "true" : "false"); });
        $$("tr", tb).forEach(function (tr) { tr.hidden = key && !(" " + (tr.dataset.tests || "") + " ").includes(" " + key + " "); });
      }
      function filled(key) {
        var ins = $$('tr' + (key ? '[data-tests~="' + key + '"]' : "") + " input", tb);
        return ins.filter(function (i) { return i.value.trim(); }).length + "/" + ins.length;
      }
      var allBtn = h("button", { type: "button", role: "tab", "aria-selected": "true", onclick: function () { showTab(null, allBtn); } }, "الكل", h("b", { "data-k": "" }, filled(null)));
      tabs.appendChild(allBtn);
      withRows.forEach(function (t) {
        var b = h("button", { type: "button", role: "tab", "aria-selected": "false", onclick: function () { showTab(t.test_key, b); } }, shortName(t), h("b", { "data-k": t.test_key }, filled(t.test_key)));
        tabs.appendChild(b);
      });
      tb.oninput = function () { $$("b[data-k]", tabs).forEach(function (x) { x.textContent = filled(x.dataset.k || null); }); };

      // calculated tests: filled from the others unless typed by hand
      function val(id) { var i = tb.querySelector('[name="' + id + '"]'); return i ? parseNum(i.value) : null; }
      function recalc() {
        Object.keys(CALC).forEach(function (id) {
          var inp = tb.querySelector('[name="' + id + '"]'); if (!inp || inp.dataset.manual) return;
          var v = CALC[id].f(val);
          var tag = inp.parentNode.querySelector(".calc-tag");
          if (v == null || !isFinite(v)) {
            if (inp.dataset.auto) { inp.value = ""; delete inp.dataset.auto; inp.dispatchEvent(new Event("input")); }
            if (tag) tag.remove();
            return;
          }
          var txt = String(Number(v.toFixed(Math.max(CALC[id].dec, ANALYTE[id] ? ANALYTE[id].decimals : 0))));
          if (inp.value !== txt) { inp.value = txt; inp.dataset.auto = "1"; inp.dispatchEvent(new Event("input")); }
          if (!tag) inp.parentNode.appendChild(h("small", { class: "calc-tag", title: CALC[id].how }, "محسوب"));
        });
      }
      recalc();

      // add any other analyte
      var add = $("#valuesAdd"), list = $("#valuesAddList");
      add.value = ""; list.hidden = true;
      add.oninput = function () {
        var q = norm(add.value); list.innerHTML = "";
        if (!q) { list.hidden = true; return; }
        ANALYTES.filter(function (a) { return a.active && !shown[a.id] && q.split(" ").every(function (w) { return a._n.indexOf(w) > -1; }); })
          .map(function (a) { var c = norm(a.code); return { a: a, r: c === q ? 0 : c.indexOf(q) === 0 ? 1 : 2 }; })
          .sort(function (x, y) { return x.r - y.r || (x.a.sort_order || 0) - (y.a.sort_order || 0); })
          .map(function (x) { return x.a; }).slice(0, 8).forEach(function (a) {
          list.appendChild(h("li", { onmousedown: function (e) {
            e.preventDefault();
            var empty = tb.querySelector(".vempty"); if (empty) empty.remove();
            var inp = addRow(a); add.value = ""; list.hidden = true; if (inp) inp.focus();
          } }, h("b", null, a.code), " ", a.name_ar, h("small", null, a.unit || "")));
        });
        list.hidden = !list.children.length;
      };
      add.onblur = function () { list.hidden = true; };

      $("#valuesForm").onsubmit = function (e) {
        e.preventDefault(); err.hidden = true;
        var ups = [], dels = [], bad = null;
        $$("input[name]", tb).forEach(function (inp) {
          var v = parseNum(inp.value), id = inp.name;
          if (inp.value.trim() !== "" && v == null) { bad = bad || inp; return; }
          if (v == null) { if (cur[id] != null) dels.push(id); }
          else if (cur[id] == null || Number(cur[id]) !== v) ups.push({ order_id: o.id, analyte_id: id, value: v });
        });
        if (bad) { showErr(err, "في قيمة مش رقم. صححها أو امسحها."); bad.focus(); return; }
        if (!ups.length && !dels.length) { dlg.close(); return; }
        var btn = $("#valuesSave"); busy(btn, true);
        var jobs = [];
        if (ups.length) jobs.push(sb.from("result_values").upsert(ups, { onConflict: "order_id,analyte_id" }));
        if (dels.length) jobs.push(sb.from("result_values").delete().eq("order_id", o.id).in("analyte_id", dels));
        Promise.all(jobs).then(function (rs) {
          busy(btn, false);
          var e2 = rs.map(function (x) { return x.error; }).filter(Boolean)[0];
          if (e2) { showErr(err, e2); return; }
          dlg.close(); toast("اتحفظت " + (ups.length + dels.length) + " قيمة.");
          // a test is «finished» once all its values in this form are filled
          var filled = {};
          $$("input[name]", tb).forEach(function (inp) { filled[inp.name] = parseNum(inp.value) != null; });
          var done = (o.order_tests || []).filter(function (t) {
            if (!t.id || !t.test_key || t.finished_at) return false;
            var ids = Object.keys(filled).filter(function (id) { return ANALYTE[id] && (ANALYTE[id].test_keys || []).indexOf(t.test_key) > -1; });
            return ids.length && ids.every(function (id) { return filled[id]; });
          }).map(function (t) { return t.id; });
          var after = done.length ? setStep(o, done, "finished", true).catch(function () {}) : Promise.resolve();
          after.then(function () {
            if (!$("#v-patient").hidden) openPatient(o.patient_id);
            else if (!$("#v-orders").hidden) refreshRow(o);
          });
        });
      };
      dlg.showModal();
      var first = tb.querySelector("input"); if (first) first.focus();
    });
  }

  /* ---- calculated values ---- */
  var CALC = {
    vldl: { dec: 1, how: "TG ÷ 5", f: function (v) { var tg = v("tg"); return tg != null && tg <= 400 ? tg / 5 : null; } },
    ldl: { dec: 1, how: "Cholesterol − HDL − TG ÷ 5 (لو TG أقل من 400)", f: function (v) {
      var c = v("chol"), hd = v("hdl"), tg = v("tg"); return c != null && hd != null && tg != null && tg <= 400 ? c - hd - tg / 5 : null; } },
    nonhdl: { dec: 1, how: "Cholesterol − HDL", f: function (v) { var c = v("chol"), hd = v("hdl"); return c != null && hd != null ? c - hd : null; } },
    cholhdl: { dec: 2, how: "Cholesterol ÷ HDL", f: function (v) { var c = v("chol"), hd = v("hdl"); return c != null && hd ? c / hd : null; } },
    remnant: { dec: 1, how: "Cholesterol − HDL − LDL", f: function (v) {
      var c = v("chol"), hd = v("hdl"), l = v("ldl"); return c != null && hd != null && l != null ? c - hd - l : null; } },
    aip: { dec: 2, how: "log10(TG ÷ HDL) بالمول", f: function (v) {
      var tg = v("tg"), hd = v("hdl"); return tg && hd ? Math.log10((tg / 88.57) / (hd / 38.67)) : null; } },
    eag: { dec: 0, how: "28.7 × HbA1c − 46.7", f: function (v) { var a = v("hba1c"); return a != null ? 28.7 * a - 46.7 : null; } }
  };

  /* ---- patients list ---- */
  var patientsInit = false, pTimer;
  // السن بالشهور أو الأيام بيتحفظ كتاريخ ميلاد تقريبي، والسنين كسنة ميلاد
  function birthFrom(v, unit) {
    var n = parseInt(digits(v), 10), d = new Date();
    if (!isFinite(n) || n < 0) return { year: null, date: null };
    if (unit !== "m" && unit !== "d") return { year: n > 0 ? d.getFullYear() - n : null, date: null };
    if (unit === "d") d.setDate(d.getDate() - n);
    else { var day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() - n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); }
    return { year: d.getFullYear(), date: d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") };
  }
  function badAge(v, unit) {
    var s = digits(v).trim(), n = parseInt(s, 10); if (!s) return "";
    if (unit === "y" && n === 0) return "الطفل أقل من سنة: اكتب سنه بالشهور أو الأيام.";
    return n > 120 ? "راجع السن." : "";
  }
  // السن يوم الزيارة بالوحدات التلاتة (null لو مش معروف)
  function agesAt(p, when) {
    var at = new Date(when || Date.now()), a = { y: p.birth_year ? at.getFullYear() - Number(p.birth_year) : null, m: null, d: null };
    if (p.birth_date) {
      var b = String(p.birth_date).split("-").map(Number), t = [at.getFullYear(), at.getMonth() + 1, at.getDate()];
      a.m = (t[0] - b[0]) * 12 + t[1] - b[1] - (t[2] < b[2] ? 1 : 0); a.y = Math.floor(a.m / 12);
      a.d = Math.round((Date.UTC(t[0], t[1] - 1, t[2]) - Date.UTC(b[0], b[1] - 1, b[2])) / 864e5);
    }
    return a;
  }
  function yearsText(y) { return y > 0 ? y + " سنة" : "أقل من سنة"; }
  // السن للعرض والتعديل: الرضيع باليوم أو الشهر، واللي أكبر بالسنين
  function ageParts(p) {
    var a = agesAt(p);
    if (a.m != null) return a.m < 1 ? { n: a.d, unit: "d" } : a.m < 24 ? { n: a.m, unit: "m" } : { n: a.y, unit: "y" };
    return a.y != null ? { n: a.y, unit: "y" } : null;
  }
  function loadPatients() {
    if (!patientsInit) {
      patientsInit = true;
      $("#pSearch").addEventListener("input", function () { clearTimeout(pTimer); pTimer = setTimeout(loadPatients, 300); });
      initAdvSearch();
    }
    var term = $("#pSearch").value.trim(), d = digits(term);
    var adv = advFilters();
    var pre = adv.needOrders ? patientIdsFromOrders(adv) : Promise.resolve(null);
    pre.then(function (ids) {
    var q = sb.from("patients").select(withBirth("id,patient_no,full_name,phone,sex,birth_year,created_at")).order("created_at", { ascending: false }).limit(adv.any ? 500 : 100);
    if (ids) q = q.in("id", ids.length ? ids.slice(0, 1000) : ["00000000-0000-0000-0000-000000000000"]);
    if (adv.sex) q = q.eq("sex", adv.sex);
    var yr = new Date().getFullYear();
    if (adv.age1 != null) q = q.lte("birth_year", yr - adv.age1);
    if (adv.age2 != null) q = q.gte("birth_year", yr - adv.age2);
    if (term) {
      if (d && d.length <= 7 && d.length === term.replace(/\s/g, "").length) q = q.or("patient_no.eq." + d + (d.length >= 4 ? ",phone.like.*" + d + "*" : ""));
      else if (d.length >= 4 && d.length === term.replace(/\s/g, "").length) q = q.like("phone", "%" + d + "%");
      else q = q.ilike("full_name", "%" + term.replace(/[%_,()]/g, " ") + "%");
    }
    return q;
    }).then(function (r) {
      var tb = $("#patientsTable tbody"); tb.innerHTML = "";
      if (r.error) { toast(errText(r.error), true); return; }
      $("#patientsEmpty").hidden = r.data.length > 0;
      $("#aCount").textContent = adv.any ? r.data.length + " مريض" + (r.data.length >= 500 ? " (أول 500)" : "") : "";
      if (!r.data.length) return;
      sb.from("orders").select("patient_id,created_at,status").in("patient_id", r.data.map(function (p) { return p.id; })).then(function (o) {
        var stats = {};
        (o.data || []).forEach(function (x) {
          if (x.status === "cancelled") return;
          var s = stats[x.patient_id] = stats[x.patient_id] || { n: 0, last: null };
          s.n++; if (!s.last || x.created_at > s.last) s.last = x.created_at;
        });
        r.data.forEach(function (p) {
          var s = stats[p.id] || { n: 0 };
          tb.appendChild(h("tr", { class: "rowlink", onclick: function () { go("patient/" + p.id); } },
            h("td", { dir: "ltr", class: "mono" }, p.patient_no),
            h("td", null, h("a", { class: "plink", href: "#patient/" + p.id, onclick: function (e) { e.preventDefault(); } }, p.full_name)),
            h("td", { dir: "ltr" }, p.phone),
            h("td", null, ageText(p) || "—"),
            h("td", null, s.n),
            h("td", null, s.last ? fmtDate(s.last) : "—")));
        });
      });
    }).catch(function (e) { toast(errText(e), true); });
  }

  /* ---- advanced patient search ---- */
  function initAdvSearch() {
    $("#pAdvBtn").addEventListener("click", function () {
      var box = $("#pAdv"), open = box.hidden;
      box.hidden = !open; $("#pAdvBtn").setAttribute("aria-expanded", open ? "true" : "false");
      if (open) {
        var sel = $("#aDoctor"), cur = sel.value; sel.innerHTML = "";
        sel.appendChild(h("option", { value: "" }, "الكل"));
        doctors.forEach(function (d) { sel.appendChild(h("option", { value: d.id }, drName(d))); });
        sel.value = cur;
        var dl = $("#aTestList"); if (!dl.children.length) TESTS.forEach(function (t) { dl.appendChild(h("option", { value: t.code + " – " + t.ar })); });
      }
    });
    $("#aGo").addEventListener("click", loadPatients);
    ["#aSex", "#aDoctor"].forEach(function (x) { $(x).addEventListener("change", loadPatients); });
    $("#aTest").addEventListener("change", loadPatients);
    $("#aClear").addEventListener("click", function () {
      ["#aSex", "#aAge1", "#aAge2", "#aDoctor", "#aTest", "#aFrom", "#aTo"].forEach(function (x) { $(x).value = ""; });
      loadPatients();
    });
  }
  function advFilters() {
    var box = $("#pAdv"), f = { any: false };
    if (!box || box.hidden) return f;
    var n = function (x) { var v = $(x).value.trim(); return v === "" ? null : parseInt(digits(v), 10); };
    f.sex = $("#aSex").value || null;
    f.age1 = n("#aAge1"); f.age2 = n("#aAge2");
    if (f.age1 != null && f.age2 != null && f.age1 > f.age2) { var t = f.age1; f.age1 = f.age2; f.age2 = t; }
    f.doctor = $("#aDoctor").value || null;
    var tv = $("#aTest").value.trim();
    if (tv) {
      var code = norm(tv.split(" – ")[0]);
      var hit = TESTS.filter(function (t) { return norm(t.code) === code; })[0] || TESTS.filter(function (t) { return t._n.indexOf(norm(tv)) > -1; })[0];
      f.test = hit ? hit.id : null; f.testName = tv;
    }
    f.from = $("#aFrom").value || null; f.to = $("#aTo").value || null;
    f.needOrders = !!(f.doctor || tv || f.from || f.to);
    f.any = !!(f.sex || f.age1 != null || f.age2 != null || f.needOrders);
    return f;
  }
  function patientIdsFromOrders(f) {
    var q = sb.from("orders").select("patient_id" + (f.testName ? ",order_tests!inner(test_key,name)" : "")).neq("status", "cancelled").limit(5000);
    if (f.doctor) q = q.eq("doctor_id", f.doctor);
    if (f.from) q = q.gte("created_at", new Date(f.from + "T00:00:00").toISOString());
    if (f.to) { var e = new Date(f.to + "T00:00:00"); e.setDate(e.getDate() + 1); q = q.lt("created_at", e.toISOString()); }
    if (f.testName) q = f.test ? q.eq("order_tests.test_key", f.test) : q.ilike("order_tests.name", "%" + f.testName.replace(/[%_,()]/g, " ") + "%");
    return q.then(function (r) {
      if (r.error) throw r.error;
      var seen = {}, out = [];
      r.data.forEach(function (x) { if (!seen[x.patient_id]) { seen[x.patient_id] = 1; out.push(x.patient_id); } });
      return out;
    });
  }

  /* ---- one patient's file ---- */
  function openPatient(id) {
    var box = $("#patientBody");
    box.innerHTML = ""; box.appendChild(h("p", { class: "empty" }, "بيحمّل…"));
    Promise.all([
      sb.from("patients").select("*").eq("id", id).maybeSingle(),
      sb.from("orders").select(withBirth("id,code,status,net,paid,created_at,released_at,result_path,doctors(name,title),order_tests(id,name,test_key,finished_at,verified_at,printed_at,delivered_at),patient_id,patients!inner(id,patient_no,full_name,phone,sex,birth_year,email)")).eq("patient_id", id).order("created_at"),
      sb.from("result_values").select("order_id,analyte_id,value,ref_low,ref_high,orders!inner(patient_id)").eq("orders.patient_id", id)
    ]).then(function (r) {
      var err = r[0].error || r[1].error || r[2].error;
      if (err || !r[0].data) { box.innerHTML = ""; box.appendChild(h("p", { class: "alert" }, err ? errText(err) : "المريض ده مش موجود.")); return; }
      renderPatient(r[0].data, r[1].data, r[2].data);
    });
  }

  function renderPatient(pt, orders, values) {
    var box = $("#patientBody"); box.innerHTML = "";
    var visits = orders.filter(function (o) { return o.status !== "cancelled"; });
    var byOrder = {}; values.forEach(function (v) { (byOrder[v.order_id] = byOrder[v.order_id] || {})[v.analyte_id] = v; });
    var withVals = visits.filter(function (o) { return byOrder[o.id]; });
    var age = ageText(pt);

    // print-only header
    box.appendChild(h("header", { class: "print-head" },
      h("img", { src: "../images/brand/emblem.png", alt: "", width: 56, height: 56 }),
      h("div", null, h("strong", null, "معمل الراعي الصالح للتحاليل الطبية"), h("small", null, "تقرير متابعة نتايج التحاليل · " + fmtDate(new Date().toISOString())))));

    // header
    box.appendChild(h("div", { class: "phead" },
      h("div", null,
        h("a", { class: "back no-print", href: "#patients", onclick: function (e) { e.preventDefault(); go("patients"); } }, "← المرضى"),
        h("h1", { class: "view__title" }, pt.full_name),
        h("p", { class: "muted" }, h("b", { class: "pid is-set" }, "كود المريض: " + pt.patient_no), " · ", h("span", { dir: "ltr" }, pt.phone),
          pt.sex ? " · " + (pt.sex === "m" ? "ذكر" : "أنثى") : "", age ? " · " + age : "",
          " · " + visits.length + " زيارة", visits.length ? " · أول زيارة " + fmtDate(visits[0].created_at) : "")),
      h("div", { class: "acts no-print" },
        h("button", { type: "button", class: "btn btn--primary", onclick: function () {
          go("new"); if (selectPatient) selectPatient(pt);
        } }, "+ زيارة جديدة للمريض"),
        withVals.length ? h("button", { type: "button", class: "btn btn--ghost", onclick: function () {
          document.body.classList.add("printing-patient"); window.print();
        } }, "طباعة تقرير المتابعة") : null,
        h("button", { type: "button", class: "btn btn--ghost", onclick: function () { editPatient(pt); } }, "تعديل البيانات"))));

    // follow-up
    var fu = h("section", { class: "panel fu" });
    box.appendChild(fu);
    fu.appendChild(h("h2", null, "متابعة النتايج"));
    if (!withVals.length) {
      fu.appendChild(h("p", { class: "empty" }, "لسه مفيش قيم متسجلة للمريض ده. من «الزيارات والنتايج» دوس «إدخال القيم» لأي زيارة، وهنا هتظهر المقارنة."));
    } else {
      var sel = h("div", { class: "fu__pick no-print" });
      var opts = withVals.map(function (o) { return [o.id, fmtDate(o.created_at) + " – " + o.code]; });
      function mk(label, val) {
        var s = h("select", { "aria-label": label });
        opts.forEach(function (x) { s.appendChild(h("option", { value: x[0], selected: x[0] === val }, x[1])); });
        return s;
      }
      var lastId = withVals[withVals.length - 1].id, prevId = withVals.length > 1 ? withVals[withVals.length - 2].id : lastId;
      var sA = mk("الزيارة القديمة", prevId), sB = mk("الزيارة الجديدة", lastId);
      sel.appendChild(h("label", { class: "inline" }, h("span", null, "قارن"), sA));
      sel.appendChild(h("label", { class: "inline" }, h("span", null, "بـ"), sB));
      fu.appendChild(sel);
      var cmpBox = h("div"); fu.appendChild(cmpBox);
      var renderCmp = function () { renderCompare(cmpBox, pt, withVals, byOrder, sA.value, sB.value); };
      sA.addEventListener("change", renderCmp); sB.addEventListener("change", renderCmp);
      renderCmp();

      fu.appendChild(h("h3", null, "كل القراءات"));
      fu.appendChild(historyTable(withVals, byOrder));
      fu.appendChild(h("p", { class: "hint" }, "↑ أعلى من الطبيعي · ↓ أقل من الطبيعي. «تحسن» يعني القيمة قربت من المعدل الطبيعي أو رجعتله، و«تراجع» يعني بعدت عنه. ده توضيح حسابي للأرقام، والتفسير الطبي للطبيب المعالج."));
    }

    // visits
    var vp = h("section", { class: "panel no-print" }, h("h2", null, "الزيارات"));
    var t = h("table", { class: "table" }, h("thead", null, h("tr", null, h("th", null, "التاريخ"), h("th", null, "الكود"), h("th", null, "الدكتور"), h("th", null, "التحاليل"), h("th", null, "قيم"), h("th", null, "الحالة"), h("th", null, ""))));
    var tb = h("tbody"); t.appendChild(tb);
    orders.slice().reverse().forEach(function (o) {
      var acts = h("div", { class: "acts" },
        h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { openReceipt(o.id); } }, "الإيصال"),
        o.result_path ? h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { viewResult(o); } }, "PDF") : null,
        o.status !== "cancelled" && canResults() && (o.status !== "released" || isAdmin())
          ? h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { enterValues(o); } }, "إدخال القيم") : null);
      tb.appendChild(h("tr", { class: o.status === "cancelled" ? "is-cancelled" : null },
        h("td", null, fmtDate(o.created_at, true)), h("td", { dir: "ltr", class: "mono" }, o.code),
        h("td", null, o.doctors ? drName(o.doctors) : "—"),
        h("td", null, o.order_tests.map(function (x) { return x.name; }).join("، ")),
        h("td", null, byOrder[o.id] ? Object.keys(byOrder[o.id]).length : "—"),
        h("td", null, h("span", { class: "badge badge--" + o.status }, STATUS_AR[o.status])), h("td", null, acts)));
    });
    vp.appendChild(h("div", { class: "table-wrap" }, t));
    box.appendChild(vp);
  }

  function renderCompare(box, pt, withVals, byOrder, aId, bId) {
    box.innerHTML = "";
    var A = withVals.filter(function (o) { return o.id === aId; })[0], B = withVals.filter(function (o) { return o.id === bId; })[0];
    if (!A || !B) return;
    if (A.created_at > B.created_at) { var tmp = A; A = B; B = tmp; }
    var va = byOrder[A.id] || {}, vb = byOrder[B.id] || {};
    var ids = Object.keys(Object.assign({}, va, vb)).sort(function (x, y) { return ((ANALYTE[x] || {}).sort_order || 0) - ((ANALYTE[y] || {}).sort_order || 0); });
    var same = A.id === B.id;
    var count = { better: 0, worse: 0, normal: 0, same: 0, first: 0, change: 0 };
    var rows = ids.map(function (id) {
      var a = ANALYTE[id] || { code: id, name_ar: id, decimals: 2 };
      var o = va[id], n = vb[id];
      if (!n) return h("tr", { class: "muted" }, h("td", null, h("b", { dir: "ltr" }, a.code), " ", a.name_ar), h("td", null, flagCell(o.value, o.ref_low, o.ref_high, a.decimals)), h("td", { colspan: 5 }, "ما اتحللش في الزيارة الجديدة"));
      var c = same ? { state: "first" } : compare(o ? o.value : null, n.value, n.ref_low, n.ref_high);
      count[c.state]++;
      return h("tr", null,
        h("td", null, h("b", { dir: "ltr" }, a.code), " ", a.name_ar, h("small", { dir: "ltr" }, a.unit || "")),
        h("td", null, o && !same ? flagCell(o.value, o.ref_low, o.ref_high, a.decimals) : h("span", { class: "muted" }, "—")),
        h("td", null, flagCell(n.value, n.ref_low, n.ref_high, a.decimals)),
        h("td", { dir: "ltr" }, c.diff != null ? diffText(c.diff, a.decimals) : ""),
        h("td", { dir: "ltr" }, c.pct != null ? pctText(c.pct) : ""),
        h("td", { class: "muted", dir: "ltr" }, rangeText(n.ref_low, n.ref_high)),
        h("td", null, stateChip(c)));
    });
    var sum = h("div", { class: "fu__sum" });
    [["better", "تحسن"], ["worse", "تراجع"], ["normal", "طبيعي"], ["same", "زي ما هو برة الطبيعي"], ["first", "أول مرة"]].forEach(function (x) {
      if (count[x[0]]) sum.appendChild(h("span", { class: "chip-st chip-st--" + STATE[x[0]].cls }, x[1] + ": " + count[x[0]]));
    });
    box.appendChild(h("p", { class: "fu__title" }, same ? "نتايج زيارة " + fmtDate(B.created_at) : "مقارنة " + fmtDate(A.created_at) + " ← " + fmtDate(B.created_at)));
    box.appendChild(sum);
    var t = h("table", { class: "table cmp" }, h("thead", null, h("tr", null,
      h("th", null, "التحليل"), h("th", null, same ? "—" : "قبل (" + fmtDate(A.created_at) + ")"), h("th", null, "بعد (" + fmtDate(B.created_at) + ")"),
      h("th", null, "الفرق"), h("th", null, "نسبة التغير"), h("th", null, "الطبيعي"), h("th", null, "الحالة"))));
    var tb = h("tbody"); rows.forEach(function (r) { tb.appendChild(r); }); t.appendChild(tb);
    box.appendChild(h("div", { class: "table-wrap" }, t));
  }

  function historyTable(visits, byOrder) {
    var ids = {};
    visits.forEach(function (o) { Object.keys(byOrder[o.id]).forEach(function (id) { ids[id] = 1; }); });
    ids = Object.keys(ids).sort(function (x, y) { return ((ANALYTE[x] || {}).sort_order || 0) - ((ANALYTE[y] || {}).sort_order || 0); });
    var head = h("tr", null, h("th", null, "التحليل"));
    visits.forEach(function (o) { head.appendChild(h("th", null, fmtDate(o.created_at))); });
    head.appendChild(h("th", null, "الاتجاه"));
    head.appendChild(h("th", null, "من أول مرة"));
    var tb = h("tbody");
    ids.forEach(function (id) {
      var a = ANALYTE[id] || { code: id, name_ar: id, decimals: 2 };
      var tr = h("tr", null, h("td", null, h("b", { dir: "ltr" }, a.code), " ", a.name_ar));
      var pts = [];
      visits.forEach(function (o) {
        var v = byOrder[o.id][id];
        tr.appendChild(h("td", null, v ? flagCell(v.value, v.ref_low, v.ref_high, a.decimals) : h("span", { class: "muted" }, "·")));
        if (v) pts.push(v);
      });
      tr.appendChild(h("td", null, pts.length > 1 ? spark(pts) : ""));
      var c = pts.length > 1 ? compare(pts[0].value, pts[pts.length - 1].value, pts[pts.length - 1].ref_low, pts[pts.length - 1].ref_high) : null;
      tr.appendChild(h("td", null, c ? h("span", null, h("small", null, h("bdi", { dir: "ltr" }, pctText(c.pct))), stateChip(c)) : ""));
      tb.appendChild(tr);
    });
    return h("div", { class: "table-wrap" }, h("table", { class: "table hist" }, h("thead", null, head), tb));
  }

  // Small trend line with the normal band shaded.
  function spark(pts) {
    var W = 120, H = 34, P = 4, NS = "http://www.w3.org/2000/svg";
    var vals = pts.map(function (p) { return Number(p.value); });
    var last = pts[pts.length - 1], lo = num0(last.ref_low), hi = num0(last.ref_high);
    var all = vals.concat([lo, hi].filter(function (x) { return x != null; }));
    var mn = Math.min.apply(null, all), mx = Math.max.apply(null, all);
    if (mx === mn) { mx += 1; mn -= 1; }
    var y = function (v) { return H - P - (v - mn) / (mx - mn) * (H - 2 * P); };
    var x = function (i) { return P + i * (W - 2 * P) / Math.max(vals.length - 1, 1); };
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H); svg.setAttribute("width", W); svg.setAttribute("height", H);
    svg.setAttribute("class", "spark"); svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "القراءات: " + vals.map(function (v) { return fmtNum(v, 2); }).join(" ← "));
    if (lo != null || hi != null) {
      var top = y(hi != null ? Math.min(hi, mx) : mx), bot = y(lo != null ? Math.max(lo, mn) : mn);
      var band = document.createElementNS(NS, "rect");
      band.setAttribute("x", 0); band.setAttribute("width", W); band.setAttribute("y", Math.min(top, bot)); band.setAttribute("height", Math.abs(bot - top));
      band.setAttribute("class", "spark__band"); svg.appendChild(band);
    }
    var line = document.createElementNS(NS, "polyline");
    line.setAttribute("points", vals.map(function (v, i) { return x(i) + "," + y(v); }).join(" "));
    line.setAttribute("class", "spark__line"); svg.appendChild(line);
    vals.forEach(function (v, i) {
      var c = document.createElementNS(NS, "circle");
      c.setAttribute("cx", x(i)); c.setAttribute("cy", y(v)); c.setAttribute("r", i === vals.length - 1 ? 3.2 : 2.2);
      var f = flagOf(v, pts[i].ref_low, pts[i].ref_high);
      c.setAttribute("class", "spark__dot spark__dot--" + (f || "x")); svg.appendChild(c);
    });
    return svg;
  }

  function editPatient(pt) {
    var ap = ageParts(pt);
    formDialog("تعديل بيانات " + pt.full_name, [
      { name: "full_name", label: "الاسم", value: pt.full_name, required: true },
      hasTitle ? { name: "title", label: "اللقب", type: "select", value: pt.title || "", options: titleOptions() } : null,
      { name: "phone", label: "الموبايل", value: pt.phone, type: "tel", attrs: { dir: "ltr" } },
      { name: "sex", label: "النوع", type: "select", value: pt.sex || "", options: [["", "—"], ["m", "ذكر"], ["f", "أنثى"]] },
      { name: "age", label: "السن", type: "number", value: ap ? ap.n : "", attrs: { min: 0, max: 120 } },
      { name: "age_unit", label: "السن ده بالـ", type: "select", value: ap ? ap.unit : "y", options: [["y", "سنة"], ["m", "شهر"], ["d", "يوم"]] },
      { name: "note", type: "note", label: "النوع مهم: المعدلات الطبيعية لبعض التحاليل بتختلف بين الرجال والستات." }
    ].filter(Boolean), function (d) {
      var p = phone(d.phone);
      if (!validPhone(p)) return "رقم الموبايل لازم يكون ١١ رقم ويبدأ بـ 01.";
      if (d.full_name.length < 2) return "اكتب الاسم.";
      var same = d.age_unit === (ap ? ap.unit : "y") && String(d.age) === String(ap ? ap.n : ""), b = birthFrom(d.age, d.age_unit), bad = same ? "" : badAge(d.age, d.age_unit);
      if (bad) return bad;
      if (d.title && d.sex && titleSex(d.title) !== d.sex) return "اللقب مش ماشي مع النوع.";
      var row = { full_name: d.full_name, phone: p, sex: d.sex || null };
      if (hasTitle) row.title = d.title || null;
      if (!same) { row.birth_year = b.year; if (hasBirth) row.birth_date = b.date; } // السن ما اتغيّرش: سيب تاريخ الميلاد زي ما هو
      return sb.from("patients").update(row)
        .eq("id", pt.id).select("id").single().then(function (r) { if (r.error) throw r.error; toast("اتحفظ."); openPatient(pt.id); });
    });
  }
  window.addEventListener("afterprint", function () { document.body.classList.remove("printing-patient"); });

  /* ---- reference ranges (admin) ---- */
  var rangesInit = false;
  function loadRanges() {
    if (!isAdmin()) return;
    if (!rangesInit) { rangesInit = true; $("#rgSearch").addEventListener("input", renderRanges); }
    // Reuse the loaded list so a reload can't wipe a row being edited.
    (ANALYTES.length ? Promise.resolve() : loadAnalytes()).then(renderRanges);
  }
  function renderRanges() {
    var q = norm($("#rgSearch").value), tb = $("#rangesTable tbody"); tb.innerHTML = "";
    ANALYTES.filter(function (a) { return !q || q.split(" ").every(function (w) { return a._n.indexOf(w) > -1; }); }).forEach(function (a) {
      var inp = function (k, w) { var i = h("input", { inputmode: "decimal", dir: "ltr", class: "rin" + (w ? " rin--w" : ""), "aria-label": k }); i.value = a[k] == null ? "" : String(a[k]); i.dataset.k = k; return i; };
      var act = h("input", { type: "checkbox", checked: a.active, "aria-label": "مفعّل" });
      var save = h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () {
        var patch = { active: act.checked }, bad = false;
        $$("input[data-k]", tr).forEach(function (i) {
          if (i.dataset.k === "unit") { patch.unit = i.value.trim() || null; return; }
          var v = parseNum(i.value);
          if (i.value.trim() !== "" && v == null) bad = true;
          patch[i.dataset.k] = i.dataset.k === "decimals" ? Math.min(Math.max(parseInt(v || 0, 10), 0), 3) : v;
        });
        if (bad) { toast("في خانة مش رقم.", true); return; }
        if (patch.ref_low != null && patch.ref_high != null && patch.ref_low > patch.ref_high) { toast("الحد الأدنى أكبر من الأعلى.", true); return; }
        busy(save, true);
        sb.from("analytes").update(patch).eq("id", a.id).select().single().then(function (r) {
          busy(save, false);
          if (r.error) { toast(errText(r.error), true); return; }
          Object.assign(a, r.data); toast("اتحفظ " + a.code + ".");
        });
      } }, "حفظ");
      var tr = h("tr", null,
        h("td", null, h("b", { dir: "ltr" }, a.code), " ", a.name_ar),
        h("td", null, inp("unit", true)),
        h("td", null, h("div", { class: "rpair" }, inp("ref_low"), "–", inp("ref_high"))),
        h("td", null, h("div", { class: "rpair" }, inp("ref_low_f"), "–", inp("ref_high_f"))),
        h("td", null, inp("decimals")),
        h("td", null, act),
        h("td", null, h("div", { class: "row-btns" }, save, h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { ageRanges(a); } }, "حسب السن"))));
      tb.appendChild(tr);
    });
  }

  function ageRanges(a) {
    sb.from("analyte_ranges").select("*").eq("analyte_id", a.id).order("age_min").then(function (r) {
      var UN = { y: "سنة", m: "شهر", d: "يوم" }, UO = { d: 0, m: 1, y: 2 };
      if (r.error) { toast(errText(r.error), true); return; }
      var SX = { "": "الاتنين", m: "ذكر", f: "أنثى" };
      var box = h("div", { class: "explain" },
        h("p", { class: "hint" }, "لو المريض سنه داخل في واحدة من دول، بتتطبق بدل المعدل العادي (" + rangeText(a.ref_low, a.ref_high) + ")."));
      var tb = h("tbody");
      r.data.sort(function (p, q) { return UO[p.age_unit || "y"] - UO[q.age_unit || "y"] || p.age_min - q.age_min; }).forEach(function (x) {
        tb.appendChild(h("tr", null, h("td", null, (x.age_min === x.age_max ? x.age_min : x.age_min + " – " + x.age_max) + " " + UN[x.age_unit || "y"]), h("td", null, SX[x.sex || ""]), h("td", { dir: "ltr" }, rangeText(x.ref_low, x.ref_high)),
          h("td", null, h("button", { type: "button", class: "x", "aria-label": "امسح", onclick: function () {
            sb.from("analyte_ranges").delete().eq("id", x.id).then(function (d) { if (d.error) toast(errText(d.error), true); else ageRanges(a); });
          } }, "×"))));
      });
      if (!r.data.length) tb.appendChild(h("tr", null, h("td", { colspan: 4, class: "muted" }, "مفيش معدلات حسب السن لسه.")));
      box.appendChild(h("div", { class: "table-wrap" }, h("table", { class: "table" }, h("thead", null, h("tr", null, h("th", null, "السن"), h("th", null, "النوع"), h("th", null, "الطبيعي"), h("th", null, ""))), tb)));
      var f = { min: h("input", { type: "number", min: 0, max: 120, placeholder: "من سن", "aria-label": "من سن" }), max: h("input", { type: "number", min: 0, max: 120, placeholder: "لحد سن", "aria-label": "لحد سن" }),
        unit: h("select", { "aria-label": "وحدة السن" }, h("option", { value: "y" }, "سنة"), h("option", { value: "m" }, "شهر"), h("option", { value: "d" }, "يوم")),
        sex: h("select", { "aria-label": "النوع" }, h("option", { value: "" }, "الاتنين"), h("option", { value: "m" }, "ذكر"), h("option", { value: "f" }, "أنثى")),
        lo: h("input", { inputmode: "decimal", dir: "ltr", placeholder: "أقل", "aria-label": "الحد الأدنى" }), hi: h("input", { inputmode: "decimal", dir: "ltr", placeholder: "أعلى", "aria-label": "الحد الأعلى" }) };
      box.appendChild(h("div", { class: "agerow" }, f.min, f.max, f.unit, f.sex, f.lo, f.hi, h("button", { type: "button", class: "btn btn--primary btn--sm", onclick: function () {
        var mn = parseInt(f.min.value, 10), mx = parseInt(f.max.value, 10), lo = parseNum(f.lo.value), hi = parseNum(f.hi.value);
        if (!(mn >= 0) || !(mx >= mn) || mx > 120) { toast("اكتب السن صح (من ٠ لـ ١٢٠).", true); return; }
        if (lo == null && hi == null) { toast("اكتب حد واحد على الأقل.", true); return; }
        var row = { analyte_id: a.id, age_min: mn, age_max: mx, sex: f.sex.value || null, ref_low: lo, ref_high: hi };
        if (f.unit.value !== "y") row.age_unit = f.unit.value;
        sb.from("analyte_ranges").insert(row).then(function (d) {
          if (d.error) toast(errText(d.error), true); else { toast("اتضاف المعدل."); ageRanges(a); }
        });
      } }, "إضافة")));
      infoDialog("معدلات " + a.code + " حسب السن", box);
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
      fetchAll("orders", "id,code,status,total,discount,net,paid,notes,clinical,sample_at,print_at,due_at,account_type,account_name,created_at,released_at,result_expires_at,created_by,patients(patient_no,full_name,phone),doctors(name,title)", "created_at"),
      fetchAll("order_tests", "id,name,price,test_key,orders(code,created_at)", "id"),
      fetchAll("patients", "id,patient_no,full_name,phone,sex,birth_year,created_at", "created_at"),
      fetchAll("doctors", "id,title,name,specialty,phone,clinic,notes,active,created_at", "name"),
      fetchAll("doctor_rates", "doctor_id,percent,updated_at", "doctor_id"),
      fetchAll("order_commissions", "order_id,month,base,percent,amount,doctors(name),orders(code,created_at)", "order_id"),
      fetchAll("commission_payouts", "id,month,amount,note,paid_at,doctors(name)", "month"),
      fetchAll("staff", "id,full_name,role,job_title_ar,phone,active,show_on_site,created_at", "created_at"),
      fetchAll("result_values", "id,value,ref_low,ref_high,analyte_id,orders(code,created_at,patients(full_name,phone))", "id")
    ]).then(function (d) {
      var orders = d[0], tests = d[1], patients = d[2], docs = d[3], rates = d[4], comms = d[5], pays = d[6], staff = d[7], vals = d[8];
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
        { name: "الزيارات", rows: [["الكود", "التاريخ", "كود المريض", "المريض", "الموبايل", "الدكتور", "نوع الحساب", "التحاليل", "الإجمالي", "الخصم", "الصافي", "المدفوع", "الباقي", "الحالة", "تاريخ استلام العينة", "تاريخ الطباعة", "تاريخ استلام النتيجة", "تاريخ الاعتماد", "متاحة لحد", "سجّلها", "قبل السحب", "ملاحظات"]]
          .concat(orders.map(function (o) {
            return [o.code, day(o.created_at), o.patients && n(o.patients.patient_no), o.patients && o.patients.full_name, o.patients && o.patients.phone, o.doctors ? drName(o.doctors) : "", accountText(o) || "فردي",
              (testsBy[o.code] || []).join("، "), n(o.total), n(o.discount), n(o.net), n(o.paid), Number(o.net) - Number(o.paid),
              STATUS_AR[o.status] || o.status, day(o.sample_at), day(o.print_at), day(o.due_at), day(o.released_at), day(o.result_expires_at), who[o.created_by] || "", clinicalText(o.clinical), o.notes || ""];
          })) },
        { name: "تحاليل الزيارات", rows: [["كود الزيارة", "التاريخ", "التحليل", "السعر"]]
          .concat(tests.map(function (t) { return [t.orders && t.orders.code, day(t.orders && t.orders.created_at), t.name, n(t.price)]; })) },
        { name: "المرضى", rows: [["كود المريض", "الاسم", "الموبايل", "النوع", "سنة الميلاد", "تاريخ التسجيل"]]
          .concat(patients.map(function (p) { return [n(p.patient_no), p.full_name, p.phone, p.sex === "m" ? "ذكر" : p.sex === "f" ? "أنثى" : "", n(p.birth_year), day(p.created_at)]; })) },
        { name: "الدكاترة", rows: [["اللقب", "الاسم", "التخصص", "الموبايل", "العيادة", "النسبة الحالية %", "نشط", "ملاحظات"]]
          .concat(docs.map(function (x) { return [x.title === "prof" ? "أ.د." : "د.", x.name, x.specialty || "", x.phone || "", x.clinic || "", rate[x.id] != null ? rate[x.id] : "", x.active ? "نعم" : "لا", x.notes || ""]; })) },
        { name: "نسب الدكاترة", rows: [["الشهر", "الدكتور", "كود الزيارة", "تاريخ الزيارة", "الصافي", "النسبة %", "المبلغ"]]
          .concat(comms.map(function (c) { return [month(c.month), c.doctors && c.doctors.name, c.orders && c.orders.code, day(c.orders && c.orders.created_at), n(c.base), n(c.percent), n(c.amount)]; })) },
        { name: "مدفوعات الدكاترة", rows: [["الشهر", "الدكتور", "المبلغ", "تاريخ الدفع", "ملاحظة"]]
          .concat(pays.map(function (x) { return [month(x.month), x.doctors && x.doctors.name, n(x.amount), day(x.paid_at), x.note || ""]; })) },
        { name: "قيم النتايج", rows: [["كود الزيارة", "التاريخ", "المريض", "الموبايل", "التحليل", "القيمة", "الوحدة", "الطبيعي من", "الطبيعي لحد", "الحالة"]]
          .concat(vals.map(function (v) {
            var a = ANALYTE[v.analyte_id] || {}, o = v.orders || {}, pt = o.patients || {};
            return [o.code, day(o.created_at), pt.full_name, pt.phone, (a.code || v.analyte_id) + " – " + (a.name_ar || ""), n(v.value), a.unit || "",
              v.ref_low == null ? "" : n(v.ref_low), v.ref_high == null ? "" : n(v.ref_high), FLAG_AR[flagOf(v.value, v.ref_low, v.ref_high)] || ""];
          })) },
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

  /* ================= BARCODE LABELS ================= */
  var LABEL_KEY = "lab-label-size";
  function ageText(p) { var a = p ? ageParts(p) : null; return a ? (a.unit === "y" ? yearsText(a.n) : a.n + (a.unit === "m" ? " شهر" : " يوم")) : ""; }
  function sexText(p) { return p && p.sex === "m" ? "ذكر" : p && p.sex === "f" ? "أنثى" : ""; }
  function openLabels(o) {
    var list = $("#labelsList"); list.innerHTML = "";
    $("#labelsTitle").textContent = "استيكرات " + o.patients.full_name + " (" + o.code + ")";
    var items = tubesOf(o.order_tests || []).map(function (t) { return { kind: "tube", label: t.label, tests: t.tests }; });
    items.push({ kind: "file", label: "ملف المريض", tests: [] });
    items.forEach(function (it) {
      var cb = h("input", { type: "checkbox", checked: true });
      var copies = h("input", { type: "number", min: 1, max: 9, value: 1, class: "copies", "aria-label": "عدد النسخ" });
      it.cb = cb; it.copies = copies;
      list.appendChild(h("div", { class: "label-pick" },
        h("label", { class: "check" }, cb, h("span", null, it.label)),
        h("small", { class: "muted" }, it.tests.join("، ")),
        copies));
    });
    var size = $("#labelSize"); size.value = localStorage.getItem(LABEL_KEY) || "50x25";
    $("#labelsPrint").onclick = function () {
      localStorage.setItem(LABEL_KEY, size.value);
      var picked = items.filter(function (it) { return it.cb.checked; });
      if (!picked.length) { toast("اختار استيكر واحد على الأقل", true); return; }
      printLabels(o, picked, size.value);
    };
    $("#labelsDlg").showModal();
  }
  function labelEl(o, it) {
    var p = o.patients, meta = [pidText(p), sexText(p), ageText(p)].filter(Boolean).join(" • ");
    return h("div", { class: "label" },
      h("div", { class: "label__name" }, p.full_name),
      LabBarcode.svg(o.code),
      h("div", { class: "label__code" }, h("b", { dir: "ltr" }, o.code), h("span", null, meta)),
      h("div", { class: "label__tube" }, h("b", null, it.label), it.tests.length ? h("span", { dir: "ltr" }, it.tests.join(" ")) : null));
  }
  function printLabels(o, picked, size) {
    var dims = size.split("x"), sheet = $("#labelsSheet"); sheet.innerHTML = "";
    var st = $("#labelPageStyle");
    if (!st) { st = h("style", { id: "labelPageStyle" }); document.head.appendChild(st); }
    st.textContent = "@media print { @page { size: " + dims[0] + "mm " + dims[1] + "mm; margin: 0; } " +
      "body.printing-labels .label { width: " + dims[0] + "mm; height: " + dims[1] + "mm; } }";
    picked.forEach(function (it) {
      var n = Math.min(Math.max(parseInt(it.copies.value, 10) || 1, 1), 9);
      for (var i = 0; i < n; i++) sheet.appendChild(labelEl(o, it));
    });
    $("#labelsDlg").close();
    if ($("#receipt").open) $("#receipt").close();
    document.body.classList.add("printing-labels");
    setTimeout(function () { window.print(); }, 50);
  }
  window.addEventListener("afterprint", function () {
    if (!document.body.classList.contains("printing-labels")) return;
    document.body.classList.remove("printing-labels");
    $("#labelsSheet").innerHTML = "";
    var st = $("#labelPageStyle"); if (st) st.textContent = "";
  });

  /* ================= WORK SHEETS ================= */
  var workInit = false;
  function dayInput(d) { return toLocalInput(d || new Date()).slice(0, 10); }
  var wData = [], wSkip = {}, wKey = "";
  function loadWork() {
    if (!workInit) {
      workInit = true;
      $("#wFrom").value = $("#wTo").value = dayInput();
      ["#wFrom", "#wTo", "#wPending"].forEach(function (s) { $(s).addEventListener("change", loadWork); });
      ["#wMode", "#wRef", "#wUnfinished"].forEach(function (s) { $(s).addEventListener("change", renderWork); });
      ["#wN1", "#wN2"].forEach(function (s) { $(s).addEventListener("input", function () { clearTimeout(wTimer); wTimer = setTimeout(renderWork, 300); }); });
      $("#wRefresh").addEventListener("click", loadWork);
      $("#wPickAll").addEventListener("click", function () { wSkip = {}; renderWork(); });
      $("#wPickNone").addEventListener("click", function () { wData.forEach(function (o) { wSkip[o.id] = 1; }); renderWork(); });
      $("#wPrint").addEventListener("click", function () { document.body.classList.add("printing-work"); window.print(); });
      window.addEventListener("afterprint", function () { document.body.classList.remove("printing-work"); });
    }
    var from = $("#wFrom").value, to = $("#wTo").value || from;
    if (!from) return;
    if (to < from) { var x = from; from = to; to = x; }
    var start = new Date(from + "T00:00:00"), end = new Date(to + "T00:00:00"); end.setDate(end.getDate() + 1);
    var key = from + "|" + to + "|" + $("#wPending").checked;
    if (key !== wKey) { wSkip = {}; wKey = key; }
    var q = sb.from("orders").select(withBirth(ORDER_SELECT)).gte("created_at", start.toISOString()).lt("created_at", end.toISOString())
      .neq("status", "cancelled").order("created_at");
    if ($("#wPending").checked) q = q.in("status", ["registered", "ready"]);
    q.then(function (r) {
      if (r.error) { toast(errText(r.error), true); return; }
      wData = r.data; wData.forEach(function (o, i) { o._n = i + 1; });
      wData._from = from; wData._to = to;
      // referral list: doctors and labs / contracts in this period
      var sel = $("#wRef"), cur = sel.value, seen = {};
      sel.innerHTML = ""; sel.appendChild(h("option", { value: "" }, "كل جهات الإحالة"));
      sel.appendChild(h("option", { value: "self" }, "جاي لوحده (بدون دكتور)"));
      wData.forEach(function (o) {
        if (o.doctor_id && !seen["d" + o.doctor_id]) { seen["d" + o.doctor_id] = 1; sel.appendChild(h("option", { value: "d:" + o.doctor_id }, drName(o.doctors))); }
        if (o.account_name && !seen["a" + o.account_name]) { seen["a" + o.account_name] = 1; sel.appendChild(h("option", { value: "a:" + o.account_name }, accountText(o))); }
      });
      sel.value = cur; if (sel.value !== cur) sel.value = "";
      renderWork();
    });
  }
  var wTimer;
  function workRows() {
    var ref = $("#wRef").value, n1 = parseInt($("#wN1").value, 10), n2 = parseInt($("#wN2").value, 10), unf = $("#wUnfinished").checked;
    return wData.filter(function (o) {
      if (wSkip[o.id]) return false;
      if (n1 && o._n < n1) return false;
      if (n2 && o._n > n2) return false;
      if (ref === "self" && (o.doctor_id || o.account_name)) return false;
      if (ref.indexOf("d:") === 0 && o.doctor_id !== ref.slice(2)) return false;
      if (ref.indexOf("a:") === 0 && o.account_name !== ref.slice(2)) return false;
      return true;
    }).map(function (o) {
      if (!unf) return o;
      var c = Object.assign({}, o); c.order_tests = o.order_tests.filter(function (t) { return !t.finished_at; }); return c;
    }).filter(function (o) { return o.order_tests.length; });
  }
  function renderWork() {
    var box = $("#workBody"); box.innerHTML = "";
    // patient picker
    var pl = $("#wPickList"); pl.innerHTML = "";
    wData.forEach(function (o) {
      var cb = h("input", { type: "checkbox", checked: !wSkip[o.id] });
      cb.addEventListener("change", function () { if (cb.checked) delete wSkip[o.id]; else wSkip[o.id] = 1; renderWork(); });
      pl.appendChild(h("label", { class: "check" }, cb, h("span", null, o._n + ". " + o.patients.full_name, h("small", { dir: "ltr" }, " " + pidText(o.patients)))));
    });
    var skipped = Object.keys(wSkip).length;
    $("#wPickCount").textContent = wData.length ? "(" + (wData.length - skipped) + " من " + wData.length + ")" : "";
    var rows = workRows();
    $("#workEmpty").hidden = rows.length > 0;
    $("#workEmpty").textContent = wData.length ? "مفيش زيارات بالاختيارات دي." : "مفيش زيارات في الفترة دي.";
    if (!rows.length) return;
    var mode = $("#wMode").value, from = wData._from, to = wData._to;
    var title = "ورقة شغل " + (mode === "patient" ? "بأسماء المرضى (كاملة)" : mode === "short" ? "بأسماء المرضى (مختصرة)" : "بالأقسام") + " — " +
      (from === to ? fmtDate(new Date(from + "T00:00:00").toISOString()) : fmtDate(new Date(from + "T00:00:00").toISOString()) + " لحد " + fmtDate(new Date(to + "T00:00:00").toISOString()));
    var extra = [];
    if ($("#wRef").value) extra.push($("#wRef").selectedOptions[0].textContent);
    if ($("#wUnfinished").checked) extra.push("التحاليل اللي لسه ما خلصتش");
    box.appendChild(h("header", { class: "work__head" },
      h("img", { src: "../images/brand/emblem.png", alt: "", width: 40, height: 40 }),
      h("div", null, h("strong", null, "معمل الراعي الصالح للتحاليل الطبية"), h("span", null, title), extra.length ? h("span", null, extra.join(" • ")) : null),
      h("small", null, rows.length + " زيارة • طبعها " + me.full_name)));
    if (mode === "patient") workByPatient(box, rows); else if (mode === "short") workShort(box, rows); else workBySection(box, rows);
    box.appendChild(h("footer", { class: "work__sign" }, h("span", null, "موظف الاستقبال: ................"), h("span", null, "مسؤول العينات: ................")));
  }
  function workShort(box, orders) {
    var t = h("table", { class: "work__tests work__short" },
      h("thead", null, h("tr", null, h("th", null, "#"), h("th", null, "الكود"), h("th", null, "المريض"), h("th", null, "النوع / السن"), h("th", null, "التحاليل"), h("th", null, "ملاحظات"))));
    var tb = h("tbody"); t.appendChild(tb);
    orders.forEach(function (o) {
      var p = o.patients, c = o.clinical || {};
      tb.appendChild(h("tr", null,
        h("td", null, String(o._n)),
        h("td", { dir: "ltr", class: "mono" }, o.code, h("small", null, pidText(p))),
        h("td", null, p.full_name, o.doctors ? h("small", null, drName(o.doctors)) : null),
        h("td", null, [sexText(p), ageText(p)].filter(Boolean).join(" • ")),
        h("td", { dir: "ltr", class: "work__codes" }, o.order_tests.map(function (x) { return shortName(x); }).join("  ")),
        h("td", null, [c.fasting ? "صايم" + (c.fasting_hours ? " " + c.fasting_hours + " س" : "") : "", c.outside_sample ? "عينة من برّه" : "", o.notes || ""].filter(Boolean).join(" • "))));
    });
    box.appendChild(t);
  }
  function workByPatient(box, orders) {
    orders.forEach(function (o) {
      var p = o.patients, clin = clinicalText(o.clinical);
      var t = h("table", { class: "work__tests" },
        h("thead", null, h("tr", null, h("th", null, "التحليل"), h("th", null, "العينة"), h("th", null, "النتيجة"), h("th", null, "توقيع"))));
      var tb = h("tbody"); t.appendChild(tb);
      o.order_tests.forEach(function (x) {
        var d = x.test_key && TEST_BY[x.test_key];
        tb.appendChild(h("tr", null, h("td", null, x.name), h("td", null, d ? (TUBES[d.sample] || (TEST_SAMPLES[d.sample] || {}).ar || "") : ""), h("td"), h("td")));
      });
      box.appendChild(h("section", { class: "work__visit" },
        h("div", { class: "work__who" },
          h("b", { class: "work__n" }, String(o._n)),
          h("div", null,
            h("strong", null, p.full_name),
            h("span", null, [pidText(p), sexText(p), ageText(p), o.doctors ? drName(o.doctors) : "", accountText(o)].filter(Boolean).join(" • ")),
            h("span", null, datesList(o, true).map(function (x) { return x[0] + " " + x[1]; }).join(" ← ")),
            clin ? h("span", { class: "work__clin" }, clin) : null,
            o.notes ? h("span", { class: "work__clin" }, "ملاحظة: " + o.notes) : null),
          h("div", { class: "work__bc" }, LabBarcode.svg(o.code), h("span", { dir: "ltr" }, o.code))),
        t));
    });
  }
  function workBySection(box, orders) {
    var secs = {}, order = [];
    orders.forEach(function (o) {
      o.order_tests.forEach(function (x) {
        var d = x.test_key && TEST_BY[x.test_key], cat = d ? d.cat : "other";
        var key = x.test_key || x.name;
        if (!secs[cat]) { secs[cat] = { tests: {}, list: [] }; order.push(cat); }
        if (!secs[cat].tests[key]) { secs[cat].tests[key] = { name: x.name, rows: [] }; secs[cat].list.push(key); }
        secs[cat].tests[key].rows.push(o);
      });
    });
    var catOrder = (window.TEST_CATS || []).map(function (c) { return c.id; }).concat(["other"]);
    order.sort(function (a, b) { return catOrder.indexOf(a) - catOrder.indexOf(b); });
    order.forEach(function (cat) {
      var sec = h("section", { class: "work__sec" }, h("h2", null, CAT_AR[cat] || "تحاليل تانية"));
      secs[cat].list.forEach(function (k) {
        var test = secs[cat].tests[k];
        var t = h("table", { class: "work__tests" },
          h("thead", null, h("tr", null, h("th", null, "الكود"), h("th", null, "المريض"), h("th", null, "النوع / السن"), h("th", null, "النتيجة"), h("th", null, "توقيع"))));
        var tb = h("tbody"); t.appendChild(tb);
        test.rows.forEach(function (o) {
          var c = o.clinical || {};
          tb.appendChild(h("tr", null, h("td", { dir: "ltr", class: "mono" }, o.code),
            h("td", null, o.patients.full_name, c.fasting ? h("small", null, "صايم" + (c.fasting_hours ? " " + c.fasting_hours + " س" : "")) : null),
            h("td", null, [sexText(o.patients), ageText(o.patients)].filter(Boolean).join(" • ")), h("td"), h("td")));
        });
        sec.appendChild(h("div", { class: "work__test" }, h("h3", null, test.name, h("small", null, test.rows.length + " مريض")), t));
      });
      box.appendChild(sec);
    });
  }

  /* ================= TEST GROUPS (admin): TM / TG / CG ================= */
  var groupsInit = false, editingGroup = null, groupLines = [], gKind = "tg";
  var KIND_HINT = {
    tm: "TM: التحاليل الفردية. حط سعر كل تحليل هنا، وهو اللي بيظهر لوحده لما تضيف التحليل في «زيارة جديدة» أو في أي مجموعة.",
    tg: "TG: مجموعات التحاليل الأساسية زي وظائف الكبد والكلى والدهون. جواها تحاليل فردية بس.",
    cg: "CG: مجموعات خاصة (باقات وفحوصات شاملة). بتتعمل من تحاليل فردية ومن مجموعات TG مع بعض."
  };
  function loadGroupsView() {
    if (!groupsInit) {
      groupsInit = true;
      $("#addGroup").addEventListener("click", function () { editGroup(null); });
      $("#readyGroups").addEventListener("click", openReady);
      $$("#groupTabs [data-gk]").forEach(function (b) {
        b.addEventListener("click", function () { gKind = b.dataset.gk; loadGroupsView(); });
      });
      $("#tmSearch").addEventListener("input", function () { clearTimeout(tmTimer); tmTimer = setTimeout(renderTM, 200); });
      $("#tmPriced").addEventListener("change", renderTM);
      initGroupDialog();
    }
    $$("#groupTabs [data-gk]").forEach(function (b) { b.setAttribute("aria-selected", b.dataset.gk === gKind ? "true" : "false"); });
    $("#groupsHint").textContent = KIND_HINT[gKind];
    $("#tmBox").hidden = gKind !== "tm";
    $("#addGroup").hidden = $("#readyGroups").hidden = gKind === "tm";
    $("#groupsGrid").hidden = gKind === "tm";
    if (gKind === "tm") { $("#groupsEmpty").hidden = true; loadPrices().then(renderTM); return; }
    loadGroups().then(function () {
      var grid = $("#groupsGrid"); grid.innerHTML = "";
      var list = groups.filter(function (g) { return g.kind === gKind; });
      $("#groupsEmpty").hidden = list.length > 0;
      list.forEach(function (g) {
        var names = (g.items || []).map(function (x) { return x.group ? "[" + x.name + "]" : shortName({ test_key: x.key, name: x.name }); });
        grid.appendChild(h("article", { class: "card gcard" + (g.active ? "" : " is-off") },
          h("header", null, h("strong", null, h("span", { class: "kind kind--" + g.kind }, g.kind.toUpperCase()), " ", g.name),
            g.active ? null : h("span", { class: "badge badge--cancelled" }, "مخفية")),
          h("p", null, names.join("، ") || "—"),
          h("footer", null, h("span", null, expandItems(g.items).length + " تحليل • " + money(groupTotal(g))),
            h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { editGroup(g); } }, "تعديل"))));
      });
      renderGroupChips();
    });
  }

  /* ---- مجموعات جاهزة: المدير يختار اللي عايزه، والأسعار من أسعار التحاليل ---- */
  var READY = [
    ["tg", "أملاح الدم", "naonly konly cl ca mg phos"],
    ["tg", "سيولة", "pt ptt fib btct"],
    ["tg", "إنزيمات القلب", "trop ck ckmb ldh"],
    ["tg", "الحديد", "iron ferritin transferrin"],
    ["tg", "فيروسات الكبد", "havigm hbsag hbsab hbcab hcv"],
    ["tg", "حمى وروماتيزم", "widal brucella crp asot rf"],
    ["tg", "TORCH للحمل", "toxo rubella cmv hsv"],
    ["tg", "هرمونات الخصوبة", "fsh lh prl e2 prog testo amh"],
    ["tg", "هرمونات الغدة الكظرية", "acth cortisol aldo renin"],
    ["tg", "دلالات الأورام", "cea afp psa ca125 ca153 ca199"],
    ["tg", "أمراض المناعة", "ana dsdna ccp anca"],
    ["tg", "فيتامينات", "vitd b12 folate"],
    ["tg", "مخدرات", "ucannabis uopiates ucocaine uamphet tramadol"],
    ["cg", "Checkup شامل", "cbc urine stool fbs alt ast bili alb creat urea uric chol tg hbsag hcv"]
  ];
  function openReady() {
    var have = {}; groups.forEach(function (g) { have[norm(g.name)] = 1; });
    var left = READY.filter(function (r) { return !have[norm(r[1])]; });
    if (!left.length) { toast("كل المجموعات الجاهزة متضافة بالفعل."); return; }
    var err = h("p", { class: "alert", role: "alert", hidden: true });
    var boxes = left.map(function (r) {
      var ts = r[2].split(" ").map(function (k) { return TEST_BY[k]; }).filter(Boolean);
      var none = ts.filter(function (t) { return !prices[t.id]; }).length;
      var inp = h("input", { type: "checkbox", checked: true });
      return { r: r, ts: ts, inp: inp, el: h("label", { class: "ready" }, inp, h("span", null, h("b", null, h("span", { class: "kind kind--" + r[0] }, r[0].toUpperCase()), " ", r[1]),
        h("small", null, ts.map(function (t) { return t.code; }).join("، ")),
        none ? h("small", { class: "ready__np" }, none === ts.length ? "لسه مفيش سعر لتحاليلها" : none + " منهم من غير سعر") : null)) };
    });
    var ok = h("button", { type: "button", class: "btn btn--primary", onclick: function () {
      var pick = boxes.filter(function (b) { return b.inp.checked; });
      if (!pick.length) { showErr(err, "اختار مجموعة واحدة على الأقل."); return; }
      var top = groups.reduce(function (m, g) { return Math.max(m, g.sort_order || 0); }, 0);
      busy(ok, true);
      sb.from("test_groups").insert(pick.map(function (b, i) {
        return { kind: b.r[0], name: b.r[1], active: true, sort_order: top + i + 1,
          items: b.ts.map(function (t) { return { key: t.id, name: t.code + " – " + t.ar, price: 0 }; }) };
      })).then(function (r) {
        busy(ok, false);
        if (r.error) { showErr(err, r.error); return; }
        $("#infoDlg").close(); toast("اتضاف " + pick.length + " مجموعة."); loadGroupsView();
      });
    } }, "ضيف المختار");
    infoDialog("مجموعات جاهزة", h("div", null,
      h("p", { class: "hint" }, "شيل العلامة من اللي مش عايزه. الأسعار بتتاخد من أسعار التحاليل في TM، ولو غيّرت سعر تحليل بيتغيّر في المجموعة لوحده."),
      h("div", { class: "readylist" }, boxes.map(function (b) { return b.el; })), err, ok));
  }

  /* ---- TM price list ---- */
  var tmTimer;
  function outDefault(t) {
    var cb = h("input", { type: "checkbox", "aria-label": t.code + " دايمًا في معمل تاني" }); cb.checked = !!OUT[t.id];
    cb.addEventListener("change", function () {
      var on = cb.checked;
      (on ? sb.from("test_outsource").upsert({ test_key: t.id }) : sb.from("test_outsource").delete().eq("test_key", t.id)).then(function (r) {
        if (r.error) { toast(errText(r.error), true); cb.checked = !on; return; }
        if (on) OUT[t.id] = true; else delete OUT[t.id];
        toast(t.code + (on ? " بقى بيتعمل في معمل تاني، ومش هيخصم محاليل من المخزن." : " رجع يتعمل عندنا."));
      });
    });
    return h("label", { class: "check check--sm" }, cb, h("span", null, "معمل تاني"));
  }
  function renderTM() {
    var q = norm($("#tmSearch").value), onlyPriced = $("#tmPriced").checked, words = q ? q.split(" ") : [];
    var list = TESTS.filter(function (t) {
      if (onlyPriced && !prices[t.id]) return false;
      return words.every(function (w) { return t._n.indexOf(w) > -1; });
    });
    $("#tmOutHead").hidden = !hasOut;
    var tb = $("#tmTable tbody"); tb.innerHTML = "";
    list.slice(0, 60).forEach(function (t) {
      var inp = h("input", { type: "number", min: 0, step: 1, inputmode: "numeric", value: prices[t.id] || "", placeholder: "—", class: "pct", "aria-label": "سعر " + t.code });
      inp.addEventListener("change", function () {
        var v = inp.value === "" ? 0 : num(inp.value);
        if (v < 0) { toast("السعر مينفعش يكون بالسالب.", true); return; }
        var q2 = v ? sb.from("test_prices").upsert({ test_key: t.id, price: v, updated_at: new Date().toISOString() }) : sb.from("test_prices").delete().eq("test_key", t.id);
        q2.then(function (r) {
          if (r.error) { toast(errText(r.error), true); return; }
          if (v) prices[t.id] = v; else delete prices[t.id];
          t.price = v; inp.classList.add("is-saved"); setTimeout(function () { inp.classList.remove("is-saved"); }, 900);
          tmCount();
        });
      });
      tb.appendChild(h("tr", null, h("td", { dir: "ltr", class: "mono" }, t.code), h("td", null, t.ar), h("td", null, CAT_AR[t.cat] || ""), h("td", null, inp), hasOut ? h("td", null, outDefault(t)) : null));
    });
    if (!list.length) tb.appendChild(h("tr", null, h("td", { colspan: 5, class: "muted" }, "مفيش تحاليل بالبحث ده.")));
    tmCount(list.length);
  }
  function tmCount(shown) {
    var priced = Object.keys(prices).length;
    $("#tmCount").textContent = priced + " تحليل ليهم سعر من " + TESTS.length +
      (shown != null && shown > 60 ? " • ظاهر أول 60 من " + shown + "، ابحث عشان توصل للباقي." : "");
  }

  /* ---- TG / CG dialog ---- */
  function renderGroupLines() {
    var tb = $("#groupLines"); tb.innerHTML = "";
    groupLines.forEach(function (l, i) {
      var cell;
      if (l.group) {
        var g = groups.filter(function (y) { return y.id === l.group; })[0];
        cell = h("span", { class: "muted" }, g ? money(groupTotal(g)) + " (من أسعار TG)" : "المجموعة اتحذفت");
      } else {
        cell = h("input", { type: "number", min: 0, step: 1, inputmode: "numeric", value: num(l.price) || "", placeholder: prices[l.key] || "0", "aria-label": "سعر " + l.name });
        cell.addEventListener("input", function () { l.price = cell.value; groupSum(); });
      }
      tb.appendChild(h("tr", null, h("td", null, l.group ? h("span", { class: "kind kind--tg" }, "TG") : null, l.group ? " " : null, l.name), h("td", null, cell),
        h("td", null, h("button", { type: "button", class: "x", "aria-label": "شيل " + l.name, onclick: function () { groupLines.splice(i, 1); renderGroupLines(); } }, "×"))));
    });
    groupSum();
  }
  function groupSum() {
    var t = expandItems(groupLines).reduce(function (s, l) { return s + num(l.price); }, 0);
    var n = expandItems(groupLines).length;
    $("#groupSum").textContent = groupLines.length ? n + " تحليل • الإجمالي " + money(t) : "ابحث فوق وضيف تحاليل المجموعة.";
  }
  function initGroupDialog() {
    var f = $("#groupForm"), search = $("#groupSearch"), list = $("#groupResults"), shown = [];
    function add(item) {
      if (item.group) {
        if (groupLines.some(function (l) { return l.group === item.group; })) { toast("المجموعة دي متضافة بالفعل"); return; }
        groupLines.push({ group: item.group, name: item.name });
      } else {
        var t = item.t;
        if (groupLines.some(function (l) { return l.key === t.id; })) { toast("التحليل ده في المجموعة بالفعل"); return; }
        groupLines.push({ key: t.id, name: t.code + " – " + t.ar, price: prices[t.id] || 0 });
      }
      search.value = ""; list.hidden = true; renderGroupLines();
    }
    search.addEventListener("input", function () {
      var q = norm(search.value); list.innerHTML = "";
      if (!q) { list.hidden = true; return; }
      var words = q.split(" ");
      shown = [];
      if (f.kind.value === "cg") {
        groups.filter(function (g) { return g.kind === "tg" && (!editingGroup || g.id !== editingGroup.id); }).forEach(function (g) {
          var n = norm(g.name); if (words.every(function (w) { return n.indexOf(w) > -1; })) shown.push({ group: g.id, name: g.name });
        });
      }
      TESTS.filter(function (t) { return words.every(function (w) { return t._n.indexOf(w) > -1; }); }).slice(0, 8)
        .forEach(function (t) { shown.push({ t: t }); });
      shown.forEach(function (it) {
        list.appendChild(h("li", { role: "option", onmousedown: function (e) { e.preventDefault(); add(it); } },
          it.group ? [h("span", { class: "kind kind--tg" }, "TG"), " ", it.name] : [h("b", null, it.t.code), " ", it.t.ar, prices[it.t.id] ? h("small", null, money(prices[it.t.id])) : null]));
      });
      list.hidden = !shown.length;
    });
    search.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); if (shown.length) add(shown[0]); }
      else if (e.key === "Escape") list.hidden = true;
    });
    search.addEventListener("blur", function () { list.hidden = true; });
    f.kind.addEventListener("change", function () {
      if (f.kind.value === "tg" && groupLines.some(function (l) { return l.group; })) {
        groupLines = groupLines.filter(function (l) { return !l.group; });
        renderGroupLines();
        toast("مجموعة TG جواها تحاليل فردية بس، فاتشالت المجموعات منها.");
      }
      search.placeholder = f.kind.value === "cg" ? "ضيف تحليل أو مجموعة TG: CBC، كبد، دهون…" : "ضيف تحليل: CBC، سكر، غدة…";
    });
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var err = $("#groupError"); err.hidden = true;
      var name = f.name.value.trim();
      if (name.length < 2) { showErr(err, "اكتب اسم المجموعة."); f.name.focus(); return; }
      if (!groupLines.length) { showErr(err, "ضيف تحليل واحد على الأقل."); search.focus(); return; }
      var row = { name: name, kind: f.kind.value, sort_order: parseInt(digits(f.sort_order.value), 10) || 0, active: f.active.checked,
        items: groupLines.map(function (l) { return l.group ? { group: l.group, name: l.name } : { key: l.key || "", name: l.name, price: num(l.price) }; }) };
      if (row.kind === "tg") row.items = row.items.filter(function (x) { return !x.group; });
      var btn = f.querySelector('button[type="submit"]'); busy(btn, true);
      var q = editingGroup ? sb.from("test_groups").update(row).eq("id", editingGroup.id) : sb.from("test_groups").insert(row);
      q.select("id").single().then(function (r) {
        busy(btn, false);
        if (r.error) { showErr(err, r.error); return; }
        gKind = row.kind;
        $("#groupDlg").close(); toast("اتحفظت المجموعة."); loadGroupsView();
      });
    });
    $("#groupDelete").addEventListener("click", function () {
      if (!editingGroup) return;
      var usedIn = groups.filter(function (g) { return (g.items || []).some(function (x) { return x.group === editingGroup.id; }); });
      var msg = "حذف مجموعة «" + editingGroup.name + "»؟ الزيارات القديمة مش هتتأثر." +
        (usedIn.length ? "\nهتتشال كمان من: " + usedIn.map(function (g) { return g.name; }).join("، ") : "");
      if (!confirm(msg)) return;
      var id = editingGroup.id;
      sb.from("test_groups").delete().eq("id", id).then(function (r) {
        if (r.error) { showErr($("#groupError"), r.error); return; }
        return Promise.all(usedIn.map(function (g) {
          return sb.from("test_groups").update({ items: g.items.filter(function (x) { return x.group !== id; }) }).eq("id", g.id);
        }));
      }).then(function () { $("#groupDlg").close(); toast("اتحذفت المجموعة."); loadGroupsView(); });
    });
  }
  function editGroup(g) {
    editingGroup = g;
    var f = $("#groupForm"); f.reset(); $("#groupError").hidden = true;
    $("#groupTitle").textContent = g ? "تعديل «" + g.name + "»" : (gKind === "cg" ? "مجموعة خاصة جديدة (CG)" : "مجموعة تحاليل جديدة (TG)");
    f.name.value = g ? g.name : "";
    f.kind.value = g ? g.kind : (gKind === "cg" ? "cg" : "tg");
    f.kind.dispatchEvent(new Event("change"));
    f.sort_order.value = g ? g.sort_order : groups.filter(function (x) { return x.kind === f.kind.value; }).length + 1;
    f.active.checked = g ? g.active : true;
    groupLines = g ? (g.items || []).map(function (x) { return x.group ? { group: x.group, name: x.name } : { key: x.key, name: x.name, price: x.price || 0 }; }) : [];
    $("#groupDelete").hidden = !g;
    renderGroupLines();
    $("#groupDlg").showModal();
    f.name.focus();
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

  /* ---- shared with js/staff-more.js ---- */
  window.LabApp = {
    sb: sb, $: $, $$: $$, h: h, LAB: LAB, VIEWS: VIEWS, VIEW_TITLES: VIEW_TITLES, go: go,
    me: function () { return me; }, isAdmin: isAdmin, canResults: canResults,
    doctors: function () { return doctors; }, analytes: function () { return ANALYTES; }, ANALYTE: ANALYTE,
    TESTS: TESTS, TEST_BY: TEST_BY, CAT_AR: CAT_AR, TUBES: TUBES, ACCOUNT_AR: ACCOUNT_AR, STATUS_AR: STATUS_AR,
    ORDER_SELECT: ORDER_SELECT, STEPS: STEPS, STEP_AR: STEP_AR,
    toast: toast, errText: errText, showErr: showErr, money: money, num: num, digits: digits,
    fmtDate: fmtDate, fmtNum: fmtNum, fmtDue: fmtDue, toLocalInput: toLocalInput, busy: busy,
    formDialog: formDialog, infoDialog: infoDialog, okPop: okPop,
    drName: drName, pidText: pidText, accountText: accountText, ageText: ageText, withBirth: withBirth, hasOut: function () { return hasOut; }, titled: titled, sexText: sexText,
    clinicalText: clinicalText, datesList: datesList, tubesOf: tubesOf, shortName: shortName,
    rangeFor: rangeFor, flagOf: flagOf, siteUrl: siteUrl, waTo: waTo, resultWa: resultWa, smsLink: smsLink, sendEmail: sendEmail,
    norm: norm, parseNum: parseNum, uploadRx: uploadRx, openReceipt: openReceipt, openLabels: openLabels, printEnvelope: printEnvelope, openStatus: openStatus,
    enterValues: enterValues, collect: collect, orderDetails: orderDetails, releaseResult: releaseResult, uploadResult: uploadResult,
    hasValues: hasValues, canRelease: canRelease, openReport: openReport,
    setStep: setStep, orderRow: orderRow, isLate: isLate, readyBy: readyBy, lastBackup: lastBackup, refreshRow: refreshRow, openPatient: openPatient, loadOrders: loadOrders, priceOf: priceOf, loadPartners: loadPartners, initials: initials
  };
})();
