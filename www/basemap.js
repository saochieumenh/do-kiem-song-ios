/* Bản đồ cả Việt Nam nằm sẵn trong máy (thư mục bd), vẽ được khi không có mạng.
   Ba mức: 0 = tổng quan cả nước, 1 = ô mức 8 cho lúc phóng 10-11, 2 = ô mức 11 có đủ mọi đường. Chỉ nạp ô đang xem. */
(function () {
'use strict';
//            màu ruột    viền       bề rộng ở mức phóng 10, 13, 16, 19   hiện từ mức
var STYLE = {
  trunk:        ['#f3a93c', '#b8730f', [2.2, 4, 9, 20], 6], primary: ['#f8cf6a', '#bd9427', [1.8, 3.4, 8, 18], 8],
  secondary:    ['#fff', '#8d9aa5', [1.2, 2.8, 7, 16], 9], tertiary: ['#fff', '#9aa6b0', [0.9, 2.2, 6, 14], 10],
  unclassified: ['#fff', '#aab4bd', [0.6, 1.5, 5, 12], 12], residential: ['#fff', '#b4bdc5', [0.4, 1, 4.4, 11], 13],
  track:        ['#fff', '#c3bcae', [0.3, 0.7, 2.4, 6], 14], rail: ['#7b8794', null, [0.8, 1.4, 2.5, 4], 9],
  service:      ['#fff', '#c3cad0', [0.3, 0.7, 2.6, 7], 15],
  river:        ['#9cc6df', null, [1, 2, 4, 9], 8], stream: ['#b4d5e6', null, [0.5, 1, 2, 4], 12], water: ['#aed3e6', null, null, 4],
  commune:      ['#a98fbe', null, [0.6, 1, 1.6, 2.5], 10], province: ['#8f6bb0', null, [1.4, 2.2, 3.2, 5], 6]
};
var ORDER = ['water', 'stream', 'river', 'commune', 'province', 'track', 'service', 'residential', 'unclassified', 'rail', 'tertiary', 'secondary', 'primary', 'trunk'];
function width(a, z) { var s = [10, 13, 16, 19]; if (z <= 10) return a[0] * Math.max(0.35, 1 - (10 - z) * 0.17); for (var i = 1; i < 4; i++) if (z <= s[i]) return a[i - 1] + (a[i] - a[i - 1]) * (z - s[i - 1]) / 3; return a[3]; }
var LEVEL = [{ z: 0, g: 256 }, { z: 8, g: 4096 }, { z: 11, g: 16384 }];      // g: số ô của lưới tra nhanh trên một chiều
function levelOf(z) { return z < 10 ? 0 : z < 12 ? 1 : 2; }

function decode(buf, G) {
  var dv = new DataView(buf), hl = dv.getUint32(0, true), u = new Uint8Array(buf), h = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + hl)));
  var n = h.n, xy = new Float64Array(h.pts * 2), start = new Uint32Array(n + 1), cls = new Uint8Array(n), nm = new Uint16Array(n), box = new Float64Array(n * 4), grid = new Map();
  var p = 4 + hl, k = 0, px = 0, py = 0;
  function uv() { var r = 0, m = 1, c; do { c = u[p++]; r += (c & 127) * m; m *= 128; } while (c & 128); return r; }
  function sv() { var v = uv(); return v % 2 ? -(v + 1) / 2 : v / 2; }
  for (var i = 0; i < n; i++) {
    cls[i] = u[p++]; nm[i] = uv(); var c = uv(), x = px += sv(), y = py += sv(), a = 9, b = 9, d = -9, e = -9; start[i] = k;
    for (var j = 0; j < c; j++) {
      if (j) { x += sv(); y += sv(); }
      var s = Math.sin(y / h.unit * Math.PI / 180), mx = x / h.unit / 360 + 0.5, my = 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
      xy[k * 2] = mx; xy[k * 2 + 1] = my; k++; if (mx < a) a = mx; if (mx > d) d = mx; if (my < b) b = my; if (my > e) e = my;
    }
    box.set([a, b, d, e], i * 4);
    for (var gx = Math.floor(a * G); gx <= Math.floor(d * G); gx++) for (var gy = Math.floor(b * G); gy <= Math.floor(e * G); gy++) { var q = gx * 65536 + gy, l = grid.get(q); if (!l) grid.set(q, l = []); l.push(i); }
  }
  start[n] = k;
  return { h: h, xy: xy, start: start, cls: cls, nm: nm, box: box, grid: grid, G: G };
}
/* Kho mảnh bản đồ: giữ 24 mảnh dùng gần nhất. */
var store = new Map(), root = 'bd/';
function chunk(lv, x, y) {
  var k = lv + '/' + x + '_' + y, e = store.get(k); if (e) { store.delete(k); store.set(k, e); return e; }
  function goc() { return fetch(root + k + '.bin').then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(function (b) { return e.d = decode(b, LEVEL[lv].g); }); }
  e = (window.MapUpdate ? MapUpdate.get(k) : Promise.resolve(null)).then(function (b) { return b ? e.d = decode(b, LEVEL[lv].g) : goc(); }).catch(goc).catch(function () { return e.d = null; });
  store.set(k, e); if (store.size > 24) store.forEach(function (v, q) { if (store.size > 24 && q !== '0/0_0' && q !== k) store.delete(q); });
  return e;
}
function chunksIn(lv, x0, y0, x1, y1) { var n = Math.pow(2, LEVEL[lv].z), o = []; for (var x = Math.floor(x0 * n); x <= Math.floor(x1 * n); x++) for (var y = Math.floor(y0 * n); y <= Math.floor(y1 * n); y++) o.push([lv, x, y]); return o; }

