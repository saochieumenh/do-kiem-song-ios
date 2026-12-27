/* Phân tích một phản ánh khách hàng: từ số đo quanh nhà khách tìm nguyên nhân và việc cần làm. Không phụ thuộc giao diện. */
(function (root) {
'use strict';
var C = root.Core, GAN = 300, XA = 1000;
function med(a) { a = a.filter(function (x) { return x != null; }).sort(function (x, y) { return x - y; }); return a.length ? a[a.length >> 1] : null; }
function pc(x) { return Math.round(x * 100) + '%'; }
function so(v) { return String(v).replace('.', ','); }
var LOAI = { mat: 'Không có sóng', nha: 'Sóng yếu trong nhà', cham: 'Mạng chậm', rot: 'Khó gọi, rớt cuộc gọi', chap: 'Sóng chập chờn' };

function oCua(p) { return Math.floor(p.lat * 2780) + ',' + Math.floor(p.lon * 2700); }
function soO(l) { var h = {}; l.forEach(function (p) { h[oCua(p)] = 1; }); return Object.keys(h).length; }
function thongKe(l) {
  var n = l.length, lte = l.filter(function (a) { return a.main && a.main.r === 'LTE'; }), w = l.filter(function (a) { return a.main && (a.main.r === 'WCDMA' || a.main.r === 'GSM'); }).length, c = {}, la = 0;
  l.forEach(function (a) { if (!a.main) return; if (a.m && a.m.cell && !a.m.siteOnly) { var k = a.m.cell.name; c[k] = c[k] || { c: a.m.cell, n: 0 }; c[k].n++; } else if (!(a.m && a.m.cell) && a.home !== false) la++; });
  return { n: n, lvl: med(lte.map(function (a) { return a.main.lvl; })), snr: med(lte.map(function (a) { return a.main.snr; })), rsrq: med(lte.map(function (a) { return a.main.rsrq; })), mat: n ? l.filter(function (a) { return !a.main; }).length / n : 0, g3: n ? w / n : 0, la: n ? la / n : 0,
    yeu: lte.length ? lte.filter(function (a) { return a.main.lvl != null && a.main.lvl < -105; }).length / lte.length : 0, cells: Object.keys(c).map(function (k) { return { c: c[k].c, p: c[k].n / n }; }).sort(function (a, b) { return b.p - a.p; }) };
}
function phanTich(o) {
  var nha = o.nha || [], trongNha = function (a) { return nha.some(function (z) { return a.t >= z[0] && a.t <= z[1]; }); }, dung = o.list.filter(function (a) { return a.age == null || a.age <= 10; });
  var tr = dung.filter(trongNha), ng = dung.filter(function (a) { return !trongNha(a) && a.pos && (a.pos.acc == null || a.pos.acc <= 60) && C.dist(a.pos, o.pos) <= XA; }), gan = ng.filter(function (a) { return C.dist(a.pos, o.pos) <= GAN; }), l = gan.length >= 10 ? gan : ng;
  var N = thongKe(l), T = thongKe(tr), nn = [], viec = [], so_o = soO(ng.map(function (a) { return a.pos; })), tai = !!o.tai && so_o < 10, srv = {};
  N.cells.concat(T.cells).forEach(function (x) { if (x.p >= 0.1) srv[x.c.name] = x.c; });
  function them(d, ma, t, g) { nn.push({ d: d, ma: ma, t: t, g: g }); }
  function lam(nhom, t, d, uu) { if (!viec.some(function (v) { return v.t === t; })) viec.push({ nhom: nhom, t: t, d: (d || '').trim(), uu: uu || 0 }); }
  // 1. Vùng yếu, lõm, chéo sector, overshoot, chồng lấn do phần Tối ưu tìm ra quanh nhà khách
  var TEN = { hole: 'Khu vực nằm trong vùng lõm sóng', weak: 'Sóng ngoài trời yếu', cross: 'Trạm nghi đấu chéo sector', over: 'Overshoot, máy bị giữ ở cell xa', noise: 'Nhiễu chồng lấn giữa các cell' }, W = { hole: 10, cross: 9, weak: 8, over: 7, noise: 6.5 };
  (o.items || []).filter(function (x) { return x.bins.some(function (b) { return C.dist(b, o.pos) <= 500; }); }).slice(0, 4).forEach(function (x) {
    var f = x.fix, a = x.viec, xa = Math.min.apply(null, x.bins.map(function (b) { return C.dist(b, o.pos); })), d = W[x.type] - xa / 250;
    if (f && f.check) them(d + 2, 'tram', 'Nghi trạm ' + o.ten(f.check.c) + ' lỗi hoặc giảm công suất', 'Theo vị trí và địa hình, chỗ này đáng lẽ đạt khoảng ' + f.check.pred + ' dBm nhưng đo ' + (x.lost > 0.5 ? 'mất sóng' : 'chỉ ' + f.check.meas + ' dBm') + '.');
    them(d, x.type, TEN[x.type], x.why);
    a.forEach(function (v, i) { lam(/^(Lắp|Xây)/.test(v.t) ? 'tu' : /^(Chỉnh|Tăng tilt|Xem lại|Kiểm tra cell|Kiểm tra quan hệ)/.test(v.t) ? 'he' : 'cho', v.t, v.d, d - i * 0.1); });
  });
  if (nn.some(function (x) { return /hole|weak|tram/.test(x.ma); })) lam('cho', 'Bật gọi qua Wi-Fi (VoWiFi) trên máy khách trong lúc chờ', 'Nếu nhà có Wi-Fi và máy hỗ trợ thì khách gọi được ngay.', 3);
  // 2. Trong nhà kém hơn hẳn ngoài trời
  if (tr.length >= 5 && l.length >= 5) {
    var li = T.lvl == null ? -125 : T.lvl, hut = N.lvl == null ? 0 : N.lvl - li;
    if (N.lvl != null && N.lvl >= -103 && (li < -108 || (hut >= 15 && li < -100) || T.mat > 0.3)) {
      them(9, 'nha', 'Nhà khách chắn sóng', 'Ngoài trời ' + N.lvl + ' dBm, trong nhà ' + (T.lvl == null || T.mat > 0.5 ? 'mất 4G' : T.lvl + ' dBm, hụt ' + hut + ' dB') + '. Vùng phủ ngoài trời đạt nên không cần chỉnh trạm.');
      lam('cho', 'Bật gọi qua Wi-Fi (VoWiFi) và VoLTE trên máy khách', 'Nếu nhà có Wi-Fi và máy hỗ trợ thì gọi được ngay, không phụ thuộc sóng trong nhà.', 9);
      lam('tu', 'Đề nghị lắp thiết bị phủ sóng trong nhà cho khách', 'Dùng bộ lặp hoặc trạm nhỏ do nhà mạng lắp. Bộ kích sóng khách tự mua thường gây nhiễu cho trạm quanh đó.', 5);
    }
  }
  // 3. Nhiễu đo trực tiếp
  var lteN = l.filter(function (a) { return a.main && a.main.r === 'LTE'; }), q = lteN.map(C.interference).filter(function (x) { return x.q.idx >= 0; }), bad = q.filter(function (x) { return x.bad; }), nhieu = q.length ? bad.length / q.length : null;
  if (q.length >= 8 && nhieu >= 0.25 && !nn.some(function (x) { return x.ma === 'noise' || x.ma === 'over'; })) {
    var g = {}; bad.forEach(function (x) { x.co.slice(0, 3).forEach(function (y) { if (y.m.cell) { var k = y.m.cell.name; g[k] = g[k] || { c: y.m.cell, n: 0 }; g[k].n++; } }); }); var top = Object.keys(g).map(function (k) { return g[k]; }).filter(function (x) { return x.n >= bad.length * 0.2; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 2);
    them(7.5, 'nhieu', 'Nhiễu dù sóng đủ mạnh', pc(nhieu) + ' điểm đo có sóng đủ mạnh nhưng chất lượng kém' + (N.snr != null ? ', SINR trung vị ' + so(N.snr) + ' dB' : N.rsrq != null ? ', RSRQ trung vị ' + so(N.rsrq) + ' dB' : '') + '.' + (top.length ? ' Cell lấn sang nhiều nhất là ' + top.map(function (x) { return x.c.name; }).join(' và ') + '.' : ' Máy không thấy cell cùng tần số nào đủ mạnh để gây nhiễu.'));
    if (top.length) lam('he', 'Tăng tilt ' + top.map(function (x) { return x.c.name; }).join(', ') + ' thêm 1° đến 2°', 'Làm từng cell một rồi đo lại, để quanh nhà khách chỉ còn một cell trội.', 7.5);
    else lam('he', 'Kiểm tra nhiễu đường lên và tải của ' + (N.cells[0] ? N.cells[0].c.name : 'cell phục vụ'), 'Xem mức nhiễu nền (RTWP hoặc nhiễu PUSCH) và tỷ lệ dùng PRB giờ cao điểm trên hệ thống.', 7.5);
    lam('cho', 'Tìm nguồn nhiễu quanh nhà', 'Hỏi quanh đó có ai lắp bộ kích sóng không, nhờ tắt thử rồi đo lại tại chỗ.', 4);
  }
  // 4. PCI của các cell đang phục vụ
  (o.pci || []).filter(function (x) { return /site|hit|mix|mod3/.test(x.type) && (srv[x.a.name] || srv[x.b.name] || (x.c && srv[x.c.name])); }).slice(0, 2).forEach(function (x) { var s = x.type === 'mod3' ? 4 : x.type === 'mix' ? 4.5 : 8.5; them(s, 'pci', x.type === 'mod3' ? 'Hai sector trùng PCI chia 3 dư' : 'Trùng PCI ở cell phục vụ', x.why); lam('he', x.lam, x.them, s); });
  // 5. Đổi cell qua lại
  var doi = 0, lap = 0, cap = {}, ch = [], t0 = null, t1 = null; l.concat().sort(function (a, b) { return a.t - b.t; }).forEach(function (a) { if (!a.main) return; if (t0 == null) t0 = a.t; t1 = a.t; var id = a.main.r + (a.m && a.m.cell ? a.m.cell.name : C.idText(a.main) || a.main.pci), p = ch[ch.length - 1]; if (p && p.id === id) return; ch.push({ id: id, t: a.t, c: a.m && a.m.cell }); });
  for (var i = 1; i < ch.length; i++) { doi++; if (i > 1 && ch[i].id === ch[i - 2].id && ch[i].id.slice(0, 3) === ch[i - 1].id.slice(0, 3) && ch[i].t - ch[i - 1].t < 20000) { lap++; if (ch[i].c && ch[i - 1].c) { var k = [ch[i].c.name, ch[i - 1].c.name].sort().join(' và '); cap[k] = (cap[k] || 0) + 1; } } }
  if (lap >= 3) { var kk = Object.keys(cap).sort(function (a, b) { return cap[b] - cap[a]; })[0]; them(6, 'nhay', 'Máy nhảy cell qua lại', 'Đổi cell ' + doi + ' lần, trong đó ' + lap + ' lần quay lại cell cũ trong 20 giây' + (kk ? ', nhiều nhất giữa ' + kk : '') + '. Lúc nhảy cell dễ rớt cuộc gọi và chậm mạng.'); lam('he', 'Tăng ngưỡng chuyển giao' + (kk ? ' giữa ' + kk : ''), 'Tăng hysteresis hoặc thời gian chờ (TTT) của cặp cell này một bậc rồi đo lại.', 6); }
  // 6. Tụt xuống 3G
  if (N.g3 >= 0.3) { var du = o.duDoan; them(du && du.v >= -100 ? 13 : 7, 'g3', 'Máy bám 3G thay vì 4G', pc(N.g3) + ' điểm đo ở 2G hoặc 3G.' + (du && du.v >= -105 ? ' Theo tính toán, ' + du.c.name + ' phủ được chỗ này khoảng ' + Math.round(du.v) + ' dBm.' : '')); lam('cho', 'Kiểm tra máy có đang khoá 3G không', 'Đặt chế độ mạng về tự động 4G/5G, tắt bật chế độ máy bay rồi đo lại. Kiểm tra SIM đã là SIM 4G.', 11); if (du && du.v >= -105) lam('he', 'Kiểm tra cell ' + du.c.name + ' có đang phát không', 'Xem cảnh báo và tham số chuyển từ 3G lên 4G.', 10.9); }
  if (N.la >= 0.3) { them(3, 'la', 'Cell chưa có trong cellfile', pc(N.la) + ' điểm đo bắt vào cell không có trong cellfile, nên app chưa biết trạm ở đâu.'); lam('cho', 'Cập nhật cellfile mới rồi phân tích lại', 'Vào Cài đặt để nhập cellfile mới nhất.', 3); }
  // 7. Sóng tốt mà khách vẫn phản ánh
  var ok = N.n >= 5 && N.mat < 0.05 && N.lvl != null && N.lvl >= -100 && (N.snr == null || N.snr >= 5);
  if (ok && !nn.some(function (x) { return x.d >= 5; })) {
    them(5, 'tot', 'Sóng quanh nhà khách đạt', 'Mức thu ' + N.lvl + ' dBm' + (N.snr != null ? ', SINR ' + so(N.snr) + ' dB' : '') + '. Nguyên nhân nhiều khả năng ở máy, SIM, gói cước hoặc tải của trạm.');
    lam('cho', 'Lắp SIM khách vào máy đo, và SIM khác vào máy khách', 'Lỗi đi theo SIM thì đổi SIM hoặc kiểm tra gói cước. Lỗi đi theo máy thì kiểm tra máy khách.', 6);
    if (o.loai === 'cham') lam('cho', 'Đo tốc độ tại chỗ bằng máy đo và máy khách', 'Hai máy cùng chậm thì do trạm, chỉ máy khách chậm thì do máy, gói cước hoặc APN.', 5.5);
    if (o.loai === 'rot') lam('cho', 'Bật VoLTE trên máy khách rồi gọi thử 5 cuộc', 'Không có VoLTE thì máy phải chuyển xuống 3G khi gọi, dễ rớt ở chỗ 3G yếu.', 5.5);
    if (N.cells[0]) lam('he', 'Xem tải và cảnh báo của ' + N.cells[0].c.name, 'Xem tỷ lệ dùng PRB, số thuê bao và lỗi truyền dẫn vào giờ khách phản ánh.', 5);
    if (!tr.length) lam('cho', 'Đo thêm trong nhà khách', 'Chưa có số đo trong nhà. Bấm Vào nhà khách khi đo để app tách riêng phần này.', 5.8);
  }
  if (!nn.length) them(1, 'thieu', N.n < 5 ? 'Chưa đủ số đo quanh nhà khách' : 'Chưa thấy nguyên nhân rõ ràng', N.n < 5 ? 'Chỉ có ' + N.n + ' điểm đo trong 1 km.' : 'Mức thu ' + (N.lvl == null ? 'không có' : N.lvl + ' dBm') + (N.snr != null ? ', SINR ' + so(N.snr) + ' dB' : '') + '. Các số đo chưa chỉ về một lỗi cụ thể.');
  if (N.n < 5) lam('cho', 'Đo thêm quanh nhà khách', tai ? 'Đứng ngoài sân khoảng 1 phút, rồi vào trong nhà đo thêm.' : 'Chạy các đường quanh nhà khách vài phút, hoặc đứng ngoài sân đo khoảng 1 phút.', 20);
  if (tai && nn.some(function (x) { return /hole|weak|over|noise|nhieu|cross|tram/.test(x.ma); })) lam('cho', 'Chạy thêm tuyến đo trước khi chỉnh trạm', 'Mới đo tại nhà khách nên chưa biết vùng này rộng tới đâu và có ảnh hưởng nhà khác không.', 8);
  nn.sort(function (a, b) { return b.d - a.d; }); viec.sort(function (a, b) { return b.uu - a.uu; });
  return { ngoai: N, trong: tr.length ? T : null, soO: so_o, tai: tai, nhieu: nhieu, doi: doi, lap: lap, nn: nn, viec: viec, chac: ng.length >= 20 && (tai || so_o >= 8) && nn[0].ma !== 'thieu' };
}
/* Các chỗ đã đo thật ngoài trời, theo thứ tự đi, mỗi ô 40 m lấy một điểm. */
function vet(l, pos, nha) { var h = {}, o = []; l.forEach(function (a) { var p = a.pos; if (!p || (p.acc != null && p.acc > 60) || C.dist(p, pos) > XA || (nha || []).some(function (z) { return a.t >= z[0] && a.t <= z[1]; })) return; var k = oCua(p); if (h[k]) return; h[k] = 1; o.push([+p.lat.toFixed(5), +p.lon.toFixed(5)]); }); return o.slice(0, 150); }
root.PhanAnh = { vet: vet, oCua: oCua, DU_O: 8, DU_DIEM: 20, phanTich: phanTich, LOAI: LOAI, NHOM: { cho: 'Làm ngay tại chỗ', he: 'Đề nghị chỉnh trên hệ thống', tu: 'Cần đầu tư thêm' } }; if (typeof module !== 'undefined') module.exports = root.PhanAnh;
})(typeof window !== 'undefined' ? window : globalThis);
