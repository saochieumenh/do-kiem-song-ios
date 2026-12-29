/* Log đo chung của tỉnh: đo xong tự gửi lên máy chủ, mất mạng thì gửi sau; mọi tài khoản trong tỉnh mở xem được. */
window.LogTinh = function (X) {
'use strict';
var N = X.N, M = X.may, C = window.Core, PHAN = 600000, dang = null, tien = '', MT = {}, nho = [];
function nguoi() { var u = M.nguoi(); return u && !u.doi ? u : null; }

/* Nén gzip rồi đổi sang base64. Máy quá cũ không nén được thì gửi nguyên, phía đọc tự nhận ra. */
async function goi(t) {
  var b = new Blob([t]); if (window.CompressionStream) b = await new Response(b.stream().pipeThrough(new CompressionStream('gzip'))).blob();
  return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(String(r.result).slice(String(r.result).indexOf(',') + 1)); }; r.onerror = function () { no(new Error('Không đọc được log')); }; r.readAsDataURL(b); });
}
async function mo(s) {
  var b = atob(s), u = new Uint8Array(b.length), i; for (i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); if (u[0] !== 31 || u[1] !== 139) return new TextDecoder().decode(u);
  if (!window.DecompressionStream) throw new Error('Máy này quá cũ, chưa mở được log của tỉnh'); return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
function doc(s) { try { return JSON.parse(s); } catch (e) { return null; } }
function tomTat(t) {
  var l = t.split('\n').filter(Boolean), a, z, p = null, i = 0, j = l.length - 1; while (i < l.length && !(a = doc(l[i]))) i++; while (j >= i && !(z = doc(l[j]))) j--; if (!a || !z) return null;
  var g = i + j >> 1; for (var k = 0; k <= j - i && !p; k++) { var n = g + (k % 2 ? -1 : 1) * Math.ceil(k / 2), q = n >= i && n <= j && doc(l[n]); if (q && q.loc && q.loc.lat != null) p = q.loc; }
  // Tuyến đi qua nhiều tỉnh: log thuộc tỉnh có nhiều điểm đo hơn, xét 40 điểm rải đều
  var d = {}, m = {}, nh = ''; for (k = 0; k <= 40; k++) { q = doc(l[i + Math.round((j - i) * k / 40)]); q = q && q.loc; if (!q || q.lat == null) continue; var t1 = window.Tinh.cua(q); if (!t1) continue; d[t1] = (d[t1] || 0) + 1; m[t1] = m[t1] || q; if (!nh || d[t1] > d[nh]) nh = t1; }
  if (nh && p && window.Tinh.cua(p) !== nh) p = m[nh];
  return { luc: a.t, den: z.t, so: j - i + 1, lat: p && p.lat, lon: p && p.lon };
}
/* Tên xã của một điểm, để tìm log theo địa bàn. Ngoài tỉnh hoặc thiếu dữ liệu thì dùng tên nơi gần nhất trên bản đồ. */
async function noiDo(p) {
  try { var T = await X.terrain(), xa = await (await fetch('xa.json')).json(), h = T.h, s = h.step * h.r / h.pr, r = Math.floor((h.n - p.lat) / s), c = Math.floor((p.lon - h.w) / s), i = r * h.pc + c, k = 0; if (r >= 0 && c >= 0 && r < h.pr && c < h.pc) for (var j = 0; j < xa.rle.length; j += 2) { k += xa.rle[j + 1]; if (i < k) { if (xa.rle[j]) return xa.ten[xa.rle[j] - 1]; break; } } } catch (e) { }
  try { return X.place(p) || ''; } catch (e) { return ''; }
}
async function gui1(f, q) {
  var t = await X.readFile('log/' + encodeURIComponent(f.name)), s; await window.Tinh.nap(); s = tomTat(t); if (!s) { q.g = 2; q.loi = 'log chưa có điểm đo'; return; }
  var d = await goi(t), n = Math.ceil(d.length / PHAN), noi = ''; if (s.lat != null) noi = await noiDo(s);
  var r = await M.goi('POST', 'log', Object.assign({ id: q.id, file: f.name, nguoi: q.ten, noi: noi, byte: t.length, phan: n }, s));
  if (!r.xong) { for (var i = 0; i < n; i++) { if (r.co.indexOf(i) >= 0) continue; tien = n > 1 ? (i + 1) + '/' + n : ''; await M.goi('PUT', 'log/' + q.id + '/d/' + i, d.slice(i * PHAN, (i + 1) * PHAN)); } await M.goi('POST', 'log/' + q.id + '/xong', {}); }
  q.g = 1; q.tinh = r.tinh; delete q.loi;
}
function cho(f) { var q = X.ND.log[f.name], u = nguoi(); return !!(u && q && q.id && !q.g && q.uid === u.id && !(X.S.rec && X.S.rec.name === f.name)); }
/* Chỉ chạy khi đã biết máy có đang ghi hay không, để không gửi log dở. */
function day() {
  if (dang || !nguoi() || !X.sanSang() || navigator.onLine === false) return dang || Promise.resolve();
  dang = (async function () {
    var l = JSON.parse(N.listLogs() || '[]').filter(cho).reverse(); if (!l.length) return; var x = 0;
    for (var f of l) { var q = X.ND.log[f.name]; if (!q || !cho(f)) continue; try { await gui1(f, q); if (q.g === 1) x++; } catch (e) { if (e.mang || e.ma === 401) break; q.loi = e.message; if ([400, 403, 413].indexOf(e.ma) >= 0) q.g = 2; else { X.luuNd(); break; } } if (!X.ND.log[f.name]) continue; X.luuNd(); }
    if (x) X.toast('Đã gửi ' + (x > 1 ? x + ' log' : 'log') + ' lên máy chủ của tỉnh'); X.veLog();
  })().catch(function (e) { console.warn('Gửi log', e); }).then(function () { dang = null; tien = ''; }); return dang;
}
/* Đánh dấu một log để gửi: tự động khi đo lúc đã đăng nhập, hoặc người dùng bấm gửi. */
function nhan(q) { var u = nguoi(); if (u) { delete q.tinh; q.id = window.Audit.ma(); q.uid = u.id; delete q.g; delete q.loi; } return q; }
function ds(truoc, tim) { return M.goi('GET', 'log?truoc=' + (truoc || '') + '&tim=' + encodeURIComponent(tim || '')).then(function (r) { r.l.forEach(function (m) { MT[m.id] = m; }); return r; }); }
async function docLog(id) {
  var c = nho.filter(function (x) { return x[0] === id; })[0]; if (c) return c[1]; var m = MT[id]; if (!m) throw new Error('Mở lại danh sách log của tỉnh'); X.toast('Đang tải log'); var s = '', n = 0, d;
  for (;;) { try { d = await M.goi('GET', 'log/' + id + '/d/' + n, null, true); } catch (e) { if (n && e.ma === 404) break; throw e; } s += d; n++; if (d.length < PHAN) break; }
  var t = await mo(s); nho.unshift([id, t]); nho = nho.slice(0, 3); return t;
}
function xoa(id) { return M.goi('POST', 'log/' + id + '/xoa', {}).then(function () { delete MT[id]; Object.keys(X.ND.log).forEach(function (k) { if (X.ND.log[k].id === id) { X.ND.log[k].g = 3; } }); X.luuNd(); }); }
function tenFile(m) { return m.file.replace(/\.jsonl$/, '') + '_' + m.nguoi.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9]+/g, ''); }
setInterval(function () { if (!document.hidden) day(); }, 60000); window.addEventListener('online', function () { day(); });
return { nguoi: nguoi, day: day, nhan: nhan, cho: cho, ds: ds, doc: docLog, xoa: xoa, meta: function (id) { return MT[id]; }, tenFile: tenFile, dang: function () { return dang ? tien || 'đang gửi' : ''; } };
};
