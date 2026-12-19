(function () {
  "use strict";

  var LAB = window.LAB;
  var EN = window.I18N_EN;
  var root = document.documentElement;
  // Arabic text is read from the page on load; these strings only exist in JS.
  var AR = {
    "packages.book": "احجز الباقة", "packages.save": "توفير", "packages.popular": "الأكثر طلباً",
    "visit.msg.title": "طلب سحب منزلي", "visit.msg.name": "الاسم", "visit.msg.phone": "الموبايل",
    "visit.msg.address": "العنوان", "visit.msg.tests": "التحاليل", "visit.msg.time": "الوقت المناسب",
    "visit.msg.none": "لم تُحدد"
  };

  var arDigits = "٠١٢٣٤٥٦٧٨٩";
  function num(n, lang) {
    var s = Number(n).toLocaleString("en-US");
    return lang === "ar" ? s.replace(/\d/g, function (d) { return arDigits[d]; }).replace(/,/g, "٬") : s;
  }
  function money(n, lang) { return num(n, lang) + " " + LAB.currency[lang]; }
  function waLink(text) { return "https://wa.me/" + LAB.whatsapp + "?text=" + encodeURIComponent(text); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  document.querySelectorAll("[data-i18n]").forEach(function (n) { AR[n.dataset.i18n] = n.textContent; });
  document.querySelectorAll("[data-i18n-aria]").forEach(function (n) { AR[n.dataset.i18nAria] = n.getAttribute("aria-label"); });
  document.querySelectorAll("[data-i18n-ph]").forEach(function (n) { AR[n.dataset.i18nPh] = n.getAttribute("placeholder"); });
  document.querySelectorAll("[data-i18n-alt]").forEach(function (n) { AR[n.dataset.i18nAlt] = n.getAttribute("alt"); });

  function t(key, lang) { return (lang === "en" ? EN[key] : AR[key]) || AR[key] || key; }

  /* ---------- dynamic sections ---------- */
  function renderPackages(lang) {
    var box = document.getElementById("packageList");
    if (!box) return;
    box.textContent = "";
    LAB.packages.forEach(function (p) {
      var card = el("article", "pkg" + (p.featured ? " pkg--featured" : ""));
      if (p.featured) card.appendChild(el("p", "pkg__badge", t("packages.popular", lang)));
      card.appendChild(el("h3", "pkg__name", p.name[lang]));
      card.appendChild(el("p", "pkg__for", p.for[lang]));
      var price = el("p", "pkg__price");
      price.appendChild(el("strong", null, num(p.price, lang)));
      price.appendChild(el("span", null, " " + LAB.currency[lang]));
      card.appendChild(price);
      if (p.oldPrice) {
        var old = el("p", "pkg__old");
        old.appendChild(el("s", null, money(p.oldPrice, lang)));
        old.appendChild(el("span", "pkg__save", t("packages.save", lang) + " " + money(p.oldPrice - p.price, lang)));
        card.appendChild(old);
      }
      var ul = el("ul", "pkg__tests");
      p.tests[lang].forEach(function (x) { ul.appendChild(el("li", null, x)); });
      card.appendChild(ul);
      var a = el("a", "btn " + (p.featured ? "btn--solid" : "btn--outline"), t("packages.book", lang));
      a.href = waLink(LAB.whatsappMessage[lang] + " – " + p.name[lang]);
      a.target = "_blank"; a.rel = "noopener";
      card.appendChild(a);
      box.appendChild(card);
    });
  }

  function renderPrices(lang) {
    var body = document.getElementById("priceList");
    if (!body) return;
    body.textContent = "";
    LAB.prices.forEach(function (p) {
      var tr = el("tr");
      tr.appendChild(el("td", null, p.name[lang]));
      tr.appendChild(el("td", "num", money(p.price, lang)));
      body.appendChild(tr);
    });
  }

  function renderHours(lang) {
    var tbl = document.getElementById("hoursList");
    if (!tbl) return;
    tbl.textContent = "";
    LAB.hours.forEach(function (h) {
      var tr = el("tr");
      tr.appendChild(el("th", null, h.day[lang]));
      tr.appendChild(el("td", null, h.time[lang]));
      tbl.appendChild(tr);
    });
  }

  function renderGallery(lang) {
    var box = document.getElementById("galleryList");
    if (!box) return;
    box.textContent = "";
    LAB.gallery.forEach(function (g, i) {
      var b = el("button", "shot" + (i === 0 ? " shot--wide" : ""));
      b.type = "button";
      var img = el("img");
      img.src = g.src; img.alt = g.caption[lang]; img.loading = "lazy";
      b.appendChild(img);
      b.appendChild(el("span", "shot__cap", g.caption[lang]));
      b.addEventListener("click", function () { openLightbox(g.src, g.caption[lang]); });
      box.appendChild(b);
    });
  }

  /* ---------- language ---------- */
  // Team members marked "show on site" in the staff dashboard (Supabase).
  var team = null;
  function renderTeam(lang) {
    var sec = document.getElementById("team"), list = document.getElementById("teamList");
    if (!sec || !list || !team || !team.length) return;
    list.innerHTML = "";
    var base = LAB.supabase.url.replace(/\/+$/, "") + "/storage/v1/object/public/staff-photos/";
    team.forEach(function (m) {
      var card = el("article", "member");
      if (m.photo_path) {
        var img = el("img"); img.src = base + m.photo_path; img.alt = m.full_name; img.loading = "lazy"; img.width = 240; img.height = 240;
        card.appendChild(img);
      } else {
        card.appendChild(el("span", "member__initial", m.full_name.trim().charAt(0)));
      }
      card.appendChild(el("h3", null, m.full_name));
      var title = lang === "en" ? (m.job_title_en || m.job_title_ar) : m.job_title_ar;
      if (title) card.appendChild(el("p", "member__role", title));
      var bio = lang === "en" ? (m.bio_en || "") : (m.bio_ar || "");
      if (bio) card.appendChild(el("p", "member__bio", bio));
      list.appendChild(card);
    });
    sec.hidden = false;
  }
  function loadTeam() {
    var c = LAB.supabase || {};
    if (!c.url || !c.anonKey || !document.getElementById("team")) return;
    fetch(c.url.replace(/\/+$/, "") + "/rest/v1/rpc/public_team", {
      method: "POST",
      headers: { apikey: c.anonKey, Authorization: "Bearer " + c.anonKey, "Content-Type": "application/json" },
      body: "{}"
    }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
      team = Array.isArray(rows) ? rows : [];
      renderTeam(root.lang);
    }).catch(function () {});
  }

  function setLang(lang) {
    root.lang = lang;
    root.dir = lang === "ar" ? "rtl" : "ltr";
    document.querySelectorAll("[data-i18n]").forEach(function (n) { n.textContent = t(n.dataset.i18n, lang); });
    document.querySelectorAll("[data-i18n-aria]").forEach(function (n) { n.setAttribute("aria-label", t(n.dataset.i18nAria, lang)); });
    document.querySelectorAll("[data-i18n-ph]").forEach(function (n) { n.setAttribute("placeholder", t(n.dataset.i18nPh, lang)); });
    document.querySelectorAll("[data-i18n-alt]").forEach(function (n) { n.setAttribute("alt", t(n.dataset.i18nAlt, lang)); });
    document.querySelectorAll("[data-config-i18n]").forEach(function (n) { n.textContent = LAB[n.dataset.configI18n][lang]; });
    document.querySelectorAll('[data-config-href="whatsapp"]').forEach(function (a) { a.href = waLink(LAB.whatsappMessage[lang]); });
    document.querySelectorAll("[data-wa-msg]").forEach(function (a) { a.href = waLink(LAB[a.dataset.waMsg][lang]); });
    var cls = document.body.classList;
    var titles = cls.contains("page-tests")
      ? { ar: "دليل التحاليل – معمل الراعي الصالح", en: "Test guide – Good Shepherd Medical Lab" }
      : cls.contains("page-result")
      ? { ar: "نتيجتك أونلاين – معمل الراعي الصالح", en: "Your results online – Good Shepherd Medical Lab" }
      : { ar: "معمل الراعي الصالح للتحاليل الطبية – دقة تستحق الثقة", en: "Good Shepherd Medical Lab – Accuracy you can trust" };
    document.title = titles[lang];
    document.getElementById("langToggle").textContent = lang === "ar" ? "English" : "العربية";
    renderPackages(lang); renderPrices(lang); renderHours(lang); renderGallery(lang); renderTeam(lang);
    try { localStorage.setItem("lab-lang", lang); } catch (e) {}
    document.dispatchEvent(new CustomEvent("langchange", { detail: lang }));
  }

  // shared with js/tests.js
  window.LabSite = { t: t, waLink: waLink, num: num, money: money, el: el, lang: function () { return root.lang; } };

  /* ---------- static config ---------- */
  document.querySelectorAll("[data-config]").forEach(function (n) { n.textContent = LAB[n.dataset.config]; });
  document.querySelectorAll('[data-config-href="tel"]').forEach(function (a) { a.href = "tel:" + LAB.phoneIntl; });
  document.querySelectorAll('[data-config-href="maps"]').forEach(function (a) { a.href = LAB.maps; });
  document.querySelectorAll('[data-config-href="facebook"]').forEach(function (a) { a.href = LAB.facebook; });
  document.querySelectorAll("[data-config-show]").forEach(function (n) { if (!LAB[n.dataset.configShow]) n.hidden = true; });
  var mapFrame = document.getElementById("mapFrame");
  if (mapFrame) mapFrame.src = "https://maps.google.com/maps?q=" + encodeURIComponent(LAB.mapEmbedQuery) + "&z=15&output=embed";
  document.getElementById("year").textContent = new Date().getFullYear();

  // Hidden staff entrance: tap the footer copyright line 5 times quickly.
  (function () {
    var y = document.getElementById("year");
    var line = y && y.parentNode;
    if (!line) return;
    var taps = 0, timer = null;
    line.addEventListener("click", function () {
      taps++;
      clearTimeout(timer);
      timer = setTimeout(function () { taps = 0; }, 1500);
      if (taps >= 5) { taps = 0; location.href = "staff/"; }
    });
  })();

  var saved = null;
  try { saved = localStorage.getItem("lab-lang"); } catch (e) {}
  setLang(saved === "en" ? "en" : "ar");
  loadTeam();

  document.getElementById("langToggle").addEventListener("click", function () {
    window.scrollTo(0, 0);
    setLang(root.lang === "ar" ? "en" : "ar");
  });

  /* ---------- mobile menu ---------- */
  var menuBtn = document.getElementById("menuToggle");
  var nav = document.getElementById("nav");
  menuBtn.addEventListener("click", function () {
    var open = nav.classList.toggle("is-open");
    menuBtn.setAttribute("aria-expanded", String(open));
  });
  nav.addEventListener("click", function (e) {
    if (e.target.tagName === "A") { nav.classList.remove("is-open"); menuBtn.setAttribute("aria-expanded", "false"); }
  });

  /* ---------- tubes drop into the rack when it scrolls into view ---------- */
  var rack = document.getElementById("rack");
  if (rack && "IntersectionObserver" in window) {
    root.classList.add("js-reveal");
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { rack.classList.add("is-in"); io.disconnect(); }
      });
    }, { threshold: 0.35 });
    io.observe(rack);
  }

  /* ---------- tube → category highlight ---------- */
  document.querySelectorAll(".tube").forEach(function (tube) {
    tube.addEventListener("click", function () {
      var target = document.querySelector(tube.getAttribute("href"));
      if (!target) return;
      target.classList.remove("is-flash");
      void target.offsetWidth;
      target.classList.add("is-flash");
    });
  });

  /* ---------- home visit request → WhatsApp ---------- */
  var form = document.getElementById("visitForm");
  var formError = document.getElementById("visitError");
  if (form) {
  // tests picked in the test guide arrive here
  try {
    var picked = localStorage.getItem("lab-visit-tests");
    if (picked) { form.elements.tests.value = picked; localStorage.removeItem("lab-visit-tests"); }
  } catch (e) {}
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var lang = root.lang;
    var f = form.elements;
    var missing = ["name", "phone", "address"].filter(function (k) { return !f[k].value.trim(); });
    ["name", "phone", "address"].forEach(function (k) {
      f[k].setAttribute("aria-invalid", missing.indexOf(k) >= 0 ? "true" : "false");
    });
    if (missing.length) {
      formError.hidden = false;
      f[missing[0]].focus();
      return;
    }
    formError.hidden = true;
    var timeText = f.time.options[f.time.selectedIndex].textContent;
    var lines = [
      t("visit.msg.title", lang),
      t("visit.msg.name", lang) + ": " + f.name.value.trim(),
      t("visit.msg.phone", lang) + ": " + f.phone.value.trim(),
      t("visit.msg.address", lang) + ": " + f.address.value.trim(),
      t("visit.msg.tests", lang) + ": " + (f.tests.value.trim() || t("visit.msg.none", lang)),
      t("visit.msg.time", lang) + ": " + timeText
    ];
    window.open(waLink(lines.join("\n")), "_blank", "noopener");
  });
  }

  /* ---------- lightbox ---------- */
  var box = document.getElementById("lightbox");
  function openLightbox(src, cap) {
    if (!box) return;
    document.getElementById("lightboxImg").src = src;
    document.getElementById("lightboxImg").alt = cap;
    document.getElementById("lightboxCap").textContent = cap;
    if (box.showModal) box.showModal();
  }
  if (box) box.addEventListener("click", function (e) { if (e.target === box) box.close(); });
})();
