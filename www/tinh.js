/* Một điểm thuộc tỉnh nào, theo lưới ranh giới 0,01 độ trong tinh.json. Cùng cách tính với máy chủ. */
window.Tinh = (function () {
'use strict';
var g = null, cho = null;
function nap() { return cho = cho || fetch('tinh.json').then(function (r) { return r.json(); }).then(function (o) { var a = new Uint8Array(o.r * o.c); for (var i = 0, k = 0; i < o.rle.length; i += 2) { if (o.rle[i]) a.fill(o.rle[i], k, k + o.rle[i + 1]); k += o.rle[i + 1]; } o.o = a; return g = o; }).catch(function () { cho = null; }); }
function o(p, cua) {
  if (!g || !p || p.lat == null) return ''; var y = Math.floor((g.n - p.lat) / g.s), x = Math.floor((p.lon - g.w) / g.s), gan = '';
  function t(a, b) { return a < 0 || b < 0 || a >= g.r || b >= g.c ? '' : g.ten[g.o[a * g.c + b] - 1] || ''; }
  for (var a = -1; a < 2; a++) for (var b = -1; b < 2; b++) { var v = t(y + a, x + b); if (cua && v === cua) return cua; gan = gan || v; } return t(y, x) || gan;
}
return { nap: nap, cua: o };
})();
