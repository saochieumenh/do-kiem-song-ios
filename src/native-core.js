/* Chạy trong JavaScriptCore khi app ở nền: đọc chữ Field Test, tra cell, rút gọn cho cửa sổ nổi. */
var CELS = {}, IX = new Core.Index([]);
function setCel(tech, text) {
  try { CELS[tech] = text ? Core.parseCel(text).cells : []; } catch (e) { CELS[tech] = []; }
  IX = new Core.Index([].concat(CELS['3G'] || [], CELS['4G'] || [], CELS['5G'] || []));
}
/* Chỉ nhận màn hình Field Test: các app khác, kể cả app này, cũng có thể hiện PCI hoặc RSRP. */
function readScreen(text) {
  text = Core.fixOcr(text);
  if (!/PLMN|Network\s*Capabilities/i.test(text) || !/Cell\s*Id/i.test(text)) return 'null';
  var c = Core.parseFieldTest(text, IX), p = text.match(/PLMN[\s:]*(\d{3})\s*(\d{1,3})/i);
  if (!c || c.ci == null) return 'null';
  if (p) { c.mcc = p[1]; c.mnc = p[2].length === 1 ? '0' + p[2] : p[2]; }
  return JSON.stringify(c);
}
function km(m) { return m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(2).replace('.', ',') + ' km'; }
var canh = new Core.Bao(), dangGhi = false;
/* Phần vẽ thêm trên cửa sổ nổi: tuyến đo đề xuất và các điểm đã đo tô màu theo mức thu.
   Lõi app chỉ vẽ những hình trong o.ve theo thứ tự: k 'd' là đường, 'c' là chấm; p là lat, lon nối tiếp; m màu, w độ rộng, v viền trắng, r bán kính. */
