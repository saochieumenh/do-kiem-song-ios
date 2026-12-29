/* Vết đo: mọi điểm và đường nối nằm trên một canvas, nên log hàng chục nghìn điểm vẫn kéo bản đồ được. */
(function () {
'use strict';
var COL = Core.CLASSES.map(function (c) { return c.color; }), PAD = 0.3;
function color(i) { return i === -2 ? '#14212e' : i < 0 ? '#7b8794' : COL[i]; }     // -2: mất sóng
window.Trail = L.Layer.extend({
  initialize: function () { this.kieu = 'i'; this.r = 5; this.clear(); },
  mode: function (k) { this.kieu = k; if (this.c) this.draw(); },       // 'i' tô theo mức thu, 'j' tô theo nhiễu
  _i: function (p) { var v = p[this.kieu]; return v == null ? -1 : v; },
  onAdd: function (m) { this._map = m; this.c = L.DomUtil.create('canvas', 'leaflet-zoom-hide', m.getPane('trail')); m.on('moveend resize', this.draw, this); this.draw(); },
  onRemove: function (m) { m.off('moveend resize', this.draw, this); this.c.remove(); this.c = null; },
  clear: function () { this.p = []; this.lines = false; if (this.c) this.draw(); },
  addAll: function (l) { for (var i = 0; i < l.length; i++) if (l[i]) this.p.push(this._prep(l[i])); this.draw(); },
  add: function (p) { if (!p) return; this.p.push(this._prep(p)); if (this.g && !this.lines) this._dot(p); },
  _prep: function (p) { var q = L.CRS.EPSG3857.latLngToPoint(L.latLng(p.lat, p.lon), 0); p.x = q.x; p.y = q.y; if (p.to) { q = L.CRS.EPSG3857.latLngToPoint(L.latLng(p.to), 0); p.tx = q.x; p.ty = q.y; } return p; },
  _dot: function (p) {
    var x = p.x * this.k - this.o.x, y = p.y * this.k - this.o.y, g = this.g; if (x < -6 || y < -6 || x > this.w + 6 || y > this.h + 6) return;
    g.beginPath(); g.arc(x, y, this.r, 0, 7); g.fillStyle = color(this._i(p)); g.fill(); g.lineWidth = this.r > 5 ? 1.5 : 0.8; g.strokeStyle = '#fff'; g.stroke();
  },
  draw: function () {
    var m = this._map, c = this.c; if (!c) return;
    var s = m.getSize(), r = Math.min(window.devicePixelRatio || 1, 2), at = s.multiplyBy(-PAD).round(); this.w = Math.round(s.x * (1 + 2 * PAD)); this.h = Math.round(s.y * (1 + 2 * PAD));
    L.DomUtil.setPosition(c, m.containerPointToLayerPoint(at));
    if (c.width !== this.w * r || c.height !== this.h * r) { c.width = this.w * r; c.height = this.h * r; c.style.width = this.w + 'px'; c.style.height = this.h + 'px'; }
    var g = this.g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, this.w, this.h);
    this.o = m.getPixelBounds().min.add(at); this.k = Math.pow(2, m.getZoom());
    var k = this.k, ox = this.o.x, oy = this.o.y, w = this.w, h = this.h, P = this.p, seen = new Set(), i, p, x, y, q;
    if (this.lines) {
      var by = {};
      for (i = 0; i < P.length; i++) {       // các đường gần như trùng nhau trên màn hình chỉ vẽ một lần
        p = P[i]; if (p.tx == null) continue;
        x = p.x * k - ox; y = p.y * k - oy; var a = p.tx * k - ox, b = p.ty * k - oy;
        if ((x < 0 && a < 0) || (y < 0 && b < 0) || (x > w && a > w) || (y > h && b > h)) continue;
        q = Math.round(x / 3) + ',' + Math.round(y / 3) + ',' + Math.round(a) + ',' + Math.round(b) + ',' + this._i(p); if (seen.has(q)) continue; seen.add(q);
        (by[this._i(p)] = by[this._i(p)] || []).push(x, y, a, b);
      }
      g.lineWidth = 1.5; g.globalAlpha = 0.6;
      Object.keys(by).forEach(function (n) { var l = by[n]; g.strokeStyle = color(+n); for (var j = 0; j < l.length; j += 4) { g.beginPath(); g.moveTo(l[j], l[j + 1]); g.lineTo(l[j + 2], l[j + 3]); g.stroke(); } });
      g.globalAlpha = 1; seen.clear();
    }
    var show = [];
    for (i = P.length - 1; i >= 0; i--) {    // điểm mới nằm trên; bỏ điểm bị điểm cùng màu che gần hết
      p = P[i]; x = p.x * k - ox; y = p.y * k - oy; if (x < -6 || y < -6 || x > w + 6 || y > h + 6) continue;
      q = (Math.round(x / 2) * 65536 + Math.round(y / 2)) * 8 + this._i(p) + 2; if (seen.has(q)) continue; seen.add(q); show.push(p);
    }
    for (i = show.length - 1; i >= 0; i--) this._dot(show[i]);
  },
  /* Điểm gần chỗ chạm nhất, trong vòng 14 px. */
  hit: function (pt) {
    var m = this._map, o = m.getPixelBounds().min, k = Math.pow(2, m.getZoom()), best = null, bd = 196;
    for (var i = this.p.length - 1; i >= 0; i--) { var p = this.p[i], x = p.x * k - o.x - pt.x, y = p.y * k - o.y - pt.y, d = x * x + y * y; if (d < bd) { bd = d; best = p; } }
    return best;
  }
});
})();
