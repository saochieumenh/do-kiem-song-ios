/* Cập nhật dữ liệu bản đồ theo chu kỳ. Mảnh mới tải từ kho cập nhật và cất trong IndexedDB; thiếu mảnh nào thì dùng mảnh đi kèm app.
   Đây chỉ là dữ liệu vẽ, không có mã chạy. Mỗi mảnh được đối chiếu dung lượng và CRC-32 với danh sách. */
(function () {
'use strict';
var KHO = 'https://raw.githubusercontent.com/saochieumenh/do-kiem-song-cap-nhat/ban-do/', GOC = '2026-12-16.0', db = null, ds = null, KEY = 'bando';
function opt() { var o = {}; try { o = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { } return { ky: o.ky == null ? 7 : o.ky, vung: o.vung || 'tram', luc: o.luc || 0 }; }
function put(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { } }
function rq(r) { return new Promise(function (ok, no) { r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; }); }
function st(m) { return db.transaction('m', m).objectStore('m'); }
var ready = Promise.race([new Promise(function (ok) { setTimeout(ok, 2000); }), (function () {
  try {
    var r = indexedDB.open('bando', 1); r.onupgradeneeded = function () { r.result.createObjectStore('m'); };
    return rq(r).then(function (d) { db = d; return rq(st('readonly').get('ds')); }).then(function (x) {
      if (x && x.v <= GOC) { return rq(st('readwrite').clear()); }          // app mới đã kèm dữ liệu mới hơn
      ds = x || null;
    }).catch(function () { });
  } catch (e) { return Promise.resolve(); }
})()]);
var TB = null;
function crc(b) {
  if (!TB) { TB = new Uint32Array(256); for (var i = 0; i < 256; i++) { var c = i; for (var k = 0; k < 8; k++) c = c & 1 ? c >>> 1 ^ 0xEDB88320 : c >>> 1; TB[i] = c; } }
  for (var r = -1, j = 0; j < b.length; j++) r = r >>> 8 ^ TB[(r ^ b[j]) & 255]; return (r ^ -1) >>> 0;
}
/* Mảnh đã cập nhật, hoặc null để đọc mảnh đi kèm app. */
function get(k) { return ready.then(function () { return ds && ds.m[k] ? rq(st('readonly').get(k)).catch(function () { return null; }) : null; }).then(function (b) { return b || null; }); }
function sees(k, sites) {        // mảnh có nằm gần trạm nào trong cellfile không
  var a = k.split(/[\/_]/), z = { 0: 0, 1: 8, 2: 11 }[a[0]], n = Math.pow(2, z); if (a[0] === '0') return true;
  return sites.has(a[0] + '/' + a[1] + '_' + a[2]) || !n;
}
function want(m, cells, vung) {
  if (vung === 'vn') return Object.keys(m);
  var s = new Set(); cells.forEach(function (c) { [[1, 256, 0.08], [2, 2048, 0.05]].forEach(function (q) { for (var dx = -1; dx <= 1; dx += 2) for (var dy = -1; dy <= 1; dy += 2) { var n = Math.sin((c.lat + dy * q[2]) * Math.PI / 180), x = Math.floor(((c.lon + dx * q[2]) / 360 + 0.5) * q[1]), y = Math.floor((0.5 - Math.log((1 + n) / (1 - n)) / (4 * Math.PI)) * q[1]); s.add(q[0] + '/' + x + '_' + y); } }); });
  return Object.keys(m).filter(function (k) { return sees(k, s); });
}
var busy = false;
/* cells: trạm trong cellfile. bao(chữ): tiến độ. Trả về {moi, n, v}. */
async function update(cells, bao, ep) {      // ep: tải lại dù app đã kèm dữ liệu này (để chạy thử)
  if (busy) return null; busy = true; bao = bao || function () { };
  try {
    await ready; if (!db) throw new Error('Máy không cho app cất dữ liệu bản đồ');
    var r; try { r = await fetch(KHO + 'ds.json?t=' + Math.floor(Date.now() / 6e4), { cache: 'no-store' }); } catch (e) { throw new Error('Không kết nối được kho cập nhật. Hãy kiểm tra mạng.'); }
    if (!r.ok) throw new Error(r.status === 404 ? 'Chưa có dữ liệu bản đồ mới' : 'Kho cập nhật báo lỗi ' + r.status);
    var d = await r.json(), o = opt(); if (!d || typeof d.v !== 'string' || !d.m) throw new Error('Danh sách bản đồ không hợp lệ');
    function xong(x) { o = opt(); o.luc = Date.now(); put(o); return x; }
    if (d.v <= GOC && !ep) return xong({ moi: false, v: GOC });
    var cu = ds && ds.m || {}, l = want(d.m, cells, o.vung).filter(function (k) { return /^\d\/\d+_\d+$/.test(k) && !(cu[k] && cu[k][1] === d.m[k][1]); });
    if (!l.length) { if (ds && ds.v !== d.v) { ds.v = d.v; await rq(st('readwrite').put(ds, 'ds')); } return xong({ moi: false, v: d.v }); }
    var tot = l.reduce(function (a, k) { return a + d.m[k][0]; }, 0), got = 0, i = 0, now = { v: ds ? ds.v : GOC, m: Object.assign({}, cu) };
    async function tho() {
      while (i < l.length) {
        var k = l[i++], q = d.m[k], b = null;
        for (var n = 0; n < 3 && !b; n++) { try { var x = await fetch(KHO + k + '.bin?v=' + q[1].toString(16)); if (x.ok) { x = await x.arrayBuffer(); if (x.byteLength === q[0] && crc(new Uint8Array(x)) === q[1]) b = x; } } catch (e) { } if (!b) await new Promise(function (ok) { setTimeout(ok, 800 * (n + 1)); }); }
        if (!b) { i = l.length; throw new Error('Mạng ngắt giữa chừng, phần đã tải vẫn được giữ'); }
        await rq(st('readwrite').put(b, k)); now.m[k] = q; got += q[0]; bao(Math.round(got / tot * 100), tot);
      }
    }
    var kq = await Promise.allSettled([tho(), tho(), tho(), tho()]), loi = kq.filter(function (x) { return x.status === 'rejected'; })[0];
    if (!loi) now.v = d.v; await rq(st('readwrite').put(now, 'ds')); ds = now; if (window.MapData) MapData.reset();
    if (loi) throw loi.reason instanceof Error && !/Quota/.test(loi.reason.name) ? loi.reason : new Error('Bộ nhớ máy không đủ để cất bản đồ');
    return xong({ moi: true, n: l.length, v: d.v });
  } finally { busy = false; }
}
window.MapUpdate = { get: get, opt: opt, set: function (k, v) { var o = opt(); o[k] = v; put(o); }, update: update, busy: function () { return busy; }, ver: function () { return ds ? ds.v : GOC; }, ready: ready,
  due: function () { var o = opt(); return o.ky > 0 && Date.now() - o.luc > o.ky * 864e5; },
  reset: function () { return ready.then(function () { ds = null; return db && rq(st('readwrite').clear()); }).then(function () { MapData.reset(); }); } };
})();
