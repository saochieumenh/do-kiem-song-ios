/* Điểm đen: khu đông dân mà theo cellfile và địa hình không có sóng 4G hoặc sóng rất yếu, xếp theo số dân, kèm chỗ nên dựng trạm.
   Không phụ thuộc giao diện. Dân cư: Meta HRSL, ô 185 m. Mức thu là ước tính ngoài trời; chỗ đã có log thì dùng số đo thật. */
(function (root) {
'use strict';
var C = root.Core, O = root.Opt, WEAK = O.WEAK, HOLE = O.HOLE, GOAL = O.GOAL, LOW = { L700: 1, L900: 1 };
function med(a) { a = a.slice().sort(function (x, y) { return x - y; }); return a.length ? a[a.length >> 1] : null; }

/* xa: nội dung xa.json, ô nào thuộc xã nào của tỉnh. opt: planned (vị trí đã đề xuất), log (các điểm đo đã phân tích), road(p, m) trả về đường công cộng gần nhất, prep(p) nạp đường quanh p. */
function Den(T, xa, cells, opt) {
  var self = this, h = T.h; this.T = T; this.xa = xa; this.o = opt || {}; this.s = h.step * h.r / h.pr; this.nc = h.pc; this.nr = h.pr;
  this.cells = cells.filter(function (c) { return c.tech === '4G' && /^L\d/.test(c.band || '') && !/iot|(^|-)NB/i.test(c.name); });
  var S = {}; this.cells.forEach(function (c) { var k = c.lat.toFixed(4) + ',' + c.lon.toFixed(4); (S[k] = S[k] || { lat: c.lat, lon: c.lon, cells: [] }).cells.push(c); });
  this.sites = Object.keys(S).map(function (k) { return S[k]; }); this.G = {};
  this.sites.forEach(function (x) { var k = Math.floor(x.lat * 10) + ',' + Math.floor(x.lon * 10); (self.G[k] = self.G[k] || []).push(x); });
  // Mọi cột đang có, kể cả cột chỉ có 3G hoặc 5G: không đề xuất dựng cột mới sát bên, mà lắp 4G lên cột đó
  this.cot = {}; cells.forEach(function (c) { if (/iot|(^|-)NB/i.test(c.name)) return; var k = c.lat.toFixed(4) + ',' + c.lon.toFixed(4); self.cot[k] = self.cot[k] || c; }); this.cot = Object.keys(this.cot).map(function (k) { return self.cot[k]; });
  this.trong = this.cot.filter(function (c) { return !self.near(c, 150).length; });
  this.g = 0; this.nCal = 0; this.meas = {};
  if (this.o.log && this.o.log.length) {
    var q = new O.Optimizer(this.o.log, cells, T); this.nCal = q.nCal; this.g = q.nCal >= 30 ? Math.max(-10, Math.min(10, q.g * q.nCal / (q.nCal + 100))) : 0;
    q.bins.forEach(function (b) { var i = self.idx(b); if (i >= 0) (self.meas[i] = self.meas[i] || []).push(b.lvl == null ? -130 : b.lvl); });
  }
  this.own = new Uint8Array(this.nr * this.nc); for (var i = 0, k = 0; i < xa.rle.length; i += 2) { if (xa.rle[i]) this.own.fill(xa.rle[i], k, k + xa.rle[i + 1]); k += xa.rle[i + 1]; }
}
var P = Den.prototype;
P.idx = function (p) { var r = Math.floor((this.T.h.n - p.lat) / this.s), c = Math.floor((p.lon - this.T.h.w) / this.s); return r < 0 || c < 0 || r >= this.nr || c >= this.nc ? -1 : r * this.nc + c; };
P.pos = function (i) { return { lat: this.T.h.n - (Math.floor(i / this.nc) + 0.5) * this.s, lon: this.T.h.w + (i % this.nc + 0.5) * this.s }; };
P.near = function (p, m) {
  var o = [], y0 = Math.floor(p.lat * 10), x0 = Math.floor(p.lon * 10), n = Math.max(1, Math.ceil(m / 10500));
  for (var y = -n; y <= n; y++) for (var x = -n; x <= n; x++) (this.G[(y0 + y) + ',' + (x0 + x)] || []).forEach(function (s) { var d = C.dist(s, p); if (d <= m) o.push({ s: s, d: d }); });
  return o.sort(function (a, b) { return a.d - b.d; });
};
/* Mức thu tốt nhất từ các trạm hiện có. */
P.best = function (p) {
  var l = this.near(p, 14000), v = -140, T = this.T;
  for (var i = 0; i < l.length && i < 10; i++) {
    var by = {}; l[i].s.cells.forEach(function (c) { var h = c.h > 3 ? c.h : 30, k = c.band + h, q = by[k] = by[k] || O.link(T, c, h, c.band, p); v = Math.max(v, q.rx + O.pattern(q, c.band, c.az, c.tilt == null ? 4 : c.tilt)); });
    if (v + this.g > -88) break;
  }
  return v + this.g;
};
function pause() { return new Promise(function (ok) { setTimeout(ok, 0); }); }

P.run = async function (tick) {
  var self = this, T = this.T, pop = T.pop, n = pop.length, ids = [], i, k, t = Date.now(); tick = tick || function () { };
  for (i = 0; i < n; i++) if (this.own[i] && pop[i]) ids.push(i);
  var W = this.W = new Float32Array(n), lv = this.lv = new Int16Array(n), tot = 0, hole = 0, weak = 0, meas = 0, bad = []; this.bad = bad;
  for (k = 0; k < ids.length; k++) {
    i = ids[k]; var p = this.pos(i), v = pop[i] * pop[i] / 16; tot += v;
    if (this.meas[i]) { lv[i] = Math.round(med(this.meas[i])); meas += v; } else lv[i] = Math.round(this.best(p));
    if (lv[i] < WEAK) { bad.push(i); if (lv[i] < HOLE) { hole += v; W[i] = v; } else { weak += v; W[i] = v / 2; } }
    if (Date.now() - t > 40) { tick('Đang tính sóng ở khu dân cư ' + Math.round(k / ids.length * 100) + '%'); await pause(); t = Date.now(); }
  }
  this.items = []; this.sum = { tot: Math.round(tot), hole: Math.round(hole), weak: Math.round(weak), meas: Math.round(meas), g: this.g, nCal: this.nCal, le: 0 };
  // Chọn dần: mỗi lần lấy nơi có nhiều dân thiếu sóng nhất trong 2 km, đặt trạm, trừ phần dân đã phủ được
  var R = 2000, live = bad.slice(), skip = 0;
  while (this.items.length < 100 && skip < 60) {
    var top = null, seen = {}; live = live.filter(function (q) { return W[q] > 0; });
    var rows = {}; live.forEach(function (q) { var r = Math.floor(q / self.nc); (rows[r] = rows[r] || []).push(q); });
    var dy = Math.ceil(R / 111320 / this.s);
    for (k = 0; k < live.length; k++) {
      i = live[k]; var r = Math.floor(i / this.nc), c = i % this.nc, b = Math.floor(r / 3) + ',' + Math.floor(c / 3); if (seen[b]) continue; seen[b] = 1; var a = 0;
      for (var y = -dy; y <= dy; y++) { var l = rows[r + y]; if (!l) continue; var hw = Math.sqrt(Math.max(0, dy * dy - y * y)); for (var m = 0; m < l.length; m++) { var x = l[m] % this.nc - c; if (x >= -hw && x <= hw) a += W[l[m]]; } }
      if (!top || a > top.a) top = { a: a, i: i };
      if (Date.now() - t > 40) { await pause(); t = Date.now(); }
    }
    if (!top || top.a < 100) break;
    var it = await this.place(top.i, R); tick('Đã tìm được ' + this.items.length + ' điểm'); await pause(); t = Date.now();
    if (it) this.items.push(it); else skip++;
  }
  this.items.sort(function (a, b) { return b.w - a.w; });
  this.items.forEach(function (x) { x.level = x.w >= 1000 ? 1 : x.w >= 500 ? 2 : 3; });
  return this;
};
P.around = function (p, m) {
  var o = [], c0 = this.idx(p), r0 = Math.floor(c0 / this.nc), q0 = c0 % this.nc, d = Math.ceil(m / 111320 / this.s * 1.05);
  for (var y = Math.max(0, r0 - d); y <= Math.min(this.nr - 1, r0 + d); y++) for (var x = Math.max(0, q0 - d); x <= Math.min(this.nc - 1, q0 + d); x++) { var i = y * this.nc + x; if (this.W[i] > 0) { var q = this.pos(i); if (C.dist(p, q) <= m) { q.i = i; q.w = this.W[i]; o.push(q); } } }
  return o;
};
P.place = async function (i0, R) {
  var self = this, T = this.T, W = this.W, core = this.around(this.pos(i0), R), sw = 0, la = 0, lo = 0; core.forEach(function (q) { sw += q.w; la += q.lat * q.w; lo += q.lon * q.w; });
  var c0 = { lat: la / sw, lon: lo / sw }, tgt = this.around(c0, 5000).sort(function (a, b) { return b.w - a.w; }).slice(0, 160), best = null;
  if (this.o.prep) await this.o.prep(c0);
  var cs = T.spots(c0, 2500, this.o.road, 60); this.trong.forEach(function (c) { if (C.dist(c, c0) <= 2500) cs.push({ lat: c.lat, lon: c.lon, near: T.people(c, 300), co: c }); });
  function gain(p, h, band) { var g = 0, s = []; tgt.forEach(function (q) { var l = O.link(T, p, h, band, q); if (l.rx + O.pattern(l, band, null, 3) + self.g >= GOAL) { g += q.w; s.push(q); } }); return { g: g, s: s }; }
  cs.forEach(function (p) {
    if (!T.has(p) || self.near(p, 500).length || (!p.co && self.cot.some(function (c) { return Math.abs(c.lat - p.lat) < 0.005 && C.dist(c, p) <= 500; }))) return;
    var g = gain(p, 42, 'L900').g, sc = g * (0.6 + 0.4 * Math.min(1, p.near / 300)) * (p.co ? 1.15 : O.tienDuong(p)); if (!best || sc > best.sc) best = { sc: sc, g: g, p: p };      // phủ gần bằng nhau thì chọn chỗ đông dân hơn
  });
  function drop() { core.forEach(function (q) { if (C.dist(q, c0) < 900) { self.sum.le += T.pop[q.i] * T.pop[q.i] / 16; W[q.i] = 0; } }); if (core.length) W[i0] = 0; return null; }
  if (!best || best.g < 100) return drop();
  var h = 42, r = gain(best.p, 42, 'L900'), u = gain(best.p, 30, 'L900'); if (best.p.co) { h = best.p.co.h > 3 ? best.p.co.h : 30; r = gain(best.p, h, 'L900'); if (r.g < 100) return drop(); } else if (u.g >= r.g * 0.95) { h = 30; r = u; } else { u = gain(best.p, 50, 'L900'); if (u.g > r.g * 1.12) { h = 50; r = u; } }
  // Trạm sẵn có gần đó chưa có băng thấp: lắp thêm L900 đã đủ chưa
  var alt = null; this.near(c0, 6000).slice(0, 6).forEach(function (x) {
    if (x.s.cells.some(function (c) { return LOW[c.band]; })) return; var az = {}; x.s.cells.forEach(function (c) { az[c.az] = c; }); var g = 0;
    r.s.forEach(function (q) { var v = -200; Object.keys(az).forEach(function (a) { var c = az[a], l = O.link(T, c, c.h > 3 ? c.h : 30, 'L900', q); v = Math.max(v, l.rx + O.pattern(l, 'L900', c.az, Math.min(3, c.tilt == null ? 3 : c.tilt))); }); if (v + self.g >= GOAL) g += q.w; });
    if (!alt || g > alt.g) alt = { g: g, c: x.s.cells[0], d: x.d };
  });
  var pp = 0, ph = 0, my = {}, cell = [], lost = 0; r.s.forEach(function (q) { var v = T.pop[q.i] * T.pop[q.i] / 16; pp += v; if (self.lv[q.i] < HOLE) ph += v; my[self.own[q.i]] = (my[self.own[q.i]] || 0) + v; cell.push(q.i); if (self.meas[q.i]) lost++; W[q.i] = 0; });
  var w = r.g, sx = 0, sy = 0, pk = r.s[0]; r.s.forEach(function (q) { sx += q.lat * q.w; sy += q.lon * q.w; }); var cen = { lat: sx / w, lon: sy / w }; r.s.forEach(function (q) { if (C.dist(q, cen) < C.dist(pk, cen)) pk = q; });
  var xa = Object.keys(my).sort(function (a, b) { return my[b] - my[a]; }), nb = this.near(c0, 60000)[0], site = { co: best.p.co || null, lat: best.p.lat, lon: best.p.lon, h: h, z: Math.round(T.at(best.p.lat, best.p.lon)), near: best.p.near, road: best.p.road }, kh = null, blk = null;
  (this.o.planned || []).forEach(function (q) { var d = C.dist(q, site); if (d <= 3000 && (!kh || d < kh.d)) kh = { n: q.n, xa: q.xa, d: d }; });
  var nx = this.near(site, 60000)[0]; if (nx) site.link = { c: nx.s.cells[0], d: nx.d };
  if (nb) { var c = nb.s.cells.slice().sort(function (a, b) { function g(q) { return q.az == null ? 90 : C.angDiff(C.bearing(nb.s, pk), q.az); } return g(a) - g(b); })[0], hh = c.h > 3 ? c.h : 30, l = O.link(T, c, hh, c.band, pk); nb = { c: c, d: C.dist(c, pk) }; if (l.ob.i >= 0 && l.ob.loss >= 3) { var pr = T.profile(c, pk)[l.ob.i]; blk = { d: pr.d, z: Math.round(pr.z) }; } }
  return { w: Math.round(w), pop: Math.round(pp), hole: Math.round(ph), lat: pk.lat, lon: pk.lon, xa: this.xa.ten[xa[0] - 1], xa2: xa.slice(1).filter(function (k) { return my[k] > pp * 0.2; }).map(function (k) { return self.xa.ten[k - 1]; }), site: site, plan: kh, near: nb, block: blk, lvl: med(r.s.map(function (q) { return self.lv[q.i]; })), cells: cell, meas: lost,
    alt: alt && alt.g >= w * 0.6 ? { c: alt.c, d: alt.d, share: alt.g / w } : null };
};
root.Den = Den; if (typeof module !== 'undefined') module.exports = Den;
})(typeof window !== 'undefined' ? window : globalThis);
