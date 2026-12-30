/* Màn hình Phản ánh khách hàng: tạo phản ánh, đo quanh nhà, tự phân tích, đo lại sau xử lý. Mọi thứ chỉ lưu trong máy. */
window.PhanAnhUI = function (X) {
'use strict';
var C = window.Core, E = C.esc, $ = X.$, map = X.map, km = X.km, A = window.PhanAnh, ds = doc(), DAI = 1200, moi = null, mo = null, dang = null, busy = '', xoa = null;
var ban = false, svg = L.svg({ padding: 0.3, pane: 'tuyen' }), lopT = L.layerGroup().addTo(map), lop = L.layerGroup().addTo(map), MAU = { cho: '#0b7a3b', he: '#0b5cab', tu: '#a87c00' };
map.createPane('tuyen').style.zIndex = 415; map.getPane('tuyen').style.pointerEvents = 'none';      // nằm dưới các điểm đo
/* Gửi tuyến cho cửa sổ nổi của iPhone. App cài bản cũ thì bỏ qua. */
function noi() { if (X.N.tuyen) X.N.tuyen(JSON.stringify(dang && dang.r ? { p: dang.r.p, nha: [dang.t.lat, dang.t.lon] } : null)); }
/* Bản ghi thiếu phần nào thì bù phần đó, để một bản ghi hỏng không làm cả mục không mở được. */
function doc() { try { return JSON.parse(localStorage.getItem('phananh')).filter(function (t) { return t && t.id && isFinite(t.lat) && t.lat != null && t.lon != null; }).map(function (t) { ['logs', 'sau', 'nha'].forEach(function (k) { if (!Array.isArray(t[k])) t[k] = []; }); return t; }); } catch (e) { return []; } }
function luu() { try { localStorage.setItem('phananh', JSON.stringify(ds)); } catch (e) { X.toast('Bộ nhớ đầy, hãy xoá bớt phản ánh cũ'); } }
function clear() { lop.clearLayers(); lopT.clearLayers(); }
function ten(t) { return t.ma || 'Phản ánh ' + C.stamp(t.t).slice(5, 16); }
function tt(t) { return t.xong ? ['Đã xử lý', '#0b7a3b'] : t.kq ? ['Đã có phương án', '#0b5cab'] : t.logs.length ? ['Đã đo, chưa phân tích', '#a87c00'] : ['Chưa đo', '#5a6b7b']; }
function gio(t) { return C.stamp(t).slice(8, 10) + '/' + C.stamp(t).slice(5, 7) + ' ' + C.stamp(t).slice(11, 16); }
function coLog(l) { var n = {}; JSON.parse(X.N.listLogs() || '[]').forEach(function (f) { n[f.name] = 1; }); return l.filter(function (f) { return n[f]; }); }
function dbm(v) { return v == null ? 'không có' : v + ' dBm'; }

function render() {
  var o = $('pa'), h = '';
  if (moi) h = form(); else if (mo) h = mot(mo); else {
    h = '<div class="box"><b>Xử lý phản ánh khách hàng</b><p class="sub">App gợi ý tuyến đo quanh nhà khách, hoặc chỉ cần đo ngay tại nhà. Đo xong app tự phân tích và đưa ra việc cần làm, không cần mạng.</p><div class="btns"><button class="b p" id="an">Phản ánh mới</button>' + (ds.length ? '<button class="b" id="acs">Xuất CSV</button>' : '') + '</div></div>';
    ds.forEach(function (t, i) { var s = tt(t); h += '<button class="box oi" data-i="' + i + '"><span class="ot" style="color:' + s[1] + '">' + s[0] + '</span><b>' + E(ten(t)) + '</b><span class="sub">' + E(A.LOAI[t.loai] + ', ' + gio(t.t) + (t.noi ? ', ' + t.noi : '')) + '</span>' + (t.kq ? '<span class="oa">' + E(t.kq.nn[0].t) + '</span>' : '') + '</button>'; });
  }
  o.innerHTML = h; var on = function (id, f) { if ($(id)) $(id).onclick = f; };
  on('an', function () { var p = X.S.last && X.S.last.pos; moi = { cach: 'tuyen', loai: 'mat', ma: '', pos: p ? { lat: p.lat, lon: p.lon } : null, tu: 'gps' }; render(); });
  on('acs', function () { X.N.save('phan_anh_' + X.stamp() + '.csv', csv()); });
  o.querySelectorAll('[data-i]').forEach(function (e) { e.onclick = function () { mo = ds[+e.dataset.i]; xoa = null; render(); $('p-opt').scrollTop = 0; }; });
  o.querySelectorAll('[data-l]').forEach(function (e) { e.onclick = function () { moi.loai = e.dataset.l; render(); }; });
  o.querySelectorAll('[data-k]').forEach(function (e) { e.onclick = function () { var q = e.dataset.k.split(':'), t = moi || mo; t[q[0]] = q[1]; if (!moi) luu(); render(); }; });
  if ($('ama')) $('ama').oninput = function () { moi.ma = this.value.slice(0, 80); };
  on('agp', function () { var p = X.S.last && X.S.last.pos; if (!p) { X.toast('Chưa có vị trí GPS'); return; } moi.pos = { lat: p.lat, lon: p.lon }; moi.tu = 'gps'; render(); });
  on('abd', function () { var c = map.getCenter(); moi.pos = { lat: c.lat, lon: c.lng }; moi.tu = 'map'; render(); });
  on('ahu', function () { moi = null; render(); });
  on('ado', function () { if (!moi.pos) { X.toast('Chưa có vị trí nhà khách'); return; } var t = { id: Date.now(), t: Date.now(), loai: moi.loai, ma: moi.ma.trim(), lat: moi.pos.lat, lon: moi.pos.lon, logs: [], sau: [], nha: [], cach: moi.cach }; try { t.noi = X.place(t); } catch (e) { } ds.unshift(t); luu(); moi = null; mo = t; render(); batDau(t, 'logs', t.cach); });
  on('abk', function () { mo = null; render(); }); on('ado1', function () { batDau(mo, 'logs', 'tuyen'); }); on('ado3', function () { batDau(mo, 'logs', 'nha'); }); on('ado2', function () { batDau(mo, 'sau', theoTuyen(mo) ? 'tuyen' : 'nha'); }); on('apt', function () { chay(mo); }); on('abm', function () { xem(mo); });
  on('ass', function () { var a = coLog(mo.logs), b = coLog(mo.sau); if (!a.length || !b.length) { X.toast('Log đo đã bị xoá nên không so sánh được'); return; } X.soSanh(a, b); });
  on('axg', function () { mo.xong = !mo.xong; luu(); render(); }); on('acp', function () { X.chep(baoCao(mo), 'Đã chép báo cáo, dán vào Zalo hoặc email'); }); on('abc', function () { trang(mo); }); on('aph', function () { lapPhieu(mo, this); });
  on('axo', function () { if (xoa !== mo.id) { xoa = mo.id; $('axo').textContent = 'Bấm lần nữa để xoá'; return; } ds.splice(ds.indexOf(mo), 1); luu(); mo = null; render(); });
}
function nut(t, k, v, ten) { return '<button data-k="' + k + ':' + v + '" class="' + (t[k] === v ? 'on' : '') + '">' + ten + '</button>'; }
function theoTuyen(t) { return !(t.kq && t.kq.tai); }
function form() {
  return '<div class="box"><b>Phản ánh mới</b><p class="sub">Khách phản ánh điều gì</p><div class="lc">' + Object.keys(A.LOAI).map(function (k) { return '<button data-l="' + k + '" class="' + (moi.loai === k ? 'on' : '') + '">' + A.LOAI[k] + '</button>'; }).join('') + '</div><input id="ama" type="text" placeholder="Mã phản ánh hoặc tên thôn" value="' + E(moi.ma) + '"><p class="sub">Không cần ghi tên hay số điện thoại khách.</p>' +
    '<div class="row"><b>Cách đo</b><div class="lc">' + nut(moi, 'cach', 'tuyen', 'Theo tuyến đường') + nut(moi, 'cach', 'nha', 'Tại nhà khách') + '</div>' + ('<p class="sub">' + (moi.cach === 'tuyen' ? 'App gợi ý tuyến ngắn khoảng 1 km theo đường xe máy chạy được. Đi đường khác vẫn được, app phân tích theo chỗ đã đo thật.' : 'Đo ngoài sân khoảng 1 phút rồi vào trong nhà.') + '</p>') + '</div><div class="row"><b>Vị trí nhà khách</b><div class="sub">' + (moi.pos ? moi.pos.lat.toFixed(5) + ', ' + moi.pos.lon.toFixed(5) + (moi.tu === 'gps' ? ', theo vị trí đang đứng' : ', theo giữa bản đồ') : 'Chưa có GPS. Có thể kéo bản đồ tới nhà khách rồi lấy điểm giữa.') + '</div></div><div class="btns"><button class="b" id="agp">Chỗ tôi đứng</button><button class="b" id="abd">Giữa bản đồ</button></div><div class="btns"><button class="b p" id="ado">Bắt đầu đo</button><button class="b" id="ahu">Huỷ</button></div></div>';
}
function mot(t) {
  var s = tt(t), k = t.kq, h = '<div class="btns" style="margin:0 0 12px"><button class="b" id="abk">Tất cả phản ánh</button></div><div class="box"><span class="ot" style="color:' + s[1] + '">' + s[0] + '</span><b>' + E(ten(t)) + '</b><p class="sub">' + E(A.LOAI[t.loai] + ', ' + gio(t.t) + (t.noi ? ', ' + t.noi : '')) + '</p><div class="btns">' + (t.logs.length ? '<button class="b' + (k ? '' : ' p') + '" id="apt"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Đang phân tích' : k ? 'Phân tích lại' : 'Phân tích') + '</button>' : '') + '<button class="b' + (t.logs.length ? '' : ' p') + '" id="ado1">Đo theo tuyến</button><button class="b" id="ado3">Đo tại nhà khách</button><button class="b" id="abm">Xem bản đồ</button></div><p class="sub" id="ast">' + E(busy) + '</p>' + '</div>';
  if (k && !busy) {
    h += '<h2>' + E(k.nn[0].t) + '</h2><p class="sub">' + E(k.nn[0].g) + (k.chac ? '' : ' Số đo còn ít nên kết luận này chưa chắc chắn.') + '</p>';
    h += '<div class="box"><table class="tb"><tr><th></th><th>Ngoài trời</th><th>Trong nhà</th></tr>' + [['Mức thu RSRP', dbm(k.n.lvl), k.i ? dbm(k.i.lvl) : 'chưa đo'], ['SINR', k.n.snr == null ? 'không có' : String(k.n.snr).replace('.', ',') + ' dB', k.i ? k.i.snr == null ? 'không có' : String(k.i.snr).replace('.', ',') + ' dB' : 'chưa đo'], ['Mất sóng', Math.round(k.n.mat * 100) + '%', k.i ? Math.round(k.i.mat * 100) + '%' : 'chưa đo'], ['Điểm bị nhiễu', k.nhieu == null ? 'không rõ' : Math.round(k.nhieu * 100) + '%', '']].map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td><td>' + r[2] + '</td></tr>'; }).join('') + '</table><p class="sub">' + E((k.do || 'Đã đo quanh nhà khách') + (k.cell ? '. Cell chính là ' + k.cell + '.' : '.')) + '</p></div>';
    Object.keys(A.NHOM).forEach(function (g) { var l = k.viec.filter(function (v) { return v.nhom === g; }); if (!l.length) return; h += '<div class="box"><b style="color:' + MAU[g] + '">' + A.NHOM[g] + '</b>' + (g === 'he' ? '<p class="sub">Đây là đề xuất tính theo cellfile, có thể khác thực tế. Hãy kiểm tra tilt và azimuth thật tại trạm trước khi chỉnh.</p>' : '') + l.slice(0, 5).map(function (v, i) { return '<div class="row"><b>' + (i + 1) + '. ' + E(v.t) + '</b><div class="sub">' + E(v.d) + '</div></div>'; }).join('') + '</div>'; });
    if (k.nn.length > 1) h += '<div class="box"><b>Nguyên nhân khác có thể góp phần</b>' + k.nn.slice(1, 5).map(function (x) { return '<div class="row"><b>' + E(x.t) + '</b><div class="sub">' + E(x.g) + '</div></div>'; }).join('') + '</div>';
    h += '<div class="box"><b>Sau khi xử lý</b><p class="sub">Đo lại những chỗ đã đo lần trước để chứng minh đã cải thiện' + (t.sau.length ? '. Đã đo lại ' + t.sau.length + ' lần.' : '.') + '</p><div class="btns"><button class="b" id="ado2">Đo lại</button>' + (t.sau.length ? '<button class="b p" id="ass">So sánh trước và sau</button>' : '') + '<button class="b" id="axg">' + (t.xong ? 'Mở lại phản ánh' : 'Đánh dấu đã xử lý') + '</button></div></div>';
  }
  return h + '<div class="btns">' + (k ? '<button class="b p" id="aph">Lập phiếu gửi admin</button><button class="b" id="abc">Báo cáo một trang</button><button class="b" id="acp">Chép chữ</button>' : '') + '<button class="b r" id="axo">Xoá phản ánh</button></div>';
}

