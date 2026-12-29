/* Tối ưu: tìm lõm sóng, sóng yếu, chéo cell từ log đo rồi đề xuất cách xử lý theo địa hình và anten.
   Không phụ thuộc giao diện. Mọi mức thu dự đoán là ước tính, được hiệu chỉnh bằng chính số đo trong log. */
(function (root) {
'use strict';
var C = root.Core, WEAK = -105, HOLE = -115, GOAL = -102, D = Math.PI / 180;   // GOAL: chừa 3 dB dự phòng so với ngưỡng yếu
var F = { L700: 780, L900: 950, L1800: 1850, L2100: 2140, L2300: 2350, L2600: 2650 };

/* ---------- Độ cao địa hình (Copernicus, ô 90 m) và dân cư (Meta HRSL, ô 185 m) ---------- */
function Terrain(buf) {
  var hl = new DataView(buf).getUint32(0, true), u = new Uint8Array(buf), h = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + hl)));
  var p = 4 + hl, n = h.r * h.c, z = new Int16Array(n), w = h.c, i, x, v;
  for (i = 0; i < n; i++) {
    x = u[p++]; if (x > 127) x = (x & 127) | u[p++] << 7;
    v = x & 1 ? -(x + 1) / 2 : x / 2;
    z[i] = v + (i % w ? z[i - 1] : 0) + (i >= w ? z[i - w] : 0) - (i % w && i >= w ? z[i - w - 1] : 0);
  }
  this.h = h; this.z = z; this.pop = u.subarray(p, p + h.pr * h.pc);
}
Terrain.prototype.has = function (a) { var h = this.h; return a.lat <= h.n && a.lat > h.n - h.r * h.step && a.lon >= h.w && a.lon < h.w + h.c * h.step; };
Terrain.prototype.at = function (lat, lon) {       // nội suy giữa 4 ô
  var h = this.h, y = (h.n - lat) / h.step - 0.5, x = (lon - h.w) / h.step - 0.5, r = Math.max(0, Math.min(h.r - 2, Math.floor(y))), c = Math.max(0, Math.min(h.c - 2, Math.floor(x)));
  var a = Math.max(0, Math.min(1, y - r)), b = Math.max(0, Math.min(1, x - c)), i = r * h.c + c, z = this.z;
  return ((z[i] * (1 - b) + z[i + 1] * b) * (1 - a) + (z[i + h.c] * (1 - b) + z[i + h.c + 1] * b) * a) * h.q;
};
Terrain.prototype.people = function (p, m) {
  var h = this.h, s = h.step * h.r / h.pr, k = 1 / Math.cos(p.lat * D), n = Math.ceil(m / 111320 / s * k), r = Math.floor((h.n - p.lat) / s), c = Math.floor((p.lon - h.w) / s), t = 0;
  for (var i = r - n; i <= r + n; i++) for (var j = c - n; j <= c + n; j++) {
    if (i < 0 || j < 0 || i >= h.pr || j >= h.pc) continue; var v = this.pop[i * h.pc + j]; if (!v) continue;
    if (C.dist(p, { lat: h.n - (i + 0.5) * s, lon: h.w + (j + 0.5) * s }) <= m) t += v * v / 16;
  }
  return Math.round(t);
};
/* Chỗ có thể dựng trạm quanh c0: trong cụm dân cư (đếm dân trong 300 m) và sát đường công cộng. road(p, m) trả về đường gần nhất.
   Ô dân cư lẻ tẻ vài người thường là nhà rẫy nên bị loại. */
