/* Kiểm tra PCI/PSC từ cellfile. Hai cell cùng tần số, cùng PCI là lỗi khi có chỗ thu được cả hai (trùng),
   hoặc khi cùng phủ chồng lên một cell thứ ba (nhầm lẫn). Vùng phủ ước tính theo địa hình và anten, không phụ thuộc giao diện. */
(function (root) {
'use strict';
var C = root.Core, O = root.Opt, HEAR = -112, NB = -110;
var BAND = { U900: 'L900', U2100: 'L2100', NR700: 'L700', NR3700: 'L2600' }, MAX = { '3G': 511, '4G': 503, '5G': 1007 };
function skip(c) { return /iot|(^|-)NB/i.test(c.name); }
function fr(c) { return c.tech === '5G' ? (c.ssb != null ? c.ssb : c.arfcn) : c.arfcn; }
function near(a, b) { return C.dist(a, b) < 60; }
function pause() { return new Promise(function (ok) { setTimeout(ok, 0); }); }

function Pci(T, cells) {
  var self = this; this.T = T; this.all = cells.filter(function (c) { return !skip(c); });
  this.cells = this.all.filter(function (c) { return c.pci != null && fr(c) != null && c.az != null; });
  this.phu = this.all.filter(function (c) { return c.band && c.az != null && (c.pci == null || fr(c) == null); });      // thiếu PCI hoặc tần số: vẫn tính vùng phủ, không soát PCI
  this.G = {}; this.K = {}; this.L = new Map(); this.V = new Map();
  this.cells.forEach(function (c, i) { c.tan = c.tech + '|' + fr(c); var k = Math.floor(c.lat * 10) + ',' + Math.floor(c.lon * 10); (self.G[k] = self.G[k] || []).push(c); (self.K[c.tan + '|' + c.pci] = self.K[c.tan + '|' + c.pci] || []).push(c); });
}
var P = Pci.prototype;
P.around = function (p, m, f) {
  var o = f ? [] : this.phu.map(function (c) { return { c: c, d: C.dist(c, p) }; }).filter(function (x) { return x.d <= m; }), n = Math.ceil(m / 10500), y0 = Math.floor(p.lat * 10), x0 = Math.floor(p.lon * 10);
  for (var y = -n; y <= n; y++) for (var x = -n; x <= n; x++) (this.G[(y0 + y) + ',' + (x0 + x)] || []).forEach(function (c) { if (!f || c.tan === f) { var d = C.dist(c, p); if (d <= m) o.push({ c: c, d: d }); } });
  return o;
};
P.rx = function (c, p) {
  var h = c.h > 3 ? c.h : 30, b = BAND[c.band] || c.band, k = c.lat.toFixed(4) + c.lon.toFixed(4) + b + h + '|' + p.lat.toFixed(5) + p.lon.toFixed(5), l = this.L.get(k);
  if (!l) { if (this.L.size > 150000) this.L.clear(); this.L.set(k, l = O.link(this.T, c, h, b, p)); } return l.rx + O.pattern(l, b, c.az, c.tilt == null ? 4 : c.tilt);
};
/* Chỗ nghe rõ cả hai cell: xét các điểm trên đường nối và lệch hai bên. v là mức của cell yếu hơn tại chỗ tốt nhất. */
P.both = function (a, b) {
  var k = a.name < b.name ? a.name + '|' + b.name + a.tan + b.tan : b.name + '|' + a.name + b.tan + a.tan, o = this.V.get(k); if (o) return o;
  var d = C.dist(a, b), self = this; o = { v: -200, p: a };
  function thu(p) { var v = self.rx(a, p); if (v > o.v) { v = Math.min(v, self.rx(b, p)); if (v > o.v) o = { v: v, p: p }; } }
  if (d < 60) [a.az, b.az].forEach(function (z) { [250, 700].forEach(function (m) { thu(C.dest(a, z, m)); }); });
  else { var br = C.bearing(a, b); [0.15, 0.3, 0.45, 0.6, 0.75, 0.9].forEach(function (t) { var q = C.dest(a, br, d * t); thu(q); [90, -90].forEach(function (s) { thu(C.dest(q, br + s, d * 0.2)); }); }); }
  this.V.set(k, o); return o;
};
/* Các cell phủ chồng lên một cell, xếp theo mức nghe chung. */
P.nbr = function (c, m, any) {
  var self = this; return this.around(c, m || 12000, any ? null : c.tan).filter(function (x) { return x.c !== c && x.c.tech === c.tech; }).map(function (x) { var b = self.both(c, x.c); return { c: x.c, d: x.d, v: near(c, x.c) ? Math.max(b.v, -70) : b.v, p: b.p }; })
    .filter(function (x) { return x.v >= NB; }).sort(function (a, b) { return b.v - a.v; });
};
function same(a, b) { return a.node != null ? a.node === b.node && a.ci === b.ci : a.lac === b.lac && a.ci === b.ci; }

P.run = async function (tick) {
  var self = this, out = [], t = Date.now(); tick = tick || function () { };
  async function nghi(s) { if (Date.now() - t > 40) { tick(s); await pause(); t = Date.now(); } }
  var keys = Object.keys(this.K), i, x, y;
  for (i = 0; i < keys.length; i++) {
    var l = this.K[keys[i]];
    for (x = 0; x < l.length; x++) for (y = x + 1; y < l.length; y++) {
      var a = l[x], b = l[y], d = C.dist(a, b); if (d > 25000) continue;
      if (d < 60) { if (same(a, b)) continue; if (C.angDiff(a.az, b.az) < 15) { out.push({ type: 'dup', a: a, b: b, d: d, v: -80, pos: a }); continue; } out.push({ type: 'site', a: a, b: b, d: d, v: -60, pos: a }); continue; }
      var o = this.both(a, b); if (o.v >= HEAR) { out.push({ type: 'hit', a: a, b: b, d: d, v: o.v, pos: o.p }); continue; }
      if (d > 16000) continue;       // cùng phủ chồng lên cell thứ ba
      var best = null, mid = { lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2 }, cs = this.around(mid, Math.max(3000, d * 0.6), a.tan);
      for (var j = 0; j < cs.length; j++) {
        var c = cs[j].c; if (c === a || c === b || near(c, a) || near(c, b)) continue; if (C.dist(c, a) > 9000 || C.dist(c, b) > 9000) continue;
        var u = this.both(c, a); if (u.v < NB || (best && u.v <= best.v)) continue; var w = this.both(c, b), v = Math.min(u.v, w.v); if (v >= NB && (!best || v > best.v)) best = { v: v, c: c };
      }
      if (best) out.push({ type: 'mix', a: a, b: b, c: best.c, d: d, v: best.v, pos: best.c });
      await nghi('Đang soát PCI ' + Math.round(i / keys.length * 100) + '%');
    }
  }
  // Cùng trạm trùng PCI chia 3 dư (4G, 5G): tín hiệu đồng bộ của hai sector chồng nhau
  var S = {}; this.cells.forEach(function (c) { if (c.tech !== '3G') { var k = c.lat.toFixed(4) + ',' + c.lon.toFixed(4) + '|' + c.tan; (S[k] = S[k] || []).push(c); } });
  Object.keys(S).forEach(function (k) {
    var l = S[k], p = [], r = {}; if (l.length < 2) return; l.forEach(function (c) { r[c.pci % 3] = 1; });
    for (var x = 0; x < l.length; x++) for (var y = x + 1; y < l.length; y++) if (l[x].pci !== l[y].pci && l[x].pci % 3 === l[y].pci % 3 && C.angDiff(l[x].az, l[y].az) <= 150 && !same(l[x], l[y])) p.push([l[x], l[y]]);
    if (p.length && l.length <= 3) out.push({ type: 'mod3', a: p[0][0], b: p[0][1], d: 0, v: -75, pos: p[0][0], sec: l });       // trên 3 sector thì không tránh được
  });
  // Lỗi khai báo trong cellfile
  var id = {}, seen = {}; this.all.forEach(function (c) { if (c.ci == null || (c.tech === '4G' ? c.node == null : c.lac == null) || c.tech === '5G') return; var k = c.tech + '|' + (c.tech === '4G' ? c.node : c.lac) + '-' + c.ci; (id[k] = id[k] || []).push(c); });
  Object.keys(id).forEach(function (k) { var l = id[k]; if (l.length > 1) out.push({ type: 'id', a: l[0], b: l[1], all: l, id: k.split('|')[1], d: C.dist(l[0], l[1]), v: -90, pos: l[0] }); });
  var thieu = this.all.filter(function (c) { return c.pci == null || fr(c) == null || c.az == null; });
  // PCI nên đổi: đổi cell dính nhiều lỗi nhất trước, lần lượt để các đề xuất không đụng nhau
  var n = {}; out.forEach(function (o) { if (/site|hit|mix/.test(o.type)) { n[o.a.name] = (n[o.a.name] || 0) + 1; n[o.b.name] = (n[o.b.name] || 0) + 1; } });
  var W = { site: 5, hit: 4, mod3: 2.5, mix: 2, dup: 1.5, id: 1 }; out.forEach(function (o) { o.score = W[o.type] * 100 + o.v; o.level = o.type === 'site' || (o.type === 'hit' && o.v >= -100) ? 1 : o.type === 'hit' || o.type === 'mod3' || (o.type === 'mix' && o.v >= -98) ? 2 : 3; });
  out.sort(function (a, b) { return a.level - b.level || b.score - a.score; });
  var neo = this.neo = {};
  for (i = 0; i < out.length; i++) {
    var e = out[i]; if (e.type === 'id' || e.type === 'dup') continue; var na = n[e.a.name] || 0, nb = n[e.b.name] || 0, z = neo[e.a.name] ? e.a : neo[e.b.name] ? e.b : na > nb ? e.a : e.b;
    if (/^(MBF|VNP)/i.test(z.name) && !neo[z.name]) { var other = z === e.a ? e.b : e.a; if (!/^(MBF|VNP)/i.test(other.name)) z = other; }        // cell dùng chung khó đổi hơn
    if (!neo[z.name]) neo[z.name] = this.pick(z); e.doi = { c: z, to: neo[z.name] }; await nghi('Đang tìm PCI thay thế ' + (i + 1) + '/' + out.length);
  }
  this.items = out; this.thieu = thieu; return this;
};
/* PCI cách xa cell cùng PCI gần nhất nhiều nhất, tránh trùng chia 3 dư với sector cùng trạm. */
P.pick = function (c) {
  var self = this, m = new Float64Array(MAX[c.tech] + 1).fill(1e9), ban = {}, cnt = {};
  this.around(c, 60000, c.tan).forEach(function (x) { if (x.c === c) return; var p = self.neo[x.c.name] && self.neo[x.c.name] !== x.c ? self.neo[x.c.name].pci : x.c.pci; if (x.d < m[p]) m[p] = x.d; if (x.d < 60) cnt[p % 3] = (cnt[p % 3] || 0) + 1; });
  var best = null, lo = c.tech === '3G' ? 0 : Math.min(cnt[0] || 0, cnt[1] || 0, cnt[2] || 0);
  for (var p = 0; p < m.length; p++) { if (c.tech !== '3G' && (cnt[p % 3] || 0) > lo) continue; if (!best || m[p] > best.d) best = { pci: p, d: m[p] }; }
  // còn nhiều PCI cách xa như nhau thì chọn số gần PCI cũ để dễ quản lý
  var far = Math.min(best.d, 30000); for (p = 0; p < m.length; p++) if (m[p] >= far && (c.tech === '3G' || (cnt[p % 3] || 0) <= lo) && Math.abs(p - c.pci) < Math.abs(best.pci - c.pci)) best = { pci: p, d: m[p] };
  return { pci: best.pci, d: Math.min(best.d, 60000) };
};
Pci.fr = fr; Pci.near = near; root.Pci = Pci; if (typeof module !== 'undefined') module.exports = Pci;
})(typeof window !== 'undefined' ? window : globalThis);
