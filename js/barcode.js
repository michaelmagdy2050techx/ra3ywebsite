/*
 * Code 128 barcode as SVG. Any USB/Bluetooth barcode scanner reads it.
 * Digits-only text of even length uses code set C (shortest); anything else set B.
 * Usage: LabBarcode.svg("15110324", { height: 40, module: 2 }) -> SVGElement
 */
(function () {
  "use strict";
  var P = ("212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 " +
    "122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 " +
    "322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 " +
    "132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 " +
    "332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 " +
    "142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 " +
    "212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 " +
    "211214 211232").split(" ");
  var STOP = "2331112", START_B = 104, START_C = 105;

  function codes(text) {
    var s = String(text), out;
    if (/^\d+$/.test(s) && s.length % 2 === 0 && s.length >= 2) {
      out = [START_C];
      for (var i = 0; i < s.length; i += 2) out.push(parseInt(s.substr(i, 2), 10));
    } else {
      out = [START_B];
      for (var j = 0; j < s.length; j++) {
        var c = s.charCodeAt(j);
        if (c < 32 || c > 126) throw new Error("Barcode: unsupported character");
        out.push(c - 32);
      }
    }
    var sum = out[0];
    for (var k = 1; k < out.length; k++) sum += out[k] * k;
    out.push(sum % 103);
    return out;
  }

  // Returns the module widths, starting with a bar: "2122222221..." + stop
  function widths(text) {
    return codes(text).map(function (c) { return P[c]; }).join("") + STOP;
  }

  function svg(text, opt) {
    opt = opt || {};
    var w = widths(text), quiet = 10, total = quiet * 2, x = quiet, i;
    for (i = 0; i < w.length; i++) total += +w[i];
    var NS = "http://www.w3.org/2000/svg";
    var el = document.createElementNS(NS, "svg");
    el.setAttribute("viewBox", "0 0 " + total + " 40");
    el.setAttribute("preserveAspectRatio", "none");
    el.setAttribute("class", "barcode");
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", "باركود " + text);
    if (opt.width) el.setAttribute("width", opt.width);
    if (opt.height) el.setAttribute("height", opt.height);
    var d = "";
    for (i = 0; i < w.length; i++) {
      var n = +w[i];
      if (i % 2 === 0) d += "M" + x + " 0h" + n + "v40h-" + n + "z";
      x += n;
    }
    var path = document.createElementNS(NS, "path");
    path.setAttribute("d", d);
    path.setAttribute("fill", "#000");
    path.setAttribute("shape-rendering", "crispEdges");
    el.appendChild(path);
    return el;
  }

  window.LabBarcode = { svg: svg, widths: widths };
})();