Terrain.prototype.spots = function (c0, R, road, min) {
  var h = this.h, s = h.step * h.r / h.pr, k = Math.cos(c0.lat * D), n = Math.ceil(R / 111320 / s), m = Math.ceil(n / k), r0 = Math.floor((h.n - c0.lat) / s), q0 = Math.floor((c0.lon - h.w) / s), o = [], out = [];
  for (var y = -n; y <= n; y++) for (var x = -m; x <= m; x++) {
    var r = r0 + y, c = q0 + x; if (r < 0 || c < 0 || r >= h.pr || c >= h.pc || !this.pop[r * h.pc + c]) continue;
    var p = { lat: h.n - (r + 0.5) * s, lon: h.w + (c + 0.5) * s }; if (C.dist(p, c0) > R) continue; p.near = this.people(p, 300); if (p.near >= min) o.push(p);
  }
  o.sort(function (a, b) { return b.near - a.near; });
  for (var i = 0; i < o.length && out.length < 80; i++) {
    var a = o[i]; if (out.some(function (b) { return C.dist(a, b.c) < 250; })) continue; var g = null, self = this;
    function dat(g) { var q = g ? C.dest(g, C.bearing(g, a), Math.min(25, g.d)) : a; q = { lat: q.lat, lon: q.lon, c: a, near: self.people(q, 300), road: g && { cls: g.cls, name: g.name } }; if (q.near >= min) out.push(q); return q.near >= min; }
    if (!road) { dat(null); continue; }
    if ((g = road(a, 500, true)) && dat(g) && g.d <= 150) continue;      // có đường chính gần cụm dân thì xét thêm chỗ sát đường chính
    if (g = road(a, 150)) dat(g);
  }
  return out;
};
/* Đường lớn thường có sẵn điện trung thế và cáp quang chạy dọc nên được cộng điểm nhẹ. */
function tienDuong(p) { return !p.road ? 1 : /^(trunk|primary|secondary|tertiary)$/.test(p.road.cls) ? 1.1 : p.road.cls === 'unclassified' ? 1.04 : 1; }
/* Mặt cắt từ anten tới điểm thu, đã cộng độ cong trái đất (k = 4/3). */
Terrain.prototype.profile = function (a, b, n) {
  var d = C.dist(a, b), o = []; n = n || Math.max(2, Math.min(120, Math.round(d / 90)));
  for (var i = 0; i <= n; i++) { var t = i / n, x = d * t; o.push({ d: x, z: this.at(a.lat + (b.lat - a.lat) * t, a.lon + (b.lon - a.lon) * t), bulge: x * (d - x) / (2 * 8495000) }); }
  return o;
};

/* ---------- Truyền sóng ---------- */
function J(v) { return v <= 0 ? 0 : 20 * Math.log10(Math.sqrt((v - 0.1) * (v - 0.1) + 1) + v - 0.1) + 0.9; }
/* Suy hao do bị che: vật cản chính và hai vật cản phụ hai bên (Deygout). Trả về cả vị trí vật cản chính. */
function obstruct(pr, za, zb, f) {
  var lam = 299.792 / f, n = pr.length - 1, D0 = pr[n].d;
  function edge(i0, z0, i1, z1) {
    var best = 0, at = -1, da = pr[i0].d, db = pr[i1].d;
    for (var i = i0 + 1; i < i1; i++) {
      var x = pr[i].d; if (x < 90 || D0 - x < 90) continue;                // cây và nhà ngay sát hai đầu đã nằm trong công thức Hata
      var h = pr[i].z + pr[i].bulge - (z0 + (z1 - z0) * (x - da) / (db - da)), v = h * Math.sqrt(2 * (db - da) / (lam * (x - da) * (db - x)));
      if (v > best) { best = v; at = i; }
    }
    return { v: best, i: at };
  }
  var m = edge(0, za, n, zb), l = 0; if (m.i < 0) return { loss: 0, i: -1 };
  var zt = pr[m.i].z + pr[m.i].bulge; l = J(m.v) + J(edge(0, za, m.i, zt).v) + J(edge(m.i, zt, n, zb).v);
  return { loss: Math.min(35, l), i: m.i, over: zt - (za + (zb - za) * pr[m.i].d / D0) };
}
/* Mọi thứ trừ giản đồ anten: phần này không đổi khi chỉnh tilt hay azimuth nên chỉ tính một lần. */
function link(T, site, h, band, p) {
  var f = F[band] || 1850, d = Math.max(50, C.dist(site, p)), zs = 0, zu = 0, ob = { loss: 0, i: -1 };
  if (T && T.has(site) && T.has(p)) { zs = T.at(site.lat, site.lon); zu = T.at(p.lat, p.lon); if (d > 200) ob = obstruct(T.profile(site, p), zs + h, zu + 1.5, f); }
  var hb = Math.max(15, Math.min(150, h + zs - zu)), lf = Math.log10(f), lh = Math.log10(hb);
  var pl = (f < 1500 ? 69.55 + 26.16 * lf : 46.3 + 33.9 * lf) - 13.82 * lh + (44.9 - 6.55 * lh) * Math.log10(d / 1000) - 2 * Math.pow(Math.log10(f / 28), 2) - 5.4;
  return { rx: (f < 1500 ? 32.5 : 31.5) - pl - ob.loss, down: Math.atan2(h + zs - zu - 1.5, d) / D, brg: C.bearing(site, p), d: d, ob: ob };
}
function pattern(l, band, az, tilt) {
  var hz = az == null ? 3 : Math.min(25, 12 * Math.pow(C.angDiff(l.brg, az) / 65, 2)), v3 = (F[band] || 1850) < 1500 ? 9 : 6.5;
  return -Math.min(25, hz + Math.min(20, 12 * Math.pow((l.down - tilt) / v3, 2)));
}