var TU = null, VET = [], soGhi = 0;
/* json: { p: [[lat, lon], ...], nha: [lat, lon] } hoặc null khi không đo theo tuyến. */
function setTuyen(json) { var t = null; try { t = JSON.parse(json); } catch (e) { } if (TU && t && JSON.stringify(TU.p) === JSON.stringify(t.p)) return; TU = t && t.p && t.p.length > 1 ? { p: t.p, nha: t.nha, da: t.p.map(function () { return 0; }), i: 0 } : null; }
function chayQua(q) { if (TU) TU.p.forEach(function (x, i) { if (!TU.da[i] && Core.dist(q, { lat: x[0], lon: x[1] }) <= 35) { TU.da[i] = 1; TU.i = i; } }); }
function themVet(s, a, m) {
  if (s.recN == null) { VET = []; soGhi = 0; return; }
  if (s.recN < soGhi) { VET = []; soGhi = 0; } if (s.recN === soGhi) return; soGhi = s.recN; if (!a.pos) return;
  chayQua(a.pos); var c = Core.levelOf(m ? m.lvl : null).color, u = VET[VET.length - 1]; if (u && u.m === c && Core.dist(u, a.pos) < 4) return;
  VET.push({ lat: +a.pos.lat.toFixed(6), lon: +a.pos.lon.toFixed(6), m: c }); if (VET.length > 900) VET.splice(0, 100);
}
function mat(lat, lon, z) { var n = 256 * Math.pow(2, z), s = Math.sin(lat * Math.PI / 180); return [(lon / 360 + 0.5) * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n]; }
function veThem(o) {
  var ve = [], i, u;
  if (TU) {
    var p = TU.p, l = [], cu = null, sau = null;
    for (i = 1; i < p.length; i++) {
      if (Core.dist({ lat: p[i][0], lon: p[i][1] }, { lat: p[i - 1][0], lon: p[i - 1][1] }) > 150) { cu = null; continue; }      // hai đoạn rời nhau
      var x = !!(TU.da[i] && TU.da[i - 1]); if (x !== cu) { l.push({ x: x, p: [p[i - 1][0], p[i - 1][1]] }); cu = x; } l[l.length - 1].p.push(p[i][0], p[i][1]);
    }
    l.sort(function (a, b) { return b.x - a.x; }).forEach(function (q) { ve.push({ k: 'd', p: q.p, m: q.x ? '#b9a3d3' : '#7a2fb5', w: q.x ? 5 : 11, v: q.x ? 0 : 4 }); });
    for (i = 0; i < p.length && !sau; i++) if (!TU.da[(TU.i + i) % p.length]) sau = p[(TU.i + i) % p.length];
    if (TU.nha) ve.push({ k: 'c', p: TU.nha, m: '#14212e', r: 9, v: 3 });
    if (sau) ve.push({ k: 'c', p: sau, m: '#7a2fb5', r: 17, v: 5 });
  }
  VET.forEach(function (d) { if (!u || u.m !== d.m) ve.push(u = { k: 'c', p: [], m: d.m, r: 10, v: 2 }); u.p.push(d.lat, d.lon); });
  if (ve.length) o.ve = ve;
  if (TU && o.lat != null) {      // khung nhìn theo tuyến và chỗ đang đứng, không thu nhỏ để với tới trạm
    var a = TU.p.map(function (q) { return [q[0], q[1]]; }).concat([[o.lat, o.lon]]), y0 = 90, y1 = -90, x0 = 180, x1 = -180; a.forEach(function (q) { y0 = Math.min(y0, q[0]); y1 = Math.max(y1, q[0]); x0 = Math.min(x0, q[1]); x1 = Math.max(x1, q[1]); });
    for (var z = 17; z > 11; z--) { var A = mat(y1, x0, z), B = mat(y0, x1, z); if (B[0] - A[0] <= 630 && B[1] - A[1] <= 330) break; }
    o.z = z; o.clat = (y0 + y1) / 2; o.clon = (x0 + x1) / 2; o.lw = 5;
  } else if (VET.length) o.lw = 5;
}
function brief(json) {
  var s = JSON.parse(json), a = Core.analyze(s, IX), m = a.main, k = a.m && a.m.cell, o = { title: 'Chưa đọc được cell', sub: 'Kéo cửa sổ này xuống dưới cùng', note: '', color: Core.levelOf(m ? m.lvl : null).color };
  if (s.recN != null) { if (!dangGhi) canh = new Core.Bao(); var kb = canh.mau(a, true); if (kb) { o.noi = Core.DOC[kb]; o.noiK = kb; } } dangGhi = s.recN != null;
  if (a.pos) { o.lat = a.pos.lat; o.lon = a.pos.lon; }
  themVet(s, a, m); veThem(o);
  if (!m) return JSON.stringify(o);
  if (m.lvl != null) o.dbm = m.lvl;
  o.title = k && !a.m.siteOnly ? k.name : 'Cell ' + (Core.idText(m) || (m.pci == null ? 'chưa rõ' : 'PCI ' + m.pci));
  o.sub = [m.band || m.tech, m.pci != null ? (m.r === 'WCDMA' ? 'PSC ' : 'PCI ') + m.pci : '', a.g ? km(a.g.d) : ''].filter(Boolean).join(' · ');
  if (k) { o.slat = k.lat; o.slon = k.lon; if (k.az != null && !a.m.siteOnly) o.az = k.az; }
  var age = s.ft ? Math.round((s.t - s.ft) / 1000) : 0;
  o.note = s.tam ? 'Tạm dừng ghi, bấm nút chạy để ghi tiếp' : s.live && s.recN == null ? 'Chưa ghi, bấm nút chạy để ghi' : age > 15 ? 'Số đọc cách đây ' + age + ' giây' : a.m.reason || (a.m.diffs.length ? 'Khác cellfile: ' + a.m.diffs.join('; ') : a.g && a.g.off != null && !a.m.siteOnly ? (a.g.inBeam ? 'Trong búp sóng' : 'Ngoài búp sóng') + ', lệch ' + Math.round(a.g.off) + '°' : '');
  return JSON.stringify(o);
}
