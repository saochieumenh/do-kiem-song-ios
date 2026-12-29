/* Cầu nối giao diện với app iPhone. Lời gọi prompt được app chặn lại và trả lời ngay, không hiện hộp thoại. */
(function () {
'use strict';
function call() { var r = window.prompt('dks', JSON.stringify([].slice.call(arguments))); return r == null ? null : JSON.parse(r); }
function crc32(b) { for (var c = -1, i = 0; i < b.length; i++) { c ^= b[i]; for (var k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0); } return (c ^ -1) >>> 0; }
function kmz(text) {      // zip không nén, một file doc.kml
  var d = new TextEncoder().encode(text), n = new TextEncoder().encode('doc.kml'), crc = crc32(d), o = new Uint8Array(98 + 2 * n.length + d.length), v = new DataView(o.buffer), p = 0;
  function head(sig) { var a = sig === 0x04034b50 ? 4 : 6; v.setUint32(p, sig, true); if (a === 6) v.setUint16(p + 4, 20, true); v.setUint16(p + a, 20, true); v.setUint16(p + a + 8, 0x21, true); v.setUint32(p + a + 10, crc, true); v.setUint32(p + a + 14, d.length, true); v.setUint32(p + a + 18, d.length, true); v.setUint16(p + a + 22, n.length, true); p += a === 4 ? 30 : 46; o.set(n, p); p += n.length; }
  head(0x04034b50); o.set(d, p); p += d.length; var at = p; head(0x02014b50);
  v.setUint32(p, 0x06054b50, true); v.setUint16(p + 8, 1, true); v.setUint16(p + 10, 1, true); v.setUint32(p + 12, 46 + n.length, true); v.setUint32(p + 16, at, true);
  return o;
}
function b64(u) { var s = ''; for (var i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }
window.nativeToast = function (t) { var e = document.getElementById('toast'); e.textContent = t; e.hidden = false; setTimeout(function () { e.hidden = true; }, 4000); };
window.Native = {
  manual: true, auto: true, version: function () { return '4.3 (iPhone)'; },
  tileUrl: function (t, u) { return t === 'url' ? u : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'; },
  bao: function (k, t) { return call('bao', k, t) === true; },      // app cài bản cũ chưa có phần này: giao diện tự kêu bíp
  paste: function () { return Promise.resolve(call('paste')); },
  save: function (n, t) { call('save', n, /\.kmz$/.test(n) ? b64(kmz(t)) : t); },
  pickText: function () { return new Promise(function (ok, no) { var i = document.createElement('input'); i.type = 'file'; i.onchange = function () { var f = i.files[0]; if (f) f.text().then(function (t) { ok({ name: f.name, text: t }); }, no); }; i.click(); }); }
};
['ready', 'tuyen', 'config', 'setCell', 'startAuto', 'endAuto', 'fixStatus', 'startLog', 'stopLog', 'listLogs', 'deleteLog', 'importCel', 'commitCel', 'ghiCel', 'dropCel', 'navigate', 'updInfo', 'updCheck', 'updGet', 'updReset', 'openPage'].forEach(function (k) { Native[k] = function () { return call.apply(null, [k].concat([].slice.call(arguments))); }; });
})();