/* ---------- Đo quanh nhà ---------- */
function veNha(t) { clear(); L.marker([t.lat, t.lon], { interactive: false, icon: L.divIcon({ className: 'dn', iconSize: [30, 30], iconAnchor: [15, 42], html: '<i></i><span style="background:#7a2fb5"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="#fff" stroke-width="2.4"><path d="M4 11l8-7 8 7M6.5 9.5V20h11V9.5"/></svg></span>' }) }).addTo(lop); }
/* Tuyến gợi ý của lần đo này: lần đầu là tuyến app vạch, đo lại thì theo đúng các chỗ đã đo thật lần trước. */
function tuyen(t) { return dang ? dang.r : t.tuyen; }
/* Tuyến: tím đậm là chưa đo, tím nhạt là đã đo, chấm tím to là chỗ đi tiếp. */
function veTuyen(t, da) {
  lopT.clearLayers(); var r = tuyen(t); if (!r) return; var p = r.p, l = [], cu = null; for (var i = 1; i < p.length; i++) { if (C.dist({ lat: p[i][0], lon: p[i][1] }, { lat: p[i - 1][0], lon: p[i - 1][1] }) > 150) { cu = null; continue; } var x = !!(da && da[khoa(p[i])] && da[khoa(p[i - 1])]); if (x !== cu) { l.push({ x: x, p: [p[i - 1]] }); cu = x; } l[l.length - 1].p.push(p[i]); }
  l.sort(function (a, b) { return a.x - b.x; }).forEach(function (q) { if (!q.x) L.polyline(q.p, { renderer: svg, color: '#fff', weight: 9, opacity: 0.9, interactive: false }).addTo(lopT); L.polyline(q.p, { renderer: svg, color: q.x ? '#b9a3d3' : '#7a2fb5', weight: q.x ? 3 : 5, interactive: false }).addTo(lopT); });       // phần đã đo vẽ mảnh và nhạt để thấy màu sóng
  var n = da && tiep(); if (n) L.circleMarker(n, { renderer: svg, radius: 11, color: '#fff', weight: 3, fillColor: '#7a2fb5', fillOpacity: 1, interactive: false }).addTo(lopT);
}
function khoa(q) { return q[0].toFixed(5) + ',' + q[1].toFixed(5); }
function vua(t) { if (tuyen(t)) map.fitBounds(tuyen(t).p.concat([[t.lat, t.lon]]), { paddingTopLeft: [30, 250], paddingBottomRight: [70, 90], maxZoom: 17, animate: false }); else map.setView([t.lat, t.lon], 17, { animate: false }); }
function xem(t) { X.page('map'); X.unfollow(); veNha(t); veTuyen(t); vua(t); X.bar(t.tuyen ? 'Tuyến gợi ý dài ' + km(t.tuyen.dai) + ', có thể đi đường khác' : 'Vị trí nhà khách', clear); }
async function vach(t) {
  await MapData.load([t], 1200); var d = MapData.duong(t, 1100); MapData.free(); var r = window.Tuyen.vach(d, { xe: 'may', dai: DAI }); if (!r) return null;
  var cx = 111195 * Math.cos(t.lat * Math.PI / 180); return { p: r.p.map(function (q) { return [+(t.lat + q[1] / 111195).toFixed(5), +(t.lon + q[0] / cx).toFixed(5)]; }), dai: Math.round(r.dai), xa: Math.round(r.xa), ten: r.ten.slice(0, 3), max: DAI };
}
async function batDau(t, k, cach) {
  if (dang || ban) return; if (X.S.rec) { X.toast('Hãy dừng log đang ghi trước'); render(); return; } if (X.S.viewLog) X.dongLog(); t.cach = cach || 'tuyen';
  if (t.cach === 'tuyen' && (!t.tuyen || (k === 'logs' && t.tuyen.max !== DAI))) { ban = true; X.toast('Đang tìm đường quanh nhà khách'); try { t.tuyen = await vach(t); } catch (e) { t.tuyen = null; } ban = false; if (!t.tuyen) { t.cach = 'nha'; X.toast('Bản đồ không có đường xe chạy trong 500 m, chuyển sang đo tại nhà khách'); } }
  var n = X.startRec(); if (!n) { render(); return; } dang = { t: t, k: k, log: n, r: t.cach !== 'tuyen' ? null : k === 'sau' && t.vet && t.vet.length > 4 ? { p: t.vet } : t.tuyen, o: {}, da: {}, i: 0, vao: null, n: 0, n1: 0, co: {}, ls: [n] }; t[k].push(n); if (k === 'logs') t.xong = false; luu(); giu(); noi();
  X.page('map'); X.unfollow(); veNha(t); if (dang.r) { var a = X.S.last && X.S.last.pos; if (a) danh(a); veTuyen(t, dang.da); vua(t); } else map.setView([t.lat, t.lon], 17, { animate: false }); panel();
}
/* Đánh dấu các điểm của tuyến nằm trong 35 m quanh vị trí vừa đo. Trả về true khi có điểm mới. */
function danh(pos) { var d = dang, p = d.r && d.r.p, moi = false; if (C.dist(pos, d.t) <= 1000) d.o[A.oCua(pos)] = 1; if (!p) return false; for (var i = 0; i < p.length; i++) if (!d.da[khoa(p[i])] && C.dist(pos, { lat: p[i][0], lon: p[i][1] }) <= 35) { d.da[khoa(p[i])] = 1; d.i = i; moi = true; } return moi; }
function tiep() { var d = dang, p = d && d.r && d.r.p; if (!p) return null; for (var i = 0; i < p.length; i++) { var q = p[(d.i + i) % p.length]; if (!d.da[khoa(q)]) return q; } return null; }
function panel() {
  var e = $('pab'); e.hidden = !dang; if (!dang) return; var t = dang.t, v = !!dang.vao, tu = t.cach === 'tuyen', so = Object.keys(dang.o).length, du = tu ? dang.n >= A.DU_DIEM && so >= A.DU_O : dang.n >= 30, a, b, q = tu && !v && tiep(), pos = X.S.last && X.S.last.pos;
  if (du && !v && !dang.du) { dang.du = true; X.bao('du'); }
  if (v) { a = 'Đang đo trong nhà'; b = 'Đi qua các phòng khách phản ánh, đã có ' + dang.n1 + ' điểm'; }
  else if (!tu) { a = 'Đang đo ngoài sân nhà khách'; b = dang.n < 30 ? 'Đứng ngoài trời khoảng 1 phút, đã có ' + dang.n + ' điểm' : 'Đã đủ ' + dang.n + ' điểm, có thể vào nhà khách'; }
  else { a = du ? 'Đã đủ dữ liệu, có thể phân tích' : 'Chạy quanh nhà khách'; b = 'Đã đo ' + so + ' chỗ, ' + dang.n + ' điểm. ' + (q ? 'Đường tím là gợi ý, đi đường khác vẫn được.' : ''); if (q && pos && !du) { var g = { lat: q[0], lon: q[1] }; b += ' Chỗ gợi ý tiếp theo cách ' + km(C.dist(pos, g)) + ' về hướng ' + X.huong(C.bearing(pos, g)) + '.'; } }
  e.innerHTML = '<div class="pt"><div><b>' + a + '</b><div class="sub">' + E(b) + '</div></div>' + (q ? '<button id="pad">Dẫn đường</button>' : '') + '</div><div class="btns"><button class="b" id="pav">' + (v ? 'Ra ngoài' : 'Vào nhà khách') + '</button><button class="b p" id="pax">' + (dang.k === 'sau' ? 'Xong, so sánh' : 'Xong, phân tích') + '</button></div>';
  if (q) $('pad').onclick = function () { X.N.navigate(q[0], q[1]); };
  $('pav').onclick = function () { var t = dang.t, z = Date.now(); if (dang.vao) { t.nha.push([dang.vao, z]); dang.vao = null; } else dang.vao = z; luu(); giu(); panel(); }; $('pax').onclick = xong;
}
/* Ghi nhớ lượt đo đang làm, để app bị đóng hoặc iPhone dọn giao diện lúc đang ở Field Test thì mở lại vẫn đo tiếp được. */
function giu() { try { if (dang) localStorage.setItem('dangdo', JSON.stringify({ id: dang.t.id, k: dang.k, ls: dang.ls, vao: dang.vao, cach: dang.t.cach, r: dang.r && dang.r.p === dang.t.vet ? 'vet' : dang.r ? 'tuyen' : '' })); else localStorage.removeItem('dangdo'); } catch (e) { } }
/* App báo đang ghi log n: nối vào lượt đo đang làm, kể cả khi bấm Dừng rồi đo tiếp sang file mới. */
function theo(n) {
  if (dang) { if (dang.ls.indexOf(n) < 0) { dang.ls.push(n); dang.t[dang.k].push(n); luu(); giu(); } return; }
  var q; try { q = JSON.parse(localStorage.getItem('dangdo')); } catch (e) { } if (!q) return; var t = ds.filter(function (x) { return x.id === q.id; })[0]; if (!t || !Array.isArray(q.ls) || q.ls.indexOf(n) < 0) { localStorage.removeItem('dangdo'); return; }
  t.cach = q.cach; dang = { t: t, k: q.k, log: n, r: q.r === 'vet' && t.vet ? { p: t.vet } : q.r ? t.tuyen : null, o: {}, da: {}, i: 0, vao: q.vao, n: 0, n1: 0, co: {}, ls: q.ls }; noi(); X.page('map'); X.unfollow(); veNha(t); if (dang.r) veTuyen(t, dang.da); vua(t); panel();
}
/* Mỗi điểm chỉ đếm một lần, dù vừa nhận trực tiếp vừa đọc lại từ log. */
function dem(a) { if (dang.co[a.t]) return false; dang.co[a.t] = 1; if (dang.vao && a.t >= dang.vao) { dang.n1++; return false; } if (dang.t.nha.some(function (z) { return a.t >= z[0] && a.t <= z[1]; })) return false; dang.n++; return !!(a.pos && danh(a.pos)); }
function sample(a, ghi) { if (!dang || !X.S.rec) return; if (ghi && dem(a)) veTuyen(dang.t, dang.da); panel(); }
/* Bù những điểm ghi trong lúc app ở nền. */
function bu(l) { if (!dang) return; var m = false; l.forEach(function (a) { if (dem(a)) m = true; }); if (m) veTuyen(dang.t, dang.da); panel(); }
function xong() {
  var d = dang, t = d.t; if (d.vao) t.nha.push([d.vao, Date.now()]); dang = null; giu(); noi(); panel(); clear(); if (X.S.rec) X.stopRec(); luu(); mo = t; X.page('opt'); X.muc('pa'); render(); $('p-opt').scrollTop = 0;
  setTimeout(function () { if (d.k === 'sau') { var a = coLog(t.logs), b = coLog(t.sau.slice(-1)); if (a.length && b.length) X.soSanh(a, b); else X.toast('Không còn log cũ để so sánh'); } else chay(t); }, 700);
}
function st(s) { busy = s; var e = $('ast'); if (e) e.textContent = s; }
async function chay(t) {
  if (busy) return; busy = 'Đang đọc log'; render();
  try {
    var f = coLog(t.logs), l = [], T; if (!f.length) throw new Error('Log của phản ánh này đã bị xoá'); for (var i = 0; i < f.length; i++) l = l.concat(await X.readLog(f[i], 0, true)); if (!l.length) throw new Error('Log chưa có mẫu đo nào');
    var tai = t.cach === 'nha'; t.vet = A.vet(l, t, t.nha);
    var gan = l.filter(function (a) { return a.pos && C.dist(a.pos, t) <= 3000 && !t.nha.some(function (z) { return a.t >= z[0] && a.t <= z[1]; }); }), r = null, p = null;
    st('Đang tính vùng phủ quanh nhà khách'); T = await X.terrain(); if (gan.length) r = await X.toiUu(gan, tai);
    if (T) { st('Đang kiểm tra PCI'); p = await X.pci.kho(); if (!p.items) await p.run(); }
    var du = p && p.around(t, 8000).filter(function (x) { return x.c.tech === '4G'; }).map(function (x) { return { c: x.c, v: p.rx(x.c, t) }; }).sort(function (a, b) { return b.v - a.v; })[0];
    var k = A.phanTich({ tai: tai, pos: t, loai: t.loai, nha: t.nha, list: l, ten: X.shortName, duDoan: du, items: r ? r.items : [], pci: p ? p.items.map(function (x) { return x.type === 'id' || x.type === 'dup' ? x : { type: x.type, a: x.a, b: x.b, c: x.c, why: X.pci.why(x), lam: X.pci.lam(x), them: X.pci.lamThem(x) }; }) : [] });
    function gon(s) { return s && { lvl: s.lvl, snr: s.snr, mat: s.mat }; }
    t.kq = { t: Date.now(), n: gon(k.ngoai), i: gon(k.trong), nhieu: k.nhieu, tai: k.tai, do: k.tai ? 'Đo tại nhà khách, ' + k.ngoai.n + ' điểm ngoài trời' : 'Đã đo ' + k.soO + ' chỗ trong 1 km quanh nhà khách', chac: k.chac, cell: k.ngoai.cells[0] ? k.ngoai.cells[0].c.name : '', nn: k.nn.slice(0, 6), viec: k.viec.slice(0, 12) }; luu();
  } catch (e) { X.toast(e.message || 'Không phân tích được'); }
  busy = ''; render();
}
function nd(t) { return X.tenLogs(t.logs.concat(t.sau)); }
function baoCao(t) {
  var k = t.kq, s = [ten(t) + ', ' + A.LOAI[t.loai], 'Vị trí: ' + t.lat.toFixed(5) + ', ' + t.lon.toFixed(5) + (t.noi ? ' (' + t.noi + ')' : ''), 'Đo lúc ' + gio(t.t) + (k.do ? '. ' + k.do : '') + (nd(t) ? '. Người đo: ' + nd(t) : ''), 'Ngoài trời: RSRP ' + dbm(k.n.lvl) + (k.n.snr == null ? '' : ', SINR ' + k.n.snr + ' dB') + (k.i ? '. Trong nhà: ' + dbm(k.i.lvl) : ''), 'Nguyên nhân: ' + k.nn[0].t + '. ' + k.nn[0].g + (k.chac ? '' : ' (chưa chắc chắn, cần đo thêm)')];
  Object.keys(A.NHOM).forEach(function (g) { var l = k.viec.filter(function (v) { return v.nhom === g; }).slice(0, 5); if (l.length) s.push('\n' + A.NHOM[g] + ':\n' + l.map(function (v, i) { return (i + 1) + '. ' + v.t; }).join('\n')); }); return s.join('\n');
}
/* Phiếu gửi admin tỉnh: số đo trước, số đo của lần đo lại gần nhất, nguyên nhân và phương án app đề xuất. */
async function lapPhieu(t, b) {
  var k = t.kq, so = [['Nguyên nhân', k.nn[0].t + '. ' + k.nn[0].g], ['Đo trước xử lý', 'Ngoài trời ' + dbm(k.n.lvl) + (k.n.snr == null ? '' : ', SINR ' + k.n.snr + ' dB') + (k.i ? '. Trong nhà ' + dbm(k.i.lvl) : '')]], f = coLog(t.sau.slice(-1)); b.disabled = true;
  if (f.length) try { var l = (await X.readLog(f[0], 0, true)).filter(function (a) { return a.main; }), tb = function (g) { var v = l.map(function (a) { return a.main[g]; }).filter(function (x) { return x != null; }).sort(function (x, y) { return x - y; }); return v.length ? v[v.length >> 1] : null; }; if (l.length) so.push(['Đo sau xử lý', 'Trung vị ' + dbm(tb('lvl')) + (tb('snr') == null ? '' : ', SINR ' + tb('snr') + ' dB') + ', ' + l.length + ' điểm']); } catch (e) { }
  so.push(['App đề xuất', k.viec.slice(0, 5).map(function (v) { return v.t; }).join('. ')]); X.phieu.pakh({ pa: t.id, lat: t.lat, lon: t.lon, ten: ten(t) + ', ' + A.LOAI[t.loai].toLowerCase(), mo: (t.noi ? t.noi + ', ' : '') + 'phản ánh lúc ' + gio(t.t), so: so }); b.disabled = false;
}
/* Báo cáo một trang: bản đồ các chỗ đã đo, số đo, nguyên nhân và việc cần làm. */
async function trang(t) {
  var k = t.kq, l = [], f = coLog(t.logs); X.toast('Đang tạo báo cáo');
  try { for (var i = 0; i < f.length; i++) l = l.concat(await X.readLog(f[i], 0, true)); } catch (e) { }
  l = l.filter(function (a) { return a.pos && C.dist(a.pos, t) <= 3000 && !t.nha.some(function (z) { return a.t >= z[0] && a.t <= z[1]; }); });
  var tr = {}, hop = [['Ngoài trời', dbm(k.n.lvl)], ['Trong nhà', k.i ? dbm(k.i.lvl) : 'chưa đo'], ['SINR ngoài trời', k.n.snr == null ? 'không có' : String(k.n.snr).replace('.', ',') + ' dB'], ['Mất sóng', Math.round(k.n.mat * 100) + '%']];
  l.forEach(function (a) { var c = a.m && a.m.cell; if (c) { var q = X.shortName(c); (tr[q] = tr[q] || { c: c, n: 0 }).n++; } });
  X.baoCao({ file: 'phan_anh_' + X.stamp(), loai: 'Báo cáo phản ánh khách hàng', ten: ten(t) + ', ' + A.LOAI[t.loai].toLowerCase(), dong: [(t.noi ? t.noi + ' ' : '') + '(' + t.lat.toFixed(5) + ', ' + t.lon.toFixed(5) + ')', 'Đo lúc ' + gio(t.t) + (k.do ? '. ' + k.do : '') + (t.xong ? '. Đã xử lý' : '')].concat(nd(t) ? 'Người đo: ' + nd(t) : []),
    diem: l, nha: t, tram: Object.keys(tr).map(function (q) { return tr[q]; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 1).map(function (q) { return q.c; }), hop: hop,
    ket: k.nn[0].t, giai: k.nn[0].g + (k.chac ? '' : ' Số đo còn ít nên kết luận này chưa chắc chắn.'),
    muc: Object.keys(A.NHOM).map(function (g) { return { t: A.NHOM[g], mau: MAU[g], viec: k.viec.filter(function (v) { return v.nhom === g; }).slice(0, 3).map(function (v) { return { t: v.t, d: v.d }; }) }; }) });
}
function csv() {
  return X.csv([['Thời gian', 'Mã', 'Loại', 'Vĩ độ', 'Kinh độ', 'Nơi', 'Trạng thái', 'RSRP ngoài trời', 'SINR ngoài trời', 'RSRP trong nhà', 'Cell chính', 'Nguyên nhân', 'Nhận định', 'Việc tại chỗ', 'Việc trên hệ thống', 'Việc đầu tư', 'Người đo']].concat(ds.map(function (t) { var k = t.kq; function v(g) { return k ? k.viec.filter(function (x) { return x.nhom === g; }).slice(0, 5).map(function (x) { return x.t; }).join('; ') : ''; } return [C.stamp(t.t).slice(0, 16), t.ma, A.LOAI[t.loai], t.lat.toFixed(6), t.lon.toFixed(6), t.noi, tt(t)[0], k ? k.n.lvl : '', k ? k.n.snr : '', k && k.i ? k.i.lvl : '', k ? k.cell : '', k ? k.nn[0].t : '', k ? k.nn[0].g : '', v('cho'), v('he'), v('tu'), nd(t)]; })));
}
return { dangDo: function () { return !!dang; }, chua: function () { return ds.filter(function (t) { return !t.xong; }).length; },
  vao: function () { mo = null; moi = null; render(); if (!ds.length && $('an')) $('an').onclick(); },
  lui: function () { if (!mo && !moi) return false; mo = moi = null; render(); return true; },
  render: render, clear: clear, sample: sample, bu: bu, theo: theo };
};
