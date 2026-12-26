/* Bản đồ đường sá, sông hồ, ranh giới và địa danh nằm sẵn trong máy (map.bin), vẽ được khi không có mạng. */
(function () {
'use strict';
//            màu ruột    viền       bề rộng ở mức phóng 10, 13, 16, 19   hiện từ mức
var STYLE = {
  trunk:        ['#f3a93c', '#b8730f', [2.2, 4, 9, 20], 6], primary: ['#f8cf6a', '#bd9427', [1.8, 3.4, 8, 18], 7],
  secondary:    ['#fff', '#8d9aa5', [1.2, 2.8, 7, 16], 9], tertiary: ['#fff', '#9aa6b0', [0.9, 2.2, 6, 14], 10],
  unclassified: ['#fff', '#aab4bd', [0.6, 1.5, 5, 12], 12], residential: ['#fff', '#b4bdc5', [0.4, 1, 4.4, 11], 13],
  track:        ['#fff', '#c3bcae', [0.3, 0.7, 2.4, 6], 14], rail: ['#7b8794', null, [0.8, 1.4, 2.5, 4], 9],
  river:        ['#9cc6df', null, [1, 2, 4, 9], 8], stream: ['#b4d5e6', null, [0.5, 1, 2, 4], 12], water: ['#aed3e6', null, null, 7],
  commune:      ['#a98fbe', null, [0.6, 1, 1.6, 2.5], 10], province: ['#8f6bb0', null, [1.4, 2.2, 3.2, 5], 6]
};
var ORDER = ['water', 'stream', 'river', 'commune', 'province', 'track', 'residential', 'unclassified', 'rail', 'tertiary', 'secondary', 'primary', 'trunk'];
function width(a, z) { var s = [10, 13, 16, 19]; if (z <= 10) return a[0]; for (var i = 1; i < 4; i++) if (z <= s[i]) return a[i - 1] + (a[i] - a[i - 1]) * (z - s[i - 1]) / 3; return a[3]; }
var CELL = 1 / 4096;   // lưới tra nhanh, cỡ một mảnh bản đồ mức 12

function decode(buf) {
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
    for (var gx = Math.floor(a / CELL); gx <= Math.floor(d / CELL); gx++) for (var gy = Math.floor(b / CELL); gy <= Math.floor(e / CELL); gy++) { var q = gx * 8192 + gy, l = grid.get(q); if (!l) grid.set(q, l = []); l.push(i); }
  }
  start[n] = k;
  return { h: h, xy: xy, start: start, cls: cls, nm: nm, box: box, grid: grid };
}

window.BaseMap = L.GridLayer.extend({
  options: { maxZoom: 20, minZoom: 6, pane: 'tilePane', zIndex: 1, attribution: '© OpenStreetMap contributors, Overture Maps', updateWhenZooming: false, keepBuffer: 1 },
  setData: function (buf) { this.d = decode(buf); if (this._map) this.redraw(); },
  createTile: function (c) {
    var t = document.createElement('canvas'), r = Math.min(window.devicePixelRatio || 1, 2), S = 256, D = this.d; t.width = t.height = S * r;
    var g = t.getContext('2d'); g.scale(r, r); g.fillStyle = '#eef1ea'; g.fillRect(0, 0, S, S); if (!D) return t;
    var N = Math.pow(2, c.z), pad = 12 / S / N, x0 = c.x / N, y0 = c.y / N, x1 = x0 + 1 / N, y1 = y0 + 1 / N, k = S * N, by = {}, seen = new Set();
    for (var gx = Math.floor((x0 - pad) / CELL); gx <= Math.floor((x1 + pad) / CELL); gx++) for (var gy = Math.floor((y0 - pad) / CELL); gy <= Math.floor((y1 + pad) / CELL); gy++) {
      var l = D.grid.get(gx * 8192 + gy); if (!l) continue;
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
  onAdd: function (m) { this._map = m; this.c = L.DomUtil.create('canvas', 'leaflet-zoom-hide', m.getPane('labels')); m.on('moveend zoomend resize', this.draw, this); this.draw(); },
  onRemove: function (m) { m.off('moveend zoomend resize', this.draw, this); this.c.remove(); this.c = null; },
  setData: function (d) { this.d = d; if (this.c) this.draw(); },
  draw: function () {
    var D = this.d, m = this._map; if (!D || !this.c) return;
    var s = m.getSize(), r = Math.min(window.devicePixelRatio || 1, 2), z = m.getZoom(), c = this.c, o = m.getPixelBounds().min, k = 256 * Math.pow(2, z), used = [];
    L.DomUtil.setPosition(c, m.containerPointToLayerPoint([0, 0])); c.width = s.x * r; c.height = s.y * r; c.style.width = s.x + 'px'; c.style.height = s.y + 'px';
    var g = c.getContext('2d'); g.scale(r, r); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    function free(x, y, w, h) { for (var i = 0; i < used.length; i++) { var q = used[i]; if (Math.abs(q[0] - x) < (q[2] + w) / 2 && Math.abs(q[1] - y) < (q[3] + h) / 2) return false; } used.push([x, y, w, h]); return true; }
    var MINZ = [7, 9, 11, 12, 13], SIZE = [16, 14, 13, 12, 11.5];
    D.h.labels.forEach(function (l) {
      if (z < MINZ[l[3]]) return; var q = m.latLngToContainerPoint([l[2], l[1]]); if (q.x < -40 || q.y < -10 || q.x > s.x + 40 || q.y > s.y + 10) return;
      g.font = (l[3] < 3 ? '600 ' : '') + SIZE[l[3]] + 'px Roboto,-apple-system,sans-serif'; if (!free(q.x, q.y, g.measureText(l[0]).width + 12, 20)) return;
      g.strokeStyle = '#ffffffd9'; g.lineWidth = 3.5; g.strokeText(l[0], q.x, q.y); g.fillStyle = l[3] === 2 ? '#6b4a86' : '#2c3a47'; g.fillText(l[0], q.x, q.y);
    });
    if (z < 11) return;
    g.font = '600 11px Roboto,-apple-system,sans-serif';
    var x0 = o.x / k, y0 = o.y / k, x1 = (o.x + s.x) / k, y1 = (o.y + s.y) / k, done = {}, best = [];
    for (var gx = Math.floor(x0 / CELL); gx <= Math.floor(x1 / CELL); gx++) for (var gy = Math.floor(y0 / CELL); gy <= Math.floor(y1 / CELL); gy++) (D.grid.get(gx * 8192 + gy) || []).forEach(function (f) {
      var cn = D.h.cls[D.cls[f]]; if (!D.nm[f] || done[f] || cn === 'water' || cn === 'commune') return; done[f] = 1;
      if (z < ({ trunk: 11, primary: 12, secondary: 13, tertiary: 14 }[cn] || 16)) return;
      for (var j = D.start[f]; j < D.start[f + 1] - 1; j++) {    // đoạn thẳng dài nhất đang nằm trong màn hình
        var ax = D.xy[j * 2] * k - o.x, ay = D.xy[j * 2 + 1] * k - o.y, bx = D.xy[j * 2 + 2] * k - o.x, by = D.xy[j * 2 + 3] * k - o.y, mx = (ax + bx) / 2, my = (ay + by) / 2;
        if (mx < 0 || my < 0 || mx > s.x || my > s.y) continue;
        best.push([Math.hypot(bx - ax, by - ay), mx, my, Math.atan2(by - ay, bx - ax), D.h.names[D.nm[f]], cn === 'river' || cn === 'stream' ? 1 : 0, D.cls[f]]);
      }
    });
    best.sort(function (a, b) { return a[6] - b[6] || b[0] - a[0]; });
    var cnt = {}; best.forEach(function (b) {
      var w = g.measureText(b[4]).width; if ((cnt[b[4]] || 0) >= 2 || b[0] < w * 0.35) return; var a = b[3]; if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI;
      if (!free(b[1], b[2], Math.abs(Math.cos(a)) * w + 16, Math.abs(Math.sin(a)) * w + 16)) return; cnt[b[4]] = (cnt[b[4]] || 0) + 1;
      g.save(); g.translate(b[1], b[2]); g.rotate(a); g.strokeStyle = '#ffffffe6'; g.lineWidth = 3; g.strokeText(b[4], 0, 0); g.fillStyle = b[5] ? '#2f6f94' : '#4a4032'; g.fillText(b[4], 0, 0); g.restore();
    });
  }
});
})();