/* ---------- Gom điểm đo thành ô 40 m ---------- */
function med(a) { a = a.slice().sort(function (x, y) { return x - y; }); return a.length ? a[a.length >> 1] : null; }
function binning(list) {
  var m = {}, o = [];
  list.forEach(function (a) {
    var p = a.pos; if (!p || (p.acc != null && p.acc > 60) || (a.age != null && a.age > 10) || (a.main && a.main.r === 'NR') || (a.home === false)) return;
    var y = Math.floor(p.lat * 2780), x = Math.floor(p.lon * 2700), k = y + ',' + x, b = m[k];
    if (!b) { b = m[k] = { k: k, y: y, x: x, la: 0, lo: 0, n: 0, l: [], s: [], lost: 0, by: {}, nb: {}, t: a.t }; o.push(b); }
    b.n++; b.la += p.lat; b.lo += p.lon;
    var lte = a.main && a.main.r === 'LTE'; if (!lte) b.lost++; else { if (a.main.lvl != null) b.l.push(a.main.lvl); if (a.main.snr != null) b.s.push(a.main.snr); }
    if (lte && a.m && a.m.cell && !a.m.siteOnly) { var q = a.m.cell.name; (b.by[q] = b.by[q] || { c: a.m.cell, l: [] }).l.push(a.main.lvl); }
    if (lte) (a.neigh || []).forEach(function (x) { if (x.m.cell && x.c.lvl != null && x.c.r === 'LTE') { var g = b.nb[x.m.cell.name] = b.nb[x.m.cell.name] || { c: x.m.cell, l: [] }; g.l.push(x.c.lvl); } });
  });
  o.forEach(function (b) {
    b.lat = b.la / b.n; b.lon = b.lo / b.n; b.lvl = b.lost > b.n / 2 ? null : med(b.l); b.snr = med(b.s);
    b.hole = b.lost > b.n / 2 || (b.lvl != null && b.lvl < HOLE); b.weak = b.hole || (b.lvl != null && b.lvl < WEAK);
    var top = null; Object.keys(b.by).forEach(function (k) { if (!top || b.by[k].l.length > top.l.length) top = b.by[k]; }); b.cell = top && top.c; if (top) b.srv = med(top.l.filter(function (v) { return v != null; }));
  });
  return o;
}
/* Nối các ô cách nhau dưới khoảng 160 m thành cụm; cụm dài hơn 2 km thì chia đôi. */
function clusters(bins) {
  var m = {}, out = []; bins.forEach(function (b) { m[b.k] = b; }); var seen = {};
  bins.forEach(function (b) {
    if (seen[b.k]) return; seen[b.k] = 1; var q = [b], g = [];
    while (q.length) { var e = q.pop(); g.push(e); for (var i = -4; i <= 4; i++) for (var j = -4; j <= 4; j++) { var k = (e.y + i) + ',' + (e.x + j); if (m[k] && !seen[k]) { seen[k] = 1; q.push(m[k]); } } }
    (function cut(g) {
      var far = function (p) { var r = g[0], d = -1; g.forEach(function (x) { var v = C.dist(p, x); if (v > d) { d = v; r = x; } }); return r; }, a = far(g[0]), z = far(a), L = C.dist(a, z);
      if (L <= 2000) { g.size = L; out.push(g); return; }
      cut(g.filter(function (x) { return C.dist(x, a) <= C.dist(x, z); })); cut(g.filter(function (x) { return C.dist(x, a) > C.dist(x, z); }));
    })(g);
  });
  return out;
}
function center(g) { var la = 0, lo = 0; g.forEach(function (b) { la += b.lat; lo += b.lon; }); var c = { lat: la / g.length, lon: lo / g.length }, best = g[0]; g.forEach(function (b) { if (C.dist(b, c) < C.dist(best, c)) best = b; }); return { lat: best.lat, lon: best.lon }; }
function some(g, n) { if (g.length <= n) return g; var o = []; for (var i = 0; i < n; i++) o.push(g[Math.floor(i * g.length / n)]); return o; }
function siteKey(c) { return c.lat.toFixed(4) + ',' + c.lon.toFixed(4); }
/* Hai cell cùng tần số; cell trống EARFCN trong cellfile thì so theo băng. */
function cung(a, b) { return a.arfcn != null && b.arfcn != null ? a.arfcn === b.arfcn : a.band === b.band; }
function mor(c) { return /^(MBF|VNP)/i.test(c.name); }

