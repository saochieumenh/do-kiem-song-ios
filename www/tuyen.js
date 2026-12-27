/* Tự vạch tuyến đo quanh nhà khách theo mạng đường trong bản đồ có sẵn. Bản đồ đã giản lược nên phải nối lại các ngã ba, ngã tư trước.
   duong: [{cls, name, p: [[x, y], …]}] tính bằng mét, gốc toạ độ ở nhà khách. */
(function (root) {
'use strict';
var NOI = 12, DOAN = 45, R1 = 130, R2 = 280, XA = 500, HE = { trunk: 1.1, primary: 1, secondary: 1, tertiary: 1, unclassified: 1, residential: 1, service: 1.5, track: 3.5 };
var XE = { oto: /^(trunk|primary|secondary|tertiary|unclassified|residential)$/, may: /^(trunk|primary|secondary|tertiary|unclassified|residential|service|track)$/ };

/* Mạng đường: nút và cạnh, mỗi cạnh dài tối đa 45 m. */
function mang(duong, xe, tam) {
  var S = [], grid = {}, N = [], K = {}, g = { x: [], y: [], ke: [] }; tam = tam || 1100;
  duong.forEach(function (d, id) {
    if (!XE[xe].test(d.cls)) return; for (var i = 0; i < d.p.length - 1; i++) { var a = d.p[i], b = d.p[i + 1]; if (Math.max(a[0], b[0]) < -tam || Math.min(a[0], b[0]) > tam || Math.max(a[1], b[1]) < -tam || Math.min(a[1], b[1]) > tam) continue; S.push({ a: a, b: b, c: d.cls, n: d.name, id: id, da: i === 0, db: i === d.p.length - 2, cat: [] }); }
  });
  function o(s, m, f) { for (var x = Math.floor((Math.min(s.a[0], s.b[0]) - m) / 60); x <= Math.floor((Math.max(s.a[0], s.b[0]) + m) / 60); x++) for (var y = Math.floor((Math.min(s.a[1], s.b[1]) - m) / 60); y <= Math.floor((Math.max(s.a[1], s.b[1]) + m) / 60); y++) f(x + ',' + y); }
  S.forEach(function (s, i) { o(s, 0, function (k) { (grid[k] = grid[k] || []).push(i); }); });
  function gan(s, m) { var t = {}; o(s, m, function (k) { (grid[k] || []).forEach(function (i) { t[i] = 1; }); }); return Object.keys(t).map(Number); }
  function nut(x, y) { var k = Math.round(x) + ',' + Math.round(y); if (k in K) return K[k]; K[k] = g.x.length; g.x.push(x); g.y.push(y); g.ke.push([]); return K[k]; }
  function canh(u, v, c, n) { if (u === v) return; var d = Math.hypot(g.x[u] - g.x[v], g.y[u] - g.y[v]); if (g.ke[u].some(function (e) { return e.v === v; })) return; g.ke[u].push({ v: v, d: d, c: c, n: n }); g.ke[v].push({ v: u, d: d, c: c, n: n }); }
  var noi = [];
  S.forEach(function (s, i) {
    gan(s, NOI).forEach(function (j) {
      var q = S[j]; if (j === i) return; var dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], L2 = dx * dx + dy * dy || 1;
      [[s.da, s.a], [s.db, s.b]].forEach(function (e) {        // đầu đường chạm vào thân đường khác
        if (!e[0]) return; var t = ((e[1][0] - q.a[0]) * dx + (e[1][1] - q.a[1]) * dy) / L2; t = Math.max(0, Math.min(1, t)); var x = q.a[0] + t * dx, y = q.a[1] + t * dy; if (Math.hypot(x - e[1][0], y - e[1][1]) > NOI) return; q.cat.push([t, x, y]); noi.push([e[1], [x, y], s.c, s.n]);
      });
      if (j > i && s.id !== q.id) {        // hai đường cắt nhau
        var ex = s.b[0] - s.a[0], ey = s.b[1] - s.a[1], D = ex * dy - ey * dx; if (Math.abs(D) < 1e-6) return; var fx = q.a[0] - s.a[0], fy = q.a[1] - s.a[1], u = (fx * dy - fy * dx) / D, v = (fx * ey - fy * ex) / D;
        if (u > 0 && u < 1 && v > 0 && v < 1) { var p = [s.a[0] + u * ex, s.a[1] + u * ey]; s.cat.push([u, p[0], p[1]]); q.cat.push([v, p[0], p[1]]); }
      }
    });
  });
  S.forEach(function (s) {
    var l = [[0, s.a[0], s.a[1]]].concat(s.cat.sort(function (a, b) { return a[0] - b[0]; }), [[1, s.b[0], s.b[1]]]);
    for (var i = 0; i < l.length - 1; i++) { var a = l[i], b = l[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[1] - a[1], b[2] - a[2]) / DOAN)), u = nut(a[1], a[2]); for (var k = 1; k <= n; k++) { var v = nut(a[1] + (b[1] - a[1]) * k / n, a[2] + (b[2] - a[2]) * k / n); canh(u, v, s.c, s.n); u = v; } }
  });
  noi.forEach(function (e) { canh(nut(e[0][0], e[0][1]), nut(e[1][0], e[1][1]), e[2], e[3]); });
  return g;
}
/* Đường đi rẻ nhất từ nút s tới mọi nút; đoạn đã đi rồi bị tính đắt hơn để tuyến ít lặp lại. */
function tim(g, s, da) {
  var n = g.x.length, D = new Float64Array(n).fill(1e18), T = new Int32Array(n).fill(-1), M = new Float64Array(n), H = [[0, s]]; D[s] = 0;
  while (H.length) {
    var t = H[0], z = H.pop(), i = 0; if (H.length) { H[0] = z; for (;;) { var c = i * 2 + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= H[i][0]) break; var w = H[c]; H[c] = H[i]; H[i] = w; i = c; } }
    var u = t[1]; if (t[0] > D[u]) continue;
    for (var k = 0; k < g.ke[u].length; k++) { var e = g.ke[u][k], v = t[0] + e.d * HE[e.c] * (da[u < e.v ? u + '_' + e.v : e.v + '_' + u] ? 1.8 : 1); if (v < D[e.v]) { D[e.v] = v; T[e.v] = u; M[e.v] = M[u] + e.d; H.push([v, e.v]); for (i = H.length - 1; i && H[(i - 1) >> 1][0] > H[i][0]; i = (i - 1) >> 1) { w = H[i]; H[i] = H[(i - 1) >> 1]; H[(i - 1) >> 1] = w; } } }
  }
  return { D: D, T: T, M: M };
}
function vung(x, y) { var d = Math.hypot(x, y); if (d < 40 || d > R2) return null; return (d > R1 ? 8 : 0) + Math.floor(((Math.atan2(x, y) * 180 / Math.PI + 382.5) % 360) / 45); }
/* Tuyến đi từ chỗ đường gần nhà nhất, qua các hướng có đường quanh nhà rồi quay về. dai: chiều dài tối đa, mét. */
function vach(duong, o) {
  o = o || {}; var xe = o.xe || 'may', max = o.dai || 1200, g = mang(duong, xe), n = g.x.length, s = -1, i, ds = 1e9; if (!n) return null;
  var co = {}, tu = new Int32Array(n).fill(-1);
  // bỏ các mẩu đường rời không nối với mạng: chọn nút gần nhà nhất thuộc cụm đủ dài
  var cum = []; for (i = 0; i < n; i++) if (tu[i] < 0) { var q = [i], L = 0; tu[i] = cum.length; while (q.length) { var u = q.pop(); g.ke[u].forEach(function (e) { L += e.d / 2; if (tu[e.v] < 0) { tu[e.v] = cum.length; q.push(e.v); } }); } cum.push(L); }
  for (i = 0; i < n; i++) { if (cum[tu[i]] < 250 || !g.ke[i].length) continue; var d = Math.hypot(g.x[i], g.y[i]) + (g.ke[i].every(function (e) { return e.c === 'track'; }) ? 60 : 0); if (d < ds) { ds = d; s = i; } }
  if (s < 0 || Math.hypot(g.x[s], g.y[s]) > XA) return null;
  var xa = Math.hypot(g.x[s], g.y[s]), tx = 0, ty = 0; if (xa > 100) { tx = g.x[s]; ty = g.y[s]; }       // nhà ở sâu trong ngõ: lấy đầu đường làm tâm vùng đo
  function o8(k) { return vung(g.x[k] - tx, g.y[k] - ty); }
  for (i = 0; i < n; i++) if (tu[i] === tu[s]) { var v = o8(i); if (v != null) (co[v] = co[v] || []).push(i); }
  var can = Object.keys(co).length, da = {}, di = [s], len = 0, cur = s, xong = {}; if (o8(s) != null) xong[o8(s)] = 1;
  function toi(r, t) { var p = []; for (var x = t; x !== cur; x = r.T[x]) p.push(x); p.reverse().forEach(function (x) { var u = di[di.length - 1]; da[u < x ? u + '_' + x : x + '_' + u] = 1; len += Math.hypot(g.x[u] - g.x[x], g.y[u] - g.y[x]); di.push(x); var v = o8(x); if (v != null) xong[v] = 1; }); cur = t; }
  for (var vong = 0; vong < 40; vong++) {
    var r = tim(g, cur, da), ve = cur === s ? r : tim(g, s, da), best = null, bs = 0;
    Object.keys(co).forEach(function (v) { if (xong[v]) return; co[v].forEach(function (k) { if (r.D[k] > 1e17 || len + r.M[k] + ve.M[k] > max * 0.95) return; var p = Math.hypot(g.x[k] - tx, g.y[k] - ty), m = v < 8 ? 1.5 : p >= 170 && p <= 240 ? 1.15 : 1, z = m / (r.D[k] + 80 + ve.D[k] * 0.15); if (z > bs) { bs = z; best = k; } }); });
    if (best == null) break; toi(r, best);
  }
  if (di.length < 2) return null; if (cur !== s) toi(tim(g, cur, da), s);
  var lo = {}, ten = {}; for (i = 1; i < di.length; i++) { var e = g.ke[di[i - 1]].filter(function (e) { return e.v === di[i]; })[0]; lo[e.c] = (lo[e.c] || 0) + e.d; if (e.n) ten[e.n] = (ten[e.n] || 0) + e.d; }
  return { p: di.map(function (k) { return [g.x[k], g.y[k]]; }), dai: len, xa: xa, phu: Object.keys(xong).length, can: can, lo: lo, ten: Object.keys(ten).sort(function (a, b) { return ten[b] - ten[a]; }) };
}
root.Tuyen = { vach: vach, mang: mang }; if (typeof module !== 'undefined') module.exports = root.Tuyen;
})(typeof window !== 'undefined' ? window : globalThis);