window.BaseMap = L.GridLayer.extend({
  options: { maxZoom: 20, minZoom: 6, pane: 'tilePane', zIndex: 1, attribution: '© OpenStreetMap contributors, Overture Maps', updateWhenZooming: false, keepBuffer: 1 },
  /* Mảnh ảnh bản đồ luôn nằm gọn trong một mảnh dữ liệu. */
  createTile: function (c, done) {
    var t = document.createElement('canvas'), lv = levelOf(c.z), s = Math.pow(2, c.z - LEVEL[lv].z), self = this;
    chunk(lv, Math.floor(c.x / s), Math.floor(c.y / s)).then(function (D) { self.paint(t, c, D); done(null, t); });
    return t;
  },
  paint: function (t, c, D) {
    var r = Math.min(window.devicePixelRatio || 1, 2), S = 256; t.width = t.height = S * r;
    var g = t.getContext('2d'); g.scale(r, r); g.fillStyle = '#eef1ea'; g.fillRect(0, 0, S, S); if (!D) return t;
    var N = Math.pow(2, c.z), pad = 12 / S / N, x0 = c.x / N, y0 = c.y / N, x1 = x0 + 1 / N, y1 = y0 + 1 / N, k = S * N, by = {}, seen = new Set();
    for (var gx = Math.floor((x0 - pad) * D.G); gx <= Math.floor((x1 + pad) * D.G); gx++) for (var gy = Math.floor((y0 - pad) * D.G); gy <= Math.floor((y1 + pad) * D.G); gy++) {
      var l = D.grid.get(gx * 65536 + gy); if (!l) continue;
      for (var i = 0; i < l.length; i++) {
        var f = l[i], cn = D.h.cls[D.cls[f]]; if (c.z < STYLE[cn][3]) { continue; }
        if (seen.has(f)) continue; seen.add(f);
        var b = f * 4; if (D.box[b] > x1 + pad || D.box[b + 2] < x0 - pad || D.box[b + 1] > y1 + pad || D.box[b + 3] < y0 - pad) continue;
        (by[cn] = by[cn] || []).push(f);
      }
    }
    g.lineCap = g.lineJoin = 'round';
    function path(list) {
      g.beginPath();
      list.forEach(function (f) { for (var a = D.start[f], e = D.start[f + 1], j = a; j < e; j++) { var x = (D.xy[j * 2] - x0) * k, y = (D.xy[j * 2 + 1] - y0) * k; j === a ? g.moveTo(x, y) : g.lineTo(x, y); } });
    }
    [0, 1].forEach(function (pass) {
      ORDER.forEach(function (cn) {
        var s = STYLE[cn], list = by[cn]; if (!list) return;
        if (cn === 'water') { if (!pass) { path(list); g.fillStyle = s[0]; g.fill('evenodd'); } return; }
        var w = width(s[2], c.z); g.setLineDash(cn === 'commune' || cn === 'province' ? [7, 4, 2, 4] : []);
        if (!s[1]) { if (!pass) { path(list); g.strokeStyle = s[0]; g.lineWidth = w; g.stroke(); } return; }
        if (w < 1.8) { if (pass) { path(list); g.strokeStyle = s[1]; g.lineWidth = w; g.stroke(); } return; }   // quá mảnh: chỉ vẽ một nét
        path(list); g.strokeStyle = pass ? s[0] : s[1]; g.lineWidth = pass ? w : w + 1.4; g.stroke();
      });
    });
    return t;
  }
});

