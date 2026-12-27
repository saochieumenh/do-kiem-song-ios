/* Báo cáo một trang: vẽ thành một ảnh có bản đồ, số đo, kết luận và việc cần làm, rồi gửi qua Zalo, email. */
window.BaoCao = function (X) {
'use strict';
var C = window.Core, $ = X.$, W = 1080, LE = 56, INK = '#14212e', MUT = '#5a6b7b', FONT = 'Roboto,-apple-system,Inter,sans-serif';

function dongChu(g, t, w) { var o = [], l = ''; String(t).split(/\s+/).forEach(function (x) { var y = l ? l + ' ' + x : x; if (l && g.measureText(y).width > w) { o.push(l); l = x; } else l = y; }); if (l) o.push(l); return o; }
/* Viết đoạn chữ tự xuống dòng, trả về toạ độ y tiếp theo. */
function viet(g, t, x, y, w, co, dam, mau) { g.font = (dam ? '700 ' : '') + co + 'px ' + FONT; g.fillStyle = mau; dongChu(g, t, w).forEach(function (l) { g.fillText(l, x, y + co); y += Math.round(co * 1.38); }); return y; }

function veBanDo(d) {
  var p = d.diem.filter(function (a) { return a.pos; }), pts = p.map(function (a) { return a.pos; }), w = (W - 2 * LE) / 2, h = 270; if (d.nha) pts.push(d.nha);
  if (!pts.length) return Promise.resolve(null);
  d.tram.forEach(function (c) { if (C.dist(c, pts[0]) < 4000) pts.push(c); });
  return MapData.anh(pts, w, h, 34).then(function (m) {
    var g = m.g; g.lineCap = 'round';
    d.tram.forEach(function (c) { var a = m.xy(c), b = m.xy(d.nha || p[0].pos); g.setLineDash([7, 5]); g.lineWidth = 2; g.strokeStyle = MUT; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.setLineDash([]); });
    var thay = {}; p.forEach(function (a) { var q = m.xy(a.pos), k = Math.round(q[0] / 2) + ',' + Math.round(q[1] / 2), i = a.main ? C.levelOf(a.main.lvl).idx : -2; if (thay[k] === i) return; thay[k] = i; g.beginPath(); g.arc(q[0], q[1], 4.2, 0, 7); g.fillStyle = i === -2 ? INK : i < 0 ? '#7b8794' : C.CLASSES[i].color; g.fill(); g.lineWidth = 0.7; g.strokeStyle = '#fff'; g.stroke(); });
    function nhan(q, t, mau) { g.font = '700 12px ' + FONT; var r = g.measureText(t).width / 2 + 5, x = Math.max(r, Math.min(w - r, q[0])), y = q[1] > h - 34 ? q[1] - 32 : q[1] + 12; g.fillStyle = '#ffffffe6'; g.fillRect(x - r, y, 2 * r, 18); g.fillStyle = mau; g.textAlign = 'center'; g.fillText(t, x, y + 13); g.textAlign = 'left'; }
    function cham(q, r, mau) { g.beginPath(); g.arc(q[0], q[1], r, 0, 7); g.fillStyle = mau; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); }
    d.tram.forEach(function (c) { var q = m.xy(c); if (q[0] < 0 || q[1] < 0 || q[0] > w || q[1] > h) return; cham(q, 7, INK); nhan(q, X.shortName(c), INK); });
    if (d.nha) { var n = m.xy(d.nha); cham(n, 9, '#7a2fb5'); nhan(n, 'Nhà khách', '#7a2fb5'); }
    d.muc.forEach(function (x) { if (!x.so) return; var q = m.xy(x.pos); cham(q, 10, x.mau); g.font = '700 12px ' + FONT; g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(x.so, q[0], q[1] + 4.3); g.textAlign = 'left'; });
    return m.cv;
  });
}
function ve(d, bd) {
  var cv = document.createElement('canvas'), g = cv.getContext('2d'), R = W - 2 * LE, y = 0, cao = 0;
  for (var lan = 0; lan < 2; lan++) {        // lượt đầu để biết chiều cao, lượt sau vẽ thật
    cv.width = W; cv.height = lan ? cao : 10; g.fillStyle = '#fff'; g.fillRect(0, 0, W, cv.height); g.textBaseline = 'alphabetic';
    y = viet(g, d.loai, LE, 44, R, 26, true, '#0b5cab'); y = viet(g, d.ten, LE, y + 4, R, 44, true, INK) + 6; d.dong.forEach(function (t) { y = viet(g, t, LE, y, R, 25, false, MUT); }); y += 20;
    if (bd) {
      g.drawImage(bd, LE, y); g.lineWidth = 2; g.strokeStyle = '#c4ced6'; g.strokeRect(LE, y, bd.width, bd.height); y += bd.height + 14; g.font = '21px ' + FONT;
      var x = LE; ['≥ -85 dBm', '≥ -95', '≥ -105', '≥ -115', '< -115'].forEach(function (t, i) { g.beginPath(); g.arc(x + 8, y + 14, 8, 0, 7); g.fillStyle = C.CLASSES[i].color; g.fill(); g.fillStyle = MUT; g.fillText(t, x + 23, y + 21); x += g.measureText(t).width + 48; });
      g.beginPath(); g.arc(x + 8, y + 14, 8, 0, 7); g.fillStyle = INK; g.fill(); g.fillStyle = MUT; g.fillText('Mất sóng', x + 23, y + 21); y += 46;
    }
    var o = (R - 3 * 14) / 4; d.hop.forEach(function (h, i) { var a = LE + i * (o + 14); g.fillStyle = '#eef3f8'; g.fillRect(a, y, o, 104); g.font = '21px ' + FONT; g.fillStyle = MUT; g.fillText(h[0], a + 16, y + 35); g.font = '700 32px ' + FONT; g.fillStyle = INK; g.fillText(h[1], a + 16, y + 80); }); y += 104 + 30;
    y = viet(g, d.ket, LE, y, R, 34, true, INK) + 2; y = viet(g, d.giai, LE, y, R, 25, false, INK) + 16;
    d.muc.forEach(function (m) {
      if (!m.viec.length) return; var y0 = y; y = viet(g, m.t, LE + 24, y, R - 24, 27, true, m.mau) + 2;
      m.viec.forEach(function (v, i) { y = viet(g, (m.viec.length > 1 ? (i + 1) + '. ' : '') + v.t, LE + 24, y, R - 24, 26, true, INK); if (v.d) y = viet(g, v.d.trim(), LE + 24, y, R - 24, 22, false, MUT); y += 8; });
      g.fillStyle = m.mau; g.fillRect(LE, y0 + 4, 6, y - y0 - 12); y += 14;
    });
    y += 6; y = viet(g, 'Con số dự kiến là ước tính từ địa hình và cellfile, cần đo lại sau khi xử lý. Lập bằng Đo Kiểm Sóng lúc ' + C.stamp(Date.now()).slice(11, 16) + ' ngày ' + C.stamp(Date.now()).slice(0, 10).split('-').reverse().join('/') + '. Bản đồ © OpenStreetMap contributors, Overture Maps.', LE, y, R, 19, false, MUT) + 34; cao = y;
  }
  return cv;
}
/* PDF một trang chỉ gồm chữ ASCII, để đi qua được cầu nối lưu file dạng chữ của iPhone. */
function pdf(jpg, w, h) {
  var b = atob(jpg), s = [], i, a = []; for (i = 0; i < b.length; i += 4) {
    var n = Math.min(4, b.length - i), v = 0, c = ''; for (var k = 0; k < 4; k++) v = v * 256 + (k < n ? b.charCodeAt(i + k) : 0);
    if (!v && n === 4) c = 'z'; else { for (k = 0; k < 5; k++) { c = String.fromCharCode(v % 85 + 33) + c; v = Math.floor(v / 85); } c = c.slice(0, n + 1); } a.push(c); if (a.length % 16 === 0) a.push('\n');
  }
  var d = a.join('') + '~>', pw = 595, ph = Math.round(h * 595 / w), nd = 'q ' + pw + ' 0 0 ' + ph + ' 0 0 cm /A Do Q', o = '%PDF-1.4\n';
  ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 ' + pw + ' ' + ph + ']/Contents 4 0 R/Resources<</XObject<</A 5 0 R>>>>>>', '<</Length ' + nd.length + '>>stream\n' + nd + '\nendstream', '<</Type/XObject/Subtype/Image/Width ' + w + '/Height ' + h + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter[/ASCII85Decode/DCTDecode]/Length ' + d.length + '>>stream\n' + d + '\nendstream'].forEach(function (x, j) { s.push(o.length); o += (j + 1) + ' 0 obj' + x + '\nendobj\n'; });
  var t = o.length; return o + 'xref\n0 6\n0000000000 65535 f \n' + s.map(function (x) { return ('0000000000' + x).slice(-10) + ' 00000 n \n'; }).join('') + 'trailer<</Size 6/Root 1 0 R>>\nstartxref\n' + t + '\n%%EOF\n';
}
return function (d) {
  return veBanDo(d).catch(function () { return null; }).then(function (bd) {
    var cv = ve(d, bd), u = cv.toDataURL('image/jpeg', 0.88), b = u.slice(u.indexOf(',') + 1), e = $('bc');
    e.innerHTML = '<div class="bar"><button class="x">Đóng</button><button class="b p" id="bcg">Gửi báo cáo</button></div><div class="kh"><img alt="Báo cáo một trang"></div>'; e.querySelector('img').src = u; e.hidden = false; $('toast').hidden = true;
    e.querySelector('.x').onclick = function () { e.hidden = true; };
    $('bcg').onclick = function () { if (X.N.chiaSe) X.N.chiaSe('bao_cao_' + d.file + '.jpg', 'image/jpeg', b); else X.N.save('bao_cao_' + d.file + '.pdf', pdf(b, cv.width, cv.height)); };
  });
};
};
