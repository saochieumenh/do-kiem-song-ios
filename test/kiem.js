/* Tự kiểm tra trong app thật (iPhone và Android giả lập): bộ nhớ, máy chủ, đăng nhập, lập phiếu audit kèm ảnh, gửi. Phần đăng nhập và gửi dùng máy chủ giả ngay trong trang, không đụng dữ liệu thật. */
(async function () {
  var kq = [], $ = function (i) { return document.getElementById(i); }, cho = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function ghi(t, v) { kq.push(t + ': ' + v); window.KIEM = kq; }
  async function doi(f, t, ms) { var h = Date.now() + (ms || 15000); while (Date.now() < h) { var v; try { v = f(); } catch (e) { v = null; } if (v) return v; await cho(150); } throw new Error('hết giờ chờ ' + t + ' | ' + $('toast').textContent + ' | ' + $('ql').innerText.slice(0, 200)); }
  window.addEventListener('error', function (e) { ghi('LỖI TRANG', e.message + ' ' + (e.filename || '') + ':' + e.lineno); }); window.addEventListener('unhandledrejection', function (e) { ghi('LỖI PROMISE', e.reason && e.reason.message || e.reason); });
  try {
    ghi('trang', location.origin + ', an toàn ' + isSecureContext + ', onLine ' + navigator.onLine); ghi('trình duyệt', navigator.userAgent);
    var D = window.DeviceOrientationEvent; ghi('la bàn', typeof D + ', xin quyền ' + (D && typeof D.requestPermission));
    var t0 = performance.now(), k = Audit.khoa('matkhau-thu', 'kiem.thu'); ghi('kéo dài mật khẩu', Math.round(performance.now() - t0) + ' ms, ' + k.length + ' ký tự');
    var r = await fetch('https://do-kiem-song.vnptnet.workers.dev/api/ban').then(function (x) { return x.text(); }); ghi('máy chủ thật', r);
    var goc = window.fetch, nhan = [], tk = { id: 5, tk: 'gl.thu', ten: 'Người Thử', vai: 'ktv', tinh: 'Gia Lai', doi: false }, so = 0;
    window.fetch = function (u, o) {
      if (String(u).indexOf('/api/') < 0) return goc.apply(window, arguments); var p = String(u).split('/api/')[1], m = o && o.method || 'GET', b = o && o.body, a = {}; nhan.push([m, p, b && b.length, b && /anh\//.test(p) ? JSON.parse(b).d.slice(0, 4) : '']);
      if (p === 'vao') a = { the: 'x', nguoi: tk }; else if (/^dong-bo/.test(p)) a = { nguoi: tk, moi: 0, cel: [], doi: [] }; else if (p === 'ban') a = { ok: true, san: true }; else if (p === 'phieu') a = { lan: 1 }; else if (/xong$/.test(p)) { so = 1; a = { so: 1 }; } else if (/^phieu\?/.test(p)) a = so ? [{ id: 'a', so: 1, loai: 'audit', ten: 'Trạm thử', ktv: 'Người Thử', tt: 'moi', lan: 1, soanh: 2, sodoi: 1, gui: Date.now() }] : [];
      return Promise.resolve(new Response(JSON.stringify(a), { status: 200 }));
    };
    document.querySelector('nav [data-p=home]').click(); (await doi(function () { return document.querySelector('#hql [data-q=vao]'); }, 'nút đăng nhập')).click(); $('vtk').value = 'gl.thu'; $('vmk').value = 'matkhau-thu'; $('vgo').click();
    (await doi(function () { return document.querySelector('#hql [data-q=audit]'); }, 'đăng nhập')).click(); ghi('đăng nhập', 'được'); (await doi(function () { return document.querySelector('#ql [data-s]'); }, 'trạm gần nhất', 30000)).click(); (await doi(function () { return $('ptd'); }, 'phiếu')).click();
    await doi(function () { return /Đo được/.test($('ql').innerText); }, 'đo toạ độ', 20000); ghi('toạ độ', $('ql').innerText.match(/(Lệch|Khớp)[^\n]*/)[0]); if (document.querySelector('#ql [data-c="td:sai"]').classList.contains('on')) throw new Error('lệch xa mà tự chọn toạ độ mới'); document.querySelector('#ql [data-c="td:sai"]').click();
    async function anh(sel) { var c = document.createElement('canvas'); c.width = 3000; c.height = 4000; var g = c.getContext('2d'); g.fillStyle = '#7fa7c9'; g.fillRect(0, 0, 3000, 4000); g.fillStyle = '#888'; g.fillRect(1400, 500, 200, 3500); var b = await new Promise(function (ok) { c.toBlob(ok, 'image/jpeg', 0.9); }), d = new DataTransfer(), e = document.querySelector(sel); d.items.add(new File([b], 'anh.jpg', { type: 'image/jpeg' })); e.files = d.files; e.dispatchEvent(new Event('change')); }
    await anh('[data-f=toan][data-kho]'); await doi(function () { var i = document.querySelector('#ql .al img'); return i && i.naturalWidth; }, 'ảnh hiện trong phiếu'); ghi('ảnh', document.querySelector('#ql .al img').naturalWidth + ' điểm');
    document.querySelectorAll('#ql [data-c$=":dung"]').forEach(function (e) { if (/^s/.test(e.dataset.c)) return; }); for (var i = 0; ; i++) { var e = document.querySelector('#ql [data-c="s' + i + ':dung"]'); if (!e) break; if (i) e.click(); } document.querySelector('#ql [data-c="s0:sai"]').click(); $('az0').value = '123'; $('az0').dispatchEvent(new Event('input')); await anh('[data-f=s0][data-kho]'); await doi(function () { return document.querySelectorAll('#ql .al img').length === 2; }, 'ảnh thứ hai');
    document.querySelector('[data-lb="0"]').click(); await cho(1500); ghi('màn hình đo hướng', $('lb1').textContent + ' | ' + $('lb2').textContent); document.querySelector('#chup .x').click();
    window.KIEM_GUI = async function () { $('pgu').click(); await doi(function () { return /Chờ duyệt, phiếu số 1/.test($('ql').innerText); }, 'gửi phiếu'); ghi('đã gửi', JSON.stringify(nhan.filter(function (x) { return x[0] !== 'GET' && x[1] !== 'vao'; }).map(function (x) { return [x[0], x[1].replace(/[0-9a-f]{32}/, 'id'), x[2], x[3]]; })));
      var cel = await (Native.readFile ? Native.readFile('cel/4G.cel') : fetch('/cel/4G.cel').then(function (x) { return x.text(); })); ghi('ghi cellfile', Native.ghiCel('4G', cel) + ', đọc lại ' + ((await (Native.readFile ? Native.readFile('cel/4G.cel') : fetch('/cel/4G.cel').then(function (x) { return x.text(); }))) === cel)); ghi('XONG', 'KIỂM TRA ĐẠT'); };
    if (window.KIEM_DUNG) { ghi('DỪNG', 'chờ chụp ảnh thật'); return; }
    await window.KIEM_GUI();
  } catch (e) { ghi('HỎNG', e.message + ' ' + (e.stack || '').slice(0, 300)); }
  finally { if (window.KIEM_BAO) window.KIEM_BAO(kq.join('\n')); }
})();
