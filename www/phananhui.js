/* Màn hình Phản ánh khách hàng: tạo phản ánh, đo quanh nhà, tự phân tích, đo lại sau xử lý. Mọi thứ chỉ lưu trong máy. */
window.PhanAnhUI = function (X) {
'use strict';
var C = window.Core, E = C.esc, $ = X.$, map = X.map, km = X.km, A = window.PhanAnh, ds = doc(), moi = null, mo = null, dang = null, busy = '', xoa = null;
var svg = L.svg({ padding: 0.3, pane: 'opt' }), lop = L.layerGroup().addTo(map), MAU = { cho: '#0b7a3b', he: '#0b5cab', tu: '#a87c00' };
function doc() { try { return JSON.parse(localStorage.getItem('phananh')) || []; } catch (e) { return []; } }
function luu() { try { localStorage.setItem('phananh', JSON.stringify(ds)); } catch (e) { X.toast('Bộ nhớ đầy, hãy xoá bớt phản ánh cũ'); } }
function clear() { lop.clearLayers(); }
function ten(t) { return t.ma || 'Phản ánh ' + C.stamp(t.t).slice(5, 16); }
function tt(t) { return t.xong ? ['Đã xử lý', '#0b7a3b'] : t.kq ? ['Đã có phương án', '#0b5cab'] : t.logs.length ? ['Đã đo, chưa phân tích', '#a87c00'] : ['Chưa đo', '#5a6b7b']; }
function gio(t) { return C.stamp(t).slice(8, 10) + '/' + C.stamp(t).slice(5, 7) + ' ' + C.stamp(t).slice(11, 16); }
function coLog(l) { var n = {}; JSON.parse(X.N.listLogs() || '[]').forEach(function (f) { n[f.name] = 1; }); return l.filter(function (f) { return n[f]; }); }
function dbm(v) { return v == null ? 'không có' : v + ' dBm'; }

function render() {
  var o = $('pa'), h = '';
  if (moi) h = form(); else if (mo) h = mot(mo); else {
    h = '<div class="box"><b>Xử lý phản ánh khách hàng</b><p class="sub">Đến nhà khách, đo một vòng quanh nhà rồi vào trong nhà. App tự phân tích và đưa ra việc cần làm, không cần mạng.</p><div class="btns"><button class="b p" id="an">Phản ánh mới</button>' + (ds.length ? '<button class="b" id="acs">Xuất CSV</button>' : '') + '</div></div>';
    ds.forEach(function (t, i) { var s = tt(t); h += '<button class="box oi" data-i="' + i + '"><span class="ot" style="color:' + s[1] + '">' + s[0] + '</span><b>' + E(ten(t)) + '</b><span class="sub">' + E(A.LOAI[t.loai] + ', ' + gio(t.t) + (t.noi ? ', ' + t.noi : '')) + '</span>' + (t.kq ? '<span class="oa">' + E(t.kq.nn[0].t) + '</span>' : '') + '</button>'; });
  }
  o.innerHTML = h; var on = function (id, f) { if ($(id)) $(id).onclick = f; };
  on('an', function () { var p = X.S.last && X.S.last.pos; moi = { loai: 'mat', ma: '', pos: p ? { lat: p.lat, lon: p.lon } : null, tu: 'gps' }; render(); });
  on('acs', function () { X.N.save('phan_anh_' + X.stamp() + '.csv', csv()); });
  o.querySelectorAll('[data-i]').forEach(function (e) { e.onclick = function () { mo = ds[+e.dataset.i]; xoa = null; render(); $('p-opt').scrollTop = 0; }; });
  o.querySelectorAll('[data-l]').forEach(function (e) { e.onclick = function () { moi.loai = e.dataset.l; render(); }; });
  if ($('ama')) $('ama').oninput = function () { moi.ma = this.value.slice(0, 80); };
  on('agp', function () { var p = X.S.last && X.S.last.pos; if (!p) { X.toast('Chưa có vị trí GPS'); return; } moi.pos = { lat: p.lat, lon: p.lon }; moi.tu = 'gps'; render(); });
  on('abd', function () { var c = map.getCenter(); moi.pos = { lat: c.lat, lon: c.lng }; moi.tu = 'map'; render(); });
  on('ahu', function () { moi = null; render(); });
  on('ado', function () { if (!moi.pos) { X.toast('Chưa có vị trí nhà khách'); return; } var t = { id: Date.now(), t: Date.now(), loai: moi.loai, ma: moi.ma.trim(), lat: moi.pos.lat, lon: moi.pos.lon, logs: [], sau: [], nha: [] }; try { t.noi = X.place(t); } catch (e) { } ds.unshift(t); luu(); moi = null; mo = t; batDau(t, 'logs'); });
  on('abk', function () { mo = null; render(); }); on('ado1', function () { batDau(mo, 'logs'); }); on('ado2', function () { batDau(mo, 'sau'); }); on('apt', function () { chay(mo); }); on('abm', function () { xem(mo); });
  on('ass', function () { var a = coLog(mo.logs), b = coLog(mo.sau); if (!a.length || !b.length) { X.toast('Log đo đã bị xoá nên không so sánh được'); return; } X.soSanh(a, b); });
  on('axg', function () { mo.xong = !mo.xong; luu(); render(); }); on('acp', function () { chep(baoCao(mo)); });
  on('axo', function () { if (xoa !== mo.id) { xoa = mo.id; $('axo').textContent = 'Bấm lần nữa để xoá'; return; } ds.splice(ds.indexOf(mo), 1); luu(); mo = null; render(); });
}
function form() {
  return '<div class="box"><b>Phản ánh mới</b><p class="sub">Khách phản ánh điều gì</p><div class="lc">' + Object.keys(A.LOAI).map(function (k) { return '<button data-l="' + k + '" class="' + (moi.loai === k ? 'on' : '') + '">' + A.LOAI[k] + '</button>'; }).join('') + '</div><input id="ama" type="text" placeholder="Mã phản ánh hoặc tên thôn" value="' + E(moi.ma) + '"><p class="sub">Không cần ghi tên hay số điện thoại khách.</p>' +
    '<div class="row"><b>Vị trí nhà khách</b><div class="sub">' + (moi.pos ? moi.pos.lat.toFixed(5) + ', ' + moi.pos.lon.toFixed(5) + (moi.tu === 'gps' ? ', theo vị trí đang đứng' : ', theo giữa bản đồ') : 'Chưa có GPS. Có thể kéo bản đồ tới nhà khách rồi lấy điểm giữa.') + '</div></div><div class="btns"><button class="b" id="agp">Chỗ tôi đứng</button><button class="b" id="abd">Giữa bản đồ</button></div><div class="btns"><button class="b p" id="ado">Bắt đầu đo</button><button class="b" id="ahu">Huỷ</button></div></div>';
}
function mot(t) {
  var s = tt(t), k = t.kq, h = '<div class="btns" style="margin:0 0 12px"><button class="b" id="abk">Tất cả phản ánh</button></div><div class="box"><span class="ot" style="color:' + s[1] + '">' + s[0] + '</span><b>' + E(ten(t)) + '</b><p class="sub">' + E(A.LOAI[t.loai] + ', ' + gio(t.t) + (t.noi ? ', ' + t.noi : '')) + '</p><div class="btns">' + (t.logs.length ? '<button class="b' + (k ? '' : ' p') + '" id="apt"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Đang phân tích' : k ? 'Phân tích lại' : 'Phân tích') + '</button>' : '') + '<button class="b' + (t.logs.length ? '' : ' p') + '" id="ado1">' + (t.logs.length ? 'Đo thêm' : 'Đo quanh nhà') + '</button><button class="b" id="abm">Xem bản đồ</button></div><p class="sub" id="ast">' + E(busy) + '</p></div>';
  if (k && !busy) {
    h += '<h2>' + E(k.nn[0].t) + '</h2><p class="sub">' + E(k.nn[0].g) + (k.chac ? '' : ' Số đo còn ít nên kết luận này chưa chắc chắn.') + '</p>';
    h += '<div class="box"><table class="tb"><tr><th></th><th>Ngoài trời</th><th>Trong nhà</th></tr>' + [['Mức thu RSRP', dbm(k.n.lvl), k.i ? dbm(k.i.lvl) : 'chưa đo'], ['SINR', k.n.snr == null ? 'không có' : String(k.n.snr).replace('.', ',') + ' dB', k.i ? k.i.snr == null ? 'không có' : String(k.i.snr).replace('.', ',') + ' dB' : 'chưa đo'], ['Mất sóng', Math.round(k.n.mat * 100) + '%', k.i ? Math.round(k.i.mat * 100) + '%' : 'chưa đo'], ['Điểm bị nhiễu', k.nhieu == null ? 'không rõ' : Math.round(k.nhieu * 100) + '%', '']].map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td><td>' + r[2] + '</td></tr>'; }).join('') + '</table><p class="sub">' + E('Đo ' + k.huong + ' trên 8 hướng' + (k.cell ? '. Cell chính là ' + k.cell + '.' : '.')) + '</p></div>';
    Object.keys(A.NHOM).forEach(function (g) { var l = k.viec.filter(function (v) { return v.nhom === g; }); if (!l.length) return; h += '<div class="box"><b style="color:' + MAU[g] + '">' + A.NHOM[g] + '</b>' + l.slice(0, 5).map(function (v, i) { return '<div class="row"><b>' + (i + 1) + '. ' + E(v.t) + '</b><div class="sub">' + E(v.d) + '</div></div>'; }).join('') + '</div>'; });
    if (k.nn.length > 1) h += '<div class="box"><b>Nguyên nhân khác có thể góp phần</b>' + k.nn.slice(1, 5).map(function (x) { return '<div class="row"><b>' + E(x.t) + '</b><div class="sub">' + E(x.g) + '</div></div>'; }).join('') + '</div>';
    h += '<div class="box"><b>Sau khi xử lý</b><p class="sub">Đo lại đúng tuyến cũ để chứng minh đã cải thiện' + (t.sau.length ? '. Đã đo lại ' + t.sau.length + ' lần.' : '.') + '</p><div class="btns"><button class="b" id="ado2">Đo lại</button>' + (t.sau.length ? '<button class="b p" id="ass">So sánh trước và sau</button>' : '') + '<button class="b" id="axg">' + (t.xong ? 'Mở lại phản ánh' : 'Đánh dấu đã xử lý') + '</button></div></div>';
  }
  return h + '<div class="btns">' + (k ? '<button class="b" id="acp">Chép báo cáo</button>' : '') + '<button class="b r" id="axo">Xoá phản ánh</button></div>';
}

