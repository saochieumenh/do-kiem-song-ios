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
function brief(json) {
  var s = JSON.parse(json), a = Core.analyze(s, IX), m = a.main, k = a.m && a.m.cell, o = { title: 'Chưa đọc được cell', sub: 'Kéo cửa sổ này xuống dưới cùng', note: '', color: Core.levelOf(m ? m.lvl : null).color };
  if (s.recN != null) { if (!dangGhi) canh = new Core.Bao(); var kb = canh.mau(a, true); if (kb) o.noi = Core.LOI[kb]; } dangGhi = s.recN != null;
  if (a.pos) { o.lat = a.pos.lat; o.lon = a.pos.lon; }
  if (!m) return JSON.stringify(o);
  if (m.lvl != null) o.dbm = m.lvl;
  o.title = k && !a.m.siteOnly ? k.name : 'Cell ' + (Core.idText(m) || 'PCI ' + m.pci);
  o.sub = [m.band || m.tech, m.pci != null ? 'PCI ' + m.pci : '', a.g ? km(a.g.d) : ''].filter(Boolean).join(' · ');
  if (k) { o.slat = k.lat; o.slon = k.lon; if (k.az != null && !a.m.siteOnly) o.az = k.az; }
  var age = s.ft ? Math.round((s.t - s.ft) / 1000) : 0;
  o.note = s.tam ? 'Tạm dừng ghi, bấm nút chạy để ghi tiếp' : s.live && s.recN == null ? 'Chưa ghi, bấm nút chạy để ghi' : age > 15 ? 'Số đọc cách đây ' + age + ' giây' : a.m.reason || (a.m.diffs.length ? 'Khác cellfile: ' + a.m.diffs.join('; ') : a.g && a.g.off != null && !a.m.siteOnly ? (a.g.inBeam ? 'Trong búp sóng' : 'Ngoài búp sóng') + ', lệch ' + Math.round(a.g.off) + '°' : '');
  return JSON.stringify(o);
}
