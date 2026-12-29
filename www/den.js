/* Điểm đen: khu đông dân mà theo cellfile và địa hình không có sóng 4G hoặc sóng rất yếu, xếp theo số dân, kèm chỗ nên dựng trạm.
   Không phụ thuộc giao diện. Dân cư: Meta HRSL, ô 185 m. Mức thu là ước tính ngoài trời; chỗ đã có log thì dùng số đo thật. */
(function (root) {
'use strict';
var C = root.Core, O = root.Opt, WEAK = O.WEAK, HOLE = O.HOLE, GOAL = O.GOAL, LOW = { L700: 1, L900: 1 };
var REMOTE = 18, MACRO = 36, DU = 0.8, XA = 10000;      // hai loại cột đang dùng; cột 18 m phủ được từ 80% số dân so với cột 36 m thì chọn 18 m; remote sector cần trạm gốc trong 10 km để kéo quang
var TOP = 50;                // mặc định lấy 50 điểm nhiều dân thiếu sóng nhất, người dùng mở rộng được ra 100
var BAND = 'L1800';           // trạm mới lắp 4G L1800, vùng phủ và hướng sector tính theo băng này
var MD = 900, MUC = 65;      // bán kính vẽ cánh sóng (m) và độ rộng búp sóng của sector đề xuất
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
  this.ds = this.items; return this.chon(TOP);
};
/* Lấy n điểm đầu danh sách; số thứ tự không đổi khi mở rộng hay thu gọn. */
P.chon = function (n) { this.items = this.ds.slice(0, n); return this; };
P.around = function (p, m) {
  var o = [], c0 = this.idx(p), r0 = Math.floor(c0 / this.nc), q0 = c0 % this.nc, d = Math.ceil(m / 111320 / this.s * 1.05);
  for (var y = Math.max(0, r0 - d); y <= Math.min(this.nr - 1, r0 + d); y++) for (var x = Math.max(0, q0 - d); x <= Math.min(this.nc - 1, q0 + d); x++) { var i = y * this.nc + x; if (this.W[i] > 0) { var q = this.pos(i); if (C.dist(p, q) <= m) { q.i = i; q.w = this.W[i]; o.push(q); } } }
  return o;
};
P.place = async function (i0, R) {
  var self = this, T = this.T, W = this.W, core = this.around(this.pos(i0), R), sw = 0, la = 0, lo = 0; core.forEach(function (q) { sw += q.w; la += q.lat * q.w; lo += q.lon * q.w; });
  var c0 = { lat: la / sw, lon: lo / sw }, tgt = this.around(c0, 5000).sort(function (a, b) { return b.w - a.w; }).slice(0, 160), best = null;
  if (this.o.prep) await this.o.prep(c0);
  var cs = T.spots(c0, 2500, this.o.road, 100); this.trong.forEach(function (c) { if (C.dist(c, c0) <= 2500) cs.push({ lat: c.lat, lon: c.lon, near: T.people(c, 300), co: c }); });
  function gain(p, h, band) { var g = 0, s = []; tgt.forEach(function (q) { var l = O.link(T, p, h, band, q); if (l.rx + O.pattern(l, band, null, 3) + self.g >= GOAL) { g += q.w; s.push(q); } }); return { g: g, s: s }; }
  function gan(p) { var g = 0; tgt.forEach(function (q) { if (C.dist(p, q) <= 1000) g += q.w; }); return g; }
  cs.forEach(function (p) {
    if (!T.has(p) || self.near(p, 500).length || (!p.co && self.cot.some(function (c) { return Math.abs(c.lat - p.lat) < 0.005 && C.dist(c, p) <= 500; }))) return;
    var g = p.co ? gain(p, p.co.h > 3 ? p.co.h : 30, BAND).g : Math.max(gain(p, REMOTE, BAND).g, DU * gain(p, MACRO, BAND).g), sc = g * (0.15 + 0.85 * Math.min(1, p.near / 350)) * (0.75 + 0.25 * Math.min(1, gan(p) / 300)) * (p.co ? 1.2 : self.duong(p)); if (!best || sc > best.sc) best = { sc: sc, g: g, p: p };      // ưu tiên chỗ đông dân, sát đường chính và nằm ngay trong khu thiếu sóng
  });
  function drop() { core.forEach(function (q) { if (C.dist(q, c0) < 900) { self.sum.le += T.pop[q.i] * T.pop[q.i] / 16; W[q.i] = 0; } }); if (core.length) W[i0] = 0; return null; }
  if (!best || best.g < 100) return drop();
  var h = MACRO, r, u, thap = null, goc = this.near(best.p, XA)[0];
  if (best.p.co) { h = best.p.co.h > 3 ? best.p.co.h : 30; r = gain(best.p, h, BAND); }
  else { r = gain(best.p, MACRO, BAND); u = gain(best.p, REMOTE, BAND); thap = r.g ? Math.min(1, u.g / r.g) : 1; if (goc && thap >= DU) { h = REMOTE; r = u; } }
  if (r.g < 100) return drop();
  var huong = this.huong(best.p, h, r.s); r = { g: huong.g, s: huong.s }; if (r.g < 100) return drop();
  // Trạm sẵn có gần đó chưa có băng thấp: lắp thêm L900 đã đủ chưa
  var alt = null; this.near(c0, 6000).slice(0, 6).forEach(function (x) {
    if (x.s.cells.some(function (c) { return LOW[c.band]; })) return; var az = {}; x.s.cells.forEach(function (c) { az[c.az] = c; }); var g = 0;
    r.s.forEach(function (q) { var v = -200; Object.keys(az).forEach(function (a) { var c = az[a], l = O.link(T, c, c.h > 3 ? c.h : 30, 'L900', q); v = Math.max(v, l.rx + O.pattern(l, 'L900', c.az, Math.min(3, c.tilt == null ? 3 : c.tilt))); }); if (v + self.g >= GOAL) g += q.w; });
    if (!alt || g > alt.g) alt = { g: g, c: x.s.cells[0], d: x.d };
  });
  var pp = 0, ph = 0, my = {}, cell = [], lost = 0; r.s.forEach(function (q) { var v = T.pop[q.i] * T.pop[q.i] / 16; pp += v; if (self.lv[q.i] < HOLE) ph += v; my[self.own[q.i]] = (my[self.own[q.i]] || 0) + v; cell.push(q.i); if (self.meas[q.i]) lost++; W[q.i] = 0; });
  var w = r.g, sx = 0, sy = 0, pk = r.s[0]; r.s.forEach(function (q) { sx += q.lat * q.w; sy += q.lon * q.w; }); var cen = { lat: sx / w, lon: sy / w }, os = this.own[this.idx(best.p)]; r.s.forEach(function (q) { if (C.dist(q, cen) < C.dist(pk, cen)) pk = q; });
  var xa = Object.keys(my).sort(function (a, b) { return my[b] - my[a]; }), nb = this.near(best.p, 60000)[0], site = { sec: huong.sec, trong: huong.trong, thap: thap, loai: best.p.co ? '' : h === REMOTE ? 'Remote sector 18 m' : 'Macro 36 m', co: best.p.co || null, lat: best.p.lat, lon: best.p.lon, h: h, z: Math.round(T.at(best.p.lat, best.p.lon)), near: best.p.near, road: best.p.road }, kh = null, blk = null;
  (this.o.planned || []).forEach(function (q) { var d = C.dist(q, site); if (d <= 3000 && (!kh || d < kh.d)) kh = { n: q.n, xa: q.xa, d: d }; });
  var nx = this.near(site, 60000)[0]; if (nx) { site.link = { c: nx.s.cells[0], d: nx.d }; if (T.has(nx.s)) site.dz = site.z - Math.round(T.at(nx.s.lat, nx.s.lon)); }
  if (nb) { var c = nb.s.cells.slice().sort(function (a, b) { function g(q) { return q.az == null ? 90 : C.angDiff(C.bearing(nb.s, pk), q.az); } return g(a) - g(b); })[0], hh = c.h > 3 ? c.h : 30, l = O.link(T, c, hh, c.band, pk); nb = { c: c, d: C.dist(c, best.p) }; if (l.ob.i >= 0 && l.ob.loss >= 3) { var pr = T.profile(c, pk)[l.ob.i]; blk = { d: pr.d, dz: Math.round(pr.z - T.at(c.lat, c.lon)), over: Math.max(1, Math.round(l.ob.over)) }; } }
  return { w: Math.round(w), pop: Math.round(pp), hole: Math.round(ph), lat: site.lat, lon: site.lon, xa: this.xa.ten[(os || xa[0]) - 1], xa2: xa.filter(function (k) { return +k !== +(os || xa[0]) && my[k] > pp * 0.2; }).map(function (k) { return self.xa.ten[k - 1]; }), site: site, plan: kh, near: nb, block: blk, lvl: med(r.s.map(function (q) { return self.lv[q.i]; })), cells: cell, meas: lost,
    alt: alt && alt.g >= w * 0.6 ? { c: alt.c, d: alt.d, share: alt.g / w } : null };
};
P.duong = function (p) { var c = p.road && p.road.cls; return !c ? 1 : /^(trunk|primary|secondary|tertiary)$/.test(c) ? 1.3 : c === 'unclassified' ? 1.1 : 1; };
/* Hướng sector cho trạm đề xuất: thử mọi cặp và bộ ba hướng cách nhau 10 độ, chọn bộ có nhiều dân nằm trong búp chính nhất.
   Dân gần trạm luôn bắt được sóng búp phụ nên không dùng mức thu để so các hướng, nếu không hướng sẽ chạy theo vài nhà ở xa và bỏ trống khu đông dân sát trạm.
   Dân đang thiếu sóng tính đủ, dân đã có sóng tính một phần tư. Sector thứ ba chỉ thêm khi đón thêm được từ 15% số dân, hoặc từ 10% nếu hai sector còn bỏ sót nhiều. */
P.huong = function (p, h, s) {
  var self = this, T = this.T, l = s.map(function (q) { return { q: q, w: q.w, bad: 1 }; }), c0 = this.idx(p), d = Math.ceil(2000 / 111320 / this.s * 1.05), co = {}, H = new Float64Array(72), V = new Float64Array(360), k, a, b, c, g, i; s.forEach(function (q) { co[q.i] = 1; });
  for (var y = -d; y <= d; y++) for (var x = -d; x <= d; x++) { i = c0 + y * this.nc + x; if (i < 0 || i >= T.pop.length || !T.pop[i] || co[i]) continue; var q = this.pos(i); if (C.dist(p, q) <= 2000) l.push({ q: q, w: T.pop[i] * T.pop[i] / 64 }); }
  l.forEach(function (t) {
    t.k = O.link(T, p, h, BAND, t.q); var xa = Math.max(0, Math.min(1, (t.k.rx - GOAL + 4) / 10)), v = T.pop[self.idx(t.q)]; v = v * v / 16;
    for (var y = -1; y <= 1; y++) for (var x = -1; x <= 1; x++) { var q = { lat: t.q.lat + y * self.s / 3, lon: t.q.lon + x * self.s / 3 }, m = C.dist(p, q), z = C.bearing(p, q); if (m < 80) continue; H[Math.floor(z / 5) % 72] += t.w / 9 * xa * (m <= 1200 ? 1 : 0.5); if (m <= 1200) V[Math.floor(z) % 360] += v / 9; }
  });
  function trong(o) { return o <= 25 ? 1 : o >= 65 ? 0 : (65 - o) / 40; }
  function diem(A) { var g = 0; for (var i = 0; i < 72; i++) { if (!H[i]) continue; var m = 0; for (var j = 0; j < A.length; j++) m = Math.max(m, trong(C.angDiff(i * 5 + 2.5, A[j] * 10))); g += m * H[i]; } return g; }
  function cach(a, b) { var d = Math.abs(a - b); return Math.min(d, 36 - d); }
  var b2 = null, b3 = null; for (a = 0; a < 36; a++) for (b = a + 7; b < 36; b++) { if (cach(a, b) < 7) continue; g = diem([a, b]) * (1 + cach(a, b) * 1e-4); if (!b2 || g > b2.g) b2 = { g: g, a: [a, b] }; for (c = b + 7; c < 36; c++) { if (cach(a, c) < 7) continue; g = diem([a, b, c]) * (1 + Math.min(cach(a, b), cach(b, c), cach(a, c)) * 1e-4); if (!b3 || g > b3.g) b3 = { g: g, a: [a, b, c] }; } }
  var tong = 0, vao = 0, A; for (i = 0; i < 72; i++) tong += H[i]; A = (b3.g - b2.g < tong * (b2.g < tong * 0.7 ? 0.1 : 0.15) ? b2 : b3).a; tong = 0;
  for (i = 0; i < 360; i++) { tong += V[i]; if (A.some(function (a) { return C.angDiff(i + 0.5, a * 10) <= MUC / 2; })) vao += V[i]; }
  var sec = A.map(function (a) { return { az: a * 10, pop: 0, bw: MUC, r: MD }; }), ph = [], w = 0;
  l.forEach(function (t) { var k = 0, e = A.map(function (a) { return t.k.rx + O.pattern(t.k, BAND, a * 10, 3) + self.g; }); e.forEach(function (v, j) { if (v > e[k]) k = j; }); if (e[k] < GOAL) return; sec[k].pop += T.pop[self.idx(t.q)] * T.pop[self.idx(t.q)] / 16; if (t.bad) { ph.push(t.q); w += t.q.w; } });
  sec.forEach(function (x) { x.pop = Math.round(x.pop); }); return { sec: sec, s: ph, g: w, trong: tong ? vao / tong : 1 };
};
root.Den = Den; if (typeof module !== 'undefined') module.exports = Den;
})(typeof window !== 'undefined' ? window : globalThis);
