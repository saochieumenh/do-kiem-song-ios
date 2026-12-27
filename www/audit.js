/* Phần tính của audit trạm: gom cell theo sector, so với cellfile, sửa cellfile theo thay đổi đã duyệt, mật khẩu, tài khoản. Không đụng tới giao diện. */
(function (root) {
'use strict';
var TINH = ['An Giang', 'Bắc Ninh', 'Cà Mau', 'Cao Bằng', 'Cần Thơ', 'Đà Nẵng', 'Đắk Lắk', 'Điện Biên', 'Đồng Nai', 'Đồng Tháp', 'Gia Lai', 'Hà Nội', 'Hà Tĩnh', 'Hải Phòng', 'Huế', 'Hưng Yên', 'Khánh Hòa', 'Lai Châu', 'Lạng Sơn', 'Lào Cai', 'Lâm Đồng', 'Nghệ An', 'Ninh Bình', 'Phú Thọ', 'Quảng Ngãi', 'Quảng Ninh', 'Quảng Trị', 'Sơn La', 'Tây Ninh', 'Thái Nguyên', 'Thanh Hóa', 'TP. Hồ Chí Minh', 'Tuyên Quang', 'Vĩnh Long'];
var TEN = { lat: 'Vĩ độ', lon: 'Kinh độ', az: 'Azimuth', tilt: 'Tilt tổng', h: 'Độ cao anten', ton: 'Có tại trạm' };
var COT = { lat: ['LAT'], lon: ['LON'], az: ['ANT_DIRECTION'], tilt: ['ANT_TILT'], h: ['ANTENNAHIGH', 'ANT_HEIGHT'] };
function so(v) { if (v == null) return null; v = String(v).trim().replace(',', '.'); return /^-?\d+(\.\d+)?$/.test(v) ? +v : null; }
function gon(v) { return v == null ? '' : String(+(+v).toFixed(6)); }
/* Mỗi sector là các cell cùng azimuth và cùng độ cao; trong sector, các cell cùng tilt đi chung một dòng. */
function sector(cells) {
  var m = {}; cells.forEach(function (c) { var k = (c.az == null ? 'x' : c.az) + '|' + (c.h == null ? 'x' : c.h); (m[k] = m[k] || { az0: c.az, h0: c.h, kq: '', az: '', h: '', d: {} }); var s = m[k], t = c.tilt == null ? 'x' : String(c.tilt); (s.d[t] = s.d[t] || { t0: c.tilt, co: '', dien: '', mat: false, c: [] }).c.push({ n: c.name, g: c.tech, b: c.band }); });
  return Object.keys(m).map(function (k) { var s = m[k]; s.d = Object.keys(s.d).map(function (t) { return s.d[t]; }).sort(function (a, b) { return a.c[0].n < b.c[0].n ? -1 : 1; }); return s; }).sort(function (a, b) { return (a.az0 == null ? 999 : a.az0) - (b.az0 == null ? 999 : b.az0) || (b.h0 || 0) - (a.h0 || 0); });
}
/* Tilt tổng = tilt cơ + tilt điện. Phải nhập cả hai thì mới so được với cellfile. */
function tong(d) { var a = so(d.co), b = so(d.dien); return a == null || b == null ? null : +(a + b).toFixed(1); }
/* Danh sách thay đổi của một trạm: chỉ gồm chỗ khác cellfile. */
function doi(f) {
  var o = [], t = f.td || {}, goc = {}; (f.goc || []).forEach(function (c) { goc[c.g + c.n] = c; });
  function them(c, k, cu, moi) { if (moi == null || (cu != null && Math.abs(cu - moi) < (k === 'lat' || k === 'lon' ? 1e-6 : 0.05))) return; o.push({ cell: c.n, tech: c.g, truong: k, cu: gon(cu), moi: gon(moi) }); }
  (f.nhom || []).forEach(function (s) { s.d.forEach(function (d) { d.c.forEach(function (c) {
    if (s.kq === 'khong' || (s.kq === 'sai' && d.mat)) { o.push({ cell: c.n, tech: c.g, truong: 'ton', cu: 'Có', moi: 'Không' }); return; }
    if (t.kq === 'sai') { var g = goc[c.g + c.n] || {}; them(c, 'lat', g.lat, +t.lat.toFixed(6)); them(c, 'lon', g.lon, +t.lon.toFixed(6)); }
    if (s.kq !== 'sai') return; them(c, 'az', s.az0, so(s.az) == null ? null : (Math.round(so(s.az)) % 360 + 360) % 360); them(c, 'h', s.h0, so(s.h)); them(c, 'tilt', d.t0, tong(d));
  }); }); });
  return o;
}
/* Còn thiếu gì trước khi gửi. pa: phiếu PAKH, phần trạm không bắt buộc. */
function thieu(p) {
  var f = p.nd, o = [], co = function (k) { return p.anh.some(function (a) { return a.k === k; }); }, pa = p.loai === 'pakh';
  if (pa) { if (!f.lam.length && !f.lamThem.trim()) o.push('Chưa ghi việc đã làm'); if (!f.kqXl) o.push('Chưa chọn kết quả xử lý'); if (!p.anh.length) o.push('Cần ít nhất một ảnh hiện trường'); }
  if (!f.nhom) return o;
  if (!pa && !(f.td && f.td.kq)) o.push('Chưa xác nhận toạ độ trạm'); if (!pa && !co('toan')) o.push('Thiếu ảnh toàn cảnh cột');
  var dem = 0; f.nhom.forEach(function (s, i) {
    var t = tenSec(s); if (!s.kq) { if (!pa) o.push(t + ': chưa chọn đúng hay sai'); return; } if (s.kq === 'dung') return; if (!co('s' + i)) o.push(t + ': thiếu ảnh');
    if (s.kq !== 'sai') { dem++; return; } var n = 0;
    if (String(s.az).trim()) { var a = so(s.az); if (a == null || a < 0 || a > 360) o.push(t + ': azimuth phải từ 0 đến 360'); else n++; }
    if (String(s.h).trim()) { var h = so(s.h); if (h == null || h <= 0 || h > 300) o.push(t + ': độ cao anten không hợp lệ'); else n++; }
    s.d.forEach(function (d) { if (d.mat) { n++; return; } var c = String(d.co).trim(), e = String(d.dien).trim(); if (!c && !e) return; var x = tong(d); if (x == null) o.push(t + ': nhập đủ cả tilt cơ và tilt điện'); else if (Math.abs(x) > 30) o.push(t + ': tilt không hợp lệ'); else n++; });
    if (!n) o.push(t + ': chưa nhập số đo thực tế'); dem += n;
  });
  if (pa && !dem) o.push('Chưa nhập thông số đã chỉnh ở trạm'); return o;
}
function tenSec(s) { return 'Sector ' + (s.az0 == null ? 'chưa rõ hướng' : s.az0 + '°') + (s.h0 == null ? '' : ', cao ' + s.h0 + ' m'); }
/* Áp cả chuỗi thay đổi đã duyệt vào chữ của file .CEL, theo thứ tự duyệt. Chỉ sửa khi ô còn đúng giá trị cũ, hoặc đang là giá trị của một lần duyệt trước đó: file mới từ hệ thống chung luôn được ưu tiên. */
function sua(text, l, tech) {
  l = l.filter(function (x) { return x.tech === tech && COT[x.truong]; }); if (!l.length) return { text: text, n: 0 };
  var xd = /\r\n/.test(text) ? '\r\n' : '\n', a = text.split(/\r?\n/), h = -1, cot, m = {}, n = 0;
  for (var i = 0; i < Math.min(10, a.length) && h < 0; i++) { cot = a[i].replace(/^\uFEFF/, '').split('\t').map(function (s) { return s.trim().toUpperCase(); }); if (cot.indexOf('CELL') >= 0 && cot.indexOf('LAT') >= 0) h = i; } if (h < 0) return { text: text, n: 0 };
  var ic = cot.indexOf('CELL'); l.forEach(function (x) { (m[x.cell] = m[x.cell] || []).push(x); });
  for (i = h + 1; i < a.length; i++) { var f = a[i].split('\t'), q = m[(f[ic] || '').trim()]; if (!q) continue; var dd = false, tr = {};
    q.forEach(function (x) { var k = -1; COT[x.truong].forEach(function (c) { if (k < 0) k = cot.indexOf(c); }); if (k < 0) return; var v = so(f[k]), cu = so(x.cu), eps = x.truong === 'lat' || x.truong === 'lon' ? 2e-6 : 0.06, t = tr[x.truong] = tr[x.truong] || []; if (cu == null && v == null || v != null && (cu == null ? t : t.concat(cu)).some(function (y) { return Math.abs(v - y) < eps; })) { if (f[k] !== x.moi) { f[k] = x.moi; dd = true; n++; } } t.push(so(x.moi)); });
    if (dd) a[i] = f.join('\t'); }
  return { text: a.join(xd), n: n };
}

/* ---------- Mật khẩu: kéo dài bằng PBKDF2-SHA256 ngay trên máy, máy chủ không bao giờ thấy mật khẩu gốc ---------- */
var KH = []; (function () { for (var n = 2, i = 0; i < 64; n++) { var p = true; for (var d = 2; d * d <= n; d++) if (n % d === 0) { p = false; break; } if (p) { var r = Math.cbrt(n); KH[i++] = ((r - Math.floor(r)) * 4294967296) | 0; } } })();
var H0 = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], W = new Int32Array(64);
function nen(s, b, o) {
  for (var i = 0; i < 16; i++) o[i] = b[i] | 0; for (i = 16; i < 64; i++) { var x = o[i - 15], y = o[i - 2]; o[i] = (o[i - 16] + o[i - 7] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ x >>> 3) + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ y >>> 10)) | 0; }
  var a = s[0], c = s[1], d = s[2], e = s[3], f = s[4], g = s[5], h = s[6], k = s[7];
  for (i = 0; i < 64; i++) { var t = (k + ((f >>> 6 | f << 26) ^ (f >>> 11 | f << 21) ^ (f >>> 25 | f << 7)) + (f & g ^ ~f & h) + KH[i] + o[i]) | 0, u = (((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & c ^ a & d ^ c & d)) | 0; k = h; h = g; g = f; f = e + t | 0; e = d; d = c; c = a; a = t + u | 0; }
  s[0] = s[0] + a | 0; s[1] = s[1] + c | 0; s[2] = s[2] + d | 0; s[3] = s[3] + e | 0; s[4] = s[4] + f | 0; s[5] = s[5] + g | 0; s[6] = s[6] + h | 0; s[7] = s[7] + k | 0;
}
function sha(bytes, dau, da) {      // bytes nối sau `da` byte đã nén vào trạng thái `dau`
  var s = Int32Array.from(dau || H0), n = bytes.length, t = new Uint8Array((n + 72 >> 6) << 6), b = new Int32Array(16); t.set(bytes); t[n] = 128; var bit = (n + (da || 0)) * 8;
  for (var i = 0; i < t.length; i += 64) { for (var j = 0; j < 16; j++) b[j] = t[i + j * 4] << 24 | t[i + j * 4 + 1] << 16 | t[i + j * 4 + 2] << 8 | t[i + j * 4 + 3]; if (i + 64 === t.length) { b[14] = 0; b[15] = bit; } nen(s, b, W); } return s;
}
function byt(w) { var o = new Uint8Array(32); for (var i = 0; i < 8; i++) { o[i * 4] = w[i] >>> 24; o[i * 4 + 1] = w[i] >>> 16; o[i * 4 + 2] = w[i] >>> 8; o[i * 4 + 3] = w[i]; } return o; }
var LAP = 150000;
function khoa(mk, tk, lap) {
  var u8 = function (s) { return new TextEncoder().encode(s); }, k = u8(mk.normalize('NFC')); if (k.length > 64) k = byt(sha(k)); var pi = new Int32Array(16), po = new Int32Array(16), kb = new Uint8Array(64); kb.set(k);
  for (var i = 0; i < 16; i++) { var v = kb[i * 4] << 24 | kb[i * 4 + 1] << 16 | kb[i * 4 + 2] << 8 | kb[i * 4 + 3]; pi[i] = v ^ 0x36363636; po[i] = v ^ 0x5c5c5c5c; }
  var si = Int32Array.from(H0), sng = Int32Array.from(H0); nen(si, pi, W); nen(sng, po, W); var salt = u8('dokiemsong|' + tk), m = new Uint8Array(salt.length + 4); m.set(salt); m[m.length - 1] = 1;
  var u = sha(byt(sha(m, si, 64)), sng, 64), r = Int32Array.from(u), b = new Int32Array(16), s = new Int32Array(8);
  for (i = 1; i < (lap || LAP); i++) { b.set(u); b[8] = 0x80000000 | 0; b.fill(0, 9); b[15] = 768; s.set(si); nen(s, b, W); b.set(s); b[8] = 0x80000000 | 0; b.fill(0, 9); b[15] = 768; u.set(sng); nen(u, b, W); for (var j = 0; j < 8; j++) r[j] ^= u[j]; }
  return Array.from(byt(r)).map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
}
function ngau(n) { return Array.from(crypto.getRandomValues(new Uint8Array(n))); }
function ma() { return ngau(16).map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
/* Mật khẩu tạm: 10 ký tự dễ đọc, bỏ các chữ hay nhầm như 0 và o, 1 và l. */
function tam() { var B = 'abcdefghijkmnpqrstuvwxyz23456789', s = ngau(10).map(function (x) { return B[x & 31]; }).join(''); return s.slice(0, 5) + '-' + s.slice(5); }
function bo(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase(); }
/* Nguyễn Văn An ở Gia Lai thành gl.annv; trùng thì thêm số. */
function taoTk(ten, tinh, co) {
  var w = bo(ten).replace(/[^a-z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean); if (!w.length) return ''; var d = bo(tinh).replace(/[^a-z ]/g, '').trim().split(/\s+/).map(function (x) { return x[0]; }).join(''), g = d + '.' + w[w.length - 1] + w.slice(0, -1).map(function (x) { return x[0]; }).join(''), t = g, i = 2; if (g.length < 5) g = t = g + '01';
  while (co[t]) t = g + i++; return t;
}
root.Audit = { TINH: TINH, TEN: TEN, sector: sector, tenSec: tenSec, tong: tong, doi: doi, thieu: thieu, sua: sua, so: so, khoa: khoa, ma: ma, tam: tam, taoTk: taoTk };
if (typeof module !== 'undefined') module.exports = root.Audit;
})(typeof window !== 'undefined' ? window : globalThis);
