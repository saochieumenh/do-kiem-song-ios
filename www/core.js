/* Lõi xử lý: đọc .CEL, tra cell, tính khoảng cách/góc, xuất CSV và KML. Không phụ thuộc giao diện. */
(function (root) {
'use strict';

var HOME_PLMN = '45202';
var BANDS = {
  '3G': [[10562, 10838, 'U2100'], [2937, 3088, 'U900']],
  '4G': [[0, 599, 'L2100'], [1200, 1949, 'L1800'], [2750, 3449, 'L2600'], [3450, 3799, 'L900'],
         [9210, 9659, 'L700'], [38650, 39649, 'L2300']],
  '5G': [[151600, 160600, 'NR700'], [499200, 537999, 'NR2600'], [620000, 680000, 'NR3700']]
};
var CLASSES = [
  { min: -85, color: '#0a7d3c', label: 'Rất tốt' },
  { min: -95, color: '#4caf28', label: 'Tốt' },
  { min: -105, color: '#f2b705', label: 'Trung bình' },
  { min: -115, color: '#f0701a', label: 'Yếu' },
  { min: -999, color: '#d3202a', label: 'Rất yếu' }
];
function levelOf(dbm) {
  if (dbm == null) return { color: '#7b8794', label: 'Chưa có số đo', idx: -1 };
  for (var i = 0; i < CLASSES.length; i++) if (dbm >= CLASSES[i].min)
    return { color: CLASSES[i].color, label: CLASSES[i].label, idx: i };
}
/* Âm báo khi đo: nhận từng mẫu, trả về 'mat' (mất sóng), 'co' (có sóng lại), 'doi' (đổi cell) hoặc ''.
   Mất sóng phải thấy hai mẫu liền. Đổi cell cách nhau ít nhất 5 giây mới báo. tay: iPhone không đọc được cell chưa phải là mất sóng. */
function Bao() { this.n = 0; this.mat = false; this.cell = null; this.luc = 0; }
Bao.prototype.mau = function (a, tay) {
  if (!a.main) { if (tay || !a.pos && !this.cell) return ''; if (++this.n === 2 && !this.mat) { this.mat = true; return 'mat'; } return ''; }
  var id = a.main.ci == null ? null : a.main.r + a.main.ci, cu = this.cell; this.n = 0; if (id) this.cell = id;
  if (this.mat) { this.mat = false; return 'co'; }
  if (id && cu && cu !== id && a.t - this.luc >= 5000) { this.luc = a.t; return 'doi'; }
  return '';
};
var LOI = { mat: 'Mất sóng', co: 'Có sóng lại', doi: 'Đổi cell', du: 'Đã đủ dữ liệu', phieu: 'Có phiếu mới' }, DOC = Object.assign({}, LOI, { doi: 'Đổi xeo' });      // DOC: chữ đưa cho giọng máy đọc, vì giọng máy đọc "cell" thành "xe"
/* Chất lượng (nhiễu): ưu tiên SINR; máy không báo SINR thì dùng RSRQ, 3G dùng Ec/No. */
var QC = ['Rất sạch', 'Sạch', 'Nhiễu nhẹ', 'Nhiễu', 'Nhiễu nặng'], QT = { SINR: [20, 13, 5, 0], RSRQ: [-9, -11.5, -14, -17], 'Ec/No': [-6, -8, -11, -14] };
function noiseOf(m) {
  var w = m && m.r === 'WCDMA', k = m && m.snr != null && !w ? 'SINR' : w ? 'Ec/No' : 'RSRQ', x = !m ? null : k === 'SINR' ? m.snr : m.rsrq; if (x == null) return { idx: -1, color: '#7b8794', label: 'Chưa có số đo', name: k, v: null };
  for (var i = 0; i < 4 && x < QT[k][i]; i++); return { idx: i, color: CLASSES[i].color, label: QC[i], name: k, v: x };
}
/* Nhận định nhiễu tại một điểm đo: cell cùng tần số mạnh gần bằng cell đang bắt, và cell trùng PCI chia 3 dư. */
function interference(a) {
  var m = a && a.main; if (!m) return null; var q = noiseOf(m), l = (a.neigh || []).filter(function (x) { return x.c.r === m.r && x.c.lvl != null && m.lvl != null && (x.c.arfcn == null || m.arfcn == null || x.c.arfcn === m.arfcn) && !(x.c.pci === m.pci && x.c.arfcn === m.arfcn && m.pci == null); });
  var co = l.filter(function (x) { return x.c.lvl >= m.lvl - 6; }), m3 = m.r === 'WCDMA' ? [] : l.filter(function (x) { return x.c.lvl >= m.lvl - 10 && x.c.pci != null && m.pci != null && x.c.pci !== m.pci && x.c.pci % 3 === m.pci % 3; }), t;
  function ten(x) { return x.m && x.m.cell ? x.m.cell.name : x.c.pci == null ? 'cell chưa rõ' : 'PCI ' + x.c.pci; }
  if (q.idx < 0) t = 'Máy chưa báo SINR hoặc RSRQ.';
  else if (q.idx < 2) t = 'Tín hiệu sạch, không có dấu hiệu nhiễu.';
  else if (m.lvl != null && m.lvl < -110) t = 'Chất lượng kém vì sóng yếu, chưa kết luận là nhiễu.';
  else if (co.length) t = 'Chồng lấn: ' + co.length + ' cell cùng tần số mạnh gần bằng cell đang bắt, mạnh nhất là ' + ten(co[0]) + '.';
  else if (!(a.neigh || []).length) t = 'Sóng đủ mạnh mà chất lượng kém. Máy không báo cell lân cận nên chưa chỉ ra được cell gây nhiễu.';
  else t = 'Sóng đủ mạnh, không thấy cell cùng tần số nào lấn. Có thể do tải cao hoặc nhiễu ngoài.';
  if (m3.length && q.idx >= 2) t += ' ' + ten(m3[0]) + ' trùng PCI chia 3 dư ' + m.pci % 3 + ' với cell đang bắt.';
  return { q: q, co: co, mod3: m3, text: t, bad: q.idx >= 3 && !(m.lvl != null && m.lvl < -110) };
}
function num(s) { if (s == null) return null; s = String(s).trim(); if (!s) return null; var v = Number(s); return isFinite(v) ? v : null; }
function bandOf(tech, arfcn) {
  if (arfcn == null) return null;
  var l = BANDS[tech] || [];
  for (var i = 0; i < l.length; i++) if (arfcn >= l[i][0] && arfcn <= l[i][1]) return l[i][2];
  return null;
}

/* ---------- Đọc file .CEL của TEMS ---------- */
function parseCel(text) {
  var lines = text.replace(/^\uFEFF/, '').split(/\r?\n/), h = -1, idx = {}, tech = null;
  for (var i = 0; i < Math.min(lines.length, 10); i++) {
    var up = lines[i].split('\t').map(function (s) { return s.trim().toUpperCase(); });
    if (up.indexOf('CELL') >= 0 && up.indexOf('LAT') >= 0 && up.indexOf('LON') >= 0) {
      h = i; up.forEach(function (n, k) { if (!(n in idx)) idx[n] = k; });
      tech = 'NRARFCN' in idx ? '5G' : 'EARFCN_DL' in idx ? '4G' : 'UARFCN' in idx ? '3G' : null;
      break;
    }
  }
  if (h < 0 || !tech) throw new Error('Không đúng định dạng .CEL 3G, 4G hoặc 5G');
  // Vị trí từng cột chỉ tính một lần: file có gần chục nghìn dòng
  var col = function () { return [].filter.call(arguments, function (n) { return n in idx; }).map(function (n) { return idx[n]; }); };
  var K = { name: col('CELL'), lat: col('LAT'), lon: col('LON'), arfcn: col('EARFCN_DL', 'UARFCN', 'NRARFCN'), ssb: col('SSB'), node: col('ENODE_B', 'GNB_ID'), ci: col('CI', 'C-ID'), lac: col('TAC', 'LAC'), pci: col('PCI', 'SC'),
    az: col('ANT_DIRECTION'), bw: col('ANT_BEAM_WIDTH'), ant: col('ANTENNATYPE'), h: col('ANTENNAHIGH', 'ANT_HEIGHT'), tilt: col('ANT_TILT'), type: col('CELL_TYPE'), csht: col('MA CSHT'), site: col('TEN CSHT') };
  var f, g = function (k) { for (var a = 0; a < k.length; a++) { var q = f[k[a]]; if (q != null && (q = q.trim()) !== '') return q; } return ''; };
  var cells = [], skipped = 0;
  for (i = h + 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    f = lines[i].split('\t');
    var lat = num(g(K.lat)), lon = num(g(K.lon));
    if (lat == null || lon == null || Math.abs(lat) > 90 || Math.abs(lon) > 180 || (!lat && !lon)) { skipped++; continue; }
    var c = {
      tech: tech, name: g(K.name), lat: lat, lon: lon, arfcn: num(g(K.arfcn)), ssb: num(g(K.ssb)), node: num(g(K.node)), ci: num(g(K.ci)), lac: num(g(K.lac)),
      pci: num(g(K.pci)), az: num(g(K.az)), bw: num(g(K.bw)) || 60, ant: g(K.ant), h: num(g(K.h)), tilt: num(g(K.tilt)), type: g(K.type), csht: g(K.csht), site: g(K.site)
    };
    c.band = bandOf(tech, c.arfcn) || bandOf(tech, c.ssb);
    if (!c.band && tech === '4G') suyBang(c);
    cells.push(c);
  }
  if (!cells.length) throw new Error('File không có cell nào có toạ độ');
  return { tech: tech, cells: cells, skipped: skipped };
}

/* Cellfile trống EARFCN thì vẫn là trạm đang có, không được bỏ qua khi tính vùng phủ. Trạm VNP-4G phát L1800 (đơn vị đã xác nhận).
   Trạm khác suy theo số sau chữ M trong tên cell, quy tắc này đúng với mọi cell có EARFCN trong cellfile; suy: 1 để giao diện ghi rõ. */
function suyBang(c) {
  if (/iot|(^|-)NB/i.test(c.name)) return;
  if (/^VNP/i.test(c.name)) { c.band = 'L1800'; return; }
  var x = /[A-Z](\d)\d(?:[-_][A-Z]{3})?$/.exec(c.name); c.band = x && { 4: 'L900', 5: 'L2100' }[x[1]] || 'L1800'; c.suy = 1;
}
/* ---------- Hình học ---------- */
var R = 6371008.8, D = Math.PI / 180;
function dist(a, b) {
  var dp = (b.lat - a.lat) * D, dl = (b.lon - a.lon) * D;
  var s = Math.pow(Math.sin(dp / 2), 2) + Math.cos(a.lat * D) * Math.cos(b.lat * D) * Math.pow(Math.sin(dl / 2), 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}
function bearing(a, b) {
  var dl = (b.lon - a.lon) * D, p1 = a.lat * D, p2 = b.lat * D;
  return (Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) / D + 360) % 360;
}
function angDiff(a, b) { var d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }
function dest(p, brg, m) {
  var d = m / R, b = brg * D, p1 = p.lat * D, l1 = p.lon * D;
  var p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
  var l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return { lat: p2 / D, lon: l2 / D };
}

/* ---------- Tra cell ---------- */
function Index(cells) {
  this.cells = cells; this.id = {}; this.node = {}; this.code = {};
  var self = this;
  function add(m, k, c) { (m[k] = m[k] || []).push(c); }
  cells.forEach(function (c) {
    if (c.tech === '4G' && c.node != null) { if (c.ci != null) add(self.id, '4G|' + c.node + '|' + c.ci, c); add(self.node, '4G|' + c.node, c); }
    if (c.tech === '5G' && c.node != null) add(self.node, '5G|' + c.node, c);
    if (c.tech === '3G' && c.ci != null) add(self.id, '3G|' + c.lac + '|' + c.ci, c);
    if (c.pci != null) {
      if (c.tech === '5G') add(self.code, '5G|' + c.band + '|' + c.pci, c);
      else if (c.arfcn != null) add(self.code, c.tech + '|' + c.arfcn + '|' + c.pci, c);
    }
  });
}
function nearest(list, ref) {
  if (!ref) return list.length === 1 ? { c: list[0], d: null, amb: false } : null;
  var s = list.map(function (c) { return { c: c, d: dist(ref, c) }; }).sort(function (a, b) { return a.d - b.d; });
  var second = null;
  for (var i = 1; i < s.length; i++) if (dist(s[0].c, s[i].c) > 100) { second = s[i]; break; }
  return { c: s[0].c, d: s[0].d, amb: !!(second && second.d < s[0].d * 2) };
}
var TECH = { LTE: '4G', NR: '5G', WCDMA: '3G', GSM: '2G' };
var MAX_GUESS = 15000;

function foreign(m) { return m.mcc != null && m.mnc != null && (m.mcc + '' + m.mnc) !== HOME_PLMN; }

/* m: cell do máy đo được; pos: vị trí máy; anchor: cell neo 4G (nếu có).
   Trả về {cell, how, amb, siteOnly, diffs, reason} */
Index.prototype.match = function (m, pos, anchor, homeOnly) {
  var tech = TECH[m.r], self = this, list, n, out = { cell: null, how: null, amb: false, siteOnly: false, diffs: [], reason: null };
  if (tech === '2G') { out.reason = 'Đang ở 2G, cellfile không có dữ liệu 2G'; return out; }
  if (foreign(m) || homeOnly === false) { out.reason = 'Mạng khác VinaPhone, không có trong cellfile'; return out; }
  function pickId(l) {
    var p = l.filter(function (c) { return m.pci != null && c.pci === m.pci; });
    var q = p.length ? p : l;
    return (nearest(q, pos) || { c: q[0] }).c;
  }
  if (tech === '4G' && m.ci != null) {
    var enb = Math.floor(m.ci / 256), lc = m.ci % 256;
    list = self.id['4G|' + enb + '|' + lc];
    if (list) { out.cell = pickId(list); out.how = 'ECI'; }
    else if ((list = self.node['4G|' + enb])) { out.cell = pickId(list); out.how = 'eNodeB'; out.siteOnly = true; out.reason = 'Có trạm nhưng chưa có cell ' + lc + ' trong cellfile'; return out; }
    else { out.reason = 'Không có eNodeB ' + enb + ' trong cellfile'; return out; }
  } else if (tech === '3G' && m.ci != null) {
    var cid = m.ci % 65536;
    list = self.id['3G|' + m.tac + '|' + cid];
    if (list) { out.cell = pickId(list); out.how = 'LAC-CI'; }
    else { out.reason = 'Không có ' + (m.tac == null ? '' : 'LAC ' + m.tac + ', ') + 'CI ' + cid + ' trong cellfile'; return out; }
  } else if (tech === '5G' && m.ci != null) {
    for (var len = 22; len <= 32 && !out.cell; len++) {
      list = self.node['5G|' + Math.floor(m.ci / Math.pow(2, 36 - len))];
      if (list) list = list.filter(function (c) { return c.pci === m.pci; });
      if (list && list.length) { out.cell = pickId(list); out.how = 'NCI'; }
    }
  }
  if (!out.cell && m.pci != null) {           // không có ID: suy ra từ PCI/PSC + tần số
    if (tech === '5G') {
      var b = bandOf('5G', m.arfcn), bs = b ? [b] : ['NR700', 'NR3700', 'null'];
      list = []; bs.forEach(function (x) { list = list.concat(self.code['5G|' + x + '|' + m.pci] || []); });
      if (anchor && anchor.cell) {
        var co = list.filter(function (c) { return dist(c, anchor.cell) < 150; });
        if (co.length) { out.cell = co[0]; out.how = 'PCI, cùng trạm 4G'; }
      }
    } else list = m.arfcn != null ? self.code[tech + '|' + m.arfcn + '|' + m.pci] || [] : [];
    if (!out.cell && list.length) {
      n = nearest(list, pos || (anchor && anchor.cell));
      if (n && (n.d == null || n.d <= MAX_GUESS)) { out.cell = n.c; out.how = tech === '3G' ? 'PSC gần nhất' : 'PCI gần nhất'; out.amb = n.amb; }
    }
  }
  if (!out.cell) { out.reason = m.pci == null ? 'Máy chưa trả về Cell ID' : 'Không tìm thấy ' + (tech === '3G' ? 'PSC ' : 'PCI ') + m.pci + ' gần đây trong cellfile'; return out; }
  var c = out.cell;
  if (out.how === 'ECI' || out.how === 'LAC-CI') {
    if (m.pci != null && c.pci != null && m.pci !== c.pci) out.diffs.push((tech === '3G' ? 'PSC' : 'PCI') + ' đo ' + m.pci + ', cellfile ' + c.pci);
    if (m.arfcn != null && c.arfcn != null && m.arfcn !== c.arfcn) out.diffs.push('Tần số đo ' + m.arfcn + ', cellfile ' + c.arfcn);
    if (tech === '4G' && m.tac != null && c.lac && m.tac !== c.lac) out.diffs.push('TAC đo ' + m.tac + ', cellfile ' + c.lac);
  }
  return out;
};

function geometry(pos, c) {
  if (!pos || !c) return null;
  var d = dist(pos, c), g = { d: d, brg: bearing(pos, c), off: null, inBeam: null };
  if (c.az != null && d > 30) { g.off = angDiff(bearing(c, pos), c.az); g.inBeam = g.off <= c.bw; }
  return g;
}

/* ---------- Phân tích một mẫu đo thô từ máy ---------- */
/* lite: bỏ qua cell lân cận, dùng khi đọc lại log dài vì phần xuất và tổng hợp không cần tới. */
/* Máy trả về số vô lý (thường là 2147483647 khi không đo được) hoặc bỏ trống thì coi như không có số. */
var HOPLE = { rsrp: [-160, -20], ssRsrp: [-160, -20], dbm: [-160, -20], rssi: [-160, 0], rsrq: [-45, 25], snr: [-300, 500], pci: [0, 1007], psc: [0, 511], arfcn: [0, 3279165], ci: [0, 68719476735], tac: [0, 16777215], ta: [0, 65535] };
function sach(o) { for (var k in HOPLE) { var v = o[k], g = HOPLE[k]; o[k] = typeof v === 'number' && v >= g[0] && v <= g[1] ? v : null; } return o; }
function analyze(s, index, lite) {
  var pos = s.loc && isFinite(s.loc.lat) && isFinite(s.loc.lon) && (s.loc.lat || s.loc.lon) && Math.abs(s.loc.lat) <= 90 && Math.abs(s.loc.lon) <= 180 && s.loc.lat != null && s.loc.lon != null ? s.loc : null, op = s.net && s.net.op || null, home = !op || op === HOME_PLMN;
  var cells = (s.cells || []).filter(function (c) { return c && TECH[c.r]; }).map(function (c) {
    var o = {}; for (var k in c) o[k] = c[k]; sach(o);
    if (o.snr != null && Math.abs(o.snr) > 40) o.snr = o.snr / 10;   // vài máy trả về đơn vị 0,1 dB
    o.lvl = o.rsrp; o.tech = TECH[o.r]; o.band = bandOf(o.tech, o.arfcn);
    return o;
  });
  var opOk = function (c) { return !op || c.mcc == null || c.mnc == null || (c.mcc + '' + c.mnc) === op; };
  var reg = cells.filter(function (c) { return c.reg && opOk(c); });
  var pick = function (l) { return l.slice().sort(function (a, b) {
    return (b.st === 1) - (a.st === 1) || (b.ci != null) - (a.ci != null) || (b.lvl == null ? -999 : b.lvl) - (a.lvl == null ? -999 : a.lvl); })[0] || null; };
  // 5G NSA: cell NR là nhánh phụ, cell chính là 4G
  var main = pick(reg.filter(function (c) { return c.r !== 'NR'; }));
  var nrReg = pick(reg.filter(function (c) { return c.r === 'NR' && c.st !== 2; }));
  if (!main || (nrReg && nrReg.ci != null && s.net && s.net.type === 'NR')) main = nrReg || main;
  var sig = {}; (s.sig || []).forEach(function (x) { if (!x) return; x = sach(Object.assign({}, x)); if (!sig[x.r]) sig[x.r] = x; });
  if (main && main.lvl == null && sig[main.r]) { main.lvl = main.rsrp = sig[main.r].rsrp; if (main.rsrq == null) main.rsrq = sig[main.r].rsrq; }
  if (main && main.snr == null && sig[main.r] && sig[main.r].snr != null) main.snr = sig[main.r].snr;
  var out = { t: s.t, pos: pos, raw: s, main: main, m: null, g: null, nr: null, nrm: null, nrg: null, neigh: [], home: home };
  if (main) { out.m = index.match(main, pos, null, home); out.g = geometry(pos, out.m.cell); }
  if (!main || main.r === 'LTE') {
    var nsa = s.net && /NSA/.test(s.net.disp || '');
    var nr = pick(cells.filter(function (c) { return c.r === 'NR' && c.st === 2; }));
    if (!nr && (nsa || sig.NR)) nr = pick(cells.filter(function (c) { return c.r === 'NR'; }));
    if (!nr && sig.NR && sig.NR.rsrp != null) nr = { r: 'NR', tech: '5G', lvl: sig.NR.rsrp, rsrp: sig.NR.rsrp, rsrq: sig.NR.rsrq, snr: sig.NR.snr, pci: null, ci: null, arfcn: null };
    if (nr && sig.NR) { if (nr.lvl == null) nr.lvl = nr.rsrp = sig.NR.rsrp; if (nr.rsrq == null) nr.rsrq = sig.NR.rsrq; if (nr.snr == null) nr.snr = sig.NR.snr; }
    if (nr) { out.nr = nr; out.nrm = index.match(nr, pos, out.m, home); out.nrg = geometry(pos, out.nrm.cell); }
  }
  if (!lite) cells.forEach(function (c) {
    if (c === main || c === out.nr || !opOk(c) || (c.reg && c.st !== 2)) return;
    var m = index.match(c, pos, out.m, home);
    out.neigh.push({ c: c, m: m, g: geometry(pos, m.cell) });
  });
  out.neigh.sort(function (a, b) { return (b.c.lvl == null ? -999 : b.c.lvl) - (a.c.lvl == null ? -999 : a.c.lvl); });
  // Số đo của modem hoặc của màn hình Field Test đã cũ bao nhiêu giây khi ghi
  out.age = s.ft ? Math.max(0, Math.round((s.t - s.ft) / 1000)) : main && main.age != null ? main.age : null;
  return out;
}

/* ---------- Xuất kết quả ---------- */
function p2(n) { return (n < 10 ? '0' : '') + n; }
function stamp(t) { var d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()); }
function idText(m) {
  if (!m || m.ci == null) return '';
  if (m.r === 'LTE') return Math.floor(m.ci / 256) + '-' + (m.ci % 256);
  if (m.r === 'WCDMA') return String(m.ci % 65536);
  return String(m.ci);
}
var CSV_COLS = ['Thời gian', 'Vĩ độ', 'Kinh độ', 'Sai số GPS (m)', 'Tốc độ (km/h)', 'Mạng', 'PLMN', 'Băng tần', 'ARFCN', 'PCI/PSC', 'eNB-CI/CI', 'TAC/LAC',
  'RSRP/RSCP (dBm)', 'RSRQ/EcNo (dB)', 'SINR (dB)', 'TA', 'Tên cell', 'Mã CSHT', 'Tên CSHT', 'Cách tra', 'Khoảng cách (m)', 'Lệch hướng anten (°)', 'Sai lệch cellfile', 'Số đo cũ (giây)',
  '5G PCI', '5G ARFCN', '5G SS-RSRP', '5G SINR', '5G tên cell', '5G khoảng cách (m)', 'Người đo'];
function csvQ(v) {
  if (v == null) return '';
  v = String(v);
  if (/^[=+@]/.test(v)) v = "'" + v;
  return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}
function r1(v) { return v == null ? null : Math.round(v * 10) / 10; }
function toCsv(list, nguoi) {
  var rows = [CSV_COLS.map(csvQ).join(',')];
  list.forEach(function (a) {
    var p = a.pos || {}, c = a.main || {}, m = a.m || {}, k = m.cell || {}, n = a.nr || {}, nk = a.nrm && a.nrm.cell || {};
    rows.push([stamp(a.t), p.lat, p.lon, r1(p.acc), p.spd == null ? null : r1(p.spd * 3.6), c.tech ? c.tech + (a.nr ? '+5G' : '') : 'Mất sóng', c.mcc != null && c.mnc != null ? c.mcc + '' + c.mnc : null,
      c.band, c.arfcn, c.pci, idText(c), c.tac, c.lvl, c.rsrq, c.snr, c.ta, m.siteOnly ? '' : k.name, k.csht, k.site, m.how || m.reason,
      a.g ? Math.round(a.g.d) : null, a.g && !m.siteOnly && a.g.off != null ? Math.round(a.g.off) : null, (m.diffs || []).join('; '), a.age,
      n.pci, n.arfcn, n.lvl, n.snr, nk.name, a.nrg ? Math.round(a.nrg.d) : null, nguoi].map(csvQ).join(','));
  });
  return '\uFEFF' + rows.join('\r\n') + '\r\n';
}
function x(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function kmlCol(hex, a) { return (a || 'ff') + hex.slice(5, 7) + hex.slice(3, 5) + hex.slice(1, 3); }
function toKml(list, name, nguoi) {
  var o = ['<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>' + x(name) + '</name>' + (nguoi ? '<description>' + x('Người đo: ' + nguoi) + '</description>' : '')];
  CLASSES.concat([{ color: '#7b8794' }]).forEach(function (c, i) {
    o.push('<Style id="p' + i + '"><IconStyle><color>' + kmlCol(c.color) + '</color><scale>0.5</scale><Icon><href>http://maps.google.com/mapfiles/kml/shapes/shaded_dot.png</href></Icon></IconStyle><LabelStyle><scale>0</scale></LabelStyle></Style>' +
      '<Style id="l' + i + '"><LineStyle><color>' + kmlCol(c.color, '99') + '</color><width>1.5</width></LineStyle></Style>');
  });
  o.push('<Style id="s"><IconStyle><scale>0.9</scale><Icon><href>http://maps.google.com/mapfiles/kml/shapes/target.png</href></Icon></IconStyle></Style>');
  var pts = [], lines = [], sites = {};
  list.forEach(function (a) {
    if (!a.pos) return;
    var l = levelOf(a.main ? a.main.lvl : null), i = l.idx < 0 ? CLASSES.length : l.idx, c = a.main || {}, k = a.m && a.m.cell;
    var xy = a.pos.lon + ',' + a.pos.lat + ',0';
    pts.push('<Placemark><name>' + x(c.lvl == null ? 'Mất sóng' : c.lvl + ' dBm') + '</name><styleUrl>#p' + i + '</styleUrl><description>' +
      x([stamp(a.t), (c.tech || '') + ' ' + (c.band || ''), k && !a.m.siteOnly ? k.name : (a.m && a.m.reason) || '', 'PCI/PSC ' + (c.pci == null ? '-' : c.pci), 'RSRQ ' + (c.rsrq == null ? '-' : c.rsrq), 'SINR ' + (c.snr == null ? '-' : c.snr),
        a.g ? 'Cách trạm ' + Math.round(a.g.d) + ' m' : '', nguoi ? 'Người đo: ' + nguoi : ''].filter(Boolean).join('\n')) + '</description><Point><coordinates>' + xy + '</coordinates></Point></Placemark>');
    if (k) {
      lines.push('<Placemark><name>' + x(k.name) + '</name><styleUrl>#l' + i + '</styleUrl><LineString><tessellate>1</tessellate><coordinates>' + xy + ' ' + k.lon + ',' + k.lat + ',0</coordinates></LineString></Placemark>');
      sites[k.lat + ',' + k.lon] = k;
    }
  });
  o.push('<Folder><name>Điểm đo</name>' + pts.join('') + '</Folder><Folder><name>Đường nối tới cell phục vụ</name>' + lines.join('') + '</Folder><Folder><name>Trạm phục vụ</name>');
  Object.keys(sites).forEach(function (q) { var k = sites[q]; o.push('<Placemark><name>' + x(k.site || k.csht || k.name) + '</name><styleUrl>#s</styleUrl><Point><coordinates>' + k.lon + ',' + k.lat + ',0</coordinates></Point></Placemark>'); });
  o.push('</Folder></Document></kml>');
  return o.join('\n');
}
function summarize(list) {
  var s = { n: list.length, noSig: 0, avg: null, min: null, max: null, cls: CLASSES.map(function () { return 0; }), len: 0, cells: 0, changes: 0, diffs: {}, unknown: {}, t0: null, t1: null };
  var sum = 0, k = 0, prev = null, last = null, seen = {};
  list.forEach(function (a) {
    if (s.t0 == null) s.t0 = a.t; s.t1 = a.t;
    var v = a.main ? a.main.lvl : null;
    if (!a.main) s.noSig++;
    if (v != null) { sum += v; k++; s.cls[levelOf(v).idx]++; s.min = s.min == null ? v : Math.min(s.min, v); s.max = s.max == null ? v : Math.max(s.max, v); }
    if (a.pos && (a.pos.acc == null || a.pos.acc <= 50)) { if (prev) { var d = dist(prev, a.pos); if (d > 5) { s.len += d; prev = a.pos; } } else prev = a.pos; }
    if (a.main && a.main.ci != null) {
      var id = a.main.r + idText(a.main); if (last && id !== last) s.changes++; last = id;
      if (!seen[id]) { seen[id] = 1; s.cells++; }
      if (a.m.diffs.length && a.m.cell) s.diffs[a.m.cell.name] = a.m.diffs.join('; ');
      if (!a.m.cell || a.m.siteOnly) s.unknown[id] = a.m.reason;
    }
  });
  s.measured = k; if (k) s.avg = sum / k;
  return s;
}

/* ---------- Đọc chữ chụp từ màn hình Field Test của iPhone ----------
   Chữ nhận dạng có thể tách nhãn và số thành hai cột, nên ngoài việc tìm theo nhãn còn đối chiếu từng số với cellfile. */
/* Máy đọc chữ hay trả chữ Kirin giống hệt chữ Latinh (ТАС, РСІ, В3) và lẫn I với l. */
function fixOcr(text) {
  return String(text).replace(/[АВЕКМНОРСТХІЅ]/g, function (c) { return 'ABEKMHOPCTXIS'['АВЕКМНОРСТХІЅ'.indexOf(c)]; })
    .replace(/[аеорсхі]/g, function (c) { return 'aeopcxi'['аеорсхі'.indexOf(c)]; })
    .replace(/\b(cell)\s*[l1|]d\b/gi, '$1 Id').replace(/\bPC[l1|](?![A-Za-z])/g, 'PCI');
}
function parseFieldTest(text, index) {
  var t = fixOcr(text).replace(/[\u2212\u2013\u2014]/g, '-').replace(/\u00a0/g, ' ');
  function lab(re) { var m = t.match(new RegExp('(?:' + re + ')[\\s:=]{0,6}(-?\\d+(?:[.,]\\d+)?)(?![\\d])', 'i')); return m ? Number(m[1].replace(',', '.')) : null; }
  var nums = (t.match(/-?\d+(?:[.,]\d+)?/g) || []).map(function (x) { return Number(x.replace(',', '.')); });
  var ints = nums.filter(function (n) { return n >= 0 && Math.floor(n) === n; });
  var ci = lab('(?:^|[^a-z ])\\s*(?:serving\\s+)?cell\\s*id(?:entity)?'), known = null;
  function find(n) { var l = index && index.id['4G|' + Math.floor(n / 256) + '|' + n % 256]; return l ? l[0] : null; }
  if (ci != null && ci < 1000) ci = null;                     // đó là PCI, không phải Cell Identity
  if (ci != null) known = find(ci);
  for (var i = 0; i < ints.length && !known; i++) if (ints[i] > 65536 && ints[i] < 268435456 && (known = find(ints[i]))) ci = ints[i];
  var c = { reg: true, st: 1, mcc: '452', mnc: '02' }, pci = lab('physical\\s*cell\\s*id(?:entity)?|\\bPCI'), tac = lab('\\bTAC|tracking\\s*area\\s*code'), arf = lab('(?:DL\\s*)?(?:E|NR[- ]?)?ARFCN(?:\\s*DL)?');
  c.r = (ci != null && ci >= 268435456) || (ci == null && /NR-?ARFCN|\b5G\b/i.test(t)) ? 'NR' : 'LTE';
  if (known) {
    if (pci == null && ints.indexOf(known.pci) >= 0) pci = known.pci;
    if (tac == null && known.lac && ints.indexOf(known.lac) >= 0) tac = known.lac;
    if (arf == null && known.arfcn && ints.indexOf(known.arfcn) >= 0) arf = known.arfcn;
  }
  var rsrp = lab('RSRP'); if (rsrp == null || rsrp > -30 || rsrp < -150) rsrp = nums.filter(function (n) { return n <= -44 && n >= -144; })[0];
  var rsrq = lab('RSRQ'), snr = lab('SINR|SNR');
  if (snr == null) { var sm = t.match(/-\d+(?:[.,]\d+)?\s*dBm\s+(-?\d{1,2}[.,]\d+)(?!\s*(?:dBm|MHz))/i); if (sm) snr = Number(sm[1].replace(',', '.')); }   // số tách cột: SNR nằm ngay sau RSRP
  if (ci != null) c.ci = ci; if (pci != null && pci >= 0 && pci <= 1007) c.pci = pci; if (tac != null && tac >= 0) c.tac = tac; if (arf != null && arf >= 0) c.arfcn = arf;
  if (rsrp != null) c.rsrp = Math.round(rsrp); if (rsrq != null && rsrq < 0) c.rsrq = rsrq; if (snr != null) c.snr = snr;
  return c.ci != null || (c.pci != null && c.arfcn != null) ? c : null;
}
/* File do Phím tắt ghi: mỗi lần đo là một dòng "@@giờ;vĩ độ;kinh độ" rồi tới chữ của màn hình Field Test. */
function parseShortcutLog(text, index) {
  var out = [], bad = 0;
  String(text).split(/^\s*@@/m).slice(1).forEach(function (b) {
    var k = b.indexOf('\n'), h = (k < 0 ? b : b.slice(0, k)).split(';').map(function (x) { return x.trim(); }), t = Date.parse(h[0]);
    var la = Number((h[1] || '').replace(',', '.')), lo = Number((h[2] || '').replace(',', '.')), c = parseFieldTest(k < 0 ? '' : b.slice(k), index);
    if (isNaN(t)) { bad++; return; }
    if (!c) bad++;
    var s = { t: t, net: { op: '45202', opName: 'VinaPhone', disp: '', type: c ? c.r : '' }, cells: c ? [c] : [], sig: [] };
    if (la && lo && Math.abs(la) <= 90 && Math.abs(lo) <= 180) s.loc = { lat: la, lon: lo, src: 'gps' };
    if (c) out.push(s);
  });
  return { samples: out, bad: bad };
}

root.Core = { fixOcr: fixOcr, parseFieldTest: parseFieldTest, parseShortcutLog: parseShortcutLog, parseCel: parseCel, Index: Index, analyze: analyze, dist: dist, bearing: bearing, dest: dest, angDiff: angDiff, geometry: geometry,
  levelOf: levelOf, Bao: Bao, LOI: LOI, DOC: DOC, noiseOf: noiseOf, interference: interference, QC: QC, CLASSES: CLASSES, bandOf: bandOf, toCsv: toCsv, toKml: toKml, summarize: summarize, idText: idText, stamp: stamp, esc: x };
if (typeof module !== 'undefined') module.exports = root.Core;
})(typeof window !== 'undefined' ? window : globalThis);
