/* Test guide: search, category filter, details sheet and "my tests" list. */
(function () {
  "use strict";

  var site = window.LabSite;
  var LAB = window.LAB;
  var CATS = window.TEST_CATS;
  var TESTS = window.TESTS;
  var FAST = window.TEST_FASTING;
  var SAMPLES = window.TEST_SAMPLES;
  var el = site.el;

  /* strings that only exist in JS */
  var S = {
    ar: {
      all: "الكل", count: "{n} تحليل", countOf: "{n} من {total} تحليل",
      details: "التفاصيل", add: "أضف", added: "في تحاليلي",
      addLong: "أضف لتحاليلي", addedLong: "في تحاليلي – شيله",
      ask: "اسأل عنه على واتساب", askMsg: "مرحباً، عايز أسأل عن تحليل: ",
      sample: "نوع العينة", fasting: "الصيام", prep: "قبل التحليل", meds: "تنبيه",
      about: "بيقيس إيه", why: "الدكتور بيطلبه ليه", aka: "أسماء تانية",
      close: "إغلاق", remove: "شيل",
      trayNoFast: "من غير صيام", trayFast: "أطول صيام: {f}",
      prepTitle: "قبل ما تيجي", samplesTitle: "العينات المطلوبة",
      longest: "أطول صيام مطلوب: {f}. المية مسموحة.",
      noFastAll: "مفيش تحليل في القائمة محتاج صيام.",
      doctorFast: "الصيام حسب الدكتور: {list}",
      special: "تعليمات خاصة:",
      send: "ابعت القائمة على واتساب", visit: "اطلبها سحب منزلي", clear: "امسح القائمة",
      sendHint: "هنرد عليك بالسعر الإجمالي والتعليمات.",
      msgTitle: "عايز أعمل التحاليل دي في معمل الراعي الصالح:",
      msgFast: "الصيام: ", msgPrice: "ممكن تقولولي السعر الإجمالي؟",
      price: "السعر", currency: "ج.م", empty: "لسه مااخترتش أي تحليل. دوس \"أضف\" جنب أي تحليل."
    },
    en: {
      all: "All", count: "{n} tests", countOf: "{n} of {total} tests",
      details: "Details", add: "Add", added: "Added",
      addLong: "Add to my tests", addedLong: "In my tests – remove",
      ask: "Ask on WhatsApp", askMsg: "Hello, I'd like to ask about a test: ",
      sample: "Sample", fasting: "Fasting", prep: "Before the test", meds: "Note",
      about: "What it measures", why: "Why doctors order it", aka: "Also known as",
      close: "Close", remove: "Remove",
      trayNoFast: "No fasting", trayFast: "Longest fast: {f}",
      prepTitle: "Before you come", samplesTitle: "Samples needed",
      longest: "Longest fasting needed: {f}. Water is fine.",
      noFastAll: "None of these tests need fasting.",
      doctorFast: "Fasting depends on your doctor: {list}",
      special: "Special instructions:",
      send: "Send list on WhatsApp", visit: "Book as home collection", clear: "Clear list",
      sendHint: "We'll reply with the total price and instructions.",
      msgTitle: "I'd like to do these tests at Good Shepherd Lab:",
      msgFast: "Fasting: ", msgPrice: "Could you tell me the total price?",
      price: "Price", currency: "EGP", empty: "You haven't picked any tests yet. Tap \"Add\" next to a test."
    }
  };
  function s(key, lang, vars) {
    var out = S[lang][key];
    if (vars) Object.keys(vars).forEach(function (k) { out = out.replace("{" + k + "}", vars[k]); });
    return out;
  }
  function L() { return site.lang(); }
  function other(lang) { return lang === "ar" ? "en" : "ar"; }

  var catById = {};
  CATS.forEach(function (c) { catById[c.id] = c; });
  var testById = {};
  TESTS.forEach(function (x) { testById[x.id] = x; });

  /* ---------- search ---------- */
  function norm(str) {
    return String(str).toLowerCase()
      .replace(/[\u064B-\u0652\u0640]/g, "")     // diacritics, tatweel
      .replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
      .replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); })
      .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  }
  TESTS.forEach(function (x) {
    x._hay = norm([x.code, x.ar, x.en, (x.aka || []).join(" ")].join(" "));
  });

  var state = { q: "", cat: "all", noFast: false };
  var picked = [];
  try { picked = JSON.parse(localStorage.getItem("lab-picked-tests") || "[]").filter(function (id) { return testById[id]; }); } catch (e) {}
  function savePicked() { try { localStorage.setItem("lab-picked-tests", JSON.stringify(picked)); } catch (e) {} }
  function isPicked(id) { return picked.indexOf(id) >= 0; }

  function matches(x, ignoreCat) {
    if (state.noFast && x.fast !== "none") return false;
    if (!ignoreCat && state.cat !== "all" && x.cat !== state.cat) return false;
    if (!state.q) return true;
    var words = norm(state.q).split(" ");
    return words.every(function (w) {
      if (x._hay.indexOf(w) >= 0) return true;
      // "الغده" should also find "غده"
      return w.length > 3 && w.indexOf("ال") === 0 && x._hay.indexOf(w.slice(2)) >= 0;
    });
  }

  /* ---------- small builders ---------- */
  function fastBadge(x, lang) {
    var b = el("span", "fast fast--" + x.fast, FAST[x.fast][lang]);
    return b;
  }
  function sampleLine(x, lang) {
    var sm = SAMPLES[x.sample];
    var span = el("span", "sample");
    var dot = el("i", "sample__tube"); dot.style.setProperty("--cap", sm.cap); dot.setAttribute("aria-hidden", "true");
    span.appendChild(dot);
    span.appendChild(document.createTextNode(sm[lang]));
    return span;
  }
  function addButton(x, lang, long) {
    var on = isPicked(x.id);
    var b = el("button", "addbtn" + (on ? " is-on" : ""), on ? s(long ? "addedLong" : "added", lang) : s(long ? "addLong" : "add", lang));
    b.type = "button";
    b.setAttribute("aria-pressed", String(on));
    b.setAttribute("aria-label", (on ? s("added", lang) : s("add", lang)) + ": " + x[lang]);
    b.dataset.toggle = x.id;
    return b;
  }

  /* ---------- chips ---------- */
  var chipsBox = document.getElementById("chips");
  function renderChips(lang) {
    chipsBox.textContent = "";
    var total = TESTS.filter(function (x) { return matches(x, true); }).length;
    var list = [{ id: "all", ar: S.ar.all, en: S.en.all, n: total }].concat(CATS.map(function (c) {
      return { id: c.id, ar: c.ar, en: c.en, cap: c.cap, n: TESTS.filter(function (x) { return x.cat === c.id && matches(x, true); }).length };
    }));
    list.forEach(function (c) {
      var b = el("button", "chip");
      b.type = "button";
      b.dataset.cat = c.id;
      b.setAttribute("aria-pressed", String(state.cat === c.id));
      if (c.cap) { var d = el("i", "chip__cap"); d.style.setProperty("--cap", c.cap); d.setAttribute("aria-hidden", "true"); b.appendChild(d); }
      b.appendChild(el("span", null, c[lang]));
      b.appendChild(el("span", "chip__n", site.num(c.n, lang)));
      if (!c.n && c.id !== state.cat) b.disabled = true;
      chipsBox.appendChild(b);
    });
  }
  chipsBox.addEventListener("click", function (e) {
    var b = e.target.closest(".chip");
    if (!b) return;
    state.cat = b.dataset.cat;
    update();
  });

  /* ---------- results ---------- */
  var results = document.getElementById("results");
  var empty = document.getElementById("empty");
  var count = document.getElementById("count");
  var clearBtn = document.getElementById("clearFilters");

  function renderResults(lang) {
    results.textContent = "";
    var shown = TESTS.filter(function (x) { return matches(x); });
    CATS.forEach(function (c) {
      var rows = shown.filter(function (x) { return x.cat === c.id; });
      if (!rows.length) return;
      var group = el("section", "group");
      group.style.setProperty("--cap", c.cap);
      var h = el("h2", "group__title");
      h.appendChild(el("span", null, c[lang]));
      h.appendChild(el("span", "group__n", site.num(rows.length, lang)));
      group.appendChild(h);
      var ul = el("ul", "rows");
      rows.forEach(function (x) {
        var li = el("li", "row");
        li.appendChild(el("span", "row__code", x.code));
        var name = el("div", "row__name");
        var open = el("button", "row__open", x[lang]);
        open.type = "button"; open.dataset.open = x.id;
        var h3 = el("h3"); h3.appendChild(open);
        name.appendChild(h3);
        name.appendChild(el("p", null, x[other(lang)]));
        li.appendChild(name);
        var meta = el("div", "row__meta");
        meta.appendChild(fastBadge(x, lang));
        meta.appendChild(sampleLine(x, lang));
        if (x.price) meta.appendChild(el("span", "row__price", site.num(x.price, lang) + " " + s("currency", lang)));
        li.appendChild(meta);
        li.appendChild(addButton(x, lang));
        ul.appendChild(li);
      });
      group.appendChild(ul);
      results.appendChild(group);
    });

    var filtered = state.q || state.cat !== "all" || state.noFast;
    count.textContent = filtered
      ? s("countOf", lang, { n: site.num(shown.length, lang), total: site.num(TESTS.length, lang) })
      : s("count", lang, { n: site.num(TESTS.length, lang) });
    clearBtn.hidden = !filtered;
    empty.hidden = shown.length > 0;
    document.getElementById("emptyAsk").href = site.waLink(s("askMsg", lang) + state.q);
  }

  results.addEventListener("click", function (e) {
    var o = e.target.closest("[data-open]");
    if (o) { openDetail(o.dataset.open); return; }
    var t = e.target.closest("[data-toggle]");
    if (t) toggle(t.dataset.toggle, t);
  });

  /* ---------- filters & url ---------- */
  var qInput = document.getElementById("q");
  var noFastInput = document.getElementById("noFast");

  function syncUrl() {
    var p = new URLSearchParams();
    if (state.q) p.set("q", state.q);
    if (state.cat !== "all") p.set("cat", state.cat);
    if (state.noFast) p.set("nofast", "1");
    var qs = p.toString();
    history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
  }
  function update() {
    var lang = L();
    renderChips(lang);
    renderResults(lang);
    syncUrl();
  }

  var debounce;
  qInput.addEventListener("input", function () {
    clearTimeout(debounce);
    debounce = setTimeout(function () { state.q = qInput.value.trim(); update(); }, 120);
  });
  noFastInput.addEventListener("change", function () { state.noFast = noFastInput.checked; update(); });
  clearBtn.addEventListener("click", function () {
    state = { q: "", cat: "all", noFast: false };
    qInput.value = ""; noFastInput.checked = false;
    update(); qInput.focus();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && !document.querySelector("dialog[open]")) {
      e.preventDefault(); qInput.focus();
    }
  });

  /* ---------- details sheet ---------- */
  var detail = document.getElementById("detail");
  var detailBody = document.getElementById("detailBody");
  var current = null;

  function factRow(dl, label, content) {
    var d = el("div");
    d.appendChild(el("dt", null, label));
    var dd = el("dd");
    if (typeof content === "string") dd.textContent = content; else dd.appendChild(content);
    d.appendChild(dd);
    dl.appendChild(d);
  }
  function renderDetail(lang) {
    var x = testById[current];
    if (!x) return;
    var c = catById[x.cat];
    detailBody.textContent = "";
    detail.style.setProperty("--cap", c.cap);

    var head = el("header", "sheet__head");
    var tags = el("p", "sheet__tags");
    tags.appendChild(el("span", "row__code", x.code));
    tags.appendChild(el("span", "sheet__cat", c[lang]));
    head.appendChild(tags);
    var close = el("button", "sheet__close", "×"); close.type = "button"; close.dataset.close = "";
    close.setAttribute("aria-label", s("close", lang));
    head.appendChild(close);
    detailBody.appendChild(head);

    var h = el("h2", "sheet__title", x[lang]); h.id = "dTitle";
    detailBody.appendChild(h);
    detailBody.appendChild(el("p", "sheet__alt", x[other(lang)]));
    if (x.aka && x.aka.length) detailBody.appendChild(el("p", "sheet__aka", s("aka", lang) + ": " + x.aka.join("، ")));

    var dl = el("dl", "facts");
    factRow(dl, s("fasting", lang), fastBadge(x, lang));
    factRow(dl, s("sample", lang), sampleLine(x, lang));
    if (x.price) factRow(dl, s("price", lang), site.num(x.price, lang) + " " + s("currency", lang));
    detailBody.appendChild(dl);

    if (x.prep) {
      var pr = el("div", "callout");
      pr.appendChild(el("h3", null, s("prep", lang)));
      pr.appendChild(el("p", null, x.prep[lang]));
      detailBody.appendChild(pr);
    }
    [["about", x.about], ["why", x.why]].forEach(function (pair) {
      if (!pair[1]) return;
      var sec = el("div", "sheet__sec");
      sec.appendChild(el("h3", null, s(pair[0], lang)));
      sec.appendChild(el("p", null, pair[1][lang]));
      detailBody.appendChild(sec);
    });
    if (x.meds) {
      var m = el("div", "callout callout--note");
      m.appendChild(el("h3", null, s("meds", lang)));
      m.appendChild(el("p", null, x.meds[lang]));
      detailBody.appendChild(m);
    }

    var actions = el("div", "sheet__actions");
    actions.appendChild(addButton(x, lang, true));
    var ask = el("a", "btn btn--wa", s("ask", lang));
    ask.href = site.waLink(s("askMsg", lang) + x[lang] + " (" + x.code + ")");
    ask.target = "_blank"; ask.rel = "noopener";
    actions.appendChild(ask);
    detailBody.appendChild(actions);
  }
  function openDetail(id, fromHash) {
    if (!testById[id]) return;
    current = id;
    renderDetail(L());
    if (!detail.open) detail.showModal();
    if (!fromHash) history.replaceState(null, "", location.pathname + location.search + "#" + id);
  }
  detail.addEventListener("close", function () {
    current = null;
    history.replaceState(null, "", location.pathname + location.search);
  });
  detailBody.addEventListener("click", function (e) {
    var t = e.target.closest("[data-toggle]");
    if (t) toggle(t.dataset.toggle, t);
  });
  window.addEventListener("hashchange", function () {
    var id = location.hash.slice(1);
    if (testById[id]) openDetail(id, true); else if (detail.open) detail.close();
  });

  /* close sheets on backdrop click or a close button */
  [detail, document.getElementById("basket")].forEach(function (d) {
    d.addEventListener("click", function (e) {
      if (e.target === d || e.target.closest("[data-close]")) d.close();
    });
  });

  /* ---------- my tests ---------- */
  var tray = document.getElementById("tray");
  var basket = document.getElementById("basket");
  var basketBody = document.getElementById("basketBody");

  function toggle(id, src) {
    var i = picked.indexOf(id);
    if (i >= 0) picked.splice(i, 1); else picked.push(id);
    savePicked();
    var lang = L();
    // swap every button for this test in place, and keep focus on the one that was pressed
    document.querySelectorAll('[data-toggle="' + id + '"]').forEach(function (b) {
      var fresh = addButton(testById[id], lang, b.closest(".sheet__actions") !== null);
      b.replaceWith(fresh);
      if (b === src) fresh.focus();
    });
    renderTray(lang);
    if (basket.open) renderBasket(lang);
  }

  function fastingSummary(list, lang) {
    var max = null;
    list.forEach(function (x) { var f = FAST[x.fast]; if (f.rank > 0 && (!max || f.rank > FAST[max].rank)) max = x.fast; });
    return max;
  }
  function renderTray(lang) {
    tray.hidden = picked.length === 0;
    document.body.classList.toggle("has-tray", picked.length > 0);
    document.getElementById("trayCount").textContent = site.num(picked.length, lang);
    var list = picked.map(function (id) { return testById[id]; });
    var max = fastingSummary(list, lang);
    document.getElementById("trayFast").textContent = max ? s("trayFast", lang, { f: FAST[max].short[lang] }) : s("trayNoFast", lang);
  }

  function renderBasket(lang) {
    basketBody.textContent = "";
    var list = picked.map(function (id) { return testById[id]; });
    if (!list.length) { basketBody.appendChild(el("p", "basket__empty", s("empty", lang))); return; }

    var ul = el("ul", "basket__list");
    list.forEach(function (x) {
      var li = el("li");
      li.style.setProperty("--cap", catById[x.cat].cap);
      var name = el("div");
      var open = el("button", "row__open", x[lang]); open.type = "button"; open.dataset.open = x.id;
      name.appendChild(open);
      name.appendChild(el("span", "row__code", x.code));
      li.appendChild(name);
      li.appendChild(fastBadge(x, lang));
      var rm = el("button", "basket__rm", "×"); rm.type = "button"; rm.dataset.remove = x.id;
      rm.setAttribute("aria-label", s("remove", lang) + ": " + x[lang]);
      li.appendChild(rm);
      ul.appendChild(li);
    });
    basketBody.appendChild(ul);

    // what to do before coming
    var prep = el("div", "callout");
    prep.appendChild(el("h3", null, s("prepTitle", lang)));
    var max = fastingSummary(list, lang);
    prep.appendChild(el("p", null, max ? s("longest", lang, { f: FAST[max].short[lang] }) : s("noFastAll", lang)));
    var doc = list.filter(function (x) { return x.fast === "doctor"; });
    if (doc.length) prep.appendChild(el("p", null, s("doctorFast", lang, { list: doc.map(function (x) { return x[lang]; }).join("، ") })));
    var special = list.filter(function (x) { return x.fast === "special" && x.prep; });
    if (special.length) {
      prep.appendChild(el("p", "callout__sub", s("special", lang)));
      var sp = el("ul");
      special.forEach(function (x) {
        var li = el("li");
        li.appendChild(el("strong", null, x[lang] + ": "));
        li.appendChild(document.createTextNode(x.prep[lang]));
        sp.appendChild(li);
      });
      prep.appendChild(sp);
    }
    basketBody.appendChild(prep);

    // samples
    var seen = {};
    var samples = el("div", "basket__samples");
    samples.appendChild(el("h3", null, s("samplesTitle", lang)));
    list.forEach(function (x) {
      if (seen[x.sample]) return; seen[x.sample] = 1;
      samples.appendChild(sampleLine(x, lang));
    });
    basketBody.appendChild(samples);

    // actions
    var actions = el("div", "sheet__actions sheet__actions--stack");
    var send = el("a", "btn btn--wa", s("send", lang));
    var lines = [s("msgTitle", lang)].concat(list.map(function (x, i) { return site.num(i + 1, lang) + ". " + x[lang] + " (" + x.code + ")"; }));
    lines.push("", s("msgFast", lang) + (max ? FAST[max].short[lang] : s("trayNoFast", lang)), s("msgPrice", lang));
    send.href = site.waLink(lines.join("\n"));
    send.target = "_blank"; send.rel = "noopener";
    actions.appendChild(send);
    var visit = el("button", "btn btn--solid", s("visit", lang)); visit.type = "button"; visit.dataset.visit = "";
    actions.appendChild(visit);
    actions.appendChild(el("p", "basket__hint", s("sendHint", lang)));
    var clear = el("button", "linkbtn linkbtn--dark", s("clear", lang)); clear.type = "button"; clear.dataset.clear = "";
    actions.appendChild(clear);
    basketBody.appendChild(actions);
  }

  document.getElementById("trayOpen").addEventListener("click", function () {
    renderBasket(L());
    basket.showModal();
  });
  basketBody.addEventListener("click", function (e) {
    var lang = L();
    var rm = e.target.closest("[data-remove]");
    if (rm) { toggle(rm.dataset.remove); if (!picked.length) basket.close(); return; }
    var o = e.target.closest("[data-open]");
    if (o) { basket.close(); openDetail(o.dataset.open); return; }
    if (e.target.closest("[data-clear]")) {
      var ids = picked.slice(); picked = []; savePicked();
      ids.forEach(function (id) {
        document.querySelectorAll('[data-toggle="' + id + '"]').forEach(function (b) { b.replaceWith(addButton(testById[id], lang)); });
      });
      renderTray(lang); basket.close(); return;
    }
    if (e.target.closest("[data-visit]")) {
      var names = picked.map(function (id) { return testById[id][lang]; }).join("، ");
      try { localStorage.setItem("lab-visit-tests", names); } catch (err) {}
      location.href = "index.html#home-visit";
    }
  });

  /* ---------- start ---------- */
  var params = new URLSearchParams(location.search);
  state.q = params.get("q") || "";
  state.cat = catById[params.get("cat")] ? params.get("cat") : "all";
  state.noFast = params.get("nofast") === "1";
  qInput.value = state.q;
  noFastInput.checked = state.noFast;
  update();
  renderTray(L());
  if (testById[location.hash.slice(1)]) openDetail(location.hash.slice(1), true);

  document.addEventListener("langchange", function (e) {
    var lang = e.detail;
    update();
    renderTray(lang);
    if (current) renderDetail(lang);
    if (basket.open) renderBasket(lang);
  });
})();
