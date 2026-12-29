/* Màn hình Tối ưu: chọn log, danh sách vùng cần xử lý, xem trên bản đồ kèm mặt cắt địa hình, xuất báo cáo. */
window.OptUI = function (X) {
'use strict';
var C = window.Core, O = window.Opt, E = C.esc, $ = X.$, map = X.map, km = X.km, res = null, ter = null, plan = null, busy = false, pickd = null, kind = '', names = '', dia = null;
var TYPE = { hole: ['Lõm sóng', '#d3202a'], weak: ['Sóng yếu', '#f0701a'], cross: ['Chéo sector', '#7a2fb5'], over: ['Overshoot', '#0b5cab'], noise: ['Nhiễu chồng lấn', '#a87c00'] };
map.createPane('opt').style.zIndex = 440; map.getPane('opt').style.pointerEvents = 'none';
var svg = L.svg({ padding: 0.3, pane: 'opt' }), layer = L.layerGroup().addTo(map);

function data() {
  return ter || (ter = Promise.all([fetch('terrain.bin').then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(function (b) { return new O.Terrain(b); }).catch(function () { ter = null; return null; }),
    X.readFile('cel/de-xuat.json').then(JSON.parse).catch(function () { return []; })]).then(function (a) { plan = a[1]; dia = a[0]; return a[0]; }));
}
/* Tên nơi gần nhất từ địa danh của bản đồ trong máy. */
function place(p) { var best = null, bd = 6000; MapData.labels().forEach(function (l) { if (Math.abs(l[2] - p.lat) > 0.06 || Math.abs(l[1] - p.lon) > 0.06) return; var d = C.dist(p, { lat: l[2], lon: l[1] }); if (d < bd) { bd = d; best = l; } }); return best ? (bd < 700 ? '' : 'Cách ' + km(bd) + ' từ ') + best[0] : ''; }
var DUONG = { trunk: 'quốc lộ', primary: 'đường lớn', secondary: 'đường tỉnh', tertiary: 'đường liên xã', unclassified: 'đường xã', residential: 'đường khu dân cư' };
function cho(s) { return s.road ? ' Chỗ này nằm trong khu dân cư, sát ' + (s.road.name || DUONG[s.road.cls]) + '.' : ''; }
function pc(x) { return Math.round(x * 100) + '%'; }
function deg(x) { return Math.round(x * 10) / 10 + '°'; }
function note(c) { return O.moran(c) ? ' Đây là cell dùng chung với MobiFone, cần phối hợp khi chỉnh.' : ''; }

/* Lý do địa hình: đồi nào chắn giữa trạm và vùng yếu. */
function block(c, p) {
  var res = { T: dia }; if (!res.T || !res.T.has(p)) return null; var h = c.h > 3 ? c.h : 30, l = O.link(res.T, c, h, c.band, p); if (l.ob.i < 0 || l.ob.loss < 3) return null;
  var pr = res.T.profile(c, p), q = pr[l.ob.i]; return { d: q.d, dz: Math.round(q.z - res.T.at(c.lat, c.lon)), over: Math.round(l.ob.over), loss: Math.round(l.ob.loss) };
}
function options(x) {        // danh sách việc cần làm, theo thứ tự nên thử
  var a = [], f = x.fix;
  function gain(o) { return ' Dự kiến ' + pc(o.share) + ' vùng này lên trên -105 dBm, trung vị khoảng ' + Math.round(o.med) + ' dBm.'; }
  function one(o) {
    var c = o.c;
    if (o.kind === 'layer') return { t: 'Kiểm tra cell ' + c.name + ' (' + c.band + ')', d: 'Cell này có sẵn gần đó và theo tính toán đã phủ được ' + pc(o.share) + ' vùng, nhưng máy không bắt vào. Xem cell có đang phát không và tham số chuyển băng tần.' + note(c) };
    if (o.kind === 'band') return { t: 'Lắp thêm L900 tại trạm ' + X.shortName(c), d: 'Trạm chưa có băng tần thấp. L900 đi xa và vòng qua đồi tốt hơn, đặt cùng hướng ' + c.az + '°.' + gain(o) + note(c) };
    var s = []; if (o.dt) s.push('tilt từ ' + deg(o.tilt - o.dt) + ' ' + (o.dt < 0 ? 'giảm còn ' : 'tăng lên ') + deg(o.tilt)); if (o.ds) s.push('azimuth từ ' + c.az + '° sang ' + Math.round(o.az) + '°');
    return { t: 'Chỉnh ' + c.name + ': ' + s.join(', '), d: gain(o) + (o.checked ? ' Đã xét ' + o.checked + ' ô đo khác của cell này, ' + (o.harm ? pc(o.harm) + ' bị yếu đi.' : 'không ô nào tụt xuống mức yếu.') : ' Chưa có điểm đo khác của cell này để xét ảnh hưởng, nên đo lại sau khi chỉnh.') + (x.srv.length && !x.srv.some(function (q) { return O.cung(q, c); }) ? ' Máy chưa bắt vào băng ' + c.band + ' ở đây, nên xem cả tham số chuyển băng tần.' : '') + note(c), c: c, o: o };
  }
  if (f) {
    if (f.check) a.push({ t: 'Kiểm tra trạm ' + X.shortName(f.check.c) + ' trước', d: 'Theo vị trí và địa hình, chỗ này đáng lẽ đạt khoảng ' + f.check.pred + ' dBm nhưng đo ' + (x.lost > 0.5 ? 'mất sóng' : 'chỉ ' + f.check.meas + ' dBm') + '. Có thể cell tắt, hỏng thiết bị, suy hao cáp hoặc cellfile sai.' + (f.check.seen ? '' : ' Log không bắt được cell nào của trạm này.'), c: f.check.c });
    if (f.plan) a.push(one(f.plan)); if (f.alt) a.push(one(f.alt)); if (f.part) { var p = one(f.part); p.t += ' (chỉ đỡ một phần)'; a.push(p); }
    if (f.site) {
      var s = f.site, m = s.plan ? 'Gần vị trí số ' + s.plan.n + ' (' + s.plan.xa + ') trong danh sách 40 trạm đề xuất 2027. ' : '';
      a.push({ t: (s.small ? 'Lắp trạm nhỏ hoặc bộ lặp sóng' : 'Xây trạm mới') + ' tại ' + s.lat.toFixed(5) + ', ' + s.lon.toFixed(5), site: s,
        d: (f.plan ? '' : f.tried ? 'Chỉnh tilt, azimuth hoặc thêm L900 ở các trạm trong 9 km không đủ phủ vùng này. ' : 'Không có trạm nào trong 9 km. ') + m + (s.h === 18 ? 'Cột remote sector 18 m, ' : s.h === 36 ? 'Cột macro 36 m, ' : 'Cột ' + s.h + ' m, ') + (s.band === 'L900' ? 'L900 và L1800' : 'L1800') + (s.z != null && s.near && res.T.has(s.near.c) ? ', mặt đất ' + X.cao(s.z - Math.round(res.T.at(s.near.c.lat, s.near.c.lon))) + ' chân trạm ' + X.shortName(s.near.c) : '') + '.' + gain(s) + (s.pop2 != null ? ' Khoảng ' + s.pop2 + ' dân trong bán kính 2 km quanh trạm.' : '') + (s.dan === false ? ' Quanh đây không có cụm dân cư, vị trí chỉ được chọn sát đường.' : cho(s)) + (s.pop2 != null && s.pop2 < 100 ? ' Nơi này rất ít dân, chỉ nên làm khi tuyến đường quan trọng.' : '') + (s.used > 1 ? ' Vị trí này dùng chung cho ' + s.used + ' vùng yếu.' : '') + ' Cần khảo sát mặt bằng, nguồn điện và truyền dẫn.' });
    }
    if (!a.length) a.push({ t: 'Cần khảo sát tại chỗ', d: 'Chưa tìm được phương án nào phủ được ít nhất 30% vùng này, kể cả trạm mới trong bán kính 2,5 km.' });
  } else if (x.type === 'cross') {
    a.push(x.mode === 'swap' ? { t: 'Kiểm tra chéo cáp giữa hai sector', d: 'Đo RRU, jumper và feeder tại trạm. Nếu cáp đúng thì azimuth hoặc tên cell trong cellfile bị đảo.' } : x.mode === 'turn' ? { t: 'Kiểm tra thứ tự cáp cả ba sector', d: 'Cả ba sector đều lệch, thường do đấu xoay vòng hoặc azimuth trong cellfile sai.' } : { t: 'Kiểm tra azimuth và cáp của sector', d: 'Mới thấy ở một hướng. Đo thêm một vòng quanh trạm trong bán kính 500 m để chắc chắn.' });
  } else if (x.type === 'over') {
    a.push(x.tilt ? { t: 'Tăng tilt ' + x.c.name + ' lên ' + deg(x.tilt.tilt), d: 'Hiện là ' + deg(x.tilt.tilt - x.tilt.dt) + '. Mức thu của cell này tại đây giảm khoảng ' + Math.round(x.tilt.drop) + ' dB để máy chuyển sang trạm gần.' + (x.tilt.checked ? ' Các điểm gần trạm đã đo vẫn đạt.' : ' Chưa có điểm đo gần trạm để xét ảnh hưởng.') + note(x.c), c: x.c } : { t: 'Xem lại công suất và độ cao ' + x.c.name, d: 'Tăng tilt không đủ kéo vùng phủ về mà không làm yếu chỗ khác.' + note(x.c), c: x.c });
  } else {
    if (x.riv.length) a.push({ t: 'Tăng tilt của ' + x.riv.map(function (c) { return c.name; }).join(', '), d: (x.seen ? 'Máy đo thấy' : 'Tính toán cho thấy') + ' các cell này mạnh gần bằng ' + x.c.name + ' trên cùng tần số. Tăng 1° đến 2° rồi đo lại, để chỗ này chỉ còn một cell trội.' });
    if (x.mod3.length) a.push({ t: 'Xem lại PCI', d: x.c.name + ' và ' + x.mod3.map(function (c) { return c.name; }).join(', ') + ' trùng PCI chia 3 dư ' + x.c.pci % 3 + ', làm tăng nhiễu tín hiệu tham chiếu.' });
    if (!a.length) a.push({ t: 'Tìm nguồn nhiễu', d: 'Không thấy cell cùng tần số nào đủ mạnh gần đây. Kiểm tra nhiễu ngoài hoặc tải cao của ' + x.c.name + '.' });
  }
  return a;
}
function why(x) {
  var s = [], p = x.pos;
  if (x.type === 'hole' || x.type === 'weak') {
    s.push((x.size > 60 ? 'Dài khoảng ' + km(x.size) + ', ' : '') + (x.lvl == null ? 'mất sóng 4G' : 'trung vị ' + x.lvl + ' dBm') + (x.lvl != null && x.lost > 0.05 ? ', ' + pc(x.lost) + ' chỗ mất 4G' : '') + (x.srv.length ? ', đang bắt ' + x.srv.slice(0, 2).map(function (c) { return c.name; }).join(' và ') : '') + '.');
    var c = x.srv[0] && x.srv[0].az != null ? x.srv[0] : x.fix.top && x.fix.top.c, b = c && block(c, p);
    if (b) s.push('Giữa trạm ' + X.shortName(c) + ' và đây có đồi che, cách trạm ' + km(b.d) + ', đỉnh ' + X.cao(b.dz) + ' chân trạm, nhô lên đường truyền thẳng ' + Math.max(1, b.over) + ' m.');
    else if (c) { var d = C.dist(c, p); s.push('Không bị địa hình chắn' + (d > 2500 ? ', chủ yếu do trạm xa ' + km(d) + '.' : '. Cách trạm ' + X.shortName(c) + ' ' + km(d) + '.')); }
    if (x.pop) s.push('Khoảng ' + x.pop + ' dân quanh đây.');
  } else if (x.type === 'cross') x.pairs.forEach(function (q) { s.push('Trước mặt ' + q.want.name + ' (azimuth ' + q.want.az + '°) máy lại bắt ' + q.got.name + ' (azimuth ' + q.got.az + '°) ở ' + q.b.length + '/' + q.n + ' ô đo.'); });
  else if (x.type === 'over') s.push('Máy bắt ' + x.c.name + ' cách ' + km(x.d) + ', trong khi có ' + Math.round(x.n) + ' trạm gần hơn hướng về đây.' + (x.local ? ' Trạm gần nên phục vụ chỗ này là ' + x.local.c.name + ', cách ' + km(x.local.d) + ', dự kiến khoảng ' + Math.round(x.local.v) + ' dBm.' : ''));
  else s.push('Sóng khoẻ ' + x.lvl + ' dBm nhưng SINR chỉ ' + x.snr + ' dB.');
  return s.join(' ');
}
function title(x) { return x.type === 'cross' ? 'Trạm ' + X.shortName(x.pairs[0].want) + (x.sure > 1 ? '' : ' (nghi ngờ)') : place(x.pos) || x.pos.lat.toFixed(5) + ', ' + x.pos.lon.toFixed(5); }

/* ---------- Trang danh sách ---------- */
function render() {
  var o = $('opt'), l = JSON.parse(X.N.listLogs() || '[]').filter(function (f) { return f.size > 0; }), h = '';
  if (!l.length) { o.innerHTML = '<p class="sub">Chưa có log nào. Vào Bản đồ, bấm ' + (window.Native.auto ? 'Bắt đầu đo' : 'Ghi log') + ' rồi đi đo một vòng, sau đó quay lại đây.</p>'; return; }
  if (!pickd) { pickd = {}; pickd[l[0].name] = 1; }
  h = '<div class="box"><b>Chọn log để phân tích</b>' + l.slice(0, 30).map(function (f) { return '<label class="f"><span>' + E(f.name.replace(/\.jsonl$/, '')) + '<div class="sub">' + Math.max(1, Math.round(f.size / 1024)) + ' KB' + (X.tenLog(f.name) ? ', ' + E(X.tenLog(f.name)) : '') + '</div></span><input type="checkbox" data-l="' + E(f.name) + '"' + (pickd[f.name] ? ' checked' : '') + '></label>'; }).join('') + '<div class="btns"><button class="b p" id="ogo">' + (busy ? 'Đang phân tích' : 'Phân tích') + '</button></div><p class="sub" id="ost"></p></div>';
  if (res) {
    var n = {}; res.items.forEach(function (x) { n[x.type] = (n[x.type] || 0) + 1; });
    h += '<h2>' + (res.items.length ? res.items.length + ' chỗ cần xử lý' : 'Không thấy chỗ nào cần xử lý') + '</h2><p class="sub">' + E(names + '. ' + res.bins + ' ô đo 40 m. ' + (res.T ? '' : 'Không đọc được dữ liệu địa hình nên chưa xét đồi núi. ') + (res.nCal >= 5 ? 'Mô hình đã hiệu chỉnh theo log này, sai số trung vị khoảng ' + Math.round(res.err) + ' dB.' : 'Log có quá ít điểm bắt được cell trong cellfile nên con số dự kiến kém tin cậy.') + (res.cut ? ' Chỉ xét 60 vùng yếu lớn nhất, còn ' + res.cut + ' vùng nhỏ hơn.' : '')) + '</p>';
    if (res.items.length) h += '<div class="chips"><button data-k="" class="' + (kind ? '' : 'on') + '">Tất cả</button>' + Object.keys(TYPE).filter(function (k) { return n[k]; }).map(function (k) { return '<button data-k="' + k + '" class="' + (kind === k ? 'on' : '') + '"><i style="background:' + TYPE[k][1] + '"></i>' + TYPE[k][0] + ' ' + n[k] + '</button>'; }).join('') + '</div>';
    res.items.forEach(function (x, i) { if (kind && x.type !== kind) return; var a = options(x); h += '<button class="box oi" data-i="' + i + '"><span class="ot" style="color:' + TYPE[x.type][1] + '">' + (i + 1) + '. ' + TYPE[x.type][0] + '</span><b>' + E(title(x)) + '</b><span class="sub">' + E(why(x)) + '</span><span class="oa">' + E(a[0].t) + (a.length > 1 ? '<span class="sub"> và ' + (a.length - 1) + ' phương án khác</span>' : '') + '</span></button>'; });
    if (res.items.length) h += '<div class="btns"><button class="b" id="okm">Xuất báo cáo KMZ</button><button class="b" id="ocs">Xuất báo cáo CSV</button></div><p class="sub">Mọi phương án chỉnh tilt, azimuth chỉ là đề xuất tính theo cellfile, có thể khác thực tế. Hãy kiểm tra tại trạm trước khi chỉnh, đo lại sau khi chỉnh và chạy công cụ quy hoạch trước khi đầu tư trạm mới.</p>';
  }
  o.innerHTML = h;
  o.querySelectorAll('[data-l]').forEach(function (e) { e.onchange = function () { if (e.checked) pickd[e.dataset.l] = 1; else delete pickd[e.dataset.l]; }; });
  o.querySelectorAll('[data-k]').forEach(function (e) { e.onclick = function () { kind = e.dataset.k; render(); }; });
  o.querySelectorAll('[data-i]').forEach(function (e) { e.onclick = function () { show(+e.dataset.i); }; });
  $('ogo').onclick = go; if ($('okm')) { $('okm').onclick = function () { X.N.save('toi_uu_' + stamp() + '.kmz', kml()); }; $('ocs').onclick = function () { X.N.save('toi_uu_' + stamp() + '.csv', csv()); }; }
}
function stamp() { return C.stamp(Date.now()).slice(0, 16).replace(/[-:]/g, '').replace(' ', '_'); }
function st(t) { var e = $('ost'); if (e) e.textContent = t; }
function go() {
  var l = Object.keys(pickd); if (busy) return; if (!l.length) { X.toast('Hãy chọn ít nhất một log'); return; } if (!$('ogo')) { X.toast('Log chưa có mẫu đo nào'); return; }
  busy = true; $('ogo').textContent = 'Đang phân tích'; st('Đang đọc log'); clear();
  var all = [], T;
  l.reduce(function (p, n) { return p.then(function () { return X.readLog(n, 0, true); }).then(function (x) { all = all.concat(x); }); }, Promise.resolve()).then(function () { st('Đang nạp địa hình'); return data(); }).then(function (t) {
    T = t; if (!all.some(function (a) { return a.pos; })) throw new Error('Log không có toạ độ GPS');
    var o = new O.Optimizer(all, X.S.cells, T, { planned: plan, road: MapData.road }), w = o.bins.filter(function (b) { return b.weak; });
    st('Đang nạp đường sá'); return MapData.load(w, 2800).then(function () { return o.run(function (i, n) { st('Đang tính phương án ' + i + '/' + n); }); });
  }).then(function (r) { MapData.free(); res = r; res.T = T; kind = ''; names = l.length > 1 ? l.length + ' log' : 'Log ' + l[0].replace(/\.jsonl$/, ''); busy = false; render(); }, function (e) { busy = false; render(); X.toast(e.message || 'Không phân tích được'); });
}

/* ---------- Xem một vùng trên bản đồ ---------- */
function clear() { layer.clearLayers(); }
function line(a, b, col, dash) { L.polyline([[a.lat, a.lon], [b.lat, b.lon]], { renderer: svg, color: '#fff', weight: 6, opacity: 0.85 }).addTo(layer); L.polyline([[a.lat, a.lon], [b.lat, b.lon]], { renderer: svg, color: col, weight: 3, dashArray: dash || null }).addTo(layer); }
function fan(c, az, col, dash) { L.polygon(X.sectorPts({ lat: c.lat, lon: c.lon, az: az, bw: c.bw }, Math.max(250, Math.min(900, C.dist(c, cur.pos) * 0.4))), { renderer: svg, color: col, weight: 2.5, fillColor: col, fillOpacity: dash ? 0 : 0.3, dashArray: dash || null }).addTo(layer); }
var cur = null;
function show(i) {
  var x = cur = res.items[i], a = options(x), col = TYPE[x.type][1], pts = [], from = null; clear(); X.page('map'); X.unfollow();
  x.bins.forEach(function (b) { pts.push([b.lat, b.lon]); L.circleMarker([b.lat, b.lon], { renderer: svg, radius: 7, color: '#fff', weight: 1, fillColor: col, fillOpacity: 0.85 }).addTo(layer); });
  if (x.type === 'cross') x.pairs.forEach(function (q) { fan(q.want, q.want.az, '#5a6b7b', '5 5'); fan(q.got, q.got.az, col); pts.push([q.want.lat, q.want.lon]); });
  else {
    var act = a.filter(function (q) { return q.c || q.site; })[0], c = act && act.c || x.c || x.srv && x.srv[0] || x.fix && x.fix.top && x.fix.top.c;
    if (c && C.dist(c, x.pos) < 20000) { from = c; line(c, x.pos, '#5a6b7b', '6 6'); pts.push([c.lat, c.lon]); if (c.az != null) { fan(c, c.az, '#5a6b7b', '5 5'); if (act && act.o) fan(c, act.o.az, '#0b7a3b'); } }
    if (x.fix && x.fix.site) { var s = x.fix.site; line(s, x.pos, '#0b7a3b'); L.circleMarker([s.lat, s.lon], { renderer: svg, radius: 10, color: '#fff', weight: 3, fillColor: '#0b7a3b', fillOpacity: 1 }).bindTooltip(s.small ? 'Trạm nhỏ đề xuất' : 'Trạm mới đề xuất', { permanent: true, direction: 'top', offset: [0, -8], className: 'sn' }).addTo(layer); pts.push([s.lat, s.lon]); }
    if (x.type === 'over' && x.local) { line(x.local.c, x.pos, '#0b7a3b'); pts.push([x.local.c.lat, x.local.c.lon]); }
  }
  var h = '<div class="sh"><div><span class="ot" style="color:' + col + '">' + (i + 1) + '. ' + TYPE[x.type][0] + '</span><b>' + E(title(x)) + '</b></div><button class="x">Đóng</button></div><p>' + E(why(x)) + '</p>';
  var prof = []; if (from && res.T && x.type !== 'cross') prof.push([from, from.h > 3 ? from.h : 30, 'trạm ' + X.shortName(from)]); if (x.fix && x.fix.site && res.T) prof.push([x.fix.site, x.fix.site.h, 'trạm đề xuất']);
  a.forEach(function (q, k) { h += '<div class="row"><b>' + (a.length > 1 ? (k + 1) + '. ' : '') + E(q.t) + '</b><div class="sub">' + E(q.d) + '</div></div>'; });
  prof.forEach(function (q, k) { h += '<div class="sub" style="margin-top:12px">Mặt cắt từ ' + E(q[2]) + ' tới vùng này</div><canvas class="pf" data-k="' + k + '"></canvas>'; });
  h += '<p class="sub">Đây là đề xuất tính theo cellfile, có thể khác thực tế. Hãy kiểm tra tilt và azimuth thật tại trạm trước khi chỉnh.</p><div class="btns"><button class="b p" id="onv">Chỉ đường tới đây</button><button class="b" id="obk">Về danh sách</button></div>';
  var e = X.sheet(h, function () { clear(); }); $('onv').onclick = function () { X.N.navigate(x.pos.lat, x.pos.lon); }; $('obk').onclick = function () { X.closeSheet(); X.page('opt'); };
  prof.forEach(function (q, k) { profile(e.querySelector('[data-k="' + k + '"]'), q[0], q[1], x.pos); });
  map.fitBounds(pts, { paddingTopLeft: [30, 150], paddingBottomRight: [30, Math.min(e.offsetHeight + 20, map.getSize().y * 0.6)], maxZoom: 16, animate: false });
}
/* Mặt cắt địa hình với đường nhìn thẳng từ anten tới máy thu. */
function profile(cv, c, h, p) {
  if (!res.T.has(c) || !res.T.has(p)) { cv.hidden = true; return; }
  var pr = res.T.profile(c, p, 160), n = pr.length - 1, W = cv.clientWidth, H = 130, q = window.devicePixelRatio || 1, g = cv.getContext('2d'); cv.width = W * q; cv.height = H * q; g.scale(q, q); g.font = '11px Roboto,-apple-system,sans-serif';
  var za = pr[0].z + h, zb = pr[n].z + 1.5, lo = 1e9, hi = Math.max(za, zb), D = pr[n].d; pr.forEach(function (o) { var z = o.z + o.bulge; lo = Math.min(lo, z); hi = Math.max(hi, z); }); if (hi - lo < 60) hi = lo + 60;
  var X0 = 38, X = function (d) { return X0 + d / D * (W - X0 - 8); }, Y = function (z) { return 12 + (hi - z) / (hi - lo) * (H - 34); };
  g.beginPath(); g.moveTo(X(0), H - 18); pr.forEach(function (o) { g.lineTo(X(o.d), Y(o.z + o.bulge)); }); g.lineTo(X(D), H - 18); g.closePath(); g.fillStyle = '#c9bfa6'; g.fill(); g.strokeStyle = '#84775a'; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = '#d3202a'; pr.forEach(function (o, i) { if (i && i < n && o.z + o.bulge > za + (zb - za) * o.d / D) g.fillRect(X(o.d) - 1, Y(o.z + o.bulge), Math.max(2, (W - X0) / n), Math.max(2, Y(za + (zb - za) * o.d / D) - Y(o.z + o.bulge))); });
  g.strokeStyle = '#0b5cab'; g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(X(0), Y(za)); g.lineTo(X(D), Y(zb)); g.stroke(); g.setLineDash([]); g.lineWidth = 3; g.beginPath(); g.moveTo(X(0), Y(pr[0].z)); g.lineTo(X(0), Y(za)); g.stroke();
  g.fillStyle = '#5a6b7b'; g.fillText(Math.round(hi) + ' m', 2, 16); g.fillText(Math.round(lo) + ' m', 2, H - 20); g.fillText('Trạm', X0, H - 4); g.textAlign = 'right'; g.fillText(km(D), W - 8, H - 4);
}

/* ---------- Báo cáo ---------- */
function q(v) { v = String(v == null ? '' : v); if (/^[=+@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
function csv() {
  var r = [['STT', 'Loại', 'Nơi', 'Vĩ độ', 'Kinh độ', 'Chiều dài (m)', 'Trung vị (dBm)', 'Dân quanh đó', 'Nhận định', 'Phương án 1', 'Chi tiết 1', 'Phương án 2', 'Chi tiết 2', 'Phương án 3', 'Chi tiết 3', 'Trạm mới: vĩ độ', 'Trạm mới: kinh độ']];
  res.items.forEach(function (x, i) { var a = options(x), s = x.fix && x.fix.site, l = [i + 1, TYPE[x.type][0], title(x), x.pos.lat.toFixed(6), x.pos.lon.toFixed(6), Math.round(x.size || 0), x.lvl, x.pop, why(x)]; for (var k = 0; k < 3; k++) l.push(a[k] ? a[k].t : '', a[k] ? a[k].d.trim() : ''); l.push(s ? s.lat.toFixed(6) : '', s ? s.lon.toFixed(6) : ''); r.push(l); });
  return '\uFEFF' + r.map(function (l) { return l.map(q).join(','); }).join('\r\n') + '\r\n';
}
function kml() {
  function kc(h) { return 'ff' + h.slice(5, 7) + h.slice(3, 5) + h.slice(1, 3); }
  var o = '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Tối ưu vùng phủ</name>', ic = '<Icon><href>http://maps.google.com/mapfiles/kml/shapes/', seen = {};
  Object.keys(TYPE).forEach(function (k) { o += '<Style id="' + k + '"><IconStyle><color>' + kc(TYPE[k][1]) + '</color><scale>1</scale>' + ic + 'placemark_circle.png</href></Icon></IconStyle></Style><Style id="d' + k + '"><IconStyle><color>' + kc(TYPE[k][1]) + '</color><scale>0.4</scale>' + ic + 'shaded_dot.png</href></Icon></IconStyle><LabelStyle><scale>0</scale></LabelStyle></Style>'; });
  o += '<Style id="new"><IconStyle><color>ff3b7a0b</color><scale>1.3</scale>' + ic + 'target.png</href></Icon></IconStyle></Style>';
  Object.keys(TYPE).forEach(function (k) {
    var l = res.items.filter(function (x) { return x.type === k; }); if (!l.length) return; o += '<Folder><name>' + TYPE[k][0] + '</name>';
    l.forEach(function (x) { o += '<Folder><name>' + E((res.items.indexOf(x) + 1) + '. ' + title(x)) + '</name><Placemark><name>' + E((res.items.indexOf(x) + 1) + '. ' + TYPE[k][0]) + '</name><styleUrl>#' + k + '</styleUrl><description>' + E(why(x) + '\n\n' + options(x).map(function (a, i) { return (i + 1) + '. ' + a.t + '\n' + a.d.trim(); }).join('\n\n')) + '</description><Point><coordinates>' + x.pos.lon + ',' + x.pos.lat + '</coordinates></Point></Placemark>' + x.bins.map(function (b) { return '<Placemark><name>' + (b.lvl == null ? 'Mất 4G' : b.lvl + ' dBm') + '</name><styleUrl>#d' + k + '</styleUrl><Point><coordinates>' + b.lon.toFixed(6) + ',' + b.lat.toFixed(6) + '</coordinates></Point></Placemark>'; }).join('') + '</Folder>'; }); o += '</Folder>';
  });
  o += '<Folder><name>Trạm mới đề xuất</name>'; res.items.forEach(function (x) { var s = x.fix && x.fix.site; if (!s || seen[s.id]) return; seen[s.id] = 1; o += '<Placemark><name>' + E('Trạm mới ' + s.id) + '</name><styleUrl>#new</styleUrl><description>' + E(options(x).filter(function (a) { return a.site; })[0].d) + '</description><Point><coordinates>' + s.lon + ',' + s.lat + '</coordinates></Point></Placemark>'; });
  return o + '</Folder></Document></kml>';
}
return { render: render, clear: clear, terrain: data, chon: function (n) { if (busy) { X.toast('Đang phân tích log khác, chờ xong rồi bấm lại'); return; } pickd = {}; pickd[n] = 1; res = null; render(); go(); }, planned: function () { return plan || []; }, place: place, cho: cho, stamp: stamp,
  /* Chạy phân tích Tối ưu trên một danh sách điểm đo, kèm lời giải thích và phương án cho từng vùng. */
  phanTich: async function (list, it) { var T = await data(), o = new O.Optimizer(list, X.S.cells, T, { planned: plan, road: MapData.road, it: it }); await MapData.load(o.bins.filter(function (b) { return b.weak; }), 2800); try { var r = await o.run(); r.items.forEach(function (x) { x.why = why(x); x.viec = options(x); x.ten = title(x); x.kieu = TYPE[x.type]; }); return r; } finally { MapData.free(); } },
  csv: function (r) { return '\uFEFF' + r.map(function (l) { return l.map(q).join(','); }).join('\r\n') + '\r\n'; } };
};