/* Nhãn địa danh và tên đường: một lớp canvas vẽ lại sau mỗi lần di chuyển, tự bỏ nhãn đè nhau. */
window.BaseLabels = L.Layer.extend({
  onAdd: function (m) { this._map = m; this.c = L.DomUtil.create('canvas', 'leaflet-zoom-hide', m.getPane('labels')); m.on('moveend resize', this.draw, this); this.draw(); },
  onRemove: function (m) { m.off('moveend resize', this.draw, this); this.c.remove(); this.c = null; },
  draw: function () {
    var self = this, m = this._map, z = m.getZoom(), b = m.getPixelBounds(), k = 256 * Math.pow(2, z), my = this.turn = (this.turn || 0) + 1;
    var l = z < 11 ? [] : chunksIn(levelOf(z), b.min.x / k, b.min.y / k, b.max.x / k, b.max.y / k).map(function (a) { return chunk(a[0], a[1], a[2]); });
    Promise.all([chunk(0, 0, 0)].concat(l)).then(function (d) { if (my === self.turn && self.c && d[0]) self.paint(d[0], d.slice(1).filter(Boolean)); });
  },
  paint: function (D, near) {
    var m = this._map;
    var s = m.getSize(), r = Math.min(window.devicePixelRatio || 1, 2), z = m.getZoom(), c = this.c, o = m.getPixelBounds().min, k = 256 * Math.pow(2, z), used = [];
    L.DomUtil.setPosition(c, m.containerPointToLayerPoint([0, 0])); c.width = s.x * r; c.height = s.y * r; c.style.width = s.x + 'px'; c.style.height = s.y + 'px';
    var g = c.getContext('2d'); g.scale(r, r); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    function free(x, y, w, h) { for (var i = 0; i < used.length; i++) { var q = used[i]; if (Math.abs(q[0] - x) < (q[2] + w) / 2 && Math.abs(q[1] - y) < (q[3] + h) / 2) return false; } used.push([x, y, w, h]); return true; }
    var MINZ = [5, 9, 11, 12, 13], SIZE = [16, 14, 13, 12, 11.5];
    if (!D.lm) D.lm = D.h.labels.map(function (l) { var n = Math.sin(l[2] * Math.PI / 180); return [l[1] / 360 + 0.5, 0.5 - Math.log((1 + n) / (1 - n)) / (4 * Math.PI)]; });
    D.h.labels.forEach(function (l, i) {
      if (z < MINZ[l[3]]) return; var q = { x: D.lm[i][0] * k - o.x, y: D.lm[i][1] * k - o.y }; if (q.x < -40 || q.y < -10 || q.x > s.x + 40 || q.y > s.y + 10) return;
      g.font = (l[3] < 3 ? '600 ' : '') + SIZE[l[3]] + 'px Roboto,-apple-system,sans-serif'; if (!free(q.x, q.y, g.measureText(l[0]).width + 12, 20)) return;
      g.strokeStyle = '#ffffffd9'; g.lineWidth = 3.5; g.strokeText(l[0], q.x, q.y); g.fillStyle = l[3] === 2 ? '#6b4a86' : '#2c3a47'; g.fillText(l[0], q.x, q.y);
    });
    if (z < 11) return;
    g.font = '600 11px Roboto,-apple-system,sans-serif';
    var x0 = o.x / k, y0 = o.y / k, x1 = (o.x + s.x) / k, y1 = (o.y + s.y) / k, best = [];
    near.forEach(function (D) { var done = {}; for (var gx = Math.floor(x0 * D.G); gx <= Math.floor(x1 * D.G); gx++) for (var gy = Math.floor(y0 * D.G); gy <= Math.floor(y1 * D.G); gy++) (D.grid.get(gx * 65536 + gy) || []).forEach(function (f) {
      var cn = D.h.cls[D.cls[f]]; if (!D.nm[f] || done[f] || cn === 'water' || cn === 'commune') return; done[f] = 1;
      if (z < ({ trunk: 11, primary: 12, secondary: 13, tertiary: 14 }[cn] || 16)) return;
      for (var j = D.start[f]; j < D.start[f + 1] - 1; j++) {    // đoạn thẳng dài nhất đang nằm trong màn hình
        var ax = D.xy[j * 2] * k - o.x, ay = D.xy[j * 2 + 1] * k - o.y, bx = D.xy[j * 2 + 2] * k - o.x, by = D.xy[j * 2 + 3] * k - o.y, mx = (ax + bx) / 2, my = (ay + by) / 2;
        if (mx < 0 || my < 0 || mx > s.x || my > s.y) continue;
        best.push([Math.hypot(bx - ax, by - ay), mx, my, Math.atan2(by - ay, bx - ax), D.h.names[D.nm[f]], cn === 'river' || cn === 'stream' ? 1 : 0, D.cls[f]]);
      }
    }); });
    best.sort(function (a, b) { return a[6] - b[6] || b[0] - a[0]; });
    var cnt = {}; best.forEach(function (b) {
      var w = g.measureText(b[4]).width; if ((cnt[b[4]] || 0) >= 2 || b[0] < w * 0.35) return; var a = b[3]; if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI;
      if (!free(b[1], b[2], Math.abs(Math.cos(a)) * w + 16, Math.abs(Math.sin(a)) * w + 16)) return; cnt[b[4]] = (cnt[b[4]] || 0) + 1;
      g.save(); g.translate(b[1], b[2]); g.rotate(a); g.strokeStyle = '#ffffffe6'; g.lineWidth = 3; g.strokeText(b[4], 0, 0); g.fillStyle = b[5] ? '#2f6f94' : '#4a4032'; g.fillText(b[4], 0, 0); g.restore();
    });
  }
});