/* ---------- Phân tích ---------- */
function Optimizer(list, cells, T, opt) {
  this.T = T; this.o = opt || {}; this.bins = binning(list); this.now = {}; this.L = new Map();
  this.cells = cells.filter(function (c) { return c.tech === '4G' && c.az != null && F[c.band] && !/iot|(^|-)NB/i.test(c.name); });
  this.cot = cells.filter(function (c) { return !/iot|(^|-)NB/i.test(c.name); });      // mọi cột đang có, kể cả trạm thiếu azimuth hoặc chỉ có 3G, 5G
  this.sites = {}; var self = this;
  this.cells.forEach(function (c) { var k = siteKey(c); (self.sites[k] = self.sites[k] || { key: k, lat: c.lat, lon: c.lon, cells: [] }).cells.push(c); });
  this.sl = Object.keys(this.sites).map(function (k) { return self.sites[k]; });
  this.served = {}; this.bins.forEach(function (b) { if (b.cell && b.srv != null) (self.served[b.cell.name] = self.served[b.cell.name] || []).push(b); });
  // Hiệu chỉnh: độ lệch giữa số đo và dự đoán, chung cho cả log và riêng từng cell
  var all = [], per = {}; this.bias = {};
  Object.keys(this.served).forEach(function (n) { var g = some(self.served[n], 40), c = g[0].cell; if (c.az == null || !F[c.band]) return; per[n] = g.map(function (b) { return b.srv - self.raw(c, b); }); all = all.concat(per[n]); });
  this.g = all.length >= 5 ? Math.max(-20, Math.min(20, med(all))) : 0; this.nCal = all.length;
  this.err = all.length ? med(all.map(function (e) { return Math.abs(e - self.g); })) : null;
  Object.keys(per).forEach(function (n) { var k = per[n].length; self.bias[n] = self.g + Math.max(-20, Math.min(20, med(per[n]) - self.g)) * k / (k + 5); });
}
var P = Optimizer.prototype;
P.hgt = function (c) { return c.h != null && c.h > 3 ? c.h : 30; };
P.tlt = function (c) { return c.tilt == null ? 4 : c.tilt; };
P.lk = function (c, b, h, band) {
  h = h || this.hgt(c); band = band || c.band; var k = siteKey(c) + '|' + h + '|' + band + '|' + b.lat.toFixed(5) + ',' + b.lon.toFixed(5), l = this.L.get(k);
  if (!l) { l = link(this.T, c, h, band, b); this.L.set(k, l); } return l;
};
P.raw = function (c, b) { var l = this.lk(c, b); return l.rx + pattern(l, c.band, c.az, this.tlt(c)); };
P.pred = function (c, b) { return this.raw(c, b) + (this.bias[c.name] == null ? this.g : this.bias[c.name]); };
P.near = function (p, m) { return this.sl.map(function (s) { return { s: s, d: C.dist(p, s) }; }).filter(function (x) { return x.d <= m; }).sort(function (a, b) { return a.d - b.d; }); };

/* Mức thu hiện tại của cell c tại ô b. Máy đã không chọn c thì c không thể mạnh hơn cell đang bắt quá 3 dB (cùng tần số);
   chỗ mất sóng hẳn thì không cell nào quá -120 dBm. Nhờ vậy mô hình không được lạc quan hơn điều đã đo. */
P.cur = function (c, b) {
  if (b.cell === c && b.srv != null) return b.srv;
  var v = this.pred(c, b); if (b.lvl == null) return Math.min(v, -120);
  return b.cell && b.srv != null && cung(b.cell, c) ? Math.min(v, b.srv + 3) : v;
};
/* Mức thu của ô b nếu cell c đổi sang cấu hình mới. Ô đang do c phục vụ thì lấy số đo thật cộng phần thay đổi. */
P.after = function (c, b, cfg) {
  var l = this.lk(c, b, cfg.h), v = l.rx + pattern(l, c.band, cfg.az, cfg.tilt);
  return this.cur(c, b) + v - this.raw(c, b);
};
function share(v) { return v.filter(function (x) { return x >= GOAL; }).length / v.length; }

