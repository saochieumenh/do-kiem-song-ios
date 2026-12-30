/* Đăng nhập, audit trạm, phiếu gửi admin tỉnh, quản lý tài khoản, lịch sử và Excel. */
window.PhieuUI = function (X) {
'use strict';
var C = window.Core, A = window.Audit, M = X.may, E = C.esc, $ = X.$, km = X.km, man = 'vao', p = null, xem = null, ds = null, loc = '', tam = null, hen = null, giay = null, lon = null, nho = {}, dangAnh = 0, khoaDs = '', choVi = null;
var TT = { nhap: ['Bản nháp', '#5a6b7b'], cho: ['Chờ gửi', '#a87c00'], gui: ['Đang gửi dở', '#a87c00'], moi: ['Chờ duyệt', '#0b5cab'], duyet: ['Đã duyệt', '#0b7a3b'], tra: ['Trả lại', '#c4530a'] }, LOAI = { audit: 'Audit trạm', pakh: 'Xử lý PAKH' };
var LAM = ['Chỉnh tilt', 'Chỉnh azimuth', 'Chỉnh độ cao anten', 'Sửa cáp, đầu nối', 'Thay hoặc sửa thiết bị', 'Khởi động lại thiết bị', 'Hướng dẫn khách tại nhà', 'Chuyển đơn vị khác xử lý'];
function gio(t) { return t ? C.stamp(t).slice(8, 10) + '/' + C.stamp(t).slice(5, 7) + '/' + C.stamp(t).slice(0, 4) + ' ' + C.stamp(t).slice(11, 16) : ''; }
function on(id, f) { var e = $(id); if (e) e.onclick = f; }
function moiCai(s, f) { $('ql').querySelectorAll(s).forEach(f); }
function loi(e) { X.toast(e && e.message || 'Không làm được, thử lại'); }
function nut(id, t, k, tat) { return '<button class="b ' + (k || '') + '" id="' + id + '"' + (tat ? ' disabled' : '') + '>' + t + '</button>'; }
function o(id, t, gt, them) { return '<label class="o"><span>' + t + '</span><input id="' + id + '" type="text" value="' + E(gt == null ? '' : gt) + '" autocomplete="off" ' + (them || '') + '></label>'; }
function chon(ten, gt, l) { return '<div class="lc">' + l.map(function (x) { return '<button data-c="' + ten + ':' + x[0] + '" class="' + (gt === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>'; }
function duoc() { return M.la('ktv') || M.la('admin'); }      // admin audit thì áp dụng ngay, không qua duyệt
/* Tỉnh khác thì chỉ đo được, không lập phiếu. Trả về tên tỉnh nếu điểm nằm ngoài tỉnh của tài khoản. */
function ngoai(q) { if (M.la('chu')) return ''; var t = M.nguoi().tinh, o = window.Tinh.cua(q, t); return o && o !== t ? o : ''; }
function baoNgoai(o) { X.toast('Chỗ này thuộc ' + o + '. Tài khoản ' + M.nguoi().tinh + ' vẫn đo và ghi log được, nhưng chỉ audit trong tỉnh mình'); }
function tieu(t) { $('qlH').textContent = t; }

/* ================= Vào từng màn hình ================= */
function mo(m) { if (p) luuNgay(); man = m; X.page('ql'); $('p-ql').scrollTop = 0; }
function render() {
  var n = M.nguoi(), e = $('ql'); if (!$('p-ql').classList.contains('on')) return;
  if (!n) { veVao(e); return; } if (n.doi) { veDoi(e, true); return; }
  ({ vao: veToi, toi: veToi, doi: veDoi, ds: veDs, audit: veChonTram, phieu: vePhieu, xem: veXem, nguoi: veNguoi, su: veSu, adt: veNguoi })[man === 'phieu' && !p ? 'ds' : man](e, false);
}
function lui() { if (!$('chup').hidden) { dongLaBan(); return true; } if (!$('p-ql').classList.contains('on')) return false; if (man === 'phieu') { luuNgay(); p = null; mo('ds'); } else if (man === 'xem') mo('ds'); else X.page('home'); return true; }

/* ================= Đăng nhập ================= */
function veVao(e) {
  tieu('Đăng nhập'); e.innerHTML = '<div class="box"><p class="sub" style="margin-top:0">Dùng tài khoản do admin của tỉnh cấp. Đăng nhập một lần, sau đó dùng được cả khi mất mạng.</p>' + o('vtk', 'Tên đăng nhập', '', 'autocapitalize="none" spellcheck="false" placeholder="Ví dụ gl.annv"') + '<label class="o"><span>Mật khẩu</span><input id="vmk" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false"></label><label class="f"><span>Hiện mật khẩu</span><input type="checkbox" id="vhi"></label><div class="btns">' + nut('vgo', 'Đăng nhập', 'p') + '</div></div><p class="sub">Quên mật khẩu thì nhờ admin tỉnh đặt lại. Đo sóng và xem bản đồ không cần đăng nhập.</p><div id="vkt"></div>';
  $('vhi').onchange = function () { $('vmk').type = this.checked ? 'text' : 'password'; };
  function di() { var b = $('vgo'); if (b.disabled) return; if (!$('vtk').value.trim() || !$('vmk').value) { X.toast('Nhập tên đăng nhập và mật khẩu'); return; } b.disabled = true; b.textContent = 'Đang đăng nhập'; M.vao($('vtk').value, $('vmk').value).then(function (n) { if (n.doi) tam = null; man = 'toi'; if (n.doi) render(); else X.page('home'); }).catch(function (x) { loi(x); if ($('vgo')) { $('vgo').disabled = false; $('vgo').textContent = 'Đăng nhập'; } }); }
  on('vgo', di); $('vmk').onkeydown = function (k) { if (k.key === 'Enter') di(); };
  M.goi('GET', 'ban').then(function (r) { if (r.san || !$('vkt')) return; $('vkt').innerHTML = '<div class="btns">' + nut('vks', 'Thiết lập lần đầu') + '</div>'; on('vks', function () { veKhoiTao(e); }); }, function () { });
}
function matKhau(a, b) { if (a.length < 8) return 'Mật khẩu cần ít nhất 8 ký tự'; if (a !== b) return 'Hai lần nhập chưa giống nhau'; return ''; }
function veKhoiTao(e) {
  tieu('Thiết lập lần đầu'); e.innerHTML = '<div class="box"><p class="sub" style="margin-top:0">Tạo tài khoản quản lý hệ thống. Người này lập tài khoản admin cho từng tỉnh và làm được mọi việc của admin ở tất cả các tỉnh.</p>' + o('kma', 'Mã khởi tạo') + o('kten', 'Họ tên') + o('ktk', 'Tên đăng nhập', '', 'autocapitalize="none"') + '<label class="o"><span>Mật khẩu</span><input id="km1" type="password"></label><label class="o"><span>Nhập lại mật khẩu</span><input id="km2" type="password"></label><div class="btns">' + nut('kgo', 'Tạo tài khoản quản lý', 'p') + '</div></div>';
  on('kgo', function () { var s = matKhau($('km1').value, $('km2').value), t = $('ktk').value.trim().toLowerCase(), mk = $('km1').value; if (s) { X.toast(s); return; } this.disabled = true; var b = this; M.khoa(mk, t).then(function (k) { return M.goi('POST', 'khoi-tao', { ma: $('kma').value, ten: $('kten').value, tk: t, k: k }); }).then(function () { return M.vao(t, mk); }).then(function () { mo('adt'); }).catch(function (x) { b.disabled = false; loi(x); }); });
}
function veDoi(e, bat) {
  tieu('Đổi mật khẩu'); e.innerHTML = '<div class="box">' + (bat ? '<p class="sub" style="margin-top:0">Đây là lần đăng nhập đầu tiên. Hãy đặt mật khẩu riêng để bắt đầu dùng.</p>' : '') + '<label class="o"><span>' + (bat ? 'Mật khẩu tạm vừa dùng' : 'Mật khẩu hiện tại') + '</span><input id="d0" type="password"></label><label class="o"><span>Mật khẩu mới, ít nhất 8 ký tự</span><input id="d1" type="password"></label><label class="o"><span>Nhập lại mật khẩu mới</span><input id="d2" type="password"></label><div class="btns">' + nut('dgoi', 'Đổi mật khẩu', 'p') + (bat ? nut('dra', 'Đăng xuất') : '') + '</div></div>';
  on('dgoi', function () { var s = matKhau($('d1').value, $('d2').value), b = this; if (s) { X.toast(s); return; } b.disabled = true; M.doiMk($('d0').value, $('d1').value).then(function () { X.toast('Đã đổi mật khẩu'); if (bat) X.page('home'); else mo('toi'); }).catch(function (x) { b.disabled = false; loi(x); }); }); on('dra', function () { M.ra().then(render); });
}
var VAI = { chu: 'Quản lý hệ thống', admin: 'Admin tỉnh', ktv: 'Kỹ thuật viên hiện trường' };
function veToi(e) {
  var n = M.nguoi(); tieu('Tài khoản'); e.innerHTML = '<div class="box"><b>' + E(n.ten) + '</b><div class="sub">' + E(VAI[n.vai] + (n.tinh ? ', ' + n.tinh : '') + '. Tên đăng nhập ' + n.tk) + '</div><div class="btns">' + nut('tdb', 'Đồng bộ ngay', 'p') + nut('tmk', 'Đổi mật khẩu') + nut('tra', 'Đăng xuất', 'r') + '</div></div>';
  on('tmk', function () { mo('doi'); }); on('tdb', function () { M.dongBo().then(function (x) { X.toast(x && x.message || 'Đã đồng bộ'); }); });
  on('tra', function () { M.kho.het().then(function (l) { var c = l.filter(function (q) { return q.tt === 'cho' || q.tt === 'nhap'; }).length; if (c && !$('tra').dataset.ok) { $('tra').dataset.ok = 1; $('tra').textContent = 'Còn ' + c + ' phiếu chưa gửi, bấm lần nữa để đăng xuất'; return; } M.ra().then(function () { X.page('home'); }); }).catch(loi); });
}

/* ================= Danh sách phiếu ================= */
function dong(q, k) { var s = TT[q.tt], dg = M.dangGui(), tien = dg && dg.id === q.id; return '<button class="box oi" data-' + k + '="' + q.id + '"><span class="ot" style="color:' + s[1] + '">' + s[0] + (q.so ? ', phiếu số ' + q.so : '') + '</span><b>' + E(q.ten) + '</b><span class="sub">' + E([LOAI[q.loai], q.ktv, gio(q.gui || q.luc), q.sodoi ? q.sodoi + ' thay đổi' : '', tien ? 'đang gửi ' + dg.tien : ''].filter(Boolean).join(', ')) + '</span>' + (q.loi ? '<span class="oa">' + E(q.loi) + '</span>' : q.tt === 'tra' ? '<span class="oa">' + E(q.ghi) + '</span>' : '') + '</button>'; }
function veDs(e) {
  var ad = M.la('admin'); khoaDs = M.moi() + '|' + M.dem(); tieu(ad ? 'Phiếu gửi về' : 'Phiếu của tôi');
  e.innerHTML = (ad ? '<div class="chips">' + [['moi', 'Chờ duyệt'], ['duyet', 'Đã duyệt'], ['tra', 'Đã trả lại'], ['', 'Tất cả']].map(function (x) { return '<button data-l="' + x[0] + '" class="' + (loc === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' : '') + '<div id="qn"></div><div id="qs"><p class="sub">Đang tải</p></div>';
  moiCai('[data-l]', function (b) { b.onclick = function () { loc = b.dataset.l; ds = null; render(); }; });
  M.kho.het().then(function (l) { l = l.filter(function (q) { return q.tt !== 'gui'; }); if (!$('qn')) return; $('qn').innerHTML = l.map(function (q) { return dong(q, 'n'); }).join(''); moiCai('[data-n]', function (b) { b.onclick = function () { M.kho.lay(b.dataset.n).then(function (q) { var g = M.dangGui(); if (g && q && g.id === q.id) { X.toast('Phiếu này đang gửi, chờ gửi xong'); return; } if (!q || q.tt === 'gui') { render(); return; } if (q.tt === 'cho') { q.tt = 'nhap'; M.suaPhieu(q.id); } p = q; mo('phieu'); }); }; }); }).catch(loi);
  taiDs(0);
}
function taiDs(truoc) {
  var f = loc, ad = M.la('admin'); M.goi('GET', 'phieu?tt=' + (ad ? f : '') + (truoc ? '&truoc=' + truoc : '')).then(function (l) {
    if (!ad) l.forEach(function (q) { if (q.tt === 'duyet') M.kho.xoa(q.id).catch(function () { }); });      // đã duyệt: bỏ bản có ảnh trong máy cho đỡ tốn bộ nhớ
    var e = $('qs'); if (!e || f !== loc || man !== 'ds') return; ds = (truoc ? ds || [] : []).concat(l); e.innerHTML = ds.map(function (q) { return dong(q, 'x'); }).join('') + (l.length === 50 ? '<div class="btns">' + nut('qt', 'Xem thêm') + '</div>' : '') + (ds.length ? '' : '<p class="sub">' + (ad ? 'Không có phiếu nào ở mục này.' : 'Chưa gửi phiếu nào. Vào Audit trạm hoặc Xử lý phản ánh để lập phiếu.') + '</p>');
    moiCai('[data-x]', function (b) { b.onclick = function () { xem = b.dataset.x; mo('xem'); }; }); on('qt', function () { taiDs(ds[ds.length - 1].gui); });
  }, function (x) { if ($('qs')) $('qs').innerHTML = '<p class="sub">' + E(x.message) + '</p>'; });
}

/* ================= Audit trạm: chọn trạm ================= */
function veChonTram(e) {
  tieu('Audit trạm'); if (!duoc()) { e.innerHTML = '<p class="sub">Phần này dành cho kỹ thuật viên và admin tỉnh.</p>'; return; }
  var pos = X.S.last && X.S.last.pos; choVi = pos || {}; var l = pos ? X.S.sites.map(function (s) { return { s: s, d: C.dist(pos, s) }; }).sort(function (a, b) { return a.d - b.d; }).slice(0, 6) : [];
  var ng = pos && ngoai(pos); e.innerHTML = (ng ? '<div class="box"><b>Đang ở ' + E(ng) + '</b><p class="sub">Ngoài tỉnh của tài khoản thì chỉ đo và ghi log được, không audit được.</p></div>' : '') + '<div class="box"><b>Trạm gần chỗ anh chị đang đứng</b>' + (l.length ? l.map(function (x, i) { return '<button class="row" data-s="' + i + '"><b>' + E(tenTram(x.s)) + '</b><div class="sub">' + E([x.s.cells[0].csht, 'cách ' + km(x.d)].filter(Boolean).join(', ')) + '</div></button>'; }).join('') : '<p class="sub">' + (pos ? 'Chưa có cellfile của tỉnh.' : 'Đang chờ vị trí GPS, danh sách sẽ tự hiện.') + '</p>') + '<div class="btns">' + nut('stm', 'Tìm trạm khác') + '</div></div><p class="sub">So thông số trong cellfile với thực tế, chụp ảnh rồi ' + (M.la('admin') ? 'lưu. Thay đổi vào ngay cellfile của cả tỉnh và được ghi vào Lịch sử' : 'gửi phiếu về admin tỉnh') + '. Làm được khi mất mạng, phiếu tự gửi khi có mạng.</p>';
  moiCai('[data-s]', function (b) { b.onclick = function () { audit(l[+b.dataset.s].s); }; }); on('stm', function () { X.page('map'); $('bFind').click(); });
}
function tenTram(s) { return s.cells[0].site || X.shortName(s.cells[0]); }
function cung(s) { var c = s.cells[0].csht; return c ? X.S.cells.filter(function (x) { return x.csht === c && C.dist(x, s) < 1000; }) : s.cells; }
function tram(s) { var l = cung(s); return { tram: tenTram(s), lat0: s.lat, lon0: s.lon, goc: l.map(function (c) { return { n: c.name, g: c.tech, lat: c.lat, lon: c.lon }; }), nhom: A.sector(l), td: { kq: '' }, thieu: '' }; }
function moiPhieu(loai, ten, csht, nd) { return { id: A.ma(), uid: M.nguoi().id, loai: loai, ten: ten.slice(0, 120), csht: csht || '', tt: 'nhap', luc: Date.now(), anh: [], nd: Object.assign({ luc: Date.now(), ghi: '', doi: [] }, nd) }; }
function audit(s) {
  if (!duoc()) { if (!M.nguoi()) { X.toast('Đăng nhập để audit trạm'); mo('vao'); } else X.toast('Phần này dành cho kỹ thuật viên và admin tỉnh'); return; }
  var ng = ngoai(s); if (ng) { baoNgoai(ng); return; }
  var ten = tenTram(s), cs = s.cells[0].csht || ''; M.kho.het().then(function (l) { p = l.filter(function (q) { return q.tt === 'nhap' && q.loai === 'audit' && q.ten === ten.slice(0, 120) && q.csht === cs; })[0] || moiPhieu('audit', ten, cs, tram(s)); mo('phieu'); }).catch(loi);
}
/* Phiếu xử lý PAKH: lấy sẵn kết quả đo và phương án từ phần phản ánh. */
function pakh(t) {
  if (!M.la('ktv') && !M.la('chu')) { if (!M.nguoi()) { X.toast('Đăng nhập tài khoản kỹ thuật viên để gửi phiếu'); mo('vao'); } else X.toast('Phần này dành cho tài khoản kỹ thuật viên hiện trường'); return; }
  var ng = ngoai(t); if (ng) { baoNgoai(ng); return; }
  M.kho.het().then(function (l) { p = l.filter(function (q) { return q.tt === 'nhap' && q.pa === t.pa; })[0]; if (!p) { p = moiPhieu('pakh', t.ten, '', { pa: t, lam: [], lamThem: '', kqXl: '' }); p.pa = t.pa; } else p.nd.pa = t; mo('phieu'); }).catch(loi);
}

/* ================= Lập phiếu ================= */
function luu() { clearTimeout(hen); hen = setTimeout(luuNgay, 400); }
function luuNgay() { clearTimeout(hen); hen = null; if (p) M.kho.luu(p).catch(loi); }
function anhO(k, t, nhan) { return '<div class="ao"><div class="sub">' + t + '</div><div class="al">' + p.anh.map(function (a, i) { return a.k === k ? '<button data-a="' + i + '"><img alt="' + E(a.nhan) + '" src="data:image/jpeg;base64,' + a.d + '"></button>' : ''; }).join('') + '<label class="ac"><input type="file" accept="image/*" capture="environment" data-f="' + k + '" data-n="' + E(nhan) + '" hidden>Chụp ảnh</label><label class="ac nh"><input type="file" accept="image/*" multiple data-f="' + k + '" data-n="' + E(nhan) + '" data-kho="1" hidden>Chọn ảnh có sẵn</label></div></div>'; }
function vePhieu(e) {
  var f = p.nd, pa = p.loai === 'pakh', h = ''; tieu(pa ? 'Phiếu xử lý PAKH' : 'Phiếu audit trạm'); if (p.ghi) h += '<div class="box"><b class="alert">Admin trả lại phiếu</b><p class="sub">' + E(p.ghi) + '</p></div>'; if (p.loi) h += '<div class="box"><b>Chưa gửi được</b><p class="sub">' + E(p.loi) + '</p></div>';
  h += '<div class="box"><b>' + E(p.ten) + '</b><div class="sub">' + E(pa ? f.pa.mo : [p.csht, f.goc.length + ' cell trong cellfile'].filter(Boolean).join(', ')) + '</div>' + (pa ? f.pa.so.map(function (x) { return '<div class="row"><b>' + E(x[0]) + '</b><div class="sub">' + E(x[1]) + '</div></div>'; }).join('') : '') + '</div>';
  if (pa) h += '<div class="box"><b>Việc đã làm</b><div class="lc">' + LAM.map(function (t, i) { return '<button data-w="' + i + '" class="' + (f.lam.indexOf(t) >= 0 ? 'on' : '') + '">' + t + '</button>'; }).join('') + '</div><textarea id="plt" rows="2" placeholder="Ghi thêm việc đã làm">' + E(f.lamThem) + '</textarea><p class="sub" style="margin-bottom:4px">Kết quả</p>' + chon('kqXl', f.kqXl, [['xong', 'Khách đã dùng tốt'], ['motphan', 'Cải thiện một phần'], ['chua', 'Chưa xử lý được']]) + '</div><div class="box"><b>Ảnh hiện trường</b>' + anhO('ht', 'Nơi khách phản ánh, màn hình đo', 'Hiện trường') + anhO('sau', 'Sau khi xử lý', 'Sau xử lý') + '</div>';
  if (pa && !f.nhom) h += '<div class="box"><b>Có chỉnh anten ở trạm không</b><p class="sub">Nếu đã chỉnh tilt, azimuth hoặc độ cao, chọn trạm để ghi số mới. Admin duyệt thì cellfile được cập nhật.</p>' + ganNha().map(function (x, i) { return '<button class="row" data-t="' + i + '"><b>' + E(tenTram(x.s)) + '</b><div class="sub">' + E('cách nhà khách ' + km(x.d)) + '</div></button>'; }).join('') + '</div>';
  if (f.nhom) h += veTram(f, pa);
  h += '<div class="box"><b>Ghi chú</b><textarea id="pgh" rows="3" placeholder="Tình trạng cột, thiết bị, điều admin cần biết">' + E(f.ghi) + '</textarea></div><div id="pth"></div><div class="btns">' + nut('pgu', M.la('admin') ? 'Lưu và áp dụng cho cả tỉnh' : 'Gửi admin tỉnh', 'p') + nut('pxo', 'Xoá phiếu nháp', 'r') + '</div>';
  e.innerHTML = h; nhacThieu(false); gan(e, f, pa);
}
function ganNha() { var t = p.nd.pa; return X.S.sites.map(function (s) { return { s: s, d: C.dist(t, s) }; }).sort(function (a, b) { return a.d - b.d; }).slice(0, 6); }
function veTram(f, pa) {
  var t = f.td, h = '';
  if (pa) h += '<h2>Trạm đã chỉnh: ' + E(f.tram) + '</h2><p class="sub">Chỉ ghi những sector đã chỉnh. <button class="x" id="pbo">Bỏ trạm này</button></p>';
  else h += '<div class="box"><b>Toạ độ trạm</b><p class="sub">Cellfile ghi ' + f.lat0.toFixed(6) + ', ' + f.lon0.toFixed(6) + '</p>' + (t.lat != null ? '<p class="' + (t.lech > 30 ? 'alert' : '') + '"><b>' + (t.lech > 30 ? 'Lệch ' + km(t.lech) : 'Khớp, lệch ' + Math.round(t.lech) + ' m') + '</b><span class="sub"> Đo được ' + t.lat.toFixed(6) + ', ' + t.lon.toFixed(6) + ', sai số GPS ' + Math.round(t.acc) + ' m</span></p>' + (t.lech > 300 ? '<p class="sub">Lệch rất xa. Kiểm tra lại có đúng trạm và đang đứng ở chân cột không, rồi chọn bên dưới.</p>' : '') : '') + '<div class="btns" style="margin-top:4px">' + nut('ptd', giay ? 'Đang đo, đứng yên ' + giay + ' giây' : t.lat != null ? 'Đo lại' : 'Đo toạ độ tại chân cột', t.lat == null ? 'p' : '', !!giay) + '</div>' + (t.lat != null ? chon('td', t.kq, [['dung', 'Giữ toạ độ cellfile'], ['sai', 'Dùng toạ độ vừa đo']]) : '') + '</div><div class="box"><b>Ảnh toàn trạm</b>' + anhO('toan', 'Toàn cảnh cột, thấy đủ các anten', 'Toàn cảnh cột') + '</div>';
  f.nhom.forEach(function (s, i) {
    h += '<div class="box"><b>' + E(A.tenSec(s)) + '</b><div class="sub">' + s.d.map(function (d) { return E(d.c.map(function (c) { return X.shortName({ name: c.n }) + ' ' + (c.b || c.g); }).join(', ') + ': tilt ' + (d.t0 == null ? 'chưa có' : d.t0 + '°')); }).join('<br>') + '</div>' + chon('s' + i, s.kq, pa ? [['', 'Không chỉnh'], ['sai', 'Đã chỉnh']] : [['dung', 'Đúng'], ['sai', 'Sai lệch'], ['khong', 'Không có tại trạm']]);
    if (s.kq === 'sai') {
      h += '<p class="sub" style="margin-bottom:0">' + (pa ? 'Ghi số sau khi chỉnh' : 'Ghi số đo thực tế') + ', để trống mục nào không đổi.</p><div class="hang">' + o('az' + i, 'Azimuth, cellfile ' + (s.az0 == null ? 'chưa có' : s.az0 + '°'), s.az, 'inputmode="decimal"') + '<button class="b" data-lb="' + i + '">Đo hướng</button></div>' + o('h' + i, 'Độ cao anten (m), cellfile ' + (s.h0 == null ? 'chưa có' : s.h0), s.h, 'inputmode="decimal"');
      s.d.forEach(function (d, j) { var x = A.tong(d); h += '<div class="row"><b>' + E(d.c.map(function (c) { return X.shortName({ name: c.n }) + ' ' + (c.b || c.g); }).join(', ')) + '</b>' + (d.mat ? '' : '<div class="hang">' + o('c' + i + '_' + j, 'Tilt cơ (°)', d.co, 'inputmode="text"') + o('e' + i + '_' + j, 'Tilt điện (°)', d.dien, 'inputmode="text"') + '</div><div class="sub" id="x' + i + '_' + j + '">' + tongChu(d, x) + '</div>') + (pa ? '' : '<label class="f"><span class="sub">Cell này không có tại trạm</span><input type="checkbox" data-m="' + i + '_' + j + '"' + (d.mat ? ' checked' : '') + '></label>') + '</div>'; });
    }
    if (s.kq && s.kq !== 'dung' || !pa) h += anhO('s' + i, s.kq === 'khong' ? 'Ảnh vị trí không có anten' : 'Anten nhìn từ dưới, thước đo tilt, la bàn', A.tenSec(s).split(',')[0]); h += '</div>';
  });
  if (!pa) h += '<div class="box"><b>Cell có tại trạm mà cellfile thiếu</b><textarea id="ptc" rows="2" placeholder="Ghi băng tần, sector, azimuth nếu có">' + E(f.thieu) + '</textarea></div>'; return h;
}
function tongChu(d, x) { return x == null ? 'Tilt tổng trong cellfile là ' + (d.t0 == null ? 'chưa có' : d.t0 + '°') : 'Tilt tổng ' + String(x).replace('.', ',') + '°, cellfile ' + (d.t0 == null ? 'chưa có' : d.t0 + '°'); }
function gan(e, f, pa) {
  function nhap(id, fn) { if ($(id)) $(id).oninput = function () { fn(this.value); luu(); nhacThieu(false); }; }
  nhap('pgh', function (v) { f.ghi = v.slice(0, 3000); }); nhap('plt', function (v) { f.lamThem = v.slice(0, 2000); }); nhap('ptc', function (v) { f.thieu = v.slice(0, 2000); });
  (f.nhom || []).forEach(function (s, i) { nhap('az' + i, function (v) { s.az = v.slice(0, 10); }); nhap('h' + i, function (v) { s.h = v.slice(0, 10); }); s.d.forEach(function (d, j) { var t = function () { $('x' + i + '_' + j).innerHTML = tongChu(d, A.tong(d)); }; nhap('c' + i + '_' + j, function (v) { d.co = v.slice(0, 8); t(); }); nhap('e' + i + '_' + j, function (v) { d.dien = v.slice(0, 8); t(); }); }); });
  moiCai('[data-w]', function (b) { b.onclick = function () { var t = LAM[+b.dataset.w], i = f.lam.indexOf(t); if (i < 0) f.lam.push(t); else f.lam.splice(i, 1); b.classList.toggle('on', i < 0); luu(); nhacThieu(false); }; });
  moiCai('[data-c]', function (b) { b.onclick = function () { var q = b.dataset.c.split(':'), k = q[0]; if (k === 'td') f.td.kq = q[1]; else if (k === 'kqXl') f.kqXl = q[1]; else f.nhom[+k.slice(1)].kq = q[1]; luu(); giu(); }; });
  moiCai('[data-m]', function (b) { b.onchange = function () { var q = b.dataset.m.split('_'); f.nhom[+q[0]].d[+q[1]].mat = b.checked; luu(); giu(); }; });
  moiCai('[data-t]', function (b) { b.onclick = function () { var s = ganNha()[+b.dataset.t].s; Object.assign(f, tram(s)); p.csht = s.cells[0].csht || ''; luu(); giu(); }; }); on('pbo', function () { ['nhom', 'goc', 'td', 'tram', 'lat0', 'lon0', 'thieu'].forEach(function (k) { delete f[k]; }); p.csht = ''; p.anh = p.anh.filter(function (a) { return !/^s\d/.test(a.k); }); luu(); giu(); });
  moiCai('[data-lb]', function (b) { b.onclick = function () { laBan(+b.dataset.lb); }; }); on('ptd', doToaDo);
  moiCai('[data-f]', function (i) { i.onchange = function () { themAnh(Array.from(i.files), i.dataset.f, i.dataset.n, !!i.dataset.kho); }; });
  moiCai('[data-a]', function (b) { var q = p, a = p.anh[+b.dataset.a]; b.onclick = function () { xemAnh('data:image/jpeg;base64,' + a.d, a.nhan, function () { var i = q.anh.indexOf(a); if (i < 0 || p !== q) return; q.anh.splice(i, 1); luu(); giu(); }); }; });
  on('pgu', guiPhieu); on('pxo', function () { if (!this.dataset.ok) { this.dataset.ok = 1; this.textContent = 'Bấm lần nữa để xoá'; return; } var i = p.id; clearTimeout(hen); p = null; M.kho.xoa(i).then(function () { mo('ds'); }, loi); });
}
function giu() { var y = $('p-ql').scrollTop; render(); $('p-ql').scrollTop = y; }
function nhacThieu(ro) { var l = A.thieu(p), e = $('pth'); if (!e) return l; var ad = M.la('admin'), d = p.nd.nhom ? A.doi(p.nd).length : 0; e.innerHTML = l.length ? '<div class="box"><b' + (ro ? ' class="alert"' : '') + '>Còn thiếu ' + l.length + ' mục</b><ul class="moi">' + l.map(function (x) { return '<li>' + E(x) + '</li>'; }).join('') + '</ul></div>' : '<p class="sub">' + (d ? d + ' thông số khác cellfile sẽ được ' + (ad ? 'cập nhật ngay cho cả tỉnh:' : 'đề nghị cập nhật.') : 'Không có thông số nào khác cellfile.') + '</p>' + (d && ad ? '<div class="box">' + gopDoi(A.doi(p.nd)).map(function (x) { return '<div class="row"><b>' + x.ten + ': ' + E(x.cu) + ' thành ' + E(x.moi) + '</b><div class="sub">' + E(x.cell.join(', ')) + '</div></div>'; }).join('') + '</div>' : ''); return l; }
function guiPhieu() {
  if (nhacThieu(true).length) { $('pth').scrollIntoView({ block: 'center' }); X.toast('Phiếu còn thiếu mục, xem danh sách phía trên'); return; } if (p.anh.length > 40) { X.toast('Phiếu có quá 40 ảnh, hãy bớt lại'); return; } if (dangAnh) { X.toast('Đang xử lý ảnh, chờ một chút rồi gửi'); return; }
  M.suaPhieu(p.id); var q = p, a = X.S.last && X.S.last.pos; q.nd.doi = q.nd.nhom ? A.doi(q.nd) : []; q.nd.luc = Date.now(); q.nd.pos = a ? { lat: a.lat, lon: a.lon, acc: Math.round(a.acc || 0) } : null; q.tt = 'cho'; q.sodoi = q.nd.doi.length; delete q.loi; clearTimeout(hen); p = null;
  M.kho.luu(q).then(function () { if (navigator.onLine === false) X.toast('Đã lưu. Phiếu tự gửi khi có mạng'); else X.toast('Đang gửi phiếu'); if (M.la('admin')) loc = 'duyet'; mo('ds'); M.hangDoi(); }, function (x) { p = q; q.tt = 'nhap'; loi(x); });
}

/* ---------- Toạ độ: trung bình các lần GPS báo trong 10 giây. Lệch trên 300 m có thể do đứng nhầm chỗ nên để người đo tự chọn ---------- */
var gom = null;
function doToaDo() {
  if (giay) return; gom = []; giay = 10; var q = p; mau(X.S.last); giu();
  var t = setInterval(function () { giay--; if (giay > 0 && p === q) { if ($('ptd')) $('ptd').textContent = 'Đang đo, đứng yên ' + giay + ' giây'; return; } clearInterval(t); giay = null; var l = gom; gom = null; if (p !== q) return;
    if (!l.length) { X.toast('Chưa có vị trí GPS, ra chỗ thoáng rồi thử lại'); giu(); return; } var best = Math.min.apply(null, l.map(function (x) { return x.acc; })); if (best > 25) { X.toast('GPS còn sai số ' + Math.round(best) + ' m, ra chỗ thoáng rồi đo lại'); giu(); return; }
    l = l.filter(function (x) { return x.acc <= best * 1.5; }); var tb = function (k) { return l.reduce(function (a, b) { return a + b[k]; }, 0) / l.length; }, d = q.nd.td; d.lat = +tb('lat').toFixed(6); d.lon = +tb('lon').toFixed(6); d.acc = best; d.lech = C.dist(d, { lat: q.nd.lat0, lon: q.nd.lon0 }); d.kq = d.lech > 300 ? '' : d.lech > 30 ? 'sai' : 'dung'; luu(); giu(); }, 1000);
}
function mau(a) { var q = a && a.pos; if (gom && q && Date.now() - a.t < 10000) gom.push({ lat: q.lat, lon: q.lon, acc: q.acc || 50 }); if (lon && lon.ve) lon.ve(); if (q && man === 'audit' && duoc() && $('p-ql').classList.contains('on') && choVi && (choVi.lat == null || C.dist(choVi, q) > 100)) giu(); }

/* ---------- Hướng anten: la bàn, hoặc theo chỗ đứng trước mặt anten ---------- */
function dongLaBan() { $('chup').hidden = true; $('chup').innerHTML = ''; if (lon && lon.tat) lon.tat(); lon = null; }
function laBan(i) {
  var s = p.nd.nhom[i], e = $('chup'), g = null, bang = 0, l = [], td = p.nd.td, c = td && td.lat != null && td.kq === 'sai' ? td : { lat: p.nd.lat0, lon: p.nd.lon0 };
  function nghe(v) { var b = v.beta || 0, y = v.gamma || 0, a = v.webkitCompassHeading != null ? v.webkitCompassHeading : v.absolute || v.type === 'deviceorientationabsolute' ? (360 - v.alpha) % 360 : null; if (a == null || v.alpha == null && v.webkitCompassHeading == null) return; bang = Math.max(Math.abs(b), Math.abs(y)); l.push([Date.now(), a]); l = l.filter(function (x) { return x[0] > Date.now() - 1200; }); var sx = 0, sy = 0; l.forEach(function (x) { sx += Math.sin(x[1] * Math.PI / 180); sy += Math.cos(x[1] * Math.PI / 180); }); g = (Math.atan2(sx, sy) * 180 / Math.PI + 360) % 360; ve(); }
  function ve() {
    if (!$('lb1')) return; $('lb1').textContent = g == null ? 'Máy chưa báo la bàn' : Math.round(g) % 360 + '°' + (bang > 25 ? ', hãy cầm máy nằm ngang' : ''); $('lbk').disabled = g == null || bang > 25;
    var q = X.S.last && X.S.last.pos, d = q ? C.dist(c, q) : null, ss = q ? Math.atan2(Math.max(5, q.acc || 10), d) * 180 / Math.PI : 0; $('lb2').textContent = d == null ? 'Chưa có vị trí GPS' : d < 50 ? 'Cách trạm ' + km(d) + ', cần đứng xa hơn 50 m' : Math.round(C.bearing(c, q)) % 360 + '°, cách trạm ' + km(d) + ', sai số khoảng ' + Math.ceil(ss) + '°'; $('lbd').disabled = d == null || d < 50 || d > 3000;
  }
  function lay(v) { s.az = String(Math.round(v) % 360); luu(); dongLaBan(); giu(); }
  e.innerHTML = '<div class="bar"><button class="x">Đóng</button><b>' + E(A.tenSec(s)) + '</b></div><div class="pad2"><div class="box"><b>Cách 1: la bàn</b><p class="sub">Đứng cách cột thép ít nhất 10 m, sau lưng hoặc trước mặt anten. Cầm máy nằm ngang, cạnh trên chỉ theo hướng anten phát ra.</p><div class="so" id="lb1">Đang chờ la bàn</div><div class="btns">' + nut('lbk', 'Lấy hướng này', 'p', true) + '</div></div><div class="box"><b>Cách 2: theo chỗ đứng</b><p class="sub">Đi ra ngay trước mặt anten, cách trạm trên 50 m. App tính hướng từ trạm tới chỗ đứng nên không bị cột thép làm lệch.</p><div class="so" id="lb2"></div><div class="btns">' + nut('lbd', 'Lấy hướng này', 'p', true) + '</div></div></div>'; e.hidden = false; e.querySelector('.x').onclick = dongLaBan; on('lbk', function () { lay(g); }); on('lbd', function () { lay(C.bearing(c, X.S.last.pos)); });
  function bat() { window.addEventListener('deviceorientationabsolute', nghe); window.addEventListener('deviceorientation', nghe); } lon = { ve: ve, tat: function () { window.removeEventListener('deviceorientationabsolute', nghe); window.removeEventListener('deviceorientation', nghe); } };
  bat(); var D = window.DeviceOrientationEvent; if (D && D.requestPermission) D.requestPermission().then(function (r) { if (r === 'granted') { if (lon) { lon.tat(); bat(); } } else if (g == null && $('lb1')) $('lb1').textContent = 'Chưa cho phép dùng la bàn'; }).catch(function () { }); ve();
}

/* ---------- Ảnh: thu nhỏ còn 1280 điểm, in tên trạm, giờ và toạ độ lên ảnh ---------- */
function docAnh(f) { return new Promise(function (ok, no) { var u = URL.createObjectURL(f), i = new Image(); i.onload = function () { ok(i); URL.revokeObjectURL(u); }; i.onerror = function () { URL.revokeObjectURL(u); no(new Error('Không đọc được ảnh ' + (f.name || ''))); }; i.src = u; }); }
async function themAnh(l, k, nhan, tuKho) {
  var q = p; dangAnh++; for (var f of l) {
    try {
      if (q.anh.length >= 40) throw new Error('Mỗi phiếu tối đa 40 ảnh'); var i = await docAnh(f), r = Math.min(1, 1280 / Math.max(i.naturalWidth, i.naturalHeight)), w = Math.round(i.naturalWidth * r), h = Math.round(i.naturalHeight * r), cv = document.createElement('canvas'), g = cv.getContext('2d'), a = X.S.last && X.S.last.pos, z = Math.max(15, Math.round(w / 48)); cv.width = w; cv.height = h; g.drawImage(i, 0, 0, w, h);
      var chu = [q.ten + ' · ' + nhan, (tuKho ? 'Ảnh có sẵn, lưu lúc ' + gio(f.lastModified) : 'Chụp ' + gio(Date.now()) + (a ? ' · ' + a.lat.toFixed(6) + ', ' + a.lon.toFixed(6) + ' ±' + Math.round(a.acc || 0) + ' m' : ' · chưa có GPS'))]; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, h - z * 3.1, w, z * 3.1); g.fillStyle = '#fff'; g.font = '600 ' + z + 'px Roboto,-apple-system,sans-serif'; chu.forEach(function (t, j) { g.fillText(t, z * 0.7, h - z * 1.85 + j * z * 1.3, w - z * 1.4); });
      var c = 0.72, d; do { d = cv.toDataURL('image/jpeg', c); d = d.slice(d.indexOf(',') + 1); c -= 0.12; } while (d.length > 700000 && c > 0.2); cv.width = 0; q.anh.push({ k: k, nhan: nhan, d: d });
    } catch (x) { loi(x); }
  }
  dangAnh--; if (p === q) { luuNgay(); giu(); } else if (l.length) M.kho.lay(q.id).then(function (c) { if (c && c.tt === 'nhap') { q.tt = 'nhap'; return M.kho.luu(q); } }).catch(loi);      // đã rời màn hình trong lúc xử lý: vẫn giữ ảnh
}
function xemAnh(src, nhan, xoa) { var e = $('bc'); e.innerHTML = '<div class="bar"><button class="x">Đóng</button><b></b>' + (xoa ? '<button class="b r" id="axoa">Xoá ảnh</button>' : '') + '</div><div class="kh"><img alt=""></div>'; e.querySelector('b').textContent = nhan; e.querySelector('img').src = src; e.hidden = false; e.querySelector('.x').onclick = function () { e.hidden = true; }; on('axoa', function () { e.hidden = true; xoa(); }); }

/* ================= Xem và duyệt phiếu ================= */
function gt(k, v) { return v === '' ? 'chưa có' : k === 'ton' ? v : String(v).replace('.', ',') + (k === 'h' ? ' m' : k === 'az' || k === 'tilt' ? '°' : ''); }
/* Gộp các cell cùng một thay đổi thành một dòng, vĩ độ và kinh độ đi chung. */
function gopDoi(l) {
  var m = {}, tt = [], v = function (s) { return s === '' ? 'chưa có' : s; }, cap = {}; l.forEach(function (d, i) { if (d.truong === 'lon') cap[d.tech + d.cell] = [d, i]; });
  l.forEach(function (d, i) { var o = d.truong === 'lat' && cap[d.tech + d.cell], coLat = d.truong === 'lon' && l.some(function (x) { return x.truong === 'lat' && x.cell === d.cell && x.tech === d.tech; }); if (coLat) return; var cu = o ? v(d.cu) + ', ' + v(o[0].cu) : gt(d.truong, d.cu), mo = o ? d.moi + ', ' + o[0].moi : gt(d.truong, d.moi), ten = o ? 'Toạ độ' : A.TEN[d.truong], k = ten + '|' + cu + '|' + mo; if (!m[k]) tt.push(m[k] = { ten: ten, cu: cu, moi: mo, cell: [], i: [] }); m[k].cell.push(d.cell); m[k].i.push(i); if (o) m[k].i.push(o[1]); });
  return tt;
}
function veXem(e) {
  var id = xem; tieu('Phiếu'); e.innerHTML = '<p class="sub">Đang tải</p>'; M.goi('GET', 'phieu/' + id).then(function (f) { if (man !== 'xem' || xem !== id || !$('p-ql').classList.contains('on')) return; ve1(e, f); if (M.la('ktv')) M.dongBo(); }, function (x) { e.innerHTML = '<p class="sub">' + E(x.message) + '</p>'; });
}
function ve1(e, f) {
  var n = f.nd, s = TT[f.tt], ad = M.la('admin'), duyet = ad && f.tt === 'moi', h; tieu('Phiếu số ' + f.so); var KQ = { xong: 'Khách đã dùng tốt', motphan: 'Cải thiện một phần', chua: 'Chưa xử lý được' };
  h = '<div class="box"><span class="ot" style="color:' + s[1] + '">' + s[0] + (f.lan > 1 ? ', gửi lần ' + f.lan : '') + '</span><b>' + E(f.ten) + '</b><div class="sub">' + E([LOAI[f.loai], f.csht, f.ktv, 'gửi ' + gio(f.gui)].filter(Boolean).join(', ')) + '</div>' + (f.xu ? '<div class="row"><b>' + E((f.tt === 'duyet' ? 'Duyệt ' : 'Trả lại ') + gio(f.xu)) + '</b><div class="sub">' + E(f.boi + (f.ghi ? ': ' + f.ghi : '')) + '</div></div>' : '') + '</div>';
  if (n.pa) h += '<div class="box"><b>Phản ánh khách hàng</b><div class="sub">' + E(n.pa.mo) + '</div>' + n.pa.so.concat([['Việc đã làm', n.lam.concat(n.lamThem || []).join('. ')], ['Kết quả', KQ[n.kqXl] || '']]).map(function (x) { return '<div class="row"><b>' + E(x[0]) + '</b><div class="sub">' + E(x[1]) + '</div></div>'; }).join('') + '</div>';
  if (n.td && n.td.lat != null) h += '<div class="box"><b>Toạ độ</b><div class="sub">' + E('Đo tại chân cột ' + n.td.lat.toFixed(6) + ', ' + n.td.lon.toFixed(6) + ', lệch cellfile ' + km(n.td.lech) + ', sai số GPS ' + Math.round(n.td.acc) + ' m') + '</div></div>';
  if (n.pos && n.lat0 != null) h += '<p class="sub">Lúc gửi, máy đo cách trạm ' + km(C.dist(n.pos, { lat: n.lat0, lon: n.lon0 })) + '.</p>';
  h += '<div class="box"><b>' + (n.doi.length ? 'Thay đổi so với cellfile' : 'Không có thay đổi cellfile') + '</b>' + (duyet && n.doi.length ? '<p class="sub">Bỏ chọn mục nào không đồng ý. Mục được duyệt sẽ sửa cellfile của cả tỉnh.</p>' : '') + gopDoi(n.doi).map(function (d) { return '<label class="f"><span><b>' + d.ten + ': ' + E(d.cu) + ' thành ' + E(d.moi) + '</b><div class="sub">' + E(d.cell.join(', ')) + '</div></span>' + (duyet ? '<input type="checkbox" data-d="' + d.i.join(',') + '" checked>' : '') + '</label>'; }).join('') + '</div>';
  if (n.thieu) h += '<div class="box"><b>Cell cellfile thiếu</b><p class="sub">' + E(n.thieu) + '</p></div>'; if (n.ghi) h += '<div class="box"><b>Ghi chú hiện trường</b><p class="sub">' + E(n.ghi) + '</p></div>';
  h += '<div class="box"><b>' + f.anh.length + ' ảnh</b><div class="al">' + f.anh.map(function (a) { return '<button data-p="' + a.stt + '"><img alt="' + E(a.nhan) + '"><span class="sub">' + E(a.nhan) + '</span></button>'; }).join('') + '</div></div>';
  if (duyet) h += '<div class="box"><b>Trả lời kỹ thuật viên</b><textarea id="xgh" rows="2" placeholder="Bắt buộc khi trả lại"></textarea><div class="btns">' + nut('xdu', 'Duyệt', 'p') + nut('xtr', 'Trả lại', 'r') + '</div></div>'; if (!ad && f.tt === 'tra') h += '<div class="btns">' + nut('xsu', 'Sửa và gửi lại', 'p') + '</div>';
  e.innerHTML = h;
  /* Từng ảnh một, để không nghẽn khi sóng yếu */
  (async function () { for (var a of f.anh) { var b = e.querySelector('[data-p="' + a.stt + '"]'); if (!b || xem !== f.id) return; try { var k = f.id + f.lan + '_' + a.stt; nho[k] = nho[k] || 'data:image/jpeg;base64,' + await M.goi('GET', 'phieu/' + f.id + '/anh/' + a.stt, null, true); b.querySelector('img').src = nho[k]; (function (b, t) { b.onclick = function () { xemAnh(b.querySelector('img').src, t); }; })(b, a.nhan); } catch (x) { b.querySelector('span').textContent = 'Chưa tải được ảnh'; } } var ks = Object.keys(nho); while (ks.length > 60) delete nho[ks.shift()]; })();
  function xu(viec, b) { if (viec === 'tra' && !$('xgh').value.trim()) { X.toast('Ghi lý do trả lại để kỹ thuật viên biết cần bổ sung gì'); return; } var c = []; moiCai('[data-d]', function (i) { if (i.checked) c = c.concat(i.dataset.d.split(',').map(Number)); }); $('xdu').disabled = $('xtr').disabled = true; M.goi('POST', 'phieu/' + f.id + '/' + viec, { chon: c, ghi: $('xgh').value }).then(function () { X.toast(viec === 'duyet' ? 'Đã duyệt phiếu' : 'Đã trả lại phiếu'); M.dongBo(); loc = 'moi'; mo('ds'); }, function (x) { loi(x); if ($('xdu')) $('xdu').disabled = $('xtr').disabled = false; }); }
  on('xdu', function () { xu('duyet'); }); on('xtr', function () { xu('tra'); }); on('xsu', function () { suaLai(f); });
}
/* Mở lại phiếu bị trả: dùng bản trong máy, nếu máy không còn thì dựng lại từ máy chủ. */
async function suaLai(f) {
  try { var q = await M.kho.lay(f.id); if (!q) { X.toast('Đang tải lại phiếu'); q = { id: f.id, uid: M.nguoi().id, loai: f.loai, ten: f.ten, csht: f.csht, luc: f.gui, nd: f.nd, anh: [] }; for (var a of f.anh) q.anh.push({ k: khoaAnh(f.nd, a.nhan), nhan: a.nhan, d: await M.goi('GET', 'phieu/' + f.id + '/anh/' + a.stt, null, true) }); } q.tt = 'nhap'; q.ghi = f.ghi; await M.kho.luu(q); p = q; mo('phieu'); } catch (x) { loi(x); }
}
function khoaAnh(n, t) { if (t === 'Toàn cảnh cột') return 'toan'; if (t === 'Hiện trường') return 'ht'; if (t === 'Sau xử lý') return 'sau'; var k = -1; (n.nhom || []).forEach(function (s, i) { if (k < 0 && A.tenSec(s).split(',')[0] === t) k = i; }); return k < 0 ? n.pa ? 'ht' : 'toan' : 's' + k; }

/* ================= Tài khoản ================= */
function veNguoi(e) {
  var chu = M.la('chu') && man === 'adt', V = 'vai=' + (chu ? 'admin' : 'ktv'), n = M.nguoi(), l = []; if (!chu && !M.la('admin')) { e.innerHTML = ''; return; } tieu(chu ? 'Admin các tỉnh' : 'Kỹ thuật viên ' + n.tinh);
  e.innerHTML = '<div id="nkq"></div><div class="box"><b>' + (chu ? 'Thêm admin tỉnh' : 'Thêm kỹ thuật viên') + '</b>' + (chu ? '<label class="o"><span>Tỉnh, mỗi tỉnh một admin</span><select id="nti">' + A.TINH.map(function (t) { return '<option' + (t === 'Gia Lai' ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></label>' + o('nte', 'Họ tên') : '<p class="sub">Mỗi dòng một họ tên. App tự đặt tên đăng nhập và mật khẩu tạm.</p><textarea id="nds" rows="3" placeholder="Nguyễn Văn An&#10;Trần Thị Bình"></textarea>') + '<div class="btns">' + nut('nth', 'Tạo tài khoản', 'p') + '</div></div><div id="nl"><p class="sub">Đang tải</p></div>';
  function kq(q) { tam = q; $('nkq').innerHTML = '<div class="box"><b>Gửi cho người dùng</b><p class="sub">Mật khẩu tạm chỉ hiện một lần này. Người dùng phải đổi khi đăng nhập lần đầu.</p>' + q.map(function (x) { return '<div class="row"><b>' + E(x.ten) + '</b><div class="sub mk">' + E(x.tk) + '<br>' + E(x.mk) + '</div></div>'; }).join('') + '<div class="btns">' + nut('nch', 'Chép tất cả', 'p') + nut('ndo', 'Xong') + '</div></div>'; $('p-ql').scrollTop = 0; on('ndo', function () { tam = null; $('nkq').innerHTML = ''; }); on('nch', function () { X.chep(q.map(function (x) { return 'Tài khoản app Đo Kiểm Sóng của ' + x.ten + '\nTên đăng nhập: ' + x.tk + '\nMật khẩu tạm: ' + x.mk; }).join('\n\n'), 'Đã chép, dán vào tin nhắn riêng cho từng người'); }); }
  if (tam) kq(tam);
  var nl = $('nl');
  function tai() { return M.goi('GET', 'nguoi?' + V).then(function (r) { l = r; if (!nl.isConnected) return; nl.innerHTML = '<h2>' + r.filter(function (x) { return !x.khoa; }).length + ' tài khoản đang dùng</h2>' + r.map(function (x, i) { return '<div class="box"><b>' + E(x.ten) + '</b><div class="sub">' + E([x.tk, chu ? x.tinh : '', x.khoa ? 'đã khoá' : x.doi ? 'chưa đăng nhập lần đầu' : ''].filter(Boolean).join(', ')) + '</div><div class="btns">' + (x.khoa ? '' : '<button class="b" data-mk="' + i + '">Đặt lại mật khẩu</button>') + '<button class="b' + (x.khoa ? '' : ' r') + '" data-kh="' + i + '">' + (x.khoa ? 'Mở khoá' : 'Khoá') + '</button></div></div>'; }).join('');
    moiCai('[data-mk]', function (b) { b.onclick = function () { var x = l[+b.dataset.mk], mk = A.tam(); if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = 'Bấm lần nữa để đặt lại'; return; } b.disabled = true; M.khoa(mk, x.tk).then(function (k) { return M.goi('POST', 'nguoi/' + x.id + '?' + V, { k: k }); }).then(function () { kq([{ ten: x.ten, tk: x.tk, mk: mk }]); tai(); }, function (z) { b.disabled = false; loi(z); }); }; });
    moiCai('[data-kh]', function (b) { b.onclick = function () { var x = l[+b.dataset.kh]; if (!x.khoa && !b.dataset.ok) { b.dataset.ok = 1; b.textContent = 'Bấm lần nữa để khoá'; return; } M.goi('POST', 'nguoi/' + x.id + '?' + V, { khoa: !x.khoa }).then(tai).catch(loi); }; }); }, function (x) { if (nl.isConnected) nl.innerHTML = '<p class="sub">' + E(x.message) + '</p>'; }); }
  on('nth', async function () {
    var b = this, ten = (chu ? [$('nte').value] : $('nds').value.split('\n')).map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean), ti = chu ? $('nti').value : n.tinh, xong = [], co = {}; if (!ten.length) { X.toast('Nhập họ tên'); return; } if (ten.length > 50) { X.toast('Mỗi lần tối đa 50 người'); return; } l.forEach(function (x) { co[x.tk] = 1; }); b.disabled = true;
    try { for (var i = 0; i < ten.length; i++) { b.textContent = 'Đang tạo ' + (i + 1) + '/' + ten.length; var mk = A.tam(), t, thu = 0; for (;;) { t = A.taoTk(ten[i], ti, co); if (t.length < 3) throw new Error('Họ tên "' + ten[i] + '" không hợp lệ'); if (chu && !thu) { var ad = t.split('.')[0] + '.admin'; if (!co[ad]) t = ad; } co[t] = 1; try { await M.goi('POST', 'nguoi?' + V, { tk: t, ten: ten[i], tinh: ti, k: await M.khoa(mk, t) }); break; } catch (x) { if (x.ma !== 409 || /đã có admin/.test(x.message) || ++thu > 20) throw x; } } xong.push({ ten: ten[i], tk: t, mk: mk }); if (!chu) $('nds').value = ten.slice(i + 1).join('\n'); } } catch (x) { loi(x); }
    if (!$('nth')) { tam = xong.length ? xong : null; return; } b.disabled = false; b.textContent = 'Tạo tài khoản'; if (xong.length) { if (chu) { $('nte').value = ''; M.dongBo(); } kq(xong); } tai();
  }); tai();
}

/* ================= Lịch sử và Excel ================= */
function veSu(e) {
  if (!M.la('admin')) { e.innerHTML = ''; return; } tieu('Lịch sử và Excel'); var d = new Date(), i = function (x) { return C.stamp(x.getTime()).slice(0, 10); }; e.innerHTML = '<div class="box"><b>Xuất Excel để cập nhật hệ thống chung</b><div class="hang"><label class="o"><span>Từ ngày</span><input type="date" id="stu" value="' + i(new Date(d.getFullYear(), d.getMonth(), 1)) + '"></label><label class="o"><span>Đến ngày</span><input type="date" id="sde" value="' + i(d) + '"></label></div><div class="btns">' + nut('sxu', 'Xuất Excel', 'p') + '</div><p class="sub">Gồm thông số mới của từng cell, danh sách thay đổi cũ và mới, phiếu audit, phiếu PAKH và lịch sử. Ảnh xem trong từng phiếu.</p></div><h2>Lịch sử</h2><div id="sl"></div>';
  on('sxu', function () { var b = this; b.disabled = true; b.textContent = 'Đang lập file'; xuat(new Date($('stu').value + 'T00:00:00').getTime(), new Date($('sde').value + 'T00:00:00').getTime() + 86400000).catch(loi).then(function () { b.disabled = false; b.textContent = 'Xuất Excel'; }); });
  (function tai(tr) { M.goi('GET', 'lich-su' + (tr ? '?truoc=' + tr : '')).then(function (l) { var q = $('sl'); if (!q) return; if ($('sth')) $('sth').remove(); q.insertAdjacentHTML('beforeend', l.map(function (x) { return '<div class="row"><b>' + E(x.viec + (x.gi ? ': ' + x.gi : '')) + '</b><div class="sub">' + E([gio(x.luc), x.ai, x.chi].filter(Boolean).join('. ')) + '</div></div>'; }).join('') + (l.length === 100 ? nut('sth', 'Xem thêm') : '') || '<p class="sub">Chưa có gì.</p>'); on('sth', function () { tai(l[l.length - 1].id); }); }, function (x) { if ($('sl')) $('sl').innerHTML = '<p class="sub">' + E(x.message) + '</p>'; }); })(0);
}
async function xuat(tu, den) {
  if (!(den > tu)) throw new Error('Khoảng ngày không hợp lệ');
  async function het(k, n) { var o = [], r, s = 0; do { r = await M.goi('GET', 'xuat/' + k + '?tu=' + tu + '&den=' + den + '&sau=' + s); o = o.concat(r); if (r.length) s = r[r.length - 1].id; } while (r.length === n); return o; }
  await M.dongBo(); var doi = await het('doi', 1000), ph = await het('phieu', 100), su = await het('su', 1000); ph.forEach(function (f) { f.nd = JSON.parse(f.nd); }); var D = function (t) { return t ? new Date(t) : ''; }, n = M.nguoi(), m = {}, S = function (k, v) { return k === 'ton' ? v : v === '' ? '' : +v; };
  if (!doi.length && !ph.length) throw new Error('Khoảng ngày này chưa có phiếu nào');
  doi.forEach(function (x) { var k = x.tech + x.cell, q = m[k] = m[k] || { x: x, v: {} }; q.v[x.truong] = x.moi; q.x = x; }); var cel = {}; X.S.cells.forEach(function (c) { cel[c.tech + c.name] = c; });
  var F = ['lat', 'lon', 'az', 'tilt', 'h'], cap = Object.keys(m).sort().map(function (k) { var q = m[k], c = cel[k] || {}; return [q.x.tech, q.x.cell, q.x.csht, c.site || q.x.tram].concat(F.map(function (f) { return q.v[f] != null ? { v: +q.v[f], s: 'moi' } : c[f]; }), [q.v.ton ? { v: 'Không có tại trạm', s: 'moi' } : '', q.x.so, D(q.x.luc)]); });
  function vi(f) { var p0 = f.nd.pa || (f.nd.lat0 != null ? { lat: f.nd.lat0, lon: f.nd.lon0 } : {}); return [p0.lat, p0.lon]; } function so(f, t) { var r = (f.nd.pa ? f.nd.pa.so : []).filter(function (x) { return x[0] === t; })[0]; return r ? r[1] : ''; }
  var KQ = { xong: 'Khách đã dùng tốt', motphan: 'Cải thiện một phần', chua: 'Chưa xử lý được' }, dau = ['Số phiếu', 'Trạng thái', 'Lần gửi', 'Kỹ thuật viên', 'Ngày gửi'], cuoi = ['Số ảnh', 'Số thay đổi', 'Ghi chú', 'Admin xử lý', 'Ngày xử lý', 'Trả lời của admin'], R1 = function (f) { return [f.id, TT[f.tt][0], f.lan, f.ktv, D(f.gui)]; }, R2 = function (f) { return [f.soanh, f.sodoi, f.nd.ghi, f.boi, D(f.xu), f.ghi]; }, au = ph.filter(function (f) { return f.loai === 'audit'; }), pk = ph.filter(function (f) { return f.loai === 'pakh'; });
  var b = window.taoXlsx([
    { ten: 'Thông số mới', rong: [11, 24, 18, 32, 12, 12, 10, 10, 12, 18, 9, 17], hang: [['Công nghệ', 'CELL', 'Mã CSHT', 'Tên CSHT', 'Lat', 'Lon', 'Azimuth', 'Total tilt', 'Độ cao antena', 'Tình trạng', 'Số phiếu', 'Ngày duyệt']].concat(cap) },
    { ten: 'Thay đổi cũ và mới', rong: [9, 17, 11, 24, 18, 32, 15, 14, 14, 20, 17, 26], hang: [['Số phiếu', 'Ngày duyệt', 'Công nghệ', 'CELL', 'Mã CSHT', 'Trạm', 'Thông số', 'Giá trị cũ', 'Giá trị mới', 'Kỹ thuật viên', 'Ngày đo', 'Admin duyệt']].concat(doi.map(function (x) { return [x.so, D(x.luc), x.tech, x.cell, x.csht, x.tram, A.TEN[x.truong], S(x.truong, x.cu), { v: S(x.truong, x.moi), s: 'moi' }, x.ktv, D(x.do_luc), x.boi]; })) },
    { ten: 'Phiếu audit', rong: [9, 12, 8, 20, 17, 32, 18, 12, 12, 14, 30, 8, 10, 40, 26, 17, 40], hang: [dau.concat(['Trạm', 'Mã CSHT', 'Lat cellfile', 'Lon cellfile', 'Lệch toạ độ (m)', 'Cell cellfile thiếu'], cuoi)].concat(au.map(function (f) { return R1(f).concat([f.ten, f.csht], vi(f), [f.nd.td && f.nd.td.lech != null ? Math.round(f.nd.td.lech) : '', f.nd.thieu], R2(f)); })) },
    { ten: 'Phiếu PAKH', rong: [9, 12, 8, 20, 17, 32, 34, 12, 12, 36, 30, 30, 40, 22, 28, 8, 10, 40, 26, 17, 40], hang: [dau.concat(['Phản ánh', 'Nơi và thời gian', 'Lat', 'Lon', 'Nguyên nhân', 'Đo trước xử lý', 'Đo sau xử lý', 'Việc đã làm', 'Kết quả', 'Trạm đã chỉnh'], cuoi)].concat(pk.map(function (f) { return R1(f).concat([f.ten, f.nd.pa.mo], vi(f), [so(f, 'Nguyên nhân'), so(f, 'Đo trước xử lý'), so(f, 'Đo sau xử lý'), f.nd.lam.concat(f.nd.lamThem || []).join('. '), KQ[f.nd.kqXl], f.nd.tram], R2(f)); })) },
    { ten: 'Lịch sử', rong: [17, 30, 24, 44, 60], hang: [['Thời gian', 'Người làm', 'Việc', 'Đối tượng', 'Chi tiết']].concat(su.map(function (x) { return [D(x.luc), x.ai, x.viec, x.gi, x.chi]; })) }]);
  var s = ''; for (var i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); s = btoa(s); var ten = 'audit_' + n.tinh.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z]+/g, '') + '_' + X.stamp() + '.xlsx';
  if (X.N.chiaSe) X.N.chiaSe(ten, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', s); else X.N.save(ten, s);
}

/* ================= Trang chính ================= */
function home() {
  var n = M.nguoi(), e = $('hql'), l = [], v = M.moi(), ts = M.tinhs(), k = JSON.stringify([n, v, ts]); if (e.dataset.k === k) return; e.dataset.k = k; var so = v ? '<i class="sl">' + v + '</i>' : '';
  if (!n || n.doi) l.push(['vao', n ? 'Đổi mật khẩu để bắt đầu' : 'Đăng nhập', 'Để audit trạm, gửi phiếu và nhận cellfile của tỉnh', '']);
  else { if (n.vai === 'ktv') l.push(['audit', 'Audit trạm', 'So cellfile với thực tế, chụp ảnh, gửi admin tỉnh', ''], ['ds', 'Phiếu của tôi', v ? 'Admin đã trả lời ' + v + ' phiếu' : 'Phiếu audit và phiếu PAKH đã lập', so]); if (M.la('admin')) l.push(['audit', 'Audit trạm', 'So cellfile với thực tế, chụp ảnh, áp dụng ngay', ''], ['ds', 'Phiếu gửi về', v ? v + ' phiếu chờ duyệt' : 'Không có phiếu chờ duyệt', so], ['nguoi', 'Kỹ thuật viên', 'Tạo và khoá tài khoản của tỉnh ' + n.tinh, ''], ['su', 'Lịch sử và Excel', 'Mọi thay đổi, xuất file cho hệ thống chung', '']); if (n.vai === 'chu') l.push(['adt', 'Admin các tỉnh', 'Tạo và khoá tài khoản admin', '']); l.push(['toi', n.ten, VAI[n.vai] + (n.tinh ? ', ' + n.tinh : ''), '']); }
  e.innerHTML = (ts.length ? '<label class="o" style="margin:0;padding:12px 16px"><span>Tỉnh đang làm việc</span><select id="hti">' + ts.map(function (x) { return '<option value="' + E(x.tinh) + '"' + (x.tinh === n.tinh ? ' selected' : '') + '>' + E(x.tinh + (x.moi ? ', ' + x.moi + ' phiếu chờ duyệt' : '')) + '</option>'; }).join('') + '</select></label>' : '') + l.map(function (x) { return '<button data-q="' + x[0] + '"><b>' + E(x[1]) + x[3] + '</b><span class="sub">' + E(x[2]) + '</span></button>'; }).join(''); e.querySelectorAll('button').forEach(function (b) { b.onclick = function () { if (b.dataset.q === 'ds') loc = M.la('admin') ? 'moi' : ''; mo(b.dataset.q); }; });
  if ($('hti')) $('hti').onchange = function () { var t = this.value; X.toast('Đang chuyển sang ' + t); ds = null; M.doiTinh(t).then(function (x) { X.toast(x && x.message || 'Đang làm việc ở ' + t); }); };
}
M.nghe(function (q) {
  if (!M.nguoi()) { tam = null; ds = null; nho = {}; xem = null; }      // đăng xuất: không để lại mật khẩu tạm và ảnh cho người đăng nhập sau
  home(); if ($('p-ql').classList.contains('on') && man === 'ds') { if (q) { var d = document.querySelector('#qn [data-n="' + q.id + '"]'); if (d) { var z = document.createElement('div'); z.innerHTML = dong(q, 'n'); d.innerHTML = z.firstChild.innerHTML; } } else if (khoaDs !== M.moi() + '|' + M.dem()) render(); } if ($('p-ql').classList.contains('on') && !M.nguoi() && man !== 'vao') { man = 'vao'; render(); } });
$('qlB').onclick = lui; window.Tinh.nap();
return { render: render, lui: lui, home: home, mo: mo, audit: audit, pakh: pakh, mau: mau };
};