/* Dùng cho mục Tối ưu: nạp trước các mảnh quanh vùng đo, rồi hỏi đường gần nhất và địa danh. */
function merc(p) { var n = Math.sin(p.lat * Math.PI / 180); return { x: p.lon / 360 + 0.5, y: 0.5 - Math.log((1 + n) / (1 - n)) / (4 * Math.PI) }; }
var held = {}, top = null;
window.MapData = {
  load: function (pts, m) {
    var want = {}; pts.forEach(function (p) { var c = merc(p), r = m / 40075017 / Math.cos(p.lat * Math.PI / 180); chunksIn(2, c.x - r, c.y - r, c.x + r, c.y + r).forEach(function (a) { want[a[1] + '_' + a[2]] = a; }); });
    var k = Object.keys(want).slice(0, 60); held = {};
    return Promise.all([chunk(0, 0, 0).then(function (d) { top = d; })].concat(k.map(function (q) { return chunk(2, want[q][1], want[q][2]).then(function (d) { held[q] = d; }); })));
  },
  free: function () { held = {}; },
  /* Đường công cộng gần nhất trong m mét (không tính đường mòn, đường rẫy, ngõ riêng). Trả về điểm trên đường, loại và tên đường. */
  road: function (p, m, lon) {      // lon: chỉ tính đường chính, từ đường liên xã trở lên
    var c = merc(p), x = c.x, y = c.y, u = 40075017 * Math.cos(p.lat * Math.PI / 180), r = m / u, B = held[Math.floor(x * 2048) + '_' + Math.floor(y * 2048)], best = null, bd = r * r; if (!B) return null;
    for (var gx = Math.floor((x - r) * B.G); gx <= Math.floor((x + r) * B.G); gx++) for (var gy = Math.floor((y - r) * B.G); gy <= Math.floor((y + r) * B.G); gy++) {
      var l = B.grid.get(gx * 65536 + gy) || [];
      for (var i = 0; i < l.length; i++) {
        var f = l[i], b = f * 4; if (B.box[b] > x + r || B.box[b + 2] < x - r || B.box[b + 1] > y + r || B.box[b + 3] < y - r || !(lon ? /^(trunk|primary|secondary|tertiary)$/ : /^(trunk|primary|secondary|tertiary|unclassified|residential)$/).test(B.h.cls[B.cls[f]])) continue;
        for (var j = B.start[f]; j < B.start[f + 1] - 1; j++) {
          var ax = B.xy[j * 2] - x, ay = B.xy[j * 2 + 1] - y, dx = B.xy[j * 2 + 2] - x - ax, dy = B.xy[j * 2 + 3] - y - ay, t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))), ux = ax + t * dx, uy = ay + t * dy, d = ux * ux + uy * uy;
          if (d < bd) { bd = d; best = { x: x + ux, y: y + uy, f: f }; }
        }
      }
    }
    return best && { d: Math.sqrt(bd) * u, lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * best.y))) * 180 / Math.PI, lon: (best.x - 0.5) * 360, cls: B.h.cls[B.cls[best.f]], name: B.h.names[B.nm[best.f]] || '' };
  },
  /* Mọi đường trong m mét quanh p, toạ độ mét với gốc ở p. Mảnh cạnh nhau có phần chồng, nên mỗi mảnh chỉ lấy đường của riêng nó. */
  duong: function (p, m) {
    var c = merc(p), u = 40075017 * Math.cos(p.lat * Math.PI / 180), r = m / u, o = [];
    Object.keys(held).forEach(function (q) {
      var B = held[q]; if (!B) return; var cx = +q.split('_')[0], cy = +q.split('_')[1];
      for (var f = 0; f < B.h.n; f++) {
        var b = f * 4; if (B.box[b] > c.x + r || B.box[b + 2] < c.x - r || B.box[b + 1] > c.y + r || B.box[b + 3] < c.y - r || !/^(trunk|primary|secondary|tertiary|unclassified|residential|service|track)$/.test(B.h.cls[B.cls[f]])) continue;
        var l = null; for (var j = B.start[f]; j < B.start[f + 1]; j++) {
          var x = B.xy[j * 2], y = B.xy[j * 2 + 1], last = j === B.start[f + 1] - 1, trong = !last && Math.floor((x + B.xy[j * 2 + 2]) * 1024) === cx && Math.floor((y + B.xy[j * 2 + 3]) * 1024) === cy;
          if (l) l.p.push([(x - c.x) * u, (c.y - y) * u]); if (trong && !l) { l = { cls: B.h.cls[B.cls[f]], name: B.h.names[B.nm[f]] || '', p: [[(x - c.x) * u, (c.y - y) * u]] }; o.push(l); } if (!trong) l = null;
        }
      }
    });
    return o;
  },
  /* Ảnh bản đồ cho báo cáo: khung w x h điểm vừa đủ chứa các điểm pts. Trả về {cv, xy(điểm)}; cv lớn gấp đôi khung. */
  anh: function (pts, w, h, le) {
    var c = pts.map(merc), x0 = 1, y0 = 1, x1 = 0, y1 = 0, z = 17; c.forEach(function (p) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); });
    while (z > 7 && ((x1 - x0) * 256 * Math.pow(2, z) > w - 2 * le || (y1 - y0) * 256 * Math.pow(2, z) > h - 2 * le)) z--;
    var k = 256 * Math.pow(2, z), o = { x: (x0 + x1) / 2 * k - w / 2, y: (y0 + y1) / 2 * k - h / 2 }, cv = document.createElement('canvas'), g = cv.getContext('2d'), lv = levelOf(z), s = Math.pow(2, z - LEVEL[lv].z), viec = []; cv.width = w * 2; cv.height = h * 2; g.scale(2, 2);
    for (var tx = Math.floor(o.x / 256); tx <= Math.floor((o.x + w) / 256); tx++) for (var ty = Math.floor(o.y / 256); ty <= Math.floor((o.y + h) / 256); ty++) (function (q) {
      viec.push(chunk(lv, Math.floor(q.x / s), Math.floor(q.y / s)).then(function (D) { g.drawImage(window.BaseMap.prototype.paint(document.createElement('canvas'), q, D), q.x * 256 - o.x, q.y * 256 - o.y, 256, 256); }));
    })({ x: tx, y: ty, z: z });
    return Promise.all(viec).then(function () { return Promise.all([chunk(0, 0, 0)].concat(z < 11 ? [] : chunksIn(lv, o.x / k, o.y / k, (o.x + w) / k, (o.y + h) / k).map(function (a) { return chunk(a[0], a[1], a[2]); }))); }).then(function (d) {
      var n = document.createElement('canvas');
      if (d[0]) { window.BaseLabels.prototype.paint.call({ c: n, _map: { getSize: function () { return { x: w, y: h }; }, getZoom: function () { return z; }, getPixelBounds: function () { return { min: o }; }, containerPointToLayerPoint: function () { return L.point(0, 0); } } }, d[0], d.slice(1).filter(Boolean)); g.drawImage(n, 0, 0, w, h); }
      return { cv: cv, g: g, xy: function (p) { var m = merc(p); return [m.x * k - o.x, m.y * k - o.y]; } };
    });
  },
  reset: function () { store.clear(); top = null; if (MapData.changed) MapData.changed(); },
  labels: function () { return top ? top.h.labels : []; }
};
})();
