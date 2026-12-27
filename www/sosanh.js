/* So sánh hai lần đo trên cùng tuyến, trước và sau khi chỉnh. Ghép theo ô 40 m, chỉ xét chỗ có đo ở cả hai lần. */
(function (root) {
'use strict';
var C = root.Core, O = root.Opt, NOISE = { lvl: 5, snr: 3 }, MAT = -125;
function med(a) { a = a.filter(function (x) { return x != null; }).sort(function (x, y) { return x - y; }); return a.length ? a.length % 2 ? a[a.length >> 1] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2 : null; }
function val(b) { return b.lost > b.n / 2 ? MAT : b.lvl; }

/* bu: số dB trừ khỏi lần sau để bù việc đổi máy hoặc đổi chỗ đặt máy. */
function SoSanh(a, b, bu) {
  var A = O.binning(a), B = O.binning(b), m = {}, dung = {}, l = [], self = this; A.forEach(function (x) { m[x.k] = x; }); bu = bu || 0;
  B.forEach(function (y) {
    var best = null, d = 40; for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) { var x = m[(y.y + i) + ',' + (y.x + j)]; if (x) { var q = C.dist(x, y); if (q < d) { d = q; best = x; } } }
    if (!best) return; var va = val(best), vb = val(y); if (va == null || vb == null) return; if (vb > MAT) vb -= bu; dung[best.k] = 1;
    l.push({ k: y.k, y: y.y, x: y.x, lat: y.lat, lon: y.lon, a: best, b: y, va: va, vb: vb, dl: va === MAT && vb === MAT ? 0 : vb - va, ds: best.snr != null && y.snr != null ? y.snr - best.snr : null });
  });
  // Mức thu ở một điểm dao động vài dB giữa hai lần đi qua, nên lấy trung vị của ô đó và các ô sát bên rồi mới xét tốt hay xấu
  var o = {}; l.forEach(function (p) { o[p.k] = p; });
  l.forEach(function (p) { var d = [], s = []; for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) { var q = o[(p.y + i) + ',' + (p.x + j)]; if (q) { d.push(q.dl); if (q.ds != null) s.push(q.ds); } } p.ml = med(d); p.ms = p.ds == null ? null : med(s); });
  this.l = l; this.nA = A.length; this.nB = B.length; this.chung = Object.keys(dung).length; this.bu = bu;
  this.coSnr = l.filter(function (p) { return p.ds != null; }).length >= Math.max(5, l.length * 0.3);
  // Lệch chung: gần như mọi ô lệch cùng một mức thì thường do máy đo, không phải do trạm
  var ok = l.filter(function (p) { return p.va > MAT && p.vb > MAT; }), g = med(ok.map(function (p) { return p.dl; }));
  this.lech = g; var nc = {}; ok.forEach(function (p) { if (p.a.cell) nc[p.a.cell.name] = 1; });      // chỉ kết luận khi nhiều cell cùng lệch như nhau
  this.deu = ok.length >= 20 && Object.keys(nc).length >= 3 && Math.abs(g) >= 3 && ok.filter(function (p) { return Math.abs(p.dl - g) <= 5; }).length >= ok.length * 0.75;
  function tk(s) { var v = l.map(function (p) { return s === 'a' ? p.va : p.vb; }), c = {}; l.forEach(function (p) { if (p[s].cell) c[p[s].cell.name] = 1; }); return { lvl: med(v.filter(function (x) { return x > MAT; })), snr: med(l.filter(function (p) { return p.ds != null; }).map(function (p) { return p[s].snr; })), yeu: share(v, function (x) { return x < O.WEAK; }), mat: share(v, function (x) { return x === MAT; }), cells: Object.keys(c).length }; }
  function share(v, f) { return v.length ? v.filter(f).length / v.length : 0; }
  this.truoc = tk('a'); this.sau = tk('b');
  // Từng cell: số ô phục vụ và mức thu trước, sau
  var by = {}; l.forEach(function (p) { ['a', 'b'].forEach(function (s) { var c = p[s].cell; if (!c) return; var o = by[c.name] = by[c.name] || { c: c, a: [], b: [] }; o[s].push(s === 'a' ? p.va : p.vb); }); });
  this.cells = Object.keys(by).map(function (k) { var o = by[k]; return { c: o.c, na: o.a.length, nb: o.b.length, la: med(o.a), lb: med(o.b) }; }).sort(function (x, y) { return Math.abs(y.nb - y.na) - Math.abs(x.nb - x.na) || y.nb - x.nb; });
  this.doi = l.filter(function (p) { return p.a.cell && p.b.cell && p.a.cell !== p.b.cell; }).length;
}
var P = SoSanh.prototype;
/* 1 là tốt lên, -1 là xấu đi, 0 là trong mức dao động bình thường giữa hai lần đo. */
P.huong = function (p, k) { var d = k === 'snr' ? p.ms : p.ml; return d == null ? null : d >= NOISE[k] ? 1 : d <= -NOISE[k] ? -1 : 0; };
P.dem = function (k) { var o = { tot: 0, xau: 0, nhu: 0, n: 0 }, s = this; this.l.forEach(function (p) { var h = s.huong(p, k); if (h == null) return; o.n++; o[h > 0 ? 'tot' : h < 0 ? 'xau' : 'nhu']++; }); return o; };
/* Các đoạn đổi rõ rệt, từ 3 ô trở lên; đoạn xấu đi và nay đã yếu xếp trước. */
P.doan = function (k) {
  var s = this, out = [];
  [-1, 1].forEach(function (h) {
    O.clusters(s.l.filter(function (p) { return s.huong(p, k) === h; })).forEach(function (g) {
      if (g.length < 3) return; function top(z) { var n = {}, b = null; g.forEach(function (p) { var c = p[z].cell; if (c) { n[c.name] = (n[c.name] || 0) + 1; if (!b || n[c.name] > n[b.name]) b = c; } }); return b; }
      var o = { h: h, l: g, size: g.size, va: med(g.map(function (p) { return k === 'snr' ? p.a.snr : p.va; })), vb: med(g.map(function (p) { return k === 'snr' ? p.b.snr : p.vb; })), lb: med(g.map(function (p) { return p.vb; })), ca: top('a'), cb: top('b') }, c = { lat: 0, lon: 0 };
      g.forEach(function (p) { c.lat += p.lat / g.length; c.lon += p.lon / g.length; }); o.pos = g.slice().sort(function (x, y) { return C.dist(x, c) - C.dist(y, c); })[0]; o.nang = h < 0 && o.lb < O.WEAK; out.push(o);
    });
  });
  return out.sort(function (a, b) { return b.nang - a.nang || a.h - b.h || b.l.length - a.l.length; });
};
SoSanh.MAT = MAT; root.SoSanh = SoSanh; if (typeof module !== 'undefined') module.exports = SoSanh;
})(typeof window !== 'undefined' ? window : globalThis);
