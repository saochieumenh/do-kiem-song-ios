/* Nối với máy chủ chung: đăng nhập, đồng bộ cellfile và thay đổi đã duyệt, hàng đợi gửi phiếu. Mất mạng thì phiếu nằm trong máy, có mạng lại tự gửi. */
window.May = function (X) {
'use strict';
var A = window.Audit, GOC = window.MAY_CHU || 'https://do-kiem-song.vnptnet.workers.dev/api/', KEY = 'taikhoan', KD = 'dongbo', KG = 'guido';
function doc(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
function ghi(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
/* Quản lý hệ thống chọn một tỉnh rồi làm việc như admin tỉnh đó: mọi lệnh gửi kèm tên tỉnh. */
function laChu() { return !!tk && tk.nguoi.vai === 'chu'; }
var tk = doc(KEY), moi = tk && tk.moi || 0, dang = null, gui = null, dangGui = null, dem = 0, nghe = function () { };

/* ---------- Kho phiếu trong máy ---------- */
var db = null;
function mo() { return db = db || new Promise(function (ok, no) { var r = indexedDB.open('phieu', 1); r.onupgradeneeded = function () { r.result.createObjectStore('p', { keyPath: 'id' }); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { db = null; no(new Error('Máy không mở được bộ nhớ để lưu phiếu')); }; }); }
function tx(m, f) { return mo().then(function (d) { return new Promise(function (ok, no) { var t = d.transaction('p', m), q = f(t.objectStore('p')); t.oncomplete = function () { ok(q && q.result); }; t.onerror = t.onabort = function () { no(new Error('Bộ nhớ máy đầy, không lưu được phiếu')); }; }); }); }
var kho = { luu: function (p) { return tx('readwrite', function (s) { return s.put(p); }); }, lay: function (i) { return tx('readonly', function (s) { return s.get(i); }); }, xoa: function (i) { return tx('readwrite', function (s) { return s.delete(i); }); },
  het: function () { return tx('readonly', function (s) { return s.getAll(); }).then(function (l) { return l.filter(function (p) { return tk && p.uid === tk.nguoi.id; }).sort(function (a, b) { return b.luc - a.luc; }); }); } };

/* ---------- Gọi máy chủ ---------- */
function loiMang() { var e = new Error('Chưa nối được máy chủ, kiểm tra mạng rồi thử lại'); e.mang = true; return e; }
function goi(m, p, b, tho) {
  // Ảnh và cellfile nặng: sóng yếu cần nhiều thời gian hơn
  var c = new AbortController(), t = setTimeout(function () { c.abort(); }, /anh\/|^cellfile|^log\//.test(p) ? 240000 : 45000), the = tk && tk.the, h = {}; if (the) h.Authorization = 'Bearer ' + the;
  if (laChu() && tk.tinh) p += (p.indexOf('?') < 0 ? '?' : '&') + 'tinh=' + encodeURIComponent(tk.tinh);
  return fetch(GOC + p, { method: m, headers: h, body: b == null ? undefined : typeof b === 'string' ? b : JSON.stringify(b), signal: c.signal, cache: 'no-store' }).then(function (r) {
    return r.text().catch(function () { throw loiMang(); }).then(function (s) {
      if (r.ok) { if (tho) return s; try { return JSON.parse(s); } catch (e) { throw loiMang(); } }      // Wi-Fi bắt đăng nhập trả về trang web thay cho dữ liệu
      var o = {}; try { o = JSON.parse(s); } catch (e) { }
      if (r.status === 401 && the && tk && tk.the === the) { dangXuat(); X.toast(o.loi || 'Hãy đăng nhập lại'); }
      var e = new Error(o.loi || 'Máy chủ trả lỗi ' + r.status); e.ma = r.status; throw e;
    });
  }, function () { throw loiMang(); }).finally(function () { clearTimeout(t); });
}
/* Kéo dài mật khẩu mất khoảng một giây trên điện thoại: cho màn hình kịp vẽ trước. */
function khoa(mk, ten) { return new Promise(function (ok) { setTimeout(function () { ok(A.khoa(mk, ten)); }, 40); }); }
function vao(ten, mk) { ten = ten.trim().toLowerCase(); return khoa(mk, ten).then(function (k) { return goi('POST', 'vao', { tk: ten, k: k }); }).then(function (r) { tk = r; moi = 0; ghi(KEY, tk); nghe(); if (!tk.nguoi.doi) dongBo(); return tk.nguoi; }); }
function doiMk(cu, mk) { var t = tk.nguoi.tk; return khoa(cu, t).then(function (a) { return khoa(mk, t).then(function (b) { return goi('POST', 'doi-mk', { cu: a, moi: b }); }); }).then(function () { tk.nguoi.doi = false; ghi(KEY, tk); nghe(); dongBo(); }); }
function dangXuat() { tk = null; moi = 0; ghi(KEY, null); nghe(); }
function ra() { return goi('POST', 'ra', {}).catch(function () { }).then(dangXuat); }

/* ---------- Đồng bộ ---------- */
function celFile(t) { return X.readFile('cel/' + t + '.cel').catch(function () { return ''; }); }
/* Quản lý đổi qua lại giữa các tỉnh: giữ bản cellfile gốc trong máy, để tỉnh chưa có cellfile trên máy chủ không hiện nhầm của tỉnh khác. */
async function giuGoc(t, tinh) { var k = doc('celtinh') || {}; if (!k[t]) { var s = await celFile(t); if (s) await kho.luu({ id: 'goc' + t, uid: -1, luc: 0, d: s }); } k[t] = tinh; ghi('celtinh', k); }
async function traGoc(cel, tinh) {
  var k = doc('celtinh') || {}, co = false; for (var t of Object.keys(k)) { if (k[t] === tinh || cel.some(function (c) { return c.tech === t; })) continue; var g = await kho.lay('goc' + t); if (g && X.N.ghiCel && X.N.ghiCel(t, g.d)) { delete k[t]; X.nguon(t, 'cellfile có sẵn trong máy'); co = true; } } if (co) ghi('celtinh', k); return co;
}
function doiTinh(t) { return (dang || Promise.resolve()).then(function () { if (!laChu()) return; tk.tinh = t; tk.nguoi.tinh = t; moi = 0; tk.moi = 0; ghi(KEY, tk); nghe(); return dongBo(); }); }
async function lamDongBo() {
  var n = tk.nguoi, TT = laChu() ? tk.tinh || '' : n.tinh, d = doc(KD), r, doi = [], cu = moi, sua = false, tin = []; if (!d || d.tinh !== TT) d = { tinh: TT, sau: 0, cel: {} };
  r = await goi('GET', 'dong-bo?sau=' + d.sau); if (!tk) return; tk.nguoi = r.nguoi; moi = r.moi;
  if (r.tinhs) { tk.tinhs = r.tinhs; if (!r.tinhs.some(function (x) { return x.tinh === tk.tinh; })) { tk.tinh = r.tinhs.length ? r.tinhs[0].tinh : ''; if (tk.tinh) return lamDongBo(); } }
  var tai = r.cel.filter(function (c) { return d.cel[c.tech] !== c.ban; });
  if (TT) {
    if (laChu()) sua = await traGoc(r.cel, TT);
    for (var i = 0; i < tai.length; i++) { var s = await goi('GET', 'cellfile/' + tai[i].tech, null, true), q = window.Core.parseCel(s); if (q.tech !== tai[i].tech) throw new Error('Cellfile trên máy chủ không đúng loại'); if (laChu()) await giuGoc(q.tech, TT); if (!X.N.ghiCel || !X.N.ghiCel(q.tech, s)) throw new Error('Máy không lưu được cellfile'); X.nguon(q.tech, tai[i].ten + ', admin cập nhật ' + window.Core.stamp(tai[i].luc).slice(0, 16)); sua = true; }
    if (tai.length && d.sau) { d.sau = 0; r = await goi('GET', 'dong-bo?sau=0'); }      // file mới: xét lại mọi thay đổi đã duyệt từ đầu
    if (r.doi.length && d.sau) { d.sau = 0; r = await goi('GET', 'dong-bo?sau=0'); }      // áp lại cả chuỗi, để thay đổi sau nối đúng vào thay đổi trước
    doi = r.doi; while (r.doi.length === 2000) { r = await goi('GET', 'dong-bo?sau=' + doi[doi.length - 1].id); doi = doi.concat(r.doi); }
    for (var g of ['3G', '4G', '5G']) { if (!doi.some(function (x) { return x.tech === g; })) continue; var t = await celFile(g), y = A.sua(t, doi, g); if (y.n) { if (!X.N.ghiCel || !X.N.ghiCel(g, y.text)) throw new Error('Máy không lưu được cellfile'); sua = true; } }
    if (doi.length) d.sau = doi[doi.length - 1].id; r.cel.forEach(function (c) { d.cel[c.tech] = c.ban; }); ghi(KD, d);
    if (sua) { await X.napCel(); tin.push(tai.length ? 'Đã nhận cellfile mới của tỉnh' : 'Cellfile đã cập nhật theo phiếu được duyệt'); }
  }
  if (!tk) return; if (moi > cu) { tin.unshift(n.vai !== 'ktv' ? 'Có ' + moi + ' phiếu chờ duyệt' : 'Admin đã trả lời ' + moi + ' phiếu của bạn'); X.bao('phieu'); } if (tin.length) X.toast(tin.join('. ')); tk.moi = moi; ghi(KEY, tk);
}
function dongBo() { if (!tk || tk.nguoi.doi) return Promise.resolve(); if (navigator.onLine === false) return Promise.resolve(loiMang()); if (!dang) dang = lamDongBo().catch(function (e) { if (!e.mang) console.warn('Đồng bộ', e); return e; }).then(function (e) { dang = null; nghe(); hangDoi(); return e; }); return dang; }

/* ---------- Gửi phiếu ---------- */
async function guiMot(p) {
  var r = await goi('POST', 'phieu', { id: p.id, loai: p.loai, ten: p.ten, csht: p.csht, soanh: p.anh.length, nd: p.nd });
  // Đứt mạng giữa chừng thì lần sau gửi tiếp từ ảnh còn thiếu
  var g = doc(KG), tu = g && g.id === p.id && g.lan === r.lan ? g.n : 0;
  if (!r.xong) { for (var i = tu; i < p.anh.length; i++) { dangGui.tien = i + '/' + p.anh.length + ' ảnh'; nghe(p); await goi('PUT', 'phieu/' + p.id + '/anh/' + i, { nhan: p.anh[i].nhan, d: p.anh[i].d }); ghi(KG, { id: p.id, lan: r.lan, n: i + 1 }); } try { p.so = (await goi('POST', 'phieu/' + p.id + '/xong', {})).so; } catch (e) { if (e.ma === 409) ghi(KG, null); throw e; } }
  ghi(KG, null); delete p.loi; p.tt = 'gui'; if (tk && tk.nguoi.vai !== 'ktv') await kho.xoa(p.id); else await kho.luu(p);
}
function hangDoi() {
  if (gui || !tk || tk.nguoi.doi || navigator.onLine === false) return gui || Promise.resolve();
  var ap = false; gui = (async function () { var l = (await kho.het()).filter(function (p) { return p.tt === 'cho'; }).reverse(); for (var p of l) { p = await kho.lay(p.id); if (!p || p.tt !== 'cho') continue; dangGui = { id: p.id, tien: '' }; try { await guiMot(p); if (tk && tk.nguoi.vai !== 'ktv') { ap = true; X.toast('Đã áp dụng audit trạm ' + p.ten); } else X.toast('Đã gửi phiếu ' + p.ten); } catch (e) { if (e.mang || !tk) { dem++; break; } p.loi = e.message; if (e.ma === 400 || e.ma === 403 || e.ma === 413) p.tt = 'nhap'; await kho.luu(p); } dangGui = null; dem++; nghe(); } })().catch(function (e) { X.toast(e.message); }).then(function () { gui = null; dangGui = null; nghe(); if (ap) dongBo(); }); return gui;
}
function dayCel(tech, text, ten, so) { return goi('PUT', 'cellfile/' + tech + '?ten=' + encodeURIComponent(ten.slice(0, 120)) + '&so=' + so, text).then(function (r) { if (laChu()) { var k = doc('celtinh') || {}; k[tech] = tk.tinh; ghi('celtinh', k); } return r; }); }
setInterval(function () { if (!document.hidden) dongBo(); }, 120000); window.addEventListener('online', function () { dongBo(); }); document.addEventListener('visibilitychange', function () { if (!document.hidden) dongBo(); });
return { goi: goi, vao: vao, ra: ra, doiMk: doiMk, khoa: khoa, dongBo: dongBo, hangDoi: hangDoi, dayCel: dayCel, kho: kho, nguoi: function () { return tk && tk.nguoi; }, la: function (v) { return !!tk && !tk.nguoi.doi && (tk.nguoi.vai === v || v === 'admin' && laChu() && !!tk.tinh); }, tinhs: function () { return laChu() && tk.tinhs || []; }, doiTinh: doiTinh, moi: function () { return moi; }, dangGui: function () { return dangGui; }, dem: function () { return dem; }, suaPhieu: function (i) { var g = doc(KG); if (g && g.id === i) ghi(KG, null); }, nghe: function (f) { nghe = f; } };
};
