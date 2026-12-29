/* Màn hình So sánh: chọn log trước và sau, tóm tắt, tô bản đồ chỗ tốt lên và xấu đi, xuất báo cáo. */
window.SoSanhUI = function (X) {
'use strict';
var C = window.Core, E = C.esc, $ = X.$, map = X.map, km = X.km, MAT = window.SoSanh.MAT, pick = { a: {}, b: {} }, raw = null, r = null, kq = 'lvl', ds = [], busy = false, ten = {};
var MAU = { '1': '#0b5cab', '-1': '#d3202a', '0': '#8794a1' }, svg = L.svg({ padding: 0.3, pane: 'opt' }), lop = L.layerGroup().addTo(map);
function clear() { lop.clearLayers(); }
function pc(x) { return Math.round(x * 100) + '%'; }
function so(v, s) { return v == null ? 'không có' : v === MAT ? 'mất 4G' : String(Math.round(v * 10) / 10).replace('.', ',') + s; }
function dv() { return kq === 'snr' ? ' dB' : ' dBm'; }
function cat(n) { return n.replace(/\.jsonl$/, ''); }
function chon() { return Object.keys(pick.a).length && Object.keys(pick.b).length; }

function render() {
  var o = $('ss'), l = JSON.parse(X.N.listLogs() || '[]').filter(function (f) { return f.size > 0; }), h = '';
  if (l.length < 2 && !r) { o.innerHTML = '<div class="box"><b>So sánh trước và sau khi chỉnh</b><p class="sub">Cần ít nhất hai log đo trên cùng một tuyến, một log trước và một log sau khi chỉnh tilt hoặc azimuth. Hiện máy có ' + l.length + ' log.</p></div>'; return; }
  h = '<div class="box"><b>So sánh trước và sau khi chỉnh</b><p class="sub">Đánh dấu log đo trước và log đo sau trên cùng tuyến. Nên dùng cùng một máy, cùng chỗ đặt máy và cùng chế độ mạng.</p>' + l.slice(0, 30).map(function (f) {
    function nut(k, t) { return '<button data-c="' + k + '" data-f="' + E(f.name) + '" class="' + (pick[k][f.name] ? 'on' : '') + '">' + t + '</button>'; }
    return '<div class="f"><span>' + E(cat(f.name)) + '<div class="sub">' + Math.max(1, Math.round(f.size / 1024)) + ' KB' + (X.tenLog(f.name) ? ', ' + E(X.tenLog(f.name)) : '') + '</div></span><div class="ab">' + nut('a', 'Trước') + nut('b', 'Sau') + '</div></div>'; }).join('') +
    '<div class="btns"><button class="b p" id="sgo"' + (busy || !chon() ? ' disabled' : '') + '>' + (busy ? 'Đang so sánh' : 'So sánh') + '</button></div><p class="sub" id="sst"></p></div>';
  if (r && !busy) h += ketqua();
  o.innerHTML = h;
  o.querySelectorAll('[data-c]').forEach(function (e) { e.onclick = function () { var k = e.dataset.c, f = e.dataset.f, on = pick[k][f]; delete pick.a[f]; delete pick.b[f]; if (!on) pick[k][f] = 1; render(); }; });
  $('sgo').onclick = go; o.querySelectorAll('[data-q]').forEach(function (e) { e.onclick = function () { kq = e.dataset.q; ds = r.doan(kq); render(); }; });
  o.querySelectorAll('[data-i]').forEach(function (e) { e.onclick = function () { show(+e.dataset.i); }; });
  if ($('sbu')) $('sbu').onchange = function () { tinh(this.checked ? Math.round(r.lech + r.bu) : 0); render(); };
  if ($('smap')) { $('smap').onclick = all; $('skm').onclick = function () { X.N.save('so_sanh_' + X.stamp() + '.kmz', kml()); }; $('scs').onclick = function () { X.N.save('so_sanh_' + X.stamp() + '.csv', csv()); }; }
}
function ketqua() {
  if (!r.l.length) return '<h2>Hai lần đo không trùng tuyến</h2><p class="sub">Không có ô nào được đo ở cả hai lần, nên không so sánh được. Trước có ' + r.nA + ' ô, sau có ' + r.nB + ' ô.</p>';
  var d = r.dem(kq), a = r.truoc, b = r.sau, cov = r.l.length / Math.max(1, Math.min(r.nA, r.nB)), h = '<h2>' + ketluan(d) + '</h2>', i;
  h += '<p class="sub">Ghép được ' + r.l.length + ' ô 40 m đo ở cả hai lần, chiếm ' + pc(Math.min(1, cov)) + ' tuyến ngắn hơn. Chênh dưới ' + (kq === 'snr' ? 3 : 5) + ' dB được coi là như cũ, vì hai lần đo luôn lệch nhau chừng đó.</p>';
  if (r.l.length < 20) h += '<p class="sub alert">Có quá ít ô trùng nhau, kết quả chỉ để tham khảo.</p>';
  if (r.deu || r.bu) h += '<div class="box"><b>Cả tuyến lệch đều ' + Math.abs(Math.round(r.lech + r.bu)) + ' dB</b><p class="sub">Mọi cell cùng lệch như nhau thì thường do đổi máy hoặc đổi chỗ đặt máy, ít khi do chỉnh trạm.</p><label class="f"><span>Trừ phần lệch đều này</span><input type="checkbox" id="sbu"' + (r.bu ? ' checked' : '') + '></label></div>';
  if (r.coSnr) h += '<div class="chips"><button data-q="lvl" class="' + (kq === 'lvl' ? 'on' : '') + '">Mức thu RSRP</button><button data-q="snr" class="' + (kq === 'snr' ? 'on' : '') + '">Chất lượng SINR</button></div>';
  h += '<div class="box"><div class="bars">' + [['tot', 1], ['nhu', 0], ['xau', -1]].map(function (q) { return '<i style="width:' + d[q[0]] / d.n * 100 + '%;background:' + MAU[q[1]] + '"></i>'; }).join('') + '</div><p class="sub">Tốt lên ' + pc(d.tot / d.n) + ', như cũ ' + pc(d.nhu / d.n) + ', xấu đi ' + pc(d.xau / d.n) + '</p>';
  h += '<table class="tb"><tr><th></th><th>Trước</th><th>Sau</th></tr>' + [['RSRP trung vị', so(a.lvl, ' dBm'), so(b.lvl, ' dBm')], r.coSnr && ['SINR trung vị', so(a.snr, ' dB'), so(b.snr, ' dB')], ['Dưới -105 dBm', pc(a.yeu), pc(b.yeu)], ['Mất 4G', pc(a.mat), pc(b.mat)], ['Số cell phục vụ', a.cells, b.cells]].filter(Boolean).map(function (q) { return '<tr><td>' + q[0] + '</td><td>' + q[1] + '</td><td>' + q[2] + '</td></tr>'; }).join('') + '</table>';
  h += '<div class="btns"><button class="b p" id="smap">Xem trên bản đồ</button><button class="b" id="skm">Xuất KMZ</button><button class="b" id="scs">Xuất CSV</button></div></div>';
  var c = r.cells.filter(function (x) { return x.na + x.nb >= 5; }).slice(0, 8);
  if (c.length) h += '<div class="box"><b>Thay đổi theo cell</b><p class="sub">Máy đổi cell phục vụ ở ' + r.doi + ' ô.</p><table class="tb"><tr><th>Cell</th><th>Trước</th><th>Sau</th></tr>' + c.map(function (x) { function o(n, v) { return n ? n + ' ô<br><span class="sub">' + so(v, ' dBm') + '</span>' : '0 ô'; } return '<tr><td>' + E(x.c.name) + '</td><td>' + o(x.na, x.la) + '</td><td>' + o(x.nb, x.lb) + '</td></tr>'; }).join('') + '</table></div>';
  if (ds.length) { h += '<h2>' + ds.length + ' đoạn thay đổi rõ</h2>'; for (i = 0; i < Math.min(40, ds.length); i++) { var x = ds[i]; h += '<button class="box oi" data-i="' + i + '"><span class="ot" style="color:' + MAU[x.h] + '">' + (i + 1) + '. ' + loai(x) + '</span><b>' + E(noi(x)) + '</b><span class="sub">' + E(vi(x)) + '</span></button>'; } }
  return h;
}
function ketluan(d) { var t = d.tot / d.n, x = d.xau / d.n; return t < 0.1 && x < 0.1 ? 'Gần như không đổi' : t >= x * 2 ? 'Tốt lên rõ rệt ở ' + pc(t) + ' tuyến' : x >= t * 2 ? 'Xấu đi ở ' + pc(x) + ' tuyến' : 'Có chỗ tốt lên, có chỗ xấu đi'; }
function loai(x) { return x.h > 0 ? 'Tốt lên' : x.nang ? 'Xấu đi, nay đã yếu' : 'Xấu đi'; }
function noi(x) { return X.place(x.pos) || x.pos.lat.toFixed(5) + ', ' + x.pos.lon.toFixed(5); }
function vi(x) {
  var s = 'Dài khoảng ' + km(Math.max(40, x.size)) + ', ' + (kq === 'snr' ? 'SINR' : 'mức thu') + ' từ ' + so(x.va, dv()) + ' thành ' + so(x.vb, dv()) + '.';
  if (x.ca && x.cb && x.ca !== x.cb) s += ' Máy chuyển từ ' + x.ca.name + ' sang ' + x.cb.name + '.'; else if (x.ca || x.cb) s += ' Cell phục vụ là ' + (x.cb || x.ca).name + '.';
  return s;
}
function tinh(bu) { r = new window.SoSanh(raw.a, raw.b, bu); if (kq === 'snr' && !r.coSnr) kq = 'lvl'; ds = r.doan(kq); }
async function go() {
  if (busy || !chon()) return; busy = true; r = null; clear(); render();
  try {
    raw = { a: [], b: [] }; for (var k of ['a', 'b']) { ten[k] = Object.keys(pick[k]).map(cat).join(', '); for (var f of Object.keys(pick[k])) { if ($('sst')) $('sst').textContent = 'Đang đọc ' + cat(f); raw[k] = raw[k].concat(await X.readLog(f, 0, false)); } }
    if (!raw.a.some(function (q) { return q.pos; }) || !raw.b.some(function (q) { return q.pos; })) throw new Error('Có log không có toạ độ GPS');
    kq = 'lvl'; tinh(0);
  } catch (e) { r = null; X.toast(e.message || 'Không so sánh được'); }
  busy = false; render();
}
var GHI = 'So sánh: xanh là tốt lên, đỏ là xấu đi, xám là như cũ';
function ve(l) { l.forEach(function (p) { var h = r.huong(p, kq); if (h == null) return; L.circleMarker([p.lat, p.lon], { renderer: svg, pane: 'opt', radius: h ? 7 : 5, color: '#fff', weight: 1, fillColor: MAU[h], fillOpacity: 0.9 }).addTo(lop); }); }
function all() { clear(); X.closeSheet(); X.page('map'); X.unfollow(); ve(r.l); map.fitBounds(r.l.map(function (p) { return [p.lat, p.lon]; }), { paddingTopLeft: [30, 150], paddingBottomRight: [60, 110], maxZoom: 16, animate: false }); X.bar(GHI, clear); }
function show(i) {
  var x = ds[i], pts = x.l.map(function (p) { return [p.lat, p.lon]; }); clear(); X.page('map'); X.unfollow(); ve(r.l); X.bar(GHI, clear);
  [[x.ca, '#5a6b7b', '6 6'], [x.cb, MAU[x.h]]].forEach(function (q, k) { var c = q[0]; if (!c || (!k && c === x.cb) || C.dist(c, x.pos) > 20000) return; L.polyline([[c.lat, c.lon], [x.pos.lat, x.pos.lon]], { renderer: svg, color: q[1], weight: 3, dashArray: q[2] || null }).addTo(lop); if (c.az != null) L.polygon(X.sectorPts(c, Math.max(250, Math.min(900, C.dist(c, x.pos) * 0.4))), { renderer: svg, color: q[1], weight: 2, dashArray: q[2] || null, fillColor: q[1], fillOpacity: q[2] ? 0 : 0.25 }).addTo(lop); pts.push([c.lat, c.lon]); });
  var h = '<div class="sh"><div><span class="ot" style="color:' + MAU[x.h] + '">' + (i + 1) + '. ' + loai(x) + '</span><b>' + E(noi(x)) + '</b></div><button class="x">Đóng</button></div><p>' + E(vi(x)) + '</p>' + (x.h < 0 ? '<p class="sub">' + (x.nang ? 'Chỗ này đã xuống dưới -105 dBm, nên xem lại lần chỉnh vừa rồi trước khi giữ cấu hình mới.' : 'Mức thu vẫn đạt sau khi giảm, chỉ cần theo dõi thêm.') + '</p>' : '') + '<div class="btns"><button class="b p" id="snv">Chỉ đường tới đây</button><button class="b" id="sbk">Về danh sách</button></div>';
  var e = X.sheet(h, function () { }); $('snv').onclick = function () { X.N.navigate(x.pos.lat, x.pos.lon); }; $('sbk').onclick = function () { X.closeSheet(); X.page('opt'); };
  map.fitBounds(pts, { paddingTopLeft: [30, 150], paddingBottomRight: [30, Math.min(e.offsetHeight + 20, map.getSize().y * 0.6)], maxZoom: 16, animate: false });
}
function chu(p) { var h = r.huong(p, 'lvl'); return h > 0 ? 'Tốt lên' : h < 0 ? 'Xấu đi' : 'Như cũ'; }
function sv(v) { return v === MAT ? 'Mất 4G' : v; }
function csv() {
  var t = [['Vĩ độ', 'Kinh độ', 'RSRP trước (dBm)', 'RSRP sau (dBm)', 'Chênh (dB)', 'Chênh đã lọc dao động (dB)', 'SINR trước (dB)', 'SINR sau (dB)', 'Cell trước', 'Cell sau', 'Đánh giá']];
  r.l.forEach(function (p) { t.push([p.lat.toFixed(6), p.lon.toFixed(6), sv(p.va), sv(p.vb), p.va === MAT || p.vb === MAT ? '' : p.dl, p.ml, p.a.snr, p.b.snr, p.a.cell ? p.a.cell.name : '', p.b.cell ? p.b.cell.name : '', chu(p)]); }); return X.csv(t);
}
function kml() {
  var a = r.truoc, b = r.sau, d = r.dem('lvl'), o = '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>So sánh trước và sau khi chỉnh</name><description>' + E('Trước: ' + ten.a + '\nSau: ' + ten.b + '\nRSRP trung vị ' + so(a.lvl, ' dBm') + ' thành ' + so(b.lvl, ' dBm') + '\nDưới -105 dBm ' + pc(a.yeu) + ' thành ' + pc(b.yeu) + '\nTốt lên ' + pc(d.tot / d.n) + ', xấu đi ' + pc(d.xau / d.n) + (r.bu ? '\nĐã trừ lệch đều ' + r.bu + ' dB' : '')) + '</description>', S = { 'Tốt lên': '1', 'Xấu đi': '-1', 'Như cũ': '0' };
  Object.keys(S).forEach(function (k) { var c = MAU[S[k]]; o += '<Style id="s' + S[k] + '"><IconStyle><color>ff' + c.slice(5, 7) + c.slice(3, 5) + c.slice(1, 3) + '</color><scale>0.5</scale><Icon><href>http://maps.google.com/mapfiles/kml/shapes/shaded_dot.png</href></Icon></IconStyle><LabelStyle><scale>0</scale></LabelStyle></Style>'; });
  Object.keys(S).forEach(function (k) { o += '<Folder><name>' + k + '</name>'; r.l.forEach(function (p) { if (chu(p) === k) o += '<Placemark><name>' + (p.va === MAT || p.vb === MAT ? k : (p.dl > 0 ? '+' : '') + Math.round(p.dl) + ' dB') + '</name><styleUrl>#s' + S[k] + '</styleUrl><description>' + E('Trước ' + so(p.va, ' dBm') + (p.a.cell ? ', ' + p.a.cell.name : '') + '\nSau ' + so(p.vb, ' dBm') + (p.b.cell ? ', ' + p.b.cell.name : '')) + '</description><Point><coordinates>' + p.lon.toFixed(6) + ',' + p.lat.toFixed(6) + '</coordinates></Point></Placemark>'; }); o += '</Folder>'; });
  return o + '</Document></kml>';
}
function mo(a, b) { pick = { a: {}, b: {} }; a.forEach(function (f) { pick.a[f] = 1; }); b.forEach(function (f) { pick.b[f] = 1; }); return go(); }
return { render: render, clear: clear, mo: mo };
};
