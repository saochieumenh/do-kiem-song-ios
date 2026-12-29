/* Màn hình Điểm đen: danh sách khu đông dân thiếu sóng, lớp phủ trên bản đồ, xuất báo cáo. */
window.DenUI = function (X) {
'use strict';
var C = window.Core, O = window.Opt, E = C.esc, $ = X.$, map = X.map, km = X.km, den = null, busy = false, lv = 0, dung = true, more = 30;
var MAU = ['', '#b3121d', '#e8590c', '#a87c00'], CHU = ['', 'Nhóm A', 'Nhóm B', 'Nhóm C'], CHU2 = ['', 'Nhóm A, từ 1.000 dân', 'Nhóm B, từ 500 dân', 'Nhóm C, dưới 500 dân'];      // số ưu tiên là thứ tự trong danh sách, 1 làm trước nhất
var marks = L.layerGroup(), svg = L.svg({ padding: 0.3, pane: 'opt' }), detail = L.layerGroup();
function so(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.'); }
function tron(n) { return so(n < 1000 ? Math.round(n / 10) * 10 : Math.round(n / 100) * 100); }

/* Ô dân cư thiếu sóng: đỏ là gần như mất, cam là yếu. */
var Heat = L.Layer.extend({
  onAdd: function (m) { this._map = m; this.c = L.DomUtil.create('canvas', 'leaflet-zoom-hide', m.getPane('opt')); m.on('moveend resize', this.draw, this); this.draw(); },
  onRemove: function (m) { m.off('moveend resize', this.draw, this); this.c.remove(); this.c = null; },
  draw: function () {
    var m = this._map, c = this.c, s = m.getSize(), r = Math.min(window.devicePixelRatio || 1, 2), at = m.containerPointToLayerPoint([0, 0]), b = m.getBounds().pad(0.05); L.DomUtil.setPosition(c, at);
    c.width = s.x * r; c.height = s.y * r; c.style.width = s.x + 'px'; c.style.height = s.y + 'px'; var g = c.getContext('2d'); g.scale(r, r); if (!den) return;
    var p0 = m.latLngToContainerPoint([14, 108]), p1 = m.latLngToContainerPoint([14 - den.s, 108 + den.s]), w = Math.max(2.5, p1.x - p0.x), h = Math.max(2.5, p1.y - p0.y);
    den.bad.forEach(function (i) { var p = den.pos(i); if (p.lat < b.getSouth() || p.lat > b.getNorth() || p.lon < b.getWest() || p.lon > b.getEast()) return; var q = m.latLngToContainerPoint([p.lat, p.lon]); g.fillStyle = den.lv[i] < O.HOLE ? '#c8102ea8' : '#f0801a90'; g.fillRect(q.x - w / 2, q.y - h / 2, w, h); });
  }
});
var heat = new Heat();
function clear() { X.lop(null); heat.remove(); marks.remove(); marks.clearLayers(); detail.remove(); detail.clearLayers(); }

function title(x) { return x.xa + (X.place ? (function (p) { return p && p.slice(-x.xa.length) !== x.xa ? ', ' + p.charAt(0).toLowerCase() + p.slice(1) : ''; })(X.place(x)) : ''); }
function why(x) {
  var s = 'Khoảng ' + tron(x.pop) + ' dân thiếu sóng 4G' + (x.hole >= 50 ? ', trong đó ' + tron(x.hole) + ' dân gần như không có sóng' : '') + '.';
  if (x.near) s += ' Trạm gần nhất ' + X.shortName(x.near.c) + ' cách ' + km(x.near.d) + (x.block ? '. Đồi cách trạm này ' + km(x.block.d) + ' che sóng, đỉnh ' + X.cao(x.block.dz) + ' chân trạm, nhô lên ' + x.block.over + ' m so với đường truyền thẳng' : '') + '.';
  return s + (x.meas ? ' Đã có số đo thật ở ' + x.meas + ' ô.' : '');
}
function sec(s) { return s.sec.map(function (q) { return q.az + '°'; }).join(', ').replace(/, ([^,]*)$/, ' và $1'); }
function dat(s) { return s.dz == null ? '' : ', mặt đất ' + X.cao(s.dz) + ' chân trạm ' + X.shortName(s.link.c); }
function cotD(s) {
  var t = Math.round((s.thap || 0) * 100);
  return s.h === 18 ? 'Cột remote sector 18 m, lắp 4G L1800' + dat(s) + '. ' + (t >= 100 ? 'Cột này phủ số dân bằng cột macro 36 m' : 'Cột này phủ được ' + t + '% số dân so với cột macro 36 m') + ' nên chọn loại nhỏ để giảm chi phí.'
    : 'Cột macro 36 m, lắp 4G L1800' + dat(s) + '. ' + (t >= 80 ? 'Cột 18 m cũng đủ phủ, nhưng không có trạm gốc nào trong 10 km để kéo quang làm remote sector.' : 'Cột 18 m chỉ phủ được ' + t + '% số dân so với cột này.');
}
function secD(s) { return ' Đề xuất ' + s.sec.length + ' sector hướng ' + sec(s) + ', phủ lần lượt khoảng ' + s.sec.map(function (q) { return tron(q.pop); }).join(', ').replace(/, ([^,]*)$/, ' và $1') + ' dân, tính cả dân đang có sóng gần trạm. Búp chính hướng vào ' + Math.round(s.trong * 100) + '% số dân trong 1,2 km.'; }
function todo(x) {
  var a = [], s = x.site;
  if (x.alt) a.push({ t: 'Lắp thêm L900 tại trạm ' + X.shortName(x.alt.c), d: 'Trạm cách ' + km(x.alt.d) + ' chưa có băng tần thấp. Theo tính toán, lắp thêm sẽ phủ được ' + Math.round(x.alt.share * 100) + '% số dân này mà không cần dựng cột mới.' });
  if (s.co) a.push({ t: 'Lắp 4G tại trạm có sẵn ' + X.shortName(s.co), d: 'Trạm này trong cellfile chỉ có ' + s.co.tech + ', chưa có 4G. Lắp L1800 ở độ cao ' + s.h + ' m phủ được khu này mà không cần dựng cột mới.' + secD(s) + ' Toạ độ ' + s.lat.toFixed(5) + ', ' + s.lon.toFixed(5) + '.' });
  else a.push({ t: 'Xây trạm mới tại ' + s.lat.toFixed(5) + ', ' + s.lon.toFixed(5), d: cotD(s) + ' Có khoảng ' + tron(s.near) + ' dân trong 300 m quanh trạm.' + X.cho(s) + secD(s) + (s.link ? ' Trạm có sẵn gần nhất để nối truyền dẫn là ' + X.shortName(s.link.c) + ', cách ' + km(s.link.d) + ' đường chim bay.' : '') + (x.plan ? ' Cách vị trí số ' + x.plan.n + ' (' + x.plan.xa + ') trong danh sách 40 trạm đề xuất 2027 ' + km(x.plan.d) + '.' : '') + ' Cần khảo sát mặt bằng, điểm đấu điện và tuyến cáp.' });
  if (!x.meas) a.push({ t: 'Đo xác nhận trước khi đầu tư', d: 'Ghi log một vòng qua khu dân cư này rồi tính lại. App sẽ dùng số đo thật thay cho số ước tính.' });
  return a;
}

function logs() { return JSON.parse(X.N.listLogs() || '[]').filter(function (f) { return f.size > 0; }).slice(0, 40); }
function render() {
  var o = $('den'), h = '', n = logs().length;
  h += '<div class="box"><b>Khu đông dân thiếu sóng 4G</b><p class="sub">App ghép dân cư, địa hình và trạm trong cellfile để tìm nơi cần trạm mới nhất ở tỉnh Gia Lai.</p>' + (n ? '<label class="f"><span>Đối chiếu với log đã đo<div class="sub">' + n + ' log gần nhất</div></span><input type="checkbox" id="dlog"' + (dung ? ' checked' : '') + '></label>' : '') +
    '<div class="btns"><button class="b p" id="dgo"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Đang tính' : den ? 'Tính lại' : 'Tìm điểm đen') + '</button>' + (den && !busy ? '<button class="b" id="dmap">Xem tất cả trên bản đồ</button>' : '') + '</div><p class="sub" id="dst"></p></div>';
  if (den && !busy) {
    var s = den.sum, l = den.items.filter(function (x) { return !lv || x.level === lv; }), dem = [0, 0, 0, 0]; den.items.forEach(function (x) { dem[x.level]++; });
    h += '<h2>' + den.items.length + ' điểm đen</h2><p class="sub">Cả tỉnh ước tính ' + tron(s.hole) + ' dân gần như không có 4G và ' + tron(s.weak) + ' dân sóng yếu, trên ' + tron(s.tot) + ' dân.' + (s.le >= 100 ? ' Khoảng ' + tron(s.le) + ' dân ở rải rác, không có cụm dân gần đường để đặt trạm nên không đưa vào danh sách.' : '') + (s.meas ? ' Khu có log đã đo chiếm ' + tron(s.meas) + ' dân.' : '') + '</p>';
    if (den.ds.length > 50) h += '<div class="btns"><button class="b" id="dmo">' + (mo ? 'Thu gọn còn 50 điểm' : 'Mở rộng ra ' + den.ds.length + ' điểm') + '</button></div>';
    h += '<div class="chips"><button data-v="0" class="' + (lv ? '' : 'on') + '">Tất cả</button>' + [1, 2, 3].filter(function (k) { return dem[k]; }).map(function (k) { return '<button data-v="' + k + '" class="' + (lv === k ? 'on' : '') + '"><i style="background:' + MAU[k] + '"></i>' + CHU[k] + ' ' + dem[k] + '</button>'; }).join('') + '</div>';
    l.slice(0, more).forEach(function (x) { var i = den.items.indexOf(x); h += '<button class="box oi" data-d="' + i + '"><span class="ot" style="color:' + MAU[x.level] + '">Ưu tiên ' + (i + 1) + ' · ' + CHU[x.level] + '</span><b>' + E(title(x)) + '</b><span class="sub">' + E(why(x)) + '</span><span class="oa">' + E(todo(x)[0].t) + '</span></button>'; });
    if (l.length > more) h += '<div class="btns"><button class="b" id="dmore">Xem thêm ' + (l.length - more) + ' điểm</button></div>';
    h += '<div class="btns"><button class="b" id="dkm">Xuất KMZ</button><button class="b" id="dcs">Xuất CSV</button></div><p class="sub">Ưu tiên 1 là nơi cần làm trước nhất, xếp theo số dân thiếu sóng. Nhóm A từ khoảng 1.000 dân, nhóm B từ khoảng 500 dân; dân ở chỗ sóng yếu tính một nửa. Mỗi điểm trên bản đồ là vị trí đặt trạm đề xuất, nằm trong khu dân cư và ưu tiên sát đường chính. Hướng sector tính theo phân bố dân cư, cần khảo sát lại tại chỗ. Mức sóng là ước tính ngoài trời, tính theo mọi trạm 4G trong cellfile, kể cả trạm trống EARFCN. App không đề xuất trạm mới trong vòng 500 m quanh cột đang có. Dân cư theo ảnh vệ tinh của Meta, có thể lệch với số liệu của xã.</p>';
  }
  o.innerHTML = h; $('dgo').onclick = go; if ($('dlog')) $('dlog').onchange = function () { dung = this.checked; };
  o.querySelectorAll('[data-v]').forEach(function (e) { e.onclick = function () { lv = +e.dataset.v; more = 30; render(); }; });
  o.querySelectorAll('[data-d]').forEach(function (e) { e.onclick = function () { show(+e.dataset.d); }; });
  if ($('dmo')) $('dmo').onclick = function () { mo = !mo; den.chon(mo ? 100 : 50); clear(); lv = 0; more = 30; render(); };
  if ($('dmap')) $('dmap').onclick = all; if ($('dmore')) $('dmore').onclick = function () { more += 30; render(); };
  if ($('dkm')) { $('dkm').onclick = function () { X.N.save('diem_den_' + stamp() + '.kmz', kml()); }; $('dcs').onclick = function () { X.N.save('diem_den_' + stamp() + '.csv', csv()); }; }
}
var mo = false;      // đang mở rộng ra 100 điểm
function stamp() { return C.stamp(Date.now()).slice(0, 16).replace(/[-:]/g, '').replace(' ', '_'); }
function st(t) { var e = $('dst'); if (e) e.textContent = t; }
async function go() {
  if (busy) return; busy = true; clear(); X.closeSheet(); render(); st('Đang nạp địa hình và dân cư');
  try {
    var T = await X.terrain(); if (!T) throw new Error('Không đọc được dữ liệu địa hình');
    var r = await fetch('xa.json'); if (!r.ok) throw new Error('Không đọc được ranh giới xã'); var xa = await r.json(), log = [], n = 0;
    if (!X.S.cells.some(function (c) { return c.tech === '4G'; })) throw new Error('Chưa có cellfile 4G. Hãy nhập file .CEL trong Cài đặt.');
    if (dung) for (var f of logs()) { n += f.size; if (n > 30e6) break; st('Đang đọc log ' + f.name.replace(/\.jsonl$/, '')); try { log = log.concat(await X.readLog(f.name, 0, true)); } catch (e) { } }
    await MapData.load([], 0);
    den = await new window.Den(T, xa, X.S.cells, { planned: X.planned(), log: log, road: MapData.road, prep: function (p) { return MapData.load([p], 2900); } }).run(st); if (mo) den.chon(100); lv = 0; more = 30;
  } catch (e) { X.toast(e.message || 'Không tính được'); }
  MapData.free(); busy = false; render();
}

function canh(x, lop, dam) { x.site.sec.forEach(function (q) { L.polygon(X.sectorPts({ lat: x.lat, lon: x.lon, az: q.az, bw: q.bw }, q.r), { renderer: svg, color: MAU[x.level], weight: dam ? 2 : 1.2, fillColor: MAU[x.level], fillOpacity: dam ? 0.28 : 0.2, interactive: false }).addTo(lop); }); }
function pin(x, i, big) { return L.marker([x.lat, x.lon], { pane: 'markerPane', icon: L.divIcon({ className: 'dn', iconSize: [big ? 30 : 24, big ? 30 : 24], html: '<span style="background:' + MAU[x.level] + '">' + (i + 1) + '</span>' }) }); }
function all() {
  clear(); X.closeSheet(); X.page('map'); X.unfollow(); X.lop('4G'); heat.addTo(map); marks.addTo(map); var pts = [];
  den.items.forEach(function (x, i) { if (lv && x.level !== lv) return; pts.push([x.lat, x.lon]); canh(x, marks); pin(x, i).on('click', function () { show(i, true); }).addTo(marks); });
  if (pts.length) map.fitBounds(pts, { paddingTopLeft: [30, 150], paddingBottomRight: [60, 110], animate: false });
  X.bar('Điểm đen: đỏ là gần như mất sóng, cam là sóng yếu', clear);
}
function show(i, stay) {
  var x = den.items[i], s = x.site, h; X.closeSheet(); if (!stay) { clear(); X.page('map'); X.unfollow(); X.lop('4G'); heat.addTo(map); marks.addTo(map); canh(x, marks, true); pin(x, i, true).addTo(marks); X.bar('Điểm đen: đỏ là gần như mất sóng, cam là sóng yếu', clear); }
  detail.clearLayers(); detail.addTo(map); var pts = [[x.lat, x.lon]];
  function line(a, col, dash) { L.polyline([[a.lat, a.lon], [x.lat, x.lon]], { renderer: svg, color: '#fff', weight: 6, opacity: 0.85 }).addTo(detail); L.polyline([[a.lat, a.lon], [x.lat, x.lon]], { renderer: svg, color: col, weight: 3, dashArray: dash || null }).addTo(detail); }
  if (x.near && x.near.d < 15000) { line(x.near.c, '#5a6b7b', '6 6'); }
  s.sec.forEach(function (q) { var p = C.dest(x, q.az, q.r * 1.15); L.marker([p.lat, p.lon], { pane: 'markerPane', interactive: false, icon: L.divIcon({ className: 'dh', iconSize: [44, 20], html: '<span>' + q.az + '°</span>' }) }).addTo(detail); });
  [0, 90, 180, 270].forEach(function (a) { var p = C.dest(x, a, 1200); pts.push([p.lat, p.lon]); });
  h = '<div class="sh"><div><span class="ot" style="color:' + MAU[x.level] + '">Ưu tiên ' + (i + 1) + ' · ' + CHU[x.level] + '</span><b>' + E(title(x)) + '</b></div><button class="x">Đóng</button></div><p>' + E(why(x)) + '</p>';
  todo(x).forEach(function (q, k) { h += '<div class="row"><b>' + (k + 1) + '. ' + E(q.t) + '</b><div class="sub">' + E(q.d) + '</div></div>'; });
  h += '<div class="btns"><button class="b p" id="dnv">Chỉ đường tới vị trí trạm</button><button class="b" id="dbk">Về danh sách</button></div>';
  var e = X.sheet(h, function () { detail.clearLayers(); }); $('dnv').onclick = function () { X.N.navigate(s.lat, s.lon); }; $('dbk').onclick = function () { X.closeSheet(); X.page('opt'); };
  map.fitBounds(pts, { paddingTopLeft: [30, 150], paddingBottomRight: [30, Math.min(e.offsetHeight + 20, map.getSize().y * 0.6)], maxZoom: 15, animate: false });
}

function q(v) { v = String(v == null ? '' : v); if (/^[=+@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
function csv() {
  var r = [['Ưu tiên', 'Nhóm', 'Xã', 'Nơi', 'Vĩ độ trạm', 'Kinh độ trạm', 'Dân thiếu sóng', 'Trong đó gần như mất sóng', 'Mức thu trung vị ước tính (dBm)', 'Trạm gần nhất', 'Khoảng cách (m)', 'Đỉnh đồi che so với chân trạm gần nhất (m)', 'Đồi nhô lên đường truyền thẳng (m)', 'Băng tần đề xuất', 'Loại cột', 'Độ cao cột (m)', 'Mặt đất so với chân trạm gần nhất (m)', 'Số sector', 'Azimuth sector 1', 'Azimuth sector 2', 'Azimuth sector 3', 'Dân trong 1,2 km nằm trong búp chính (%)', 'Dân trong 300 m quanh trạm', 'Đường gần trạm', 'Nối truyền dẫn từ trạm', 'Cách (m, chim bay)', 'Gần vị trí đề xuất 2027 số', 'Phương án lắp thêm L900', 'Lắp 4G tại trạm có sẵn', 'Đã có số đo']];
  den.items.forEach(function (x, i) { r.push([i + 1, CHU[x.level].slice(-1), x.xa, X.place ? X.place(x) : '', x.lat.toFixed(6), x.lon.toFixed(6), x.pop, x.hole, x.lvl, x.near ? X.shortName(x.near.c) : '', x.near ? Math.round(x.near.d) : '', x.block ? x.block.dz : '', x.block ? x.block.over : '', 'L1800', x.site.loai || 'Cột có sẵn', x.site.h, x.site.dz == null ? '' : x.site.dz, x.site.sec.length, x.site.sec[0].az, x.site.sec[1].az, x.site.sec[2] ? x.site.sec[2].az : '', Math.round(x.site.trong * 100), x.site.near, x.site.road ? x.site.road.name || x.site.road.cls : '', x.site.link ? X.shortName(x.site.link.c) : '', x.site.link ? Math.round(x.site.link.d) : '', x.plan ? x.plan.n : '', x.alt ? X.shortName(x.alt.c) : '', x.site.co ? X.shortName(x.site.co) : '', x.meas ? 'Có' : 'Chưa']); });
  return '\uFEFF' + r.map(function (l) { return l.map(q).join(','); }).join('\r\n') + '\r\n';
}
function kml() {
  function kc(h) { return 'ff' + h.slice(5, 7) + h.slice(3, 5) + h.slice(1, 3); }
  var ic = '<Icon><href>http://maps.google.com/mapfiles/kml/shapes/', o = '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Điểm đen ưu tiên phát triển CSHT</name>';
  o += '<Style id="co"><IconStyle><color>ffab5c0b</color><scale>0.7</scale>' + ic + 'triangle.png</href></Icon></IconStyle><LabelStyle><scale>0.7</scale></LabelStyle></Style>';
  [1, 2, 3].forEach(function (k) { o += '<Style id="u' + k + '"><IconStyle><color>' + kc(MAU[k]) + '</color><scale>' + (1.4 - k * 0.15) + '</scale>' + ic + 'placemark_circle.png</href></Icon></IconStyle></Style><Style id="s' + k + '"><LineStyle><color>' + kc(MAU[k]) + '</color><width>2</width></LineStyle><PolyStyle><color>59' + kc(MAU[k]).slice(2) + '</color></PolyStyle></Style>'; });
  [1, 2, 3].forEach(function (k) { o += '<Folder><name>' + CHU2[k] + '</name>'; den.items.forEach(function (x, i) { if (x.level === k) o += '<Placemark><name>' + E('Ưu tiên ' + (i + 1) + ' - ' + x.xa) + '</name><styleUrl>#u' + k + '</styleUrl><description>' + E(why(x) + '\n\n' + todo(x).map(function (a, j) { return (j + 1) + '. ' + a.t + '\n' + a.d; }).join('\n\n')) + '</description><Point><coordinates>' + x.lon.toFixed(6) + ',' + x.lat.toFixed(6) + '</coordinates></Point></Placemark>'; }); o += '</Folder>'; });
  o += '<Folder><name>Hướng sector đề xuất</name>'; den.items.forEach(function (x, i) { x.site.sec.forEach(function (q, k) { o += '<Placemark><name>' + E('Ưu tiên ' + (i + 1) + ', sector ' + (k + 1) + ', hướng ' + q.az + '°') + '</name><styleUrl>#s' + x.level + '</styleUrl><Polygon><tessellate>1</tessellate><outerBoundaryIs><LinearRing><coordinates>' + X.sectorPts({ lat: x.lat, lon: x.lon, az: q.az, bw: q.bw }, q.r).concat([[x.lat, x.lon]]).map(function (p) { return p[1].toFixed(6) + ',' + p[0].toFixed(6) + ',0'; }).join(' ') + '</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>'; }); });
  // Trạm 4G đang có quanh các điểm đen, để đối chiếu ngay trên Google Earth
  o += '</Folder><Folder><name>Trạm 4G đang có trong 5 km</name>';
  den.sites.forEach(function (s) {
    if (!den.items.some(function (x) { return Math.abs(x.site.lat - s.lat) < 0.05 && C.dist(x.site, s) <= 5000; })) return;
    o += '<Placemark><name>' + E(X.shortName(s.cells[0])) + '</name><styleUrl>#co</styleUrl><description>' + E(s.cells.map(function (c) { return c.name + ': ' + c.band + (c.az == null ? '' : ', azimuth ' + c.az + '°') + (c.h > 3 ? ', cao ' + c.h + ' m' : ''); }).join('\n')) + '</description><Point><coordinates>' + s.lon.toFixed(6) + ',' + s.lat.toFixed(6) + '</coordinates></Point></Placemark>';
  });
  return o + '</Folder></Document></kml>';
}
return { render: render, clear: clear };
};
