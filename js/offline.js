/* تسجيل الزيارات من غير نت.
   - بيعرف النت شغال ولا لأ (بيجرّب السيرفر نفسه، مش بس إن الواي فاي متوصل).
   - الزيارة اللي ما وصلتش السيرفر بتتحفظ على الجهاز (IndexedDB) وبتترفع لوحدها.
   - قبل أي رفع بيسأل السيرفر: الزيارة دي وصلت قبل كده؟ (نفس الموبايل ونفس وقت
     الاستلام بالملّي ثانية) عشان ما تتسجلش مرتين.
   لازم يتحمّل قبل staff.js. */
(function () {
  "use strict";
  var cfg = (window.LAB && window.LAB.supabase) || {};
  var REF = "lab-offline-ref", AUTH = "lab-staff-auth", KEEP_DONE = 2 * 86400000;
  var online = navigator.onLine !== false, L = null, items = [], syncing = false, again = false, probing = null, refresh = null;

  /* ---- هل دي مشكلة نت؟ ---- */
  function isNetErr(r) {
    var e = r && r.error ? r.error : r; if (!e) return false;
    var s = Number((r && r.status) || e.status || 0);
    if (s >= 502 && s <= 504 || s >= 520 && s <= 530) return true;
    return /failed to fetch|networkerror|load failed|network request failed|abort|timed? ?out|fetch failed/i.test(String(e.message || e));
  }

  /* ---- بيانات التسجيل المحفوظة (أسعار ودكاترة ومجموعات، من غير مرضى) ---- */
  function readRef() { try { return JSON.parse(localStorage.getItem(REF)) || {}; } catch (e) { return {}; } }
  function save(key, val) { var x = readRef(); x[key] = val; try { localStorage.setItem(REF, JSON.stringify(x)); } catch (e) { console.warn(e); } }
  function load(key) { return readRef()[key]; }
  // بترجع بيانات السيرفر، ولو فيه مشكلة نت ترجع آخر نسخة محفوظة
  function keep(key, r) {
    if (!r.error) { save(key, r.data); return r; }
    var old = isNetErr(r) ? load(key) : null;
    return old ? { data: old, error: null, cached: true } : r;
  }
  function storedUser() {
    try { var s = JSON.parse(localStorage.getItem(AUTH)); return (s && s.user) || null; } catch (e) { return null; }
  }

  /* ---- حالة النت ---- */
  function probe() {
    if (probing) return probing;
    probing = new Promise(function (done) {
      if (navigator.onLine === false) { done(false); return; }
      var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 7000);
      fetch(cfg.url + "/auth/v1/health", { mode: "no-cors", cache: "no-store", credentials: "omit", signal: c.signal })
        .then(function () { clearTimeout(t); done(true); }, function () { clearTimeout(t); done(false); });
    }).then(function (ok) { probing = null; setOnline(ok); return ok; });
    return probing;
  }
  function setOnline(ok) {
    var was = online; online = ok; render();
    if (!ok || !L || !L.me()) return;
    if (!was && refresh) refresh();
    sync();
  }
  window.addEventListener("offline", function () { setOnline(false); });
  window.addEventListener("online", probe);
  document.addEventListener("visibilitychange", function () { if (!document.hidden && (!online || waiting().length)) probe(); });
  setInterval(function () { if (!online || waiting().length) probe(); }, 15000);

  // كل طلبات السيرفر بتعدّي من هنا، فلو طلب وقع نعرف فورًا
  function watchedFetch(url, opt) {
    return fetch(url, opt).catch(function (e) { if (!(e && e.name === "AbortError")) probe(); throw e; });
  }

  /* ---- التخزين على الجهاز ---- */
  var dbp = null;
  function db() {
    return dbp || (dbp = new Promise(function (ok, no) {
      var r = indexedDB.open("lab-offline", 1);
      r.onupgradeneeded = function () { r.result.createObjectStore("visits", { keyPath: "id" }); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { dbp = null; no(r.error); };
    }));
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (ok, no) {
        var t = d.transaction("visits", mode), q = fn(t.objectStore("visits"));
        t.oncomplete = function () { ok(q && q.result); };
        t.onerror = t.onabort = function () { no(t.error); };
      });
    });
  }
  function put(it) { return tx("readwrite", function (s) { return s.put(it); }).then(reload); }
  function del(id) { return tx("readwrite", function (s) { return s.delete(id); }).then(reload); }
  function reload() {
    return tx("readonly", function (s) { return s.getAll(); }).then(function (a) {
      items = (a || []).sort(function (x, y) { return x.savedAt - y.savedAt; }); render(); return items;
    });
  }
  function waiting() { return items.filter(function (x) { return !x.done; }); }

  /* ---- حفظ زيارة على الجهاز ---- */
  function enqueue(args, file, info) {
    var used = items.map(function (x) { return x.tmp; }), tmp;
    do { tmp = "م-" + (1000 + Math.floor(Math.random() * 9000)); } while (used.indexOf(tmp) > -1);
    var me = L.me();
    var it = { id: Date.now() + "-" + Math.random().toString(36).slice(2), tmp: tmp, savedAt: Date.now(), by: me.full_name, byId: me.id, args: args, file: file || null, info: info || {} };
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
    return put(it).then(function () { if (online) setTimeout(probe, 3000); return it; });
  }

  /* ---- الرفع ---- */
  // auto: وقت الاستلام هو «دلوقتي» بساعة الجهاز. لو ساعة الجهاز مقدّمة والسيرفر رفض، نسيبه يحط وقته هو
  function send(sb, args, auto) {
    return sendOnce(sb, args).then(function (r) {
      if (!auto || !r.error || !/لسه مجاش/.test(r.error.message || "")) return r;
      var b = Object.assign({}, args); b.p_sample_at = null; return sendOnce(sb, b);
    });
  }
  function sendOnce(sb, args, ms) {
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, ms || 20000);
    var call = sb.rpc("register_visit", args).abortSignal(c.signal).then(function (r) { return r; }, function (e) { return { error: e }; });
    // تجديد الدخول جوه المكتبة ممكن ياخد وقت أطول من المهلة
    var late = new Promise(function (ok) { setTimeout(function () { ok({ error: { message: "timeout" } }); }, (ms || 20000) + 500); });
    return Promise.race([call, late]).then(function (r) { clearTimeout(t); return r; });
  }
  function stop(r) { var e = new Error("net"); e.stop = true; e.cause = r && r.error; return e; }
  function findSent(sb, a) {
    return sb.from("orders").select("id,code,patients!inner(phone)").eq("sample_at", a.p_sample_at).eq("patients.phone", a.p_patient.phone).limit(1)
      .then(function (r) { if (r.error) throw stop(r); return r.data[0] || null; });
  }
  // المريض متسجل قبل كده؟ (نفس الموبايل ونفس الاسم)
  function findPatient(sb, a) {
    if (a.p_patient_id) return Promise.resolve(a.p_patient_id);
    return sb.from("patients").select("id,full_name").eq("phone", a.p_patient.phone).then(function (r) {
      if (r.error) throw stop(r);
      var n = L.norm(a.p_patient.full_name), m = r.data.filter(function (p) { return L.norm(p.full_name) === n; });
      return m.length === 1 ? m[0].id : null;
    });
  }
  function uploadOne(it) {
    var sb = L.sb, a = JSON.parse(JSON.stringify(it.args));
    var step = it.orderId ? Promise.resolve() : findSent(sb, a).then(function (o) {
      if (o) { it.orderId = o.id; it.code = o.code; return put(it); }
      return findPatient(sb, a).then(function (pid) {
        a.p_patient_id = pid;
        var note = "اتسجلت من غير نت، رقم مؤقت " + it.tmp + (it.byId !== L.me().id ? "، سجّلها " + it.by : "");
        a.p_notes = [(a.p_notes || "").trim(), note].filter(Boolean).join(" — ");
        return send(sb, a, it.info.auto);
      }).then(function (r) {
        // كود خصم انتهى بين التسجيل والرفع: المريض دفع خلاص، فنسيب الخصم ونشيل الكود
        if (r.error && !isNetErr(r) && a.p_extra && a.p_extra.discount_code && /كود/.test(r.error.message || "")) {
          a.p_notes += " — كود خصم " + a.p_extra.discount_code + " ما اتقبلش وقت الرفع";
          a.p_extra.discount_code = ""; return send(sb, a, it.info.auto);
        }
        return r;
      }).then(function (r) {
        if (r.error) {
          if (isNetErr(r) || r.status === 401 || /jwt/i.test(r.error.message || "")) throw stop(r);
          throw r.error;
        }
        it.orderId = r.data[0].order_id; it.code = r.data[0].order_code; return put(it);
      });
    });
    return step.then(function () {
      if (!it.file) return true;
      return L.uploadRx(it.orderId, it.file);
    }).then(function (ok) {
      if (ok === false) { it.error = "الزيارة اترفعت، بس صورة الروشتة لسه."; return put(it); }
      // بعد الرفع بنمسح بيانات المريض ونسيب اللي يوصّل للزيارة بس
      return put({ id: it.id, tmp: it.tmp, savedAt: it.savedAt, done: Date.now(), orderId: it.orderId, code: it.code, name: it.args.p_patient.full_name });
    });
  }
  function sync(force) {
    if (syncing && force) again = true; // ضغطة «ارفع دلوقتي» وسط محاولة تلقائية: تتنفّذ بعدها
    if (syncing || !online || !L || !L.me()) return Promise.resolve();
    syncing = true; var n = 0;
    var run = function () {
      return reload().then(function () {
        return waiting().reduce(function (p, it) {
          return p.then(function () {
            if (it.error && !it.orderId && !force) return;
            delete it.error; render();
            return uploadOne(it).then(function () { if (!it.error) n++; }, function (e) {
              if (e && e.stop) throw e;
              it.error = L.errText(e); return put(it);
            });
          });
        }, Promise.resolve());
      });
    };
    // لو الصفحة مفتوحة في كذا تاب، واحدة بس ترفع
    var job = navigator.locks ? navigator.locks.request("lab-offline-sync", { ifAvailable: true }, function (k) { return k ? run() : null; }) : run();
    return Promise.resolve(job).catch(function (e) { if (!e || !e.stop) console.warn(e); }).then(function () {
      syncing = false; render();
      if (n) {
        L.toast(n === 1 ? "اترفعت الزيارة اللي كانت على الجهاز." : "اترفعت " + n + " زيارات كانت على الجهاز.");
        document.dispatchEvent(new CustomEvent("lab:offline-synced"));
      }
      if (again) { again = false; return sync(true); }
    });
  }

  /* ---- الشريط اللي فوق وصفحة «زيارات على الجهاز» ---- */
  function countText(n) { return n === 1 ? "زيارة واحدة" : n === 2 ? "زيارتين" : n + (n <= 10 ? " زيارات" : " زيارة"); }
  function render() {
    if (!L) return;
    var bar = L.$("#netBar"), w = waiting(), bad = w.filter(function (x) { return x.error; }).length;
    var on = !!L.me();
    bar.hidden = !on || (online && !w.length);
    bar.className = "netbar" + (online ? bad ? " netbar--bad" : " netbar--up" : "");
    L.$("#netBarText").textContent = !online
      ? "مفيش نت. كمّل تسجيل الزيارات عادي، وهتترفع لوحدها أول ما النت يرجع."
      : bad ? countText(bad) + " محتاجة مراجعة قبل ما تترفع." : "النت رجع. بنرفع " + countText(w.length) + "…";
    var b = L.$("#netBarBtn"); b.hidden = !items.length; b.textContent = "على الجهاز: " + w.length;
    L.$("#newForm button[type=submit]").classList.toggle("is-offline", !online);
    L.$("#nvOffline").hidden = online;
    if (!L.$("#v-offline").hidden) view();
  }
  function view() {
    var h = L.h, box = L.$("#v-offline"), w = waiting(), done = items.filter(function (x) { return x.done; }).reverse();
    box.innerHTML = "";
    box.appendChild(h("div", { class: "pagehead" },
      h("div", null, h("h1", { class: "view__title" }, "زيارات على الجهاز"),
        h("p", { class: "pagehead__sub" }, "اتسجلت من غير نت. متمسحش بيانات المتصفح ومتبدّلش الجهاز قبل ما تترفع.")),
      h("div", { class: "pagehead__acts" },
        h("button", { type: "button", class: "btn btn--ghost", onclick: function () { L.go("new"); } }, "زيارة جديدة"),
        w.length ? h("button", { type: "button", class: "btn btn--primary", disabled: syncing, onclick: function () {
          probe().then(function (ok) { if (ok) sync(true); else L.toast("لسه مفيش نت.", true); });
        } }, syncing ? "بيرفع…" : "ارفع دلوقتي") : null)));
    if (!items.length) { box.appendChild(h("p", { class: "empty" }, "مفيش زيارات على الجهاز.")); return; }
    function table(heads, rows) {
      return h("div", { class: "table-wrap" }, h("table", { class: "table" }, h("thead", null, h("tr", null, heads.map(function (x) { return h("th", null, x); }))), h("tbody", null, rows)));
    }
    if (w.length) box.appendChild(h("div", { class: "panel" }, h("h2", null, "مستنية النت (" + w.length + ")"),
      table(["رقم مؤقت", "المريض", "التحاليل", "المدفوع", "وقت التسجيل", "الحالة", ""], w.map(function (it) {
        var a = it.args;
        return h("tr", null, h("td", null, h("b", null, it.tmp)),
          h("td", null, a.p_patient.full_name, h("br"), h("small", { dir: "ltr", class: "muted" }, a.p_patient.phone)),
          h("td", null, a.p_tests.map(function (t) { return t.name.split(" – ")[0]; }).join("، ")),
          h("td", null, L.money(a.p_paid)), h("td", null, L.fmtDate(new Date(it.savedAt).toISOString(), true)),
          h("td", null, h("span", { class: "pill pill--" + (it.error ? "bad" : "warn") }, it.error ? "محتاجة مراجعة" : "مستنية"), it.error ? h("small", { class: "netbar__err" }, it.error) : null),
          h("td", { class: "row-acts" }, h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { slip(it); } }, "إيصال مؤقت"),
            h("button", { type: "button", class: "btn btn--sm btn--ghost", disabled: syncing, onclick: function () {
              if (confirm("تمسح زيارة " + a.p_patient.full_name + " (" + it.tmp + ")؟\nلسه ما اترفعتش، ومش هتقدر ترجّعها.")) del(it.id);
            } }, "مسح")));
      }))));
    if (done.length) box.appendChild(h("div", { class: "panel" }, h("h2", null, "اترفعت"),
      table(["رقم مؤقت", "المريض", "كود النتيجة", ""], done.map(function (it) {
        return h("tr", null, h("td", null, h("b", null, it.tmp)), h("td", null, it.name), h("td", { dir: "ltr" }, it.code),
          h("td", { class: "row-acts" }, h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { L.openReceipt(it.orderId); } }, "الإيصال"),
            h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: function () { L.go("visit/" + it.orderId); } }, "افتح الزيارة")));
      }))));
  }
  // إيصال من غير كود نتيجة: الكود بيطلع من السيرفر بعد الرفع
  function slip(it) {
    var h = L.h, a = it.args, b = L.$("#receiptBody"), at = new Date(it.savedAt).toISOString();
    var total = a.p_tests.reduce(function (s, t) { return s + L.num(t.price); }, 0), net = Math.max(total - a.p_discount, 0), rest = net - a.p_paid;
    b.innerHTML = "";
    b.appendChild(h("header", { class: "receipt__head" }, h("img", { src: "../images/brand/emblem.png", alt: "", width: 56, height: 56 }),
      h("div", null, h("strong", null, "معمل الراعي الصالح للتحاليل الطبية"), h("small", null, L.LAB.address.ar), h("small", { dir: "ltr" }, L.LAB.phone))));
    b.appendChild(h("div", { class: "receipt__meta" },
      h("div", null, h("span", null, "المريض"), h("b", null, a.p_patient.full_name)),
      h("div", null, h("span", null, "التاريخ"), h("b", null, L.fmtDate(at, true))),
      h("div", null, h("span", null, "استلام العينة"), h("b", null, L.fmtDate(a.p_sample_at, true))),
      a.p_due_at ? h("div", { class: "receipt__due" }, h("span", null, "استلام النتيجة"), h("b", null, L.fmtDue(a.p_due_at))) : null));
    var t = h("table", { class: "receipt__tests" }), row = function (k, v, c) { t.appendChild(h("tr", { class: c }, h("td", null, k), h("td", null, v))); };
    a.p_tests.forEach(function (x) { row(x.name, L.money(x.price)); });
    row("الإجمالي", L.money(total), "sum"); if (a.p_discount) row("خصم", "− " + L.money(a.p_discount));
    row("الصافي", L.money(net), "sum"); row("المدفوع", L.money(a.p_paid)); if (rest > 0) row("الباقي", L.money(rest), "due");
    b.appendChild(t);
    b.appendChild(h("div", { class: "receipt__code" }, h("span", null, "إيصال مؤقت — اكتب الرقم ده على الأنبوبة"), h("strong", null, it.tmp),
      h("small", null, "كود النتيجة هيتبعت للمريض بعد ما النت يرجع.")));
    L.$("#receipt").classList.add("is-slip"); L.$("#receipt").showModal();
  }

  function init(app, onBack) {
    L = app; refresh = onBack;
    L.VIEWS.offline = view; L.VIEW_TITLES.offline = "زيارات على الجهاز";
    L.$("#netBarBtn").addEventListener("click", function () { L.go("offline"); });
    L.$("#receipt").addEventListener("close", function () { L.$("#receipt").classList.remove("is-slip"); });
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("../sw.js", { scope: "./" }).catch(function (e) { console.warn(e); });
    return reload().then(function () {
      var old = items.filter(function (x) { return x.done && Date.now() - x.done > KEEP_DONE; });
      return Promise.all(old.map(function (x) { return del(x.id); }));
    }).catch(function (e) { console.warn(e); });
  }
  window.addEventListener("beforeunload", function (e) { if (syncing) { e.preventDefault(); e.returnValue = ""; } });

  window.LabOffline = {
    isNetErr: isNetErr, keep: keep, save: save, load: load, storedUser: storedUser, fetch: watchedFetch, probe: probe, sync: sync, send: send,
    enqueue: enqueue, slip: slip, init: init, render: render, online: function () { return online; }, waiting: waiting,
    down: function () { setOnline(false); },
    forget: function () { try { localStorage.removeItem(AUTH); localStorage.removeItem(REF); } catch (e) { /* ignore */ } }
  };
})();
