/* صفحة "نتيجتك" — patient result lookup. Talks only to /api/result. */
(function () {
  "use strict";
  var site = window.LabSite;
  var form = document.getElementById("rxForm");
  var err = document.getElementById("rxError");
  var done = document.getElementById("rxDone");
  var lastData = null;

  var S = {
    ar: {
      bad: "اكتب الكود ٨ أرقام، وآخر ٤ أرقام من موبايلك.",
      not_found: "مش لاقيين نتيجة بالكود والرقم دول. راجعهم وجرّب تاني.",
      locked: "محاولات كتير غلط. استنى ربع ساعة وجرّب تاني، أو كلمنا على واتساب.",
      server: "حصلت مشكلة عندنا. جرّب كمان شوية أو كلمنا على واتساب.",
      offline: "مفيش اتصال بالإنترنت. اتأكد من النت وجرّب تاني.",
      not_configured: "الخدمة دي لسه بتتجهز. كلمنا على واتساب ونبعتلك النتيجة.",
      hello: "أهلاً {name}",
      ok: "نتيجتك جاهزة. الرابط ده شغال ١٠ دقايق، ولو قفل افتح الصفحة تاني.",
      okReport: "نتيجتك جاهزة. اضغط «اعرض التقرير» تشوفها، وتقدر تطبعها أو تحفظها PDF.",
      okUntil: "متاحة أونلاين لحد {date}.",
      not_ready: "نتيجتك لسه بتتجهز. هنبعتلك رسالة على واتساب أول ما تخلص.",
      expired: "مدة النتيجة أونلاين خلصت. كلمنا على واتساب ونبعتهالك تاني.",
      no_file: "نتيجتك اتعتمدت، بس ملفها لسه ما اترفعش على الموقع. كلمنا على واتساب ونبعتهالك على طول.",
      unpaid: "نتيجتك جاهزة، بس فيه مبلغ متبقي {due} جنيه. ادفعه في المعمل، وبعدها تقدر تفتح النتيجة من هنا على طول.",
      ask: "أهلاً، عايز حد يشرحلي نتيجتي. الكود: {code}",
      wait: "لحظة…"
    },
    en: {
      bad: "Enter the 8-digit code and the last 4 digits of your mobile.",
      not_found: "We couldn't find a result with that code and number. Check them and try again.",
      locked: "Too many wrong tries. Wait 15 minutes and try again, or message us on WhatsApp.",
      server: "Something went wrong on our side. Try again shortly or message us on WhatsApp.",
      offline: "No internet connection. Check your connection and try again.",
      not_configured: "This service is being set up. Message us on WhatsApp and we'll send your result.",
      hello: "Hello {name}",
      ok: "Your result is ready. This link works for 10 minutes; if it stops, open this page again.",
      okReport: "Your result is ready. Tap “Show report” to view it, then print it or save it as PDF.",
      okUntil: "Available online until {date}.",
      not_ready: "Your result isn't ready yet. We'll message you on WhatsApp as soon as it is.",
      expired: "Your result is no longer available online. Message us on WhatsApp and we'll resend it.",
      no_file: "Your result is approved, but its file isn't on the site yet. Message us on WhatsApp and we'll send it right away.",
      unpaid: "Your result is ready, but there is a remaining balance of EGP {due}. Pay it at the lab and you can open your result here straight away.",
      ask: "Hi, could someone explain my result? Code: {code}",
      wait: "One moment…"
    }
  };
  function s(key, vars) {
    var str = S[site.lang()][key] || S.ar[key];
    Object.keys(vars || {}).forEach(function (k) { str = str.replace("{" + k + "}", vars[k]); });
    return str;
  }
  function digits(v) { return String(v || "").replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); }).replace(/\D/g, ""); }

  // Pre-fill the code from the WhatsApp link: result.html?code=12345678
  var pre = digits(new URLSearchParams(location.search).get("code"));
  if (pre.length === 8) { form.code.value = pre; form.last4.focus(); }
  form.code.addEventListener("input", function () {
    var d = digits(form.code.value).slice(0, 8);
    form.code.value = d.length > 4 ? d.slice(0, 4) + " " + d.slice(4) : d;
    if (d.length === 8) form.last4.focus();
  });
  form.last4.addEventListener("input", function () { form.last4.value = digits(form.last4.value).slice(0, 4); });

  function fail(key) {
    err.textContent = s(key); err.hidden = false;
    form.querySelector('[name="' + (key === "bad" && digits(form.code.value).length === 8 ? "last4" : "code") + '"]').focus();
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    err.hidden = true;
    var code = digits(form.code.value), last4 = digits(form.last4.value);
    if (code.length !== 8 || last4.length !== 4) { fail("bad"); return; }
    var btn = form.querySelector("button"), label = btn.textContent;
    btn.disabled = true; btn.textContent = s("wait");
    fetch("api/result", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: code, last4: last4 }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); })
      .then(function (j) {
        btn.disabled = false; btn.textContent = label;
        if (j._status === 200 && j.status) { j.code = code; show(j); return; }
        fail({ 404: "not_found", 429: "locked", 400: "bad", 503: "not_configured" }[j._status] || "server");
      }, function () { btn.disabled = false; btn.textContent = label; fail("offline"); });
  });

  function show(j) {
    lastData = j;
    form.hidden = true; done.hidden = false;
    render();
    done.focus();
  }
  function render() {
    var j = lastData; if (!j) return;
    var lang = site.lang();
    document.getElementById("rxHello").textContent = s("hello", { name: j.name || "" }).trim();
    var msg = j.status === "unpaid" ? s("unpaid", { due: site.num(j.due, lang) }) : s(j.status === "ok" ? (j.url ? "ok" : "okReport") : j.status);
    if (j.status === "ok" && j.expiresAt) {
      msg += " " + s("okUntil", { date: new Date(j.expiresAt).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Cairo" }) });
    }
    document.getElementById("rxMsg").textContent = msg;
    done.classList.toggle("is-wait", j.status !== "ok");
    document.getElementById("rxActions").hidden = j.status !== "ok";
    if (j.status === "ok") {
      var open = document.getElementById("rxOpen"), dl = document.getElementById("rxDownload");
      open.hidden = dl.hidden = !j.url;
      if (j.url) { open.href = j.url; dl.href = j.download; }
      open.classList.toggle("btn--solid", !j.report); open.classList.toggle("btn--outline", !!j.report);
      document.getElementById("rxShowReport").hidden = !j.report;
    }
    document.getElementById("rxAsk").href = site.waLink(s("ask", { code: j.code }));
  }
  var rep = document.getElementById("rxReport");
  function showReport() {
    var j = lastData; if (!j || !j.report) return;
    var sheet = document.getElementById("rxSheet");
    sheet.innerHTML = "";
    sheet.appendChild(window.LabReport.render(j.report, { base: "", qrUrl: new URL("result.html?code=" + j.code, location.href).href }));
    rep.hidden = false;
    document.body.classList.add("has-report");
    rep.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function hideReport() {
    rep.hidden = true; document.getElementById("rxSheet").innerHTML = "";
    document.body.classList.remove("has-report");
  }
  document.getElementById("rxShowReport").addEventListener("click", showReport);
  document.getElementById("rxHide").addEventListener("click", function () { hideReport(); done.scrollIntoView({ block: "center" }); });
  document.getElementById("rxPrint").addEventListener("click", function () { window.print(); });
  document.getElementById("rxAgain").addEventListener("click", function () {
    hideReport();
    lastData = null; done.hidden = true; form.hidden = false; form.reset(); form.code.focus();
  });
  document.addEventListener("langchange", function () { render(); if (!err.hidden) err.hidden = true; });
})();