/* ---------- Đo quanh nhà ---------- */
function veNha(t) { clear(); [100, 300].forEach(function (r) { L.circle([t.lat, t.lon], { renderer: svg, radius: r, color: '#7a2fb5', weight: 2, dashArray: '6 6', fill: false }).addTo(lop); }); L.marker([t.lat, t.lon], { interactive: false, icon: L.divIcon({ className: 'dn', iconSize: [30, 30], html: '<span style="background:#7a2fb5"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="#fff" stroke-width="2.4"><path d="M4 11l8-7 8 7M6.5 9.5V20h11V9.5"/></svg></span>' }) }).addTo(lop); }
function xem(t) { X.page('map'); X.unfollow(); veNha(t); map.setView([t.lat, t.lon], 16, { animate: false }); X.bar('Vòng tròn cách nhà khách 100 m và 300 m', clear); }
function batDau(t, k) {
  if (X.S.rec) { X.toast('Hãy dừng log đang ghi trước'); render(); return; } if (X.S.viewLog) X.dongLog();
  var n = X.startRec(); if (!n) { render(); return; } dang = { t: t, k: k, log: n, p: [], vao: null, n: 0, n1: 0 }; t[k].push(n); if (k === 'logs') t.xong = false; luu();
  X.page('map'); veNha(t); map.setView([t.lat, t.lon], 16, { animate: false }); panel();
}
function panel() {
  var e = $('pab'); e.hidden = !dang; if (!dang) return; var h = A.huong(dang.t, dang.p), v = !!dang.vao;
  e.innerHTML = '<div><b>' + (v ? 'Đang đo trong nhà' : 'Đi một vòng quanh nhà khách') + '</b><div class="sub">' + (v ? 'Đi qua các phòng khách phản ánh, đã có ' + dang.n1 + ' điểm' : 'Đã đo ' + h + ' trên 8 hướng, ' + dang.n + ' điểm') + '</div></div><div class="btns"><button class="b" id="pav">' + (v ? 'Ra ngoài' : 'Vào nhà khách') + '</button><button class="b p" id="pax">' + (dang.k === 'sau' ? 'Xong, so sánh' : 'Xong, phân tích') + '</button></div>';
  $('pav').onclick = function () { var t = dang.t, z = Date.now(); if (dang.vao) { t.nha.push([dang.vao, z]); dang.vao = null; } else dang.vao = z; luu(); panel(); }; $('pax').onclick = xong;
}
function sample(a) { if (!dang || !X.S.rec) return; if (dang.vao) dang.n1++; else { dang.n++; if (a.pos) dang.p.push({ lat: a.pos.lat, lon: a.pos.lon }); } panel(); }
function xong() {
  var d = dang, t = d.t; if (d.vao) t.nha.push([d.vao, Date.now()]); dang = null; panel(); clear(); if (X.S.rec) X.stopRec(); luu(); mo = t; X.page('opt'); X.muc('pa'); render(); $('p-opt').scrollTop = 0;
  setTimeout(function () { if (d.k === 'sau') { var a = coLog(t.logs), b = coLog(t.sau.slice(-1)); if (a.length && b.length) X.soSanh(a, b); else X.toast('Không còn log cũ để so sánh'); } else chay(t); }, 700);
}
function st(s) { busy = s; var e = $('ast'); if (e) e.textContent = s; }
async function chay(t) {
  if (busy) return; busy = 'Đang đọc log'; render();
  try {
    var f = coLog(t.logs), l = [], T; if (!f.length) throw new Error('Log của phản ánh này đã bị xoá'); for (var i = 0; i < f.length; i++) l = l.concat(await X.readLog(f[i], 0, true)); if (!l.length) throw new Error('Log chưa có mẫu đo nào');
    var gan = l.filter(function (a) { return a.pos && C.dist(a.pos, t) <= 3000 && !t.nha.some(function (z) { return a.t >= z[0] && a.t <= z[1]; }); }), r = null, p = null;
    st('Đang tính vùng phủ quanh nhà khách'); T = await X.terrain(); if (gan.length) r = await X.toiUu(gan);
    if (T) { st('Đang kiểm tra PCI'); p = await X.pci.kho(); if (!p.items) await p.run(); }
    var du = p && p.around(t, 8000).filter(function (x) { return x.c.tech === '4G'; }).map(function (x) { return { c: x.c, v: p.rx(x.c, t) }; }).sort(function (a, b) { return b.v - a.v; })[0];
    var k = A.phanTich({ pos: t, loai: t.loai, nha: t.nha, list: l, ten: X.shortName, duDoan: du, items: r ? r.items : [], pci: p ? p.items.map(function (x) { return x.type === 'id' || x.type === 'dup' ? x : { type: x.type, a: x.a, b: x.b, c: x.c, why: X.pci.why(x), lam: X.pci.lam(x), them: X.pci.lamThem(x) }; }) : [] });
    function gon(s) { return s && { lvl: s.lvl, snr: s.snr, mat: s.mat }; }
    t.kq = { t: Date.now(), n: gon(k.ngoai), i: gon(k.trong), nhieu: k.nhieu, huong: k.huong, chac: k.chac, cell: k.ngoai.cells[0] ? k.ngoai.cells[0].c.name : '', nn: k.nn.slice(0, 6), viec: k.viec.slice(0, 12) }; luu();
  } catch (e) { X.toast(e.message || 'Không phân tích được'); }
  busy = ''; render();
}
function baoCao(t) {
  var k = t.kq, s = [ten(t) + ', ' + A.LOAI[t.loai], 'Vị trí: ' + t.lat.toFixed(5) + ', ' + t.lon.toFixed(5) + (t.noi ? ' (' + t.noi + ')' : ''), 'Đo lúc ' + gio(t.t) + ', ' + k.huong + ' trên 8 hướng', 'Ngoài trời: RSRP ' + dbm(k.n.lvl) + (k.n.snr == null ? '' : ', SINR ' + k.n.snr + ' dB') + (k.i ? '. Trong nhà: ' + dbm(k.i.lvl) : ''), 'Nguyên nhân: ' + k.nn[0].t + '. ' + k.nn[0].g + (k.chac ? '' : ' (chưa chắc chắn, cần đo thêm)')];
  Object.keys(A.NHOM).forEach(function (g) { var l = k.viec.filter(function (v) { return v.nhom === g; }).slice(0, 5); if (l.length) s.push('\n' + A.NHOM[g] + ':\n' + l.map(function (v, i) { return (i + 1) + '. ' + v.t; }).join('\n')); }); return s.join('\n');
}
function chep(s) {
  function cu() { var e = document.createElement('textarea'); e.value = s; e.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.appendChild(e); e.focus(); e.select(); e.setSelectionRange(0, s.length); var ok = false; try { ok = document.execCommand('copy'); } catch (x) { } e.remove(); X.toast(ok ? 'Đã chép báo cáo, dán vào Zalo hoặc email' : 'Máy không cho chép'); }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s).then(function () { X.toast('Đã chép báo cáo, dán vào Zalo hoặc email'); }, cu); else cu();
}
function csv() {
  return X.csv([['Thời gian', 'Mã', 'Loại', 'Vĩ độ', 'Kinh độ', 'Nơi', 'Trạng thái', 'RSRP ngoài trời', 'SINR ngoài trời', 'RSRP trong nhà', 'Cell chính', 'Nguyên nhân', 'Nhận định', 'Việc tại chỗ', 'Việc trên hệ thống', 'Việc đầu tư']].concat(ds.map(function (t) { var k = t.kq; function v(g) { return k ? k.viec.filter(function (x) { return x.nhom === g; }).slice(0, 5).map(function (x) { return x.t; }).join('; ') : ''; } return [C.stamp(t.t).slice(0, 16), t.ma, A.LOAI[t.loai], t.lat.toFixed(6), t.lon.toFixed(6), t.noi, tt(t)[0], k ? k.n.lvl : '', k ? k.n.snr : '', k && k.i ? k.i.lvl : '', k ? k.cell : '', k ? k.nn[0].t : '', k ? k.nn[0].g : '', v('cho'), v('he'), v('tu')]; })));
}
return { render: render, clear: clear, sample: sample };
};
