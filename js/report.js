/* تقرير النتيجة — بيترسم من القيم المتسجلة.
   بيستخدمه staff/report.html (معاينة وطباعة للموظفين) و result.html (المريض).
   LabReport.render(data, { qrUrl }) => عنصر DOM جاهز للطباعة على A4. */
(function () {
  "use strict";
  var LAB = window.LAB || {};

  function h(tag, attrs) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === "class") n.className = v;
      else if (k === "html") n.innerHTML = v;
      else n.setAttribute(k, v);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      (Array.isArray(c) ? c : [c]).forEach(function (x) {
        if (x == null || x === false) return;
        n.appendChild(typeof x === "string" || typeof x === "number" ? document.createTextNode(String(x)) : x);
      });
    }
    return n;
  }
  function num(v) { return v == null || v === "" || isNaN(Number(v)) ? null : Number(v); }
  function fmt(v, d) {
    v = num(v); if (v == null) return "";
    var dec = d == null ? 2 : Math.max(0, Math.min(4, Number(d)));
    var s = v.toFixed(dec);
    if (d == null) s = String(Number(s));
    return s;
  }
  function flag(v, lo, hi) {
    v = num(v); lo = num(lo); hi = num(hi);
    if (v == null || (lo == null && hi == null)) return "";
    if (lo != null && v < lo) return "L";
    if (hi != null && v > hi) return "H";
    return "";
  }
  function range(lo, hi, d) {
    lo = num(lo); hi = num(hi);
    if (lo != null && hi != null) return fmt(lo) + " – " + fmt(hi);
    if (hi != null) return "< " + fmt(hi);
    if (lo != null) return "> " + fmt(lo);
    return "—";
  }
  function date(v, time) {
    if (!v) return "—";
    var o = { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Africa/Cairo" };
    if (time) { o.hour = "2-digit"; o.minute = "2-digit"; o.hour12 = true; }
    return new Date(v).toLocaleString("en-GB", o).replace(",", "");
  }
  var TITLE_RE = /^\s*(أ\.?\s?د\.?|ا\.?\s?د\.?|د\.?|دكتور|دكتوره|دكتورة|Dr\.?|Prof\.?)\s+/i;
  function drName(d) {
    if (!d) return "";
    return (d.title === "prof" ? "أ.د. " : "د. ") + String(d.name || "").replace(TITLE_RE, "").trim();
  }
  function age(p, at) {
    if (!p || !p.birth_year) return "";
    if (p.birth_date) { // baby: age in days or months on the day of the visit
      var c = new Date(at || Date.now()).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" }).split("-").map(Number), b = p.birth_date.split("-").map(Number);
      var m = (c[0] - b[0]) * 12 + c[1] - b[1] - (c[2] < b[2] ? 1 : 0);
      if (m < 1) return Math.round((Date.UTC(c[0], c[1] - 1, c[2]) - Date.UTC(b[0], b[1] - 1, b[2])) / 864e5) + " يوم";
      return m < 24 ? m + " شهر" : Math.floor(m / 12) + " سنة";
    }
    var y = Number(new Date().toLocaleString("en-US", { year: "numeric", timeZone: "Africa/Cairo" })) - p.birth_year;
    return y > 0 ? y + " سنة" : "أقل من سنة";
  }
  function sex(p) { return p && p.sex === "m" ? "ذكر" : p && p.sex === "f" ? "أنثى" : ""; }

  // Group values under the tests of the visit. A value can belong to more
  // than one test (e.g. glucose in a panel): it goes under the first one.
  function groups(data) {
    var used = {}, out = [];
    (data.tests || []).forEach(function (t) {
      var rows = (data.values || []).filter(function (v) {
        return !used[v.id] && (v.test_keys || []).indexOf(t.test_key) >= 0;
      });
      rows.forEach(function (v) { used[v.id] = true; });
      if (rows.length) out.push({ name: t.name, rows: rows });
    });
    var rest = (data.values || []).filter(function (v) { return !used[v.id]; });
    if (rest.length) out.push({ name: "تحاليل أخرى", rows: rest });
    return out;
  }

  function header(data, opts) {
    var addr = LAB.address ? (LAB.address.ar || "") : "";
    var qr = h("div", { class: "rep__qr" });
    if (opts.qrUrl && window.qrcode) {
      var q = window.qrcode(0, "M"); q.addData(opts.qrUrl); q.make();
      qr.innerHTML = q.createSvgTag({ cellSize: 3, margin: 0, scalable: true });
      qr.appendChild(h("small", null, "امسح الكود لنسخة أونلاين"));
    }
    return h("header", { class: "rep__head" },
      h("div", { class: "rep__brand" },
        h("img", { src: opts.base + "images/brand/emblem.png", alt: "", width: 64, height: 64 }),
        h("div", null,
          h("strong", null, "معمل الراعي الصالح للتحاليل الطبية"),
          h("span", { class: "rep__en" }, "Good Shepherd Medical Laboratory"),
          h("small", null, [addr, LAB.phone ? "ت: " + LAB.phone : ""].filter(Boolean).join(" • ")))),
      qr);
  }

  function info(data) {
    var p = data.patient || {};
    var cells = [
      ["اسم المريض", (p.title ? p.title + " / " : "") + (p.name || "—")],
      ["كود المريض", p.patient_no ? String(p.patient_no) : "—"],
      ["السن / النوع", [age(p, data.sample_at || data.created_at), sex(p)].filter(Boolean).join(" • ") || "—"],
      ["الطبيب المحوّل", data.doctor ? drName(data.doctor) : "—"],
      ["كود الزيارة", data.code],
      ["تاريخ السحب", date(data.sample_at || data.created_at, true)],
      ["تاريخ الاعتماد", data.released_at ? date(data.released_at, true) : "لم تُعتمد بعد"]
    ];
    var box = h("div", { class: "rep__info" });
    cells.forEach(function (c) {
      box.appendChild(h("div", null, h("span", null, c[0]), h("b", { dir: c[0].indexOf("كود") === 0 || c[0].indexOf("تاريخ") === 0 ? "ltr" : null }, c[1])));
    });
    return box;
  }

  function table(g) {
    var t = h("table", { class: "rep__table" },
      h("thead", null, h("tr", null,
        h("th", { class: "c-name" }, "Test"),
        h("th", { class: "c-val" }, "Result"),
        h("th", { class: "c-flag" }, ""),
        h("th", { class: "c-unit" }, "Unit"),
        h("th", { class: "c-ref" }, "Reference range"))));
    var b = h("tbody");
    g.rows.forEach(function (v) {
      var f = flag(v.value, v.ref_low, v.ref_high);
      b.appendChild(h("tr", { class: f ? "is-abn" : null },
        h("td", { class: "c-name" }, h("span", null, v.name_en || v.code), v.name_ar ? h("small", null, v.name_ar) : null),
        h("td", { class: "c-val" }, fmt(v.value, v.decimals)),
        h("td", { class: "c-flag" }, f ? h("span", { class: "rep__flag rep__flag--" + f, title: f === "H" ? "أعلى من الطبيعي" : "أقل من الطبيعي" }, f === "H" ? "H ▲" : "L ▼") : ""),
        h("td", { class: "c-unit" }, v.unit || ""),
        h("td", { class: "c-ref" }, range(v.ref_low, v.ref_high, v.decimals))));
    });
    t.appendChild(b);
    return h("section", { class: "rep__group" }, h("h3", null, g.name), t);
  }

  // written (non-numeric) result: rows of {l, v, u, r, a}
  // culture: one sensitivity box per organism, antibiotics split into S / I / R
  function sensBox(rows) {
    var cols = [["Sensitive", "S", "حساس"], ["Intermediate", "I", "متوسط"], ["Resistant", "R", "مقاوم"]].map(function (c) {
      var list = rows.filter(function (r) { return r.v === c[0]; });
      return list.length ? h("div", { class: "rep__sir rep__sir--" + c[1] }, h("h4", null, c[0] + " (" + c[1] + ")", h("span", { dir: "rtl" }, c[2])),
        h("ul", null, list.map(function (r) { return h("li", null, h("b", null, r.l), r.z ? h("i", null, r.z + " mm") : null, r.b ? h("small", null, r.b) : null); }))) : null;
    });
    return h("div", { class: "rep__sens" }, cols);
  }
  function cultureRows(x) {
    var rows = x.rows || [], ab = rows.filter(function (r) { return r.k === "ab"; });
    if (!ab.length) return null;
    var orgs = rows.filter(function (r) { return r.k === "org"; }), box = h("div", null);
    orgs.forEach(function (o) {
      var mine = ab.filter(function (r) { return (r.iso || 0) === (o.iso || 0); });
      if (!mine.length) return;
      box.appendChild(h("div", { class: "rep__iso" }, h("h5", null, "Antibiotic sensitivity: ", h("em", null, o.v)), sensBox(mine)));
    });
    return box;
  }

  function textTable(name, x) {
    var sens = cultureRows(x);
    var t = h("table", { class: "rep__table rep__table--text" },
      h("thead", null, h("tr", null,
        h("th", { class: "c-name" }, "Test"), h("th", { class: "c-val" }, "Result"), h("th", { class: "c-flag" }, ""),
        h("th", { class: "c-unit" }, "Unit"), h("th", { class: "c-ref" }, "Reference"))));
    var b = h("tbody");
    (x.rows || []).forEach(function (r) {
      if (r.k === "ab") return;
      if (r.k) { // culture rows have no unit/reference columns to fill
        b.appendChild(h("tr", { class: r.a ? "is-abn is-abn-text" : null }, h("td", { class: "c-name" }, h("span", null, r.l)),
          h("td", { class: "c-val", colspan: 4 }, r.v, r.u ? h("small", null, " " + r.u) : null)));
        return;
      }
      b.appendChild(h("tr", { class: r.a ? "is-abn is-abn-text" : null },
        h("td", { class: "c-name" }, h("span", null, r.l)),
        h("td", { class: "c-val" }, r.v),
        h("td", { class: "c-flag" }, r.a ? h("span", { class: "rep__flag rep__flag--H", title: "غير طبيعي" }, "!") : ""),
        h("td", { class: "c-unit" }, r.u || ""),
        h("td", { class: "c-ref" }, r.r || "")));
    });
    t.appendChild(b);
    var sec = h("section", { class: "rep__group" }, h("h3", null, name));
    if ((x.rows || []).length) sec.appendChild(t);
    if (sens) sec.appendChild(sens);
    if (x.note) sec.appendChild(h("p", { class: "rep__tnote", dir: "auto" }, x.note));
    return sec;
  }

  function render(data, opts) {
    opts = opts || {};
    if (opts.base == null) opts.base = "";
    var page = h("article", { class: "rep", dir: "rtl", lang: "ar" });
    page.appendChild(header(data, opts));
    page.appendChild(h("h2", { class: "rep__title" }, "تقرير نتيجة التحاليل", h("span", null, "Laboratory Report")));
    page.appendChild(info(data));
    var gs = groups(data), byName = {}, texts = {}, used = {}, blocks = [], anyFlag = false, anyAbn = false;
    gs.forEach(function (g) { byName[g.name] = g; });
    (data.texts || []).forEach(function (x) { texts[x.test_key] = x; });
    (data.tests || []).forEach(function (t) {
      var g = byName[t.name], x = texts[t.test_key], done = false;
      if (g && !used[g.name]) { used[g.name] = true; blocks.push(table(g)); done = true; }
      if (x && !used["t:" + t.test_key] && ((x.rows || []).length || x.note)) { used["t:" + t.test_key] = true; blocks.push(textTable(t.name, x)); done = true; }
      if (!done) t._missing = true;
    });
    gs.forEach(function (g) { if (!used[g.name]) { used[g.name] = true; blocks.push(table(g)); } });
    gs.forEach(function (g) { if (g.rows.some(function (v) { return flag(v.value, v.ref_low, v.ref_high); })) anyFlag = true; });
    (data.texts || []).forEach(function (x) { if ((x.rows || []).some(function (r) { return r.a && !r.k; })) anyAbn = true; });
    if (!blocks.length) page.appendChild(h("p", { class: "rep__empty" }, "مفيش نتايج متسجلة للزيارة دي لسه."));
    blocks.forEach(function (b) { page.appendChild(b); });
    var other = (data.tests || []).filter(function (t) { return t._missing; });
    if (blocks.length && other.length) {
      page.appendChild(h("p", { class: "rep__other" }, h("b", null, data.has_file ? "نتيجتها في الملف المرفق: " : "لسه ما اتسجلتش: "),
        other.map(function (t) { return t.name; }).join("، ")));
    }
    if (anyFlag || anyAbn) {
      page.appendChild(h("p", { class: "rep__legend" }, [anyFlag ? "H ▲ أعلى من المعدل الطبيعي  •  L ▼ أقل من المعدل الطبيعي" : "", anyAbn ? "! نتيجة غير طبيعية" : ""].filter(Boolean).join("  •  ")));
    }
    if (data.comment) page.appendChild(h("div", { class: "rep__comment" }, h("b", null, "ملاحظات: "), data.comment));
    var signer = data.signer;
    page.appendChild(h("footer", { class: "rep__foot" },
      h("div", { class: "rep__sign" },
        h("span", null, "اعتمدها"),
        h("b", null, signer ? signer.name : (data.released_at ? "—" : "مسودة — لم تُعتمد")),
        signer && signer.title ? h("small", null, signer.title) : null),
      h("p", null, "النتيجة دي لازم تتقري مع الطبيب المعالج. القيم المرجعية بتختلف حسب السن والنوع والجهاز.")));
    if (!data.released_at) page.classList.add("rep--draft");
    return page;
  }

  window.LabReport = { render: render, groups: groups, flag: flag };
})();
