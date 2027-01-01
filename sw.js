/* لوحة المعمل من غير نت: بيخزّن ملفات الصفحة بس (html/css/js/صور).
   أي طلب لقاعدة البيانات أو /api بيعدّي زي ما هو ومش بيتخزّن.
   شغال على /staff/ بس، وموقع المرضى مالوش علاقة بيه. */
"use strict";
var CACHE = "lab-staff-v2";
var SHELL = ["/staff/", "/css/staff.css", "/js/config.js", "/js/tests-data.js", "/js/vendor/supabase.js", "/js/xlsx-lite.js",
  "/js/barcode.js", "/js/qrcode.js", "/js/offline.js", "/js/staff.js", "/js/written.js", "/js/staff-more.js", "/js/culture.js", "/js/units.js", "/js/comments.js",
  "/images/favicon.png", "/images/brand/emblem.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(SHELL.map(function (u) { return new Request(u, { cache: "reload" }); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf("lab-staff-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function put(key, res) {
  if (!res || !res.ok || res.redirected) return;
  var copy = res.clone();
  return caches.open(CACHE).then(function (c) { return c.put(key, copy); });
}
// النت الأول عشان أي تحديث يوصل، ولو مفيش نت (أو بطيء أوي) النسخة المخزّنة
function netFirst(e, key) {
  return caches.match(key).then(function (hit) {
    var net = fetch(e.request).then(function (r) { e.waitUntil(Promise.resolve(put(key, r))); return r; });
    if (!hit) return net;
    return new Promise(function (done) {
      var t = setTimeout(function () { done(hit); }, 6000);
      net.then(function (r) { clearTimeout(t); done(r.status >= 500 ? hit : r); }, function () { clearTimeout(t); done(hit); });
    });
  });
}

self.addEventListener("fetch", function (e) {
  var r = e.request; if (r.method !== "GET") return;
  var u = new URL(r.url);
  if (u.hostname === "fonts.googleapis.com" || u.hostname === "fonts.gstatic.com") {
    e.respondWith(caches.match(r.url).then(function (hit) {
      return hit || fetch(r.url, { mode: "cors", credentials: "omit" }).then(function (x) { e.waitUntil(Promise.resolve(put(r.url, x))); return x; });
    }));
    return;
  }
  if (u.origin !== self.location.origin) return;
  if (r.mode === "navigate") {
    if (/^\/staff(\/|\/index\.html)?$/.test(u.pathname)) e.respondWith(netFirst(e, "/staff/"));
    return;
  }
  if (/^\/(css|js|images)\//.test(u.pathname)) e.respondWith(netFirst(e, u.pathname));
});