/* Thử mọi tilt và azimuth hợp lý của một cell; trừ điểm khi làm hỏng chỗ đang tốt. */
P.tune = function (c, z) {
  var self = this, best = null, t0 = this.tlt(c), inZ = new Set(z), ok = some((this.served[c.name] || []).filter(function (b) { return !inZ.has(b) && b.srv >= WEAK; }), 40), H = this.hgt(c);
  var lo = Math.max(0, t0 - 6), hi = Math.min(12, t0 + 6);
  for (var t = lo; t <= hi; t++) for (var s = -30; s <= 30; s += 10) {
    var cfg = { az: (c.az + s + 360) % 360, tilt: t, h: H }, v = z.map(function (b) { return self.after(c, b, cfg); }), g = share(v);
    var bad = ok.length ? ok.filter(function (b) { return self.after(c, b, cfg) < WEAK; }).length / ok.length : 0;
    var sc = g - 1.5 * bad - Math.abs(t - t0) * 0.012 - Math.abs(s) / 10 * 0.02 + med(v) * 0.001;
    if (!best || sc > best.sc) best = { sc: sc, c: c, az: cfg.az, tilt: t, h: H, dt: t - t0, ds: s, share: g, med: med(v), harm: bad, checked: ok.length };
  }
  return best;
};
P.fix = function (z) {
  var self = this, bs = some(z, 24), c0 = center(z), near = this.near(c0, 9000).slice(0, 25), out = { tried: near.length }, cand = [];
  near.forEach(function (x) {
    var by = {}; x.s.cells.forEach(function (c) { var o = C.angDiff(C.bearing(c, c0), c.az); if (!by[c.band] || o < by[c.band].o) by[c.band] = { c: c, o: o }; });
    Object.keys(by).forEach(function (k) { var c = by[k].c; if (by[k].o > 75 && x.d > 300) return; cand.push({ c: c, best: med(bs.map(function (b) { return self.lk(c, b).rx; })) + (self.bias[c.name] == null ? self.g : self.bias[c.name]), d: x.d }); });
  });
  cand.sort(function (a, b) { return b.best - a.best; }); cand = cand.slice(0, 6);
  // Theo cấu hình hiện tại đáng lẽ đã tốt mà đo vẫn yếu: nghi hỏng thiết bị hoặc cell đang tắt
  var meas = med(z.map(function (b) { return b.lvl == null ? -125 : b.lvl; })), top = null;
  near.slice(0, 6).forEach(function (x) {
    var hit = {}, v = med(bs.map(function (b) { var m = -200, q = null; x.s.cells.forEach(function (c) { var y = self.raw(c, b) + self.g; if (y > m) { m = y; q = c; } }); hit[q.name] = (hit[q.name] || 0) + 1; return m; }));
    if (!top || v > top.v) { var n = Object.keys(hit).sort(function (a, b) { return hit[b] - hit[a]; })[0]; top = { c: x.s.cells.filter(function (c) { return c.name === n; })[0], v: v, d: x.d, s: x.s }; }
  });
  if (top && this.nCal >= 5 && top.v - meas >= 15 && top.v >= -98) out.check = { c: top.c, pred: Math.round(top.v), meas: meas, seen: top.s.cells.some(function (c) { return self.served[c.name]; }) };
  out.top = top;
  var opts = [], mine = {}; z.forEach(function (b) { if (b.cell) mine[b.cell.name] = b.cell; }); var ds = Object.keys(mine).map(function (k) { return mine[k]; });
  // Băng tần khác của trạm gần đó đáng lẽ đã phủ tốt mà máy không dùng: xem tham số chuyển băng tần trước khi tốn công
  cand.forEach(function (x) { if (!ds.length || ds.some(function (q) { return cung(q, x.c); })) return; var v = bs.map(function (b) { return self.cur(x.c, b); }); opts.push({ kind: 'layer', cost: 0, c: x.c, share: share(v), med: med(v), harm: 0 }); });
  cand.forEach(function (x) { var b = self.tune(x.c, bs); if (b && b.share > 0 && (b.dt || b.ds)) { b.kind = 'tune'; b.cost = 1; opts.push(b); } });
  var done = {};
  cand.forEach(function (x) {
    var k = siteKey(x.c), s = self.sites[k]; if (done[k]) return; done[k] = 1;
    if (!s.cells.some(function (c) { return (F[c.band] || 9999) < 1500; })) {
      var v = bs.map(function (b) { var l = self.lk(x.c, b, null, 'L900'); return self.cur(x.c, b) + l.rx + pattern(l, 'L900', x.c.az, Math.min(self.tlt(x.c), 3)) - self.raw(x.c, b); });
      opts.push({ kind: 'band', cost: 2, c: x.c, share: share(v), med: med(v), harm: 0 });
    }
  });
  opts.sort(function (a, b) { return (b.share - b.harm - b.cost * 0.06) - (a.share - a.harm - a.cost * 0.06); });
  var good = opts.filter(function (x) { return x.share >= 0.7 && x.harm <= 0.1; }).sort(function (a, b) { return a.cost - b.cost || b.share - a.share; });
  if (good.length) { out.plan = good[0]; out.alt = good.filter(function (x) { return x.kind !== good[0].kind; })[0] || null; return out; }
  out.part = opts.filter(function (x) { return x.share >= 0.25 && x.harm <= 0.1; })[0] || null;
  out.site = this.newSite(z, bs, c0); return out;
};
/* Tìm chỗ dựng trạm mới: gần đường, tầm nhìn tốt tới vùng yếu, gần dân cư, ưu tiên vị trí đã có trong kế hoạch. */
P.newSite = function (z, bs, c0) {
  var self = this, T = this.T, best = null, R = 2500, cs = [], road = this.o.road, dan = true;
  (this.chosen = this.chosen || []).forEach(function (q) { if (C.dist(q, c0) <= 4000) cs.push({ lat: q.lat, lon: q.lon, plan: q.plan, same: q }); });
  var l = T ? T.spots(c0, R, road, 40) : [];
  if (!l.length) {        // tuyến đường không có cụm dân nào: vẫn phải sát đường công cộng
    dan = false; var k = Math.cos(c0.lat * D);
    for (var y = -R; y <= R; y += 270) for (var x = -R; x <= R; x += 270) { if (x * x + y * y > R * R) continue; var p = { lat: c0.lat + y / 111320, lon: c0.lon + x / 111320 / k }, g = road ? road(p, 190) : null; if (road && !g) continue; if (g) { var q = C.dest(g, C.bearing(g, p), Math.min(25, g.d)); p = { lat: q.lat, lon: q.lon, road: g }; } l.push(p); }
  }
  l.forEach(function (p) { (self.o.planned || []).forEach(function (q) { var d = C.dist(p, q); if (d <= 1000 && (!p.plan || d < p.pd)) { p.plan = q; p.pd = d; } }); cs.push(p); });
  cs.forEach(function (p) {
    if (!p.same) { if (self.near(p, 500)[0] || self.cot.some(function (c) { return Math.abs(c.lat - p.lat) < 0.005 && C.dist(c, p) <= 500; })) return; if (T && !T.has(p)) return; }
    var pop = T ? T.people(p, 500) : 0;
    [18, 36].forEach(function (h) { ['L1800', 'L900'].forEach(function (band) {
      var v = bs.map(function (b) { var l = link(T, p, h, band, b); return l.rx + pattern(l, band, null, 3) + self.g; }), g = share(v);
      var sc = g + Math.min(pop, 600) / 600 * 0.25 + (p.plan ? 0.15 : 0) + (p.same ? 0.25 : 0) - (h > 18 ? 0.12 : 0) - (band === 'L900' ? 0.1 : 0) + (tienDuong(p) - 1);
      if (!best || sc > best.sc) best = { sc: sc, lat: p.lat, lon: p.lon, plan: p.plan || null, same: p.same || null, h: h, band: band, share: g, med: med(v), pop: pop, dan: dan, road: p.same ? p.same.road : p.road };
    }); });
  });
  if (!best || best.share < 0.3) return null;
  if (best.same) { best.id = best.same.id; best.same.h = best.h = Math.max(best.h, best.same.h); best.same.used++; } else { best.id = this.chosen.length + 1; best.used = 1; this.chosen.push(best); }
  best.z = T && T.has(best) ? Math.round(T.at(best.lat, best.lon)) : null; best.pop2 = T ? T.people(best, 2000) : null; best.small = z.size < 400 && (best.pop || 0) < 80 && !best.plan;
  var n = this.near(best, 30000)[0]; best.near = n ? { d: n.d, c: n.s.cells[0] } : null; best.dz = n && best.z != null && T.has(n.s) ? best.z - Math.round(T.at(n.s.lat, n.s.lon)) : null;
  return best;
};

