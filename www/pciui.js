/* Màn hình PCI: danh sách lỗi PCI trong cellfile, PCI nên đổi, láng giềng nên có của từng cell, xuất file. */
window.PciUI = function (X) {
'use strict';
var C = window.Core, E = C.esc, $ = X.$, map = X.map, km = X.km, P = window.Pci, r = null, goc = null, busy = false, loc = '', more = 30, tim = '', bao = '';
var LOAI = { trung: ['Trùng PCI', '#d3202a'], nham: ['Nhầm PCI', '#e8590c'], mod3: ['Trùng chia 3 dư', '#7a2fb5'], file: ['Lỗi cellfile', '#a87c00'] }, KIEU = { site: 'trung', hit: 'trung', mix: 'nham', mod3: 'mod3', dup: 'file', id: 'file' };
var svg = L.svg({ padding: 0.3, pane: 'opt' }), lop = L.layerGroup().addTo(map);
function clear() { lop.clearLayers(); }
function ma(c) { return c.tech === '3G' ? 'PSC' : 'PCI'; }
function loai(x) { return LOAI[KIEU[x.type]]; }
function so(c) { return c.name + ' (hướng ' + (c.az == null ? 'chưa rõ' : c.az + '°') + ')'; }
function title(x) { return x.a.name + ' và ' + x.b.name; }
function why(x) {
  var p = ma(x.a) + ' ' + x.a.pci, t = x.a.band + ' ARFCN ' + P.fr(x.a);
  if (x.type === 'site') return 'Hai sector cùng trạm cùng dùng ' + p + ' trên ' + t + '. Máy không phân biệt được hai cell, dễ rớt và không chuyển giao được.';
  if (x.type === 'hit') return 'Cách nhau ' + km(x.d) + ', cùng ' + p + ' trên ' + t + '. Có chỗ ước tính nghe được cả hai cell, mức của cell yếu hơn khoảng ' + Math.round(x.v) + ' dBm.';
  if (x.type === 'mix') return 'Cách nhau ' + km(x.d) + ', cùng ' + p + ' trên ' + t + '. Cả hai đều là láng giềng của ' + x.c.name + ', nên chuyển giao từ cell này có thể đi nhầm trạm.';
  if (x.type === 'mod3') return x.a.pci + ' và ' + x.b.pci + ' chia 3 cùng dư ' + x.a.pci % 3 + '. Hai sector cùng trạm phát tín hiệu tham chiếu đè lên nhau, làm giảm SINR ở vùng giáp ranh.';
  if (x.type === 'dup') return 'Hai dòng cùng vị trí, cùng hướng, cùng ' + p + ' và ' + t + ' nhưng khác ID. Thường là trạm đã đổi eNodeB mà chưa xoá dòng cũ, hoặc sóng mang thứ hai ghi sai ARFCN.';
  return 'Cùng ID ' + x.id + '. ' + (x.d < 60 ? 'Cellfile có hai dòng cho một cell' + (x.a.az != null && x.a.az === x.b.az ? ', hoặc sóng mang thứ hai ghi sai CI hay ARFCN.' : '.') : 'Hai trạm cách nhau ' + km(x.d) + ' nên app có thể nối nhầm trạm khi đo.');
}
function lam(x) {
  if (!x.doi) return 'Đối chiếu với hệ thống rồi sửa cellfile'; var c = x.doi.c, t = x.doi.to;
  return 'Đổi ' + ma(c) + ' của ' + c.name + ' từ ' + c.pci + ' sang ' + t.pci;
}
function lamThem(x) {
  if (!x.doi) return 'Nếu trên hệ thống khai đúng như cellfile thì đây là lỗi thật, cần đổi PCI một cell.';
  var t = x.doi.to, s = t.d >= 60000 ? 'Trong 60 km không có cell cùng tần số nào dùng số này.' : 'Cell cùng tần số gần nhất dùng số này cách ' + km(t.d) + '.';
  return s + ' Nên đổi vào giờ thấp điểm vì cell phải khởi động lại, rồi cập nhật khai báo láng giềng ở các trạm quanh đó.' + (window.Opt.moran(x.doi.c) ? ' Đây là cell dùng chung, cần phối hợp với nhà mạng kia.' : '');
}
function lay() { return X.terrain().then(function (T) { if (!T) throw new Error('Không đọc được dữ liệu địa hình'); if (!X.S.cells.length) throw new Error('Chưa có cellfile. Hãy nhập file .CEL trong Cài đặt.'); if (!goc || goc.nguon !== X.S.cells) { goc = new P(T, X.S.cells); goc.nguon = X.S.cells; } return goc; }); }

function render() {
  var o = $('pci'), h = '<div class="box"><b>Kiểm tra PCI từ cellfile</b><p class="sub">Tìm cell trùng PCI, nhầm PCI và lỗi khai báo mà không cần đi đo. Tính theo địa hình, hướng và độ cao anten.</p><div class="btns"><button class="b p" id="pgo"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Đang kiểm tra' : r ? 'Kiểm tra lại' : 'Kiểm tra') + '</button>' + (r && !busy ? '<button class="b" id="pmap">Xem tất cả trên bản đồ</button>' : '') + '</div><p class="sub" id="pst"></p></div>';
  h += '<div class="box"><b>Láng giềng nên có của một cell</b><input id="pq" type="search" placeholder="Gõ tên cell, ví dụ ABC001M11" autocomplete="off" value="' + E(tim) + '"><div id="pr"></div><div class="btns"><button class="b" id="pnb"' + (busy ? ' disabled' : '') + '>Xuất láng giềng mọi cell 4G</button></div><p class="sub" id="pns">' + E(bao || 'Cellfile không có danh sách láng giềng đang khai, nên app tính danh sách nên có để đối chiếu với hệ thống.') + '</p></div>';
  if (r && !busy) {
    var n = {}; r.items.forEach(function (x) { var k = KIEU[x.type]; n[k] = (n[k] || 0) + 1; }); var l = r.items.filter(function (x) { return !loc || KIEU[x.type] === loc; });
    h += '<h2>' + (r.items.length ? r.items.length + ' chỗ cần xem' : 'Không thấy lỗi PCI nào') + '</h2><p class="sub">Đã xét ' + r.cells.length + ' cell.' + (r.thieu.length ? ' ' + r.thieu.length + ' cell thiếu tần số, PCI hoặc azimuth trong cellfile nên chưa xét được.' : '') + '</p>';
    if (r.items.length) h += '<div class="chips"><button data-v="" class="' + (loc ? '' : 'on') + '">Tất cả</button>' + Object.keys(LOAI).filter(function (k) { return n[k]; }).map(function (k) { return '<button data-v="' + k + '" class="' + (loc === k ? 'on' : '') + '"><i style="background:' + LOAI[k][1] + '"></i>' + LOAI[k][0] + ' ' + n[k] + '</button>'; }).join('') + '</div>';
    l.slice(0, more).forEach(function (x) { var i = r.items.indexOf(x); h += '<button class="box oi" data-i="' + i + '"><span class="ot" style="color:' + loai(x)[1] + '">' + (i + 1) + '. ' + loai(x)[0] + ', ' + x.a.tech + '</span><b>' + E(title(x)) + '</b><span class="sub">' + E(why(x)) + '</span><span class="oa">' + E(lam(x)) + '</span></button>'; });
    if (l.length > more) h += '<div class="btns"><button class="b" id="pmo">Xem thêm ' + (l.length - more) + ' chỗ</button></div>';
    h += '<div class="btns"><button class="b" id="pkm">Xuất KMZ</button><button class="b" id="pcs">Xuất CSV</button>' + (r.thieu.length ? '<button class="b" id="pth">Xuất cell thiếu dữ liệu</button>' : '') + '</div><p class="sub">Vùng phủ là ước tính, nên kiểm tra lại PCI trên hệ thống trước khi đổi. Các PCI đề xuất đã tránh đụng nhau.</p>';
  }
  o.innerHTML = h; $('pgo').onclick = go; $('pq').oninput = function () { tim = this.value; ketqua(); }; ketqua(); $('pnb').onclick = xuatNb;
  o.querySelectorAll('[data-v]').forEach(function (e) { e.onclick = function () { loc = e.dataset.v; more = 30; render(); }; });
  o.querySelectorAll('[data-i]').forEach(function (e) { e.onclick = function () { show(+e.dataset.i); }; });
  if ($('pmo')) $('pmo').onclick = function () { more += 30; render(); };
  if ($('pkm')) { $('pmap').onclick = all; $('pkm').onclick = function () { X.N.save('kiem_tra_pci_' + X.stamp() + '.kmz', kml()); }; $('pcs').onclick = function () { X.N.save('kiem_tra_pci_' + X.stamp() + '.csv', csv()); }; }
  if ($('pth')) $('pth').onclick = function () { X.N.save('cell_thieu_du_lieu_' + X.stamp() + '.csv', X.csv([['Cell', 'Công nghệ', 'CSHT', 'Thiếu PCI', 'Thiếu tần số', 'Thiếu azimuth']].concat(r.thieu.map(function (c) { return [c.name, c.tech, c.csht, c.pci == null ? 'x' : '', P.fr(c) == null ? 'x' : '', c.az == null ? 'x' : '']; })))); };
}
function ketqua() {
  var q = tim.trim().toUpperCase().replace(/[\s_]+/g, '-'), o = $('pr'); if (q.length < 3) { o.innerHTML = ''; return; }
  var l = X.S.cells.filter(function (c) { return c.name.toUpperCase().replace(/_/g, '-').indexOf(q) >= 0; }); o.innerHTML = l.length ? '' : '<p class="sub">Không thấy cell nào.</p>';
  l.slice(0, 12).forEach(function (c) { var b = document.createElement('button'); b.className = 'row'; b.innerHTML = '<b>' + E(c.name) + '</b><div class="sub">' + E([c.band, ma(c) + ' ' + (c.pci == null ? '-' : c.pci)].filter(Boolean).join(' · ')) + '</div>'; b.onclick = function () { lang(c); }; o.appendChild(b); });
}
function st(t) { var e = $('pst'); if (e) e.textContent = t; }
async function go() {
  if (busy) return; busy = true; clear(); X.closeSheet(); render(); st('Đang nạp địa hình');
  try { r = await (await lay()).run(st); loc = ''; more = 30; } catch (e) { r = null; X.toast(e.message || 'Không kiểm tra được'); }
  busy = false; render();
}
/* Vẽ */
function quat(c, col, m, dash) { if (c.az != null) L.polygon(X.sectorPts(c, m), { renderer: svg, color: col, weight: 2.5, fillColor: col, fillOpacity: dash ? 0.08 : 0.35, dashArray: dash ? '5 5' : null }).addTo(lop); }
function noi(a, b, col, dash) { L.polyline([[a.lat, a.lon], [b.lat, b.lon]], { renderer: svg, color: col, weight: 3, dashArray: dash || null }).addTo(lop); }
function nhan(c, t) { L.circleMarker([c.lat, c.lon], { renderer: svg, radius: 5, color: '#fff', weight: 2, fillColor: '#14212e', fillOpacity: 1 }).bindTooltip(E(t), { permanent: true, direction: 'top', offset: [0, -4], className: 'sn' }).addTo(lop); }
function vua(pts, e) { map.fitBounds(pts, { paddingTopLeft: [30, 150], paddingBottomRight: [30, e ? Math.min(e.offsetHeight + 20, map.getSize().y * 0.6) : 110], maxZoom: 15, animate: false }); }
function all() {
  clear(); X.closeSheet(); X.page('map'); X.unfollow(); var pts = [];
  r.items.forEach(function (x, i) { if (loc && KIEU[x.type] !== loc) return; pts.push([x.pos.lat, x.pos.lon]); L.marker([x.pos.lat, x.pos.lon], { icon: L.divIcon({ className: 'dn', iconSize: [24, 24], html: '<span style="background:' + loai(x)[1] + '">' + (i + 1) + '</span>' }) }).on('click', function () { show(i); }).addTo(lop); });
  if (pts.length) vua(pts); X.bar('Lỗi PCI: bấm vào số để xem', clear);
}
function show(i) {
  var x = r.items[i], col = loai(x)[1], pts = [[x.a.lat, x.a.lon], [x.b.lat, x.b.lon]], m = Math.max(200, Math.min(1500, x.d * 0.3)); clear(); X.page('map'); X.unfollow();
  quat(x.a, col, m); quat(x.b, x.d < 60 ? '#0b5cab' : col, x.d < 60 ? m * 0.8 : m);
  if (x.d >= 60) { noi(x.a, x.b, col, '6 6'); nhan(x.a, X.shortName(x.a)); nhan(x.b, X.shortName(x.b)); } else nhan(x.a, X.shortName(x.a));
  if (x.c) { quat(x.c, '#0b5cab', m); noi(x.c, x.a, '#0b5cab'); noi(x.c, x.b, '#0b5cab'); nhan(x.c, X.shortName(x.c)); pts.push([x.c.lat, x.c.lon]); }
  var h = '<div class="sh"><div><span class="ot" style="color:' + col + '">' + (i + 1) + '. ' + loai(x)[0] + '</span><b>' + E(title(x)) + '</b></div><button class="x">Đóng</button></div><p>' + E(why(x)) + '</p><div class="row"><b>' + E(lam(x)) + '</b><div class="sub">' + E(lamThem(x)) + '</div></div><div class="row"><div class="sub">' + E(so(x.a)) + '<br>' + E(so(x.b)) + (x.all && x.all.length > 2 ? '<br>và ' + (x.all.length - 2) + ' dòng khác cùng ID' : '') + '</div></div><div class="btns"><button class="b" id="pbk">Về danh sách</button></div>';
  var e = X.sheet(h, clear); $('pbk').onclick = function () { X.closeSheet(); X.page('opt'); }; vua(pts, e);
}
/* Láng giềng nên có của một cell */
function lang(c) {
  lay().then(function (g) {
    if (c.az == null || c.pci == null || P.fr(c) == null) throw new Error('Cell này thiếu tần số, PCI hoặc azimuth trong cellfile');
    var t = g.nbr(c).slice(0, 16), k = g.nbr(c, 12000, true).filter(function (x) { return x.c.tan !== c.tan; }).slice(0, 12), same = g.around(c, 60000, c.tan).filter(function (x) { return x.c !== c && x.c.pci === c.pci; }).sort(function (a, b) { return a.d - b.d; })[0], pts = [[c.lat, c.lon]];
    clear(); X.page('map'); X.unfollow(); var far = t.length ? t[t.length >> 1].d : 1000, m = Math.max(150, Math.min(900, far * 0.3)); t.forEach(function (x) { if (x.d > 60) noi(c, x.c, '#0b7a3b'); quat(x.c, '#0b7a3b', m * 0.8, true); pts.push([x.c.lat, x.c.lon]); }); quat(c, '#0b5cab', m); nhan(c, X.shortName(c));
    function bang(l) { return '<table class="tb"><tr><th>Cell</th><th>' + ma(c) + '</th><th>Cách</th></tr>' + l.map(function (x) { return '<tr><td>' + E(x.c.name) + '</td><td>' + x.c.pci + '</td><td>' + (x.d < 60 ? 'cùng trạm' : km(x.d)) + '</td></tr>'; }).join('') + '</table>'; }
    var e = X.sheet('<div class="sh"><div><b>' + E(c.name) + '</b><div class="sub">' + E(c.band + ' · ' + ma(c) + ' ' + c.pci) + '</div></div><button class="x">Đóng</button></div><p>' + E(same ? 'Cell cùng tần số trùng ' + ma(c) + ' gần nhất là ' + same.c.name + ', cách ' + km(same.d) + '.' : 'Trong 60 km không có cell cùng tần số nào trùng ' + ma(c) + '.') + '</p><h2>Cùng tần số, nên khai trước</h2>' + (t.length ? bang(t) : '<p class="sub">Không có cell nào đủ gần.</p>') + (k.length ? '<h2>Khác tần số</h2>' + bang(k) : '') + '<div class="btns"><button class="b" id="pbk">Về danh sách</button></div>', clear);
    $('pbk').onclick = function () { X.closeSheet(); X.page('opt'); }; vua(pts, e);
  }).catch(function (e) { X.toast(e.message); });
}
async function xuatNb() {
  if (busy) return; busy = true; render();
  try {
    var g = await lay(), l = g.cells.filter(function (c) { return c.tech === '4G'; }), t = [['Cell', 'eNodeB', 'CI', 'EARFCN', 'PCI', 'Thứ tự', 'Láng giềng', 'eNodeB láng giềng', 'CI láng giềng', 'PCI láng giềng', 'Khoảng cách (m)', 'Mức nghe chung ước tính (dBm)']], z = Date.now();
    for (var i = 0; i < l.length; i++) { g.nbr(l[i]).slice(0, 16).forEach(function (x, k) { var c = l[i], n = x.c; t.push([c.name, c.node, c.ci, c.arfcn, c.pci, k + 1, n.name, n.node, n.ci, n.pci, Math.round(x.d), Math.round(x.v)]); }); if (Date.now() - z > 40) { bao = 'Đang tính ' + Math.round(i / l.length * 100) + '%'; $('pns').textContent = bao; await new Promise(function (ok) { setTimeout(ok, 0); }); z = Date.now(); } }
    X.N.save('lang_gieng_4G_' + X.stamp() + '.csv', X.csv(t)); bao = 'Đã xuất ' + (t.length - 1) + ' quan hệ cùng tần số của ' + l.length + ' cell 4G.';
  } catch (e) { bao = ''; X.toast(e.message || 'Không tính được'); }
  busy = false; render();
}
function csv() {
  return X.csv([['STT', 'Loại', 'Mức', 'Công nghệ', 'Cell 1', 'PCI 1', 'Azimuth 1', 'Cell 2', 'PCI 2', 'Azimuth 2', 'Tần số', 'Khoảng cách (m)', 'Cell bị ảnh hưởng', 'Nhận định', 'Cell nên đổi', 'PCI mới', 'Cell trùng PCI mới gần nhất (m)']].concat(r.items.map(function (x, i) { return [i + 1, loai(x)[0], x.level, x.a.tech, x.a.name, x.a.pci, x.a.az, x.b.name, x.b.pci, x.b.az, P.fr(x.a), Math.round(x.d), x.c ? x.c.name : '', why(x), x.doi ? x.doi.c.name : '', x.doi ? x.doi.to.pci : '', x.doi ? x.doi.to.d >= 60000 ? 'trên 60000' : Math.round(x.doi.to.d) : '']; })));
}
function kml() {
  var o = '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Kiểm tra PCI</name>';
  Object.keys(LOAI).forEach(function (k) { var c = LOAI[k][1], m = 'ff' + c.slice(5, 7) + c.slice(3, 5) + c.slice(1, 3); o += '<Style id="' + k + '"><IconStyle><color>' + m + '</color><Icon><href>http://maps.google.com/mapfiles/kml/shapes/placemark_circle.png</href></Icon></IconStyle><LineStyle><color>' + m + '</color><width>3</width></LineStyle></Style>'; });
  Object.keys(LOAI).forEach(function (k) { o += '<Folder><name>' + LOAI[k][0] + '</name>'; r.items.forEach(function (x, i) { if (KIEU[x.type] !== k) return; o += '<Placemark><name>' + E((i + 1) + '. ' + title(x)) + '</name><styleUrl>#' + k + '</styleUrl><description>' + E(why(x) + '\n\n' + lam(x) + '\n' + lamThem(x)) + '</description><MultiGeometry><Point><coordinates>' + x.pos.lon.toFixed(6) + ',' + x.pos.lat.toFixed(6) + '</coordinates></Point>' + (x.d >= 60 ? '<LineString><coordinates>' + x.a.lon + ',' + x.a.lat + ' ' + x.b.lon + ',' + x.b.lat + '</coordinates></LineString>' : '') + '</MultiGeometry></Placemark>'; }); o += '</Folder>'; });
  return o + '</Document></kml>';
}
return { render: render, clear: clear, kho: lay, why: why, lam: lam, lamThem: lamThem };
};