/* Chéo sector: đứng trước mặt sector này mà máy lại bắt sector kia của cùng trạm. */
P.crossed = function () {
  var self = this, M = {}, out = [];
  this.bins.forEach(function (b) {
    var c = b.cell; if (!c || c.az == null) return; var d = C.dist(c, b); if (d < 80 || d > 3000) return;
    var s = self.sites[siteKey(c)]; if (!s) return; var br = C.bearing(c, b);
    var l = s.cells.filter(function (x) { return x.band === c.band && x.node === c.node; }).map(function (x) { return { c: x, o: C.angDiff(br, x.az) }; }).sort(function (a, z) { return a.o - z.o; });
    if (l.length < 2 || l[0].o > 35 || l[1].o - l[0].o < 25) return;
    var k = siteKey(c) + '|' + c.band + '|' + c.node, m = M[k] = M[k] || { s: s, e: {} }, e = m.e[l[0].c.name] = m.e[l[0].c.name] || { c: l[0].c, n: 0, by: {} };
    e.n++; (e.by[c.name] = e.by[c.name] || { c: c, b: [] }).b.push(b);
  });
  Object.keys(M).forEach(function (k) {
    var m = M[k], bad = [];
    Object.keys(m.e).forEach(function (n) { var e = m.e[n], t = null; Object.keys(e.by).forEach(function (q) { if (!t || e.by[q].b.length > t.b.length) t = e.by[q]; }); if (e.n >= 4 && t.c !== e.c && t.b.length / e.n >= 0.7) bad.push({ want: e.c, got: t.c, b: t.b, n: e.n }); });
    if (!bad.length) return;
    var two = bad.filter(function (x) { return bad.some(function (y) { return y.want === x.got && y.got === x.want; }); });
    var bins = [].concat.apply([], bad.map(function (x) { return x.b; }));
    out.push({ type: 'cross', sure: two.length ? 2 : bad.length > 1 ? 2 : 1, mode: two.length ? 'swap' : bad.length > 2 ? 'turn' : 'one', site: m.s, pairs: two.length ? two : bad, bins: bins, pos: center(bins), size: 0 });
  });
  return out;
};
/* Overshoot: máy bắt trạm xa trong khi có ít nhất 3 trạm gần hơn hẳn. */
P.overshoot = function () {
  var self = this, by = {}, out = [];
  this.bins.forEach(function (b) {
    var c = b.cell; if (!c || c.az == null) return; var d = C.dist(c, b); if (d < 2000) return;
    var n = self.near(b, d * 0.6).filter(function (x) { return x.s.cells.some(function (q) { return C.angDiff(C.bearing(q, b), q.az) <= 65; }); });
    if (n.length >= 3) { b.closer = n; (by[c.name] = by[c.name] || []).push(b); }
  });
  Object.keys(by).forEach(function (k) {
    clusters(by[k]).forEach(function (z) {
      if (z.length < 4) return; var c = z[0].cell, bs = some(z, 24), p = center(z), loc = null, d = med(z.map(function (b) { return C.dist(c, b); }));
      self.near(p, d * 0.6).forEach(function (x) { x.s.cells.forEach(function (q) { var v = med(bs.map(function (b) { return self.pred(q, b); })); if (!loc || v > loc.v) loc = { c: q, v: v, d: x.d }; }); });
      var inZ = new Set(z), t0 = self.tlt(c), ok = some((self.served[c.name] || []).filter(function (b) { return !inZ.has(b) && !b.closer && b.srv >= WEAK; }), 40), pick = null;
      for (var t = t0 + 1; t <= Math.min(12, t0 + 6) && !pick; t++) {
        var cfg = { az: c.az, tilt: t, h: self.hgt(c) }, drop = med(bs.map(function (b) { return b.srv - self.after(c, b, cfg); })), harm = ok.length ? ok.filter(function (b) { return self.after(c, b, cfg) < WEAK; }).length / ok.length : 0;
        if (harm > 0.1) break; if (drop >= 6) pick = { tilt: t, dt: t - t0, drop: drop, checked: ok.length };
      }
      out.push({ type: 'over', c: c, d: d, n: med(z.map(function (b) { return b.closer.length; })), local: loc, tilt: pick, bins: z, pos: p, size: z.size, lvl: med(z.map(function (b) { return b.srv; })) });
    });
  });
  return out;
};
/* Nhiễu chồng lấn: sóng khoẻ mà SINR thấp. */
P.noisy = function () {
  var self = this, l = this.bins.filter(function (b) { return b.lvl != null && b.lvl >= -100 && b.snr != null && b.snr <= 3 && b.cell; });
  return clusters(l).filter(function (z) { return z.length >= 4; }).map(function (z) {
    var n = {}, main = {}, p = center(z), bs = some(z, 24); z.forEach(function (b) { main[b.cell.name] = main[b.cell.name] || { c: b.cell, n: 0 }; main[b.cell.name].n++; Object.keys(b.nb).forEach(function (k) { var v = med(b.nb[k].l); if (v >= b.lvl - 6 && cung(b.nb[k].c, b.cell)) (n[k] = n[k] || { c: b.nb[k].c, n: 0 }).n++; }); });
    var top = Object.keys(main).map(function (k) { return main[k]; }).sort(function (a, b) { return b.n - a.n; })[0].c, riv = Object.keys(n).map(function (k) { return n[k]; }).filter(function (x) { return x.c !== top; }), seen = riv.length > 0;
    if (!seen) self.near(p, 6000).forEach(function (x) { x.s.cells.forEach(function (q) { if (q === top || !cung(q, top)) return; var v = med(bs.map(function (b) { return self.pred(q, b); })); if (v >= med(bs.map(function (b) { return b.lvl; })) - 6) riv.push({ c: q, n: v }); }); });
    riv.sort(function (a, b) { return b.n - a.n; }); riv = riv.slice(0, 3).map(function (x) { return x.c; });
    return { type: 'noise', c: top, riv: riv, seen: seen, mod3: riv.filter(function (q) { return q.pci != null && top.pci != null && q.pci % 3 === top.pci % 3; }), bins: z, pos: p, size: z.size, lvl: med(z.map(function (b) { return b.lvl; })), snr: med(z.map(function (b) { return b.snr; })) };
  });
};
/* Chạy từng bước ngắn, gọi lại tiến độ để giao diện không đứng. */
P.run = function (tick) {
  var self = this, zs = clusters(this.bins.filter(function (b) { return b.weak; })).filter(function (z) { var n = 0; z.forEach(function (b) { n += b.n; }); return (self.o.it && n >= 5) || z.length >= 3 || (z.length >= 2 && n >= 8); }), out = [], i = 0;
  zs.sort(function (a, b) { return b.length - a.length; }); var cut = Math.max(0, zs.length - 60); zs = zs.slice(0, 60);
  return new Promise(function (ok, no) {
    (function step() {
      try {
        if (i < zs.length) {
          var z = zs[i++], h = z.filter(function (b) { return b.hole; }).length / z.length, p = center(z), srv = {};
          z.forEach(function (b) { if (b.cell) { srv[b.cell.name] = srv[b.cell.name] || { c: b.cell, n: 0 }; srv[b.cell.name].n++; } });
          out.push({ type: h >= 0.3 ? 'hole' : 'weak', bins: z, pos: p, size: z.size, lvl: med(z.filter(function (b) { return b.lvl != null; }).map(function (b) { return b.lvl; })), lost: z.filter(function (b) { return b.lvl == null; }).length / z.length,
            srv: Object.keys(srv).map(function (k) { return srv[k]; }).sort(function (a, b) { return b.n - a.n; }).map(function (x) { return x.c; }), pop: self.T ? self.T.people(p, Math.max(500, z.size / 2 + 300)) : null, fix: self.fix(z) });
          if (tick) tick(i, zs.length); setTimeout(step, 0); return;
        }
        out = out.concat(self.crossed(), self.overshoot(), self.noisy());
        var W = { hole: 3, cross: 2.6, weak: 1.6, over: 1.4, noise: 1.2 };
        out.forEach(function (x) { x.score = W[x.type] * Math.sqrt(x.bins.length) * (1 + Math.min(1, (x.pop || 0) / 800)); }); out.sort(function (a, b) { return b.score - a.score; });
        ok({ items: out, bins: self.bins.length, cut: cut, g: self.g, err: self.err, nCal: self.nCal });
      } catch (e) { no(e); }
    })();
  });
};
root.Opt = { cung: cung, tienDuong: tienDuong, Terrain: Terrain, Optimizer: Optimizer, link: link, pattern: pattern, obstruct: obstruct, binning: binning, clusters: clusters, moran: mor, WEAK: WEAK, HOLE: HOLE, GOAL: GOAL };
if (typeof module !== 'undefined') module.exports = root.Opt;
})(typeof window !== 'undefined' ? window : globalThis);
