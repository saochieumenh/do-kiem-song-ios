(function () {
'use strict';
var C = window.Core, Trail = window.Trail, N = window.Native, $ = function (i) { return document.getElementById(i); }, E = C.esc;
var S = { index: null, cells: [], sites: [], counts: {}, last: null, trail: [], hist: [], target: null, rec: null, viewLog: null, lastCell: null, fitted: false };
var P = load('prefs', { nb: true, follow: true, sub: -1, period: 2, tile: 'none', url: '', awake: true, am: true, show: { '3G': false, '4G': true, '5G': true } });
if (P.v !== 2) { P.v = 2; if (P.tile === 'osm') P.tile = 'none'; }      // từ bản này, bản đồ cả nước có sẵn trong máy là mặc định
var SRC = load('src', {});
function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); for (var a in v) d[a] = v[a]; } catch (e) { } return d; }
function save() { try { localStorage.setItem('prefs', JSON.stringify(P)); localStorage.setItem('src', JSON.stringify(SRC)); } catch (e) { toast('Bộ nhớ đầy, chưa lưu được cài đặt'); } }
function toast(t) { var e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { e.hidden = true; }, 3500); }
function km(m) { return m == null ? '-' : m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(2).replace('.', ',') + ' km'; }
function v(a, u) { return a == null ? '-' : a + (u || ''); }
var HUONG = ['Bắc', 'Đông Bắc', 'Đông', 'Đông Nam', 'Nam', 'Tây Nam', 'Tây', 'Tây Bắc'];
function huong(b) { return HUONG[Math.round(b / 45) % 8]; }

/* ================= Bản đồ ================= */
var map = L.map('map', { zoomControl: false, preferCanvas: true, maxZoom: 20 }).setView([13.95, 108.4], 9);
map.attributionControl.setPrefix(false);
var canvas = L.canvas({ padding: 0.3 }), svg;
map.createPane('live').style.zIndex = 450;           // đường nối nằm trên lớp trạm, không chặn thao tác bấm vào trạm
map.getPane('live').style.pointerEvents = 'none';
svg = L.svg({ padding: 0.3, pane: 'live' });
var gSites = L.layerGroup().addTo(map), gLine = L.layerGroup().addTo(map), gMe = L.layerGroup().addTo(map);
map.createPane('trail').style.zIndex = 455;       // điểm đo nằm trên tuyến gợi ý và đường nối
map.getPane('trail').style.pointerEvents = 'none';
var trail = new Trail().addTo(map);
map.createPane('labels').style.zIndex = 250; map.getPane('labels').style.pointerEvents = 'none';
var tiles = null, base = new BaseMap().addTo(map), names = new BaseLabels();
/* Bản đồ trong máy luôn nằm dưới; bản đồ trực tuyến phủ lên trên khi có mạng. */
function showNames(on) { if (on) names.addTo(map); else map.removeLayer(names); }
function setTiles() {
  if (tiles) map.removeLayer(tiles); tiles = null; showNames(true);
  if (P.tile === 'none' || (P.tile === 'url' && !/^https:\/\/.+\{z\}/.test(P.url))) return;
  var u = N.tileUrl ? N.tileUrl(P.tile, P.url) : '/tile/' + P.tile + '/{z}/{x}/{y}?v=' + encodeURIComponent(P.tile === 'url' ? P.url : '');
  tiles = L.tileLayer(u, { maxNativeZoom: 19, maxZoom: 20, zIndex: 2 });
  var good = 0, bad = 0;
  tiles.on('loading', function () { good = bad = 0; }).on('tileload', function () { good++; }).on('tileerror', function () { bad++; })
    .on('load', function () { showNames(bad > 0 || !good); });      // thiếu mảnh trực tuyến thì hiện địa danh của bản đồ trong máy
  tiles.addTo(map);
}
function readFile(p) { return N.readFile ? N.readFile(p) : fetch('/' + p).then(function (r) { if (!r.ok) throw new Error('Không đọc được dữ liệu'); return r.text(); }); }
var RAD = { 'U900': 1.25, 'L700': 1.3, 'L900': 1.2, 'NR700': 1.35, 'L1800': 0.95, 'L2100': 0.75, 'U2100': 0.8, 'NR3700': 0.6 };
var COL = { '3G': '#8a5a00', '4G': '#0b5cab', '5G': '#7a2fb5' };
function sectorPts(c, r) {
  var o = [[c.lat, c.lon]], h = (c.bw || 60) / 2, k;
  for (k = -h; k <= h + 0.1; k += h / 4) { var p = C.dest(c, c.az + k, r); o.push([p.lat, p.lon]); }
  return o;
}
function baseR() { var mpp = 156543 * Math.cos(map.getCenter().lat * Math.PI / 180) / Math.pow(2, map.getZoom()); return Math.min(Math.max(mpp * 34, 60), 700); }
function buildSites() {
  var m = {};
  S.cells.forEach(function (c) {
    var k = c.lat.toFixed(4) + ',' + c.lon.toFixed(4);
    (m[k] = m[k] || { lat: c.lat, lon: c.lon, cells: [] }).cells.push(c);
  });
  S.sites = Object.keys(m).map(function (k) { return m[k]; });
}
var drawn = null;                 // vùng và mức phóng đã vẽ trạm: kéo bản đồ trong vùng này thì không vẽ lại
function hien(t) { return S.lop ? t === S.lop : P.show[t]; }      // đang xem điểm đen thì chỉ hiện lớp 4G
function drawSites(moved) {
  var z = map.getZoom(); if (moved && drawn && drawn.z === z && drawn.b.contains(map.getBounds())) return;
  gSites.clearLayers();
  var b = map.getBounds().pad(0.4), r = baseR(), n = 0; drawn = { z: z, b: b };
  var vis = S.sites.filter(function (s) { return b.contains([s.lat, s.lon]) && s.cells.some(function (c) { return hien(c.tech); }); });
  vis.forEach(function (s) {
    if (z >= 13) {
      var seen = {};
      s.cells.filter(function (c) { return hien(c.tech); }).sort(function (a, b) { return (RAD[b.band] || 1) - (RAD[a.band] || 1); }).forEach(function (c) {
        var q = c.band + '|' + c.az; if (c.az == null || seen[q]) return; seen[q] = 1;
        L.polygon(sectorPts(c, r * (RAD[c.band] || 1)), { renderer: canvas, color: COL[c.tech], weight: 1.2, fillColor: COL[c.tech], fillOpacity: 0.1 }).on('click', function (e) { L.DomEvent.stop(e); tap(e) || chamCanh(s, c, e); }).addTo(gSites);
      });
    }
    var dot = L.circleMarker([s.lat, s.lon], { renderer: canvas, radius: z >= 13 ? 4 : z >= 11 ? 3 : 2, color: '#fff', weight: z >= 11 ? 1 : 0, fillColor: '#14212e', fillOpacity: 0.9 }).on('click', function (e) { L.DomEvent.stop(e); tap(e) || siteSheet(s); }).addTo(gSites);
    if (z >= 14 && n++ < 60) dot.bindTooltip(E(shortName(s.cells[0])), { permanent: true, interactive: true, direction: 'bottom', offset: [0, 4], className: 'sn' }).getTooltip().on('click', function (e) { L.DomEvent.stop(e); tap(e) || siteSheet(s); });
  });
}
/* Chạm vào cánh sóng: chỉ mở cell đó. Nhiều cánh chồng nhau thì mở cánh nằm trên cùng, các cell còn lại có nút để đổi. Sát tâm trạm thì mở cả trạm. */
function chamCanh(s, c, e) {
  if (e.containerPoint.distanceTo(map.latLngToContainerPoint([s.lat, s.lon])) < 16) { siteSheet(s); return; }
  var t = { lat: e.latlng.lat, lon: e.latlng.lng }, r = baseR();
  var l = s.cells.filter(function (k) {
    if (!hien(k.tech) || k.az == null) return false; if (k === c) return true;
    return Math.abs((C.bearing(k, t) - k.az + 540) % 360 - 180) <= (k.bw || 60) / 2 && C.dist(k, t) <= r * (RAD[k.band] || 1);
  }).sort(function (a, b) { return (a === c ? 0 : RAD[a.band] || 1) - (b === c ? 0 : RAD[b.band] || 1); });
  cellSheet(s, c, l);
}
function cao(d) { return Math.abs(d) < 2 ? 'ngang với' : (d > 0 ? 'cao hơn ' : 'thấp hơn ') + Math.abs(d) + ' m so với'; }      // chênh cao so với chân trạm
function shortName(c) { return c.name.replace(/^[345]G[-_]/i, '').replace(/[-_][A-Z]{3}$/, '').replace(/[A-Z]\d\d$/, ''); }
map.on('moveend', function () { drawSites(true); });
map.on('dragstart', function () { P.follow = false; $('bMe').classList.remove('on'); });
function tap(e) { var p = trail.hit(e.originalEvent ? map.mouseEventToContainerPoint(e.originalEvent) : e.containerPoint); if (p) pointSheet(p.a || C.analyze(JSON.parse(p.s), S.index, true)); return !!p; }
map.on('click', function (e) { tap(e) || closeSheet(); });

function drawLink(pos, m, g, lvl, tag, thin, o) {
  o = o || gLine;
  var c = m.cell, col = C.levelOf(lvl).color, a = [pos.lat, pos.lon], b = [c.lat, c.lon];
  if (thin) { L.polyline([a, b], { renderer: svg, color: '#14212e', weight: 1.6, opacity: 0.55, dashArray: '4 6', interactive: false }).addTo(o); return; }
  if (c.az != null && !m.siteOnly) L.polygon(sectorPts(c, baseR() * (RAD[c.band] || 1) * 1.15), { renderer: svg, color: col, weight: 3, fillColor: col, fillOpacity: 0.35, interactive: false }).addTo(o);
  L.polyline([a, b], { renderer: svg, color: '#fff', weight: 9, opacity: 0.9, interactive: false }).addTo(o);
  L.polyline([a, b], { renderer: svg, color: col, weight: 5, interactive: false }).addTo(o);
  L.polyline([a, b], { renderer: svg, color: '#fff', weight: 3, className: 'flow', interactive: false }).addTo(o);
  L.circleMarker(b, { renderer: svg, radius: 7, color: '#fff', weight: 2, fillColor: col, fillOpacity: 1, interactive: false }).addTo(o);
  if (map.latLngToContainerPoint(a).distanceTo(map.latLngToContainerPoint(b)) < 130) return;   // đường quá ngắn: số liệu đã có ở thẻ phía trên
  var t = L.tooltip({ permanent: true, direction: 'center', className: 'lb' }).setLatLng([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]).setContent(E((tag ? tag + ' · ' : '') + km(g.d) + ' · ' + v(lvl, ' dBm')));
  t.addTo(o); t.getElement().style.borderColor = col;
}
var liveKey = '';
function drawLive() {
  var a = S.last, pos = a && a.pos, id = function (m, c) { return m && m.cell ? m.cell.name + m.cell.lat + m.siteOnly + (c ? c.lvl : '') : ''; };
  // Đứng yên và số đo không đổi thì giữ nguyên hình đang vẽ
  var xem = !!S.viewLog, key = !pos ? '' : [xem, pos.lat.toFixed(5), pos.lon.toFixed(5), Math.round(pos.acc || 0), map.getZoom(), id(a.m, a.main), id(a.nrm, a.nr), P.nb && a.neigh.map(function (x) { return id(x.m); }), S.target && S.target.lat + ',' + S.target.lon].join('|');
  if (key && key === liveKey) return; liveKey = key;
  gLine.clearLayers(); gMe.clearLayers(); if (!pos) return;
  var ll = [pos.lat, pos.lon];
  if (!xem && P.nb && a.neigh) {
    var done = {}, n = 0;
    a.neigh.forEach(function (x) { if (n >= 4 || !x.m.cell) return; var k = x.m.cell.lat + ',' + x.m.cell.lon; if (done[k] || (a.m && a.m.cell && C.dist(a.m.cell, x.m.cell) < 100)) return; done[k] = 1; n++; drawLink(pos, x.m, x.g, x.c.lvl, '', true); });
  }
  var same = a.nrm && a.nrm.cell && a.m && a.m.cell && C.dist(a.nrm.cell, a.m.cell) < 150;
  if (!xem && a.nrm && a.nrm.cell && !same) drawLink(pos, a.nrm, a.nrg, a.nr.lvl, '5G');
  if (!xem && a.m && a.m.cell) drawLink(pos, a.m, a.g, a.main.lvl, a.main.tech + (same ? '+5G' : ''));
  if (S.target) L.polyline([ll, [S.target.lat, S.target.lon]], { renderer: svg, color: '#0b5cab', weight: 3, dashArray: '10 7', interactive: false }).addTo(gLine);
  if (pos.acc) L.circle(ll, { renderer: svg, radius: pos.acc, color: '#0b5cab', weight: 1, fillOpacity: 0.08, interactive: false }).addTo(gMe);
  L.circleMarker(ll, { renderer: svg, radius: 8, color: '#fff', weight: 3, fillColor: '#0b5cab', fillOpacity: 1, interactive: false }).addTo(gMe);
}
/* Điểm đang xem: vẽ đường nối từ điểm đo tới cell phục vụ lúc đó, tạm ẩn đường nối của vị trí hiện tại cho khỏi lẫn. */
var gChon = L.layerGroup().addTo(map), chon = null, cellXem = null;
function veChon() {
  gChon.clearLayers(); var a = chon;
  if (cellXem) L.polygon(sectorPts(cellXem, baseR() * (RAD[cellXem.band] || 1)), { renderer: svg, color: COL[cellXem.tech], weight: 4, fillColor: COL[cellXem.tech], fillOpacity: 0.35, interactive: false }).addTo(gChon);
  if (!a || !a.pos) return;
  var same = a.nrm && a.nrm.cell && a.m && a.m.cell && C.dist(a.nrm.cell, a.m.cell) < 150;
  if (a.nrm && a.nrm.cell && !same) drawLink(a.pos, a.nrm, a.nrg, a.nr.lvl, '5G', false, gChon);
  if (a.m && a.m.cell) drawLink(a.pos, a.m, a.g, a.main.lvl, a.main.tech + (same ? '+5G' : ''), false, gChon);
  L.circleMarker([a.pos.lat, a.pos.lon], { renderer: svg, radius: 9, color: '#14212e', weight: 3, fillColor: C.levelOf(a.main ? a.main.lvl : null).color, fillOpacity: 1, interactive: false }).addTo(gChon);
}
map.on('zoomend', veChon);
/* Trạm nằm khuất hoặc bị bảng che thì thu bản đồ cho thấy cả hai đầu, đường nối quá ngắn thì phóng to, đóng bảng thì trả lại chỗ cũ. */
function xemChon(a) {
  if (!a.pos) return null; var cu = null, z = map.getZoom(), tam = map.getCenter();
  chon = a; map.removeLayer(gLine);
  var top = $('card').offsetTop + $('card').offsetHeight + 14, day = $('sheet').offsetHeight + 16, q = map.getSize();
  var l = [[a.pos.lat, a.pos.lon]]; [a.m, a.nrm].forEach(function (m) { if (m && m.cell) l.push([m.cell.lat, m.cell.lon]); });
  var P2 = l.map(function (x) { return map.latLngToContainerPoint(x); }), ngan = l.length > 1 && z < 17 && P2.every(function (p) { return p.distanceTo(P2[0]) < 60; });
  if (q.y - top - day > 60 && (ngan || P2.some(function (p) { return p.x < 20 || p.x > q.x - 20 || p.y < top || p.y > q.y - day; }))) {
    map.fitBounds(l, { paddingTopLeft: [40, top], paddingBottomRight: [40, day], maxZoom: ngan ? 17 : z, animate: false }); cu = [map.getCenter(), map.getZoom()];
  }
  veChon();
  return function () {
    chon = null; gChon.clearLayers(); gLine.addTo(map);
    if (cu && map.getZoom() === cu[1] && map.getCenter().equals(cu[0], 1e-7)) map.setView(tam, z, { animate: false });
  };
}
/* Một điểm trên vết đo. Log đọc lại chỉ giữ dòng gốc (s), khi bấm vào điểm mới phân tích để đỡ tốn bộ nhớ. */
function pointOf(a, line) {
  var p = a.pos, k = a.m && a.m.cell; if (!p) return null;
  return { lat: p.lat, lon: p.lon, i: a.main ? C.levelOf(a.main.lvl).idx : -2, j: a.main ? C.noiseOf(a.main).idx : -2, to: k ? [k.lat, k.lon] : null, s: line, a: line ? null : a };
}
function fit() {
  var a = S.last; if (!a || !a.pos) { toast('Chưa có vị trí GPS'); return; }
  var pts = [[a.pos.lat, a.pos.lon]], c = S.target || (a.m && a.m.cell); if (c) pts.push([c.lat, c.lon]);
  if (pts.length < 2) map.setView(pts[0], 15);
  else map.fitBounds(pts, { paddingTopLeft: [70, 170], paddingBottomRight: [80, 110], maxZoom: 16 });
}

/* ================= Nhận mẫu đo ================= */
window.onSample = function (raw) {
  if (!S.index) return;
  var a = C.analyze(raw, S.index), first = !S.last || !S.last.pos; S.last = a;
  S.hist.push({ t: a.t, q: a.main ? C.noiseOf(a.main).v : null, v: a.main ? a.main.lvl : null, n: a.nr ? a.nr.lvl : null }); while (S.hist.length && S.hist[0].t < a.t - 180000) S.hist.shift();
  var id = a.main ? a.main.r + C.idText(a.main) : null;
  var ghi = false;      // mẫu này có được ghi vào log không: iPhone chưa đọc được số mới thì không ghi
  if (S.rec) ghi = !S.rec.sync && (raw.recN == null || raw.recN > S.rec.n);
  if (S.rec && !S.viewLog) { var rn = raw.recN == null ? S.rec.n + 1 : raw.recN; if (S.rec.sync) S.rec.miss = true; else if (rn > S.rec.n) { trail.add(pointOf(a)); S.rec.drawn++; } S.rec.n = rn; }
  drawLive();
  if (a.pos) {
    if (first && !S.viewLog) fit();
    else if (P.follow && !S.viewLog && !chon) {
      if (id && S.lastCell && id !== S.lastCell && a.m && a.m.cell) fit();
      else if (!map.getBounds().pad(-0.2).contains([a.pos.lat, a.pos.lon])) map.panTo([a.pos.lat, a.pos.lon]);
    }
  }
  if (id && S.lastCell && id !== S.lastCell) toast('Đổi cell: ' + (a.m.cell && !a.m.siteOnly ? a.m.cell.name : (C.idText(a.main) || (a.main.pci == null ? 'chưa rõ' : 'PCI ' + a.main.pci))));
  if (id) S.lastCell = id;
  var kb = canh.mau(a, N.manual); if (kb && S.rec && !S.viewLog) bao(kb);
  pa.sample(a, ghi); phieu.mau(a); renderCard(); renderHome(); if ($('p-sig').classList.contains('on')) renderSig();
  renderRec();
};
/* Âm báo: phát giọng nam thu sẵn (thư mục giong). iPhone do phần lõi phát, vì công tắc im lặng chặn tiếng của trang.
   Android và bản web phát ngay tại đây; không phát được thì nhờ giọng của máy, cuối cùng là kêu bíp. */
var canh = new C.Bao(), loa = null, giong = {};
function moLoa() { try { loa = loa || new (window.AudioContext || window.webkitAudioContext)(); if (loa.state !== 'running') loa.resume(); } catch (e) { } }
if (!N.auto) document.addEventListener('click', moLoa, true);      // trình duyệt chỉ cho phát tiếng sau lần chạm đầu tiên
function phat(k) {
  if (N.auto) return Promise.reject(); moLoa(); if (!loa || loa.state !== 'running') return Promise.reject();
  giong[k] = giong[k] || fetch('giong/' + k + '.mp3').then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(function (b) { return new Promise(function (ok, hong) { loa.decodeAudioData(b, ok, hong); }); });
  giong[k].catch(function () { delete giong[k]; });
  return giong[k].then(function (b) { var s = loa.createBufferSource(); s.buffer = b; s.connect(loa.destination); s.start(); });
}
function bao(k) { if (P.am) phat(k).catch(function () { baoMay(k); }); }
function baoMay(k) {
  if (N.bao && N.bao(k, C.DOC[k]) !== false) return;
  try {
    var g = window.speechSynthesis && speechSynthesis.getVoices().filter(function (x) { return /^vi/i.test(x.lang); })[0];
    if (g) { var u = new SpeechSynthesisUtterance(C.DOC[k]); u.voice = g; u.lang = g.lang; speechSynthesis.speak(u); return; }
    loa = loa || new (window.AudioContext || window.webkitAudioContext)(); if (loa.resume) loa.resume();
    ({ mat: [440, 330, 330], co: [440, 660], doi: [880], du: [660, 660, 880], phieu: [660, 880] })[k].forEach(function (f, i) { var o = loa.createOscillator(), v = loa.createGain(), t = loa.currentTime + i * 0.22; o.frequency.value = f; v.gain.setValueAtTime(0.35, t); v.gain.exponentialRampToValueAtTime(0.001, t + 0.18); o.connect(v); v.connect(loa.destination); o.start(t); o.stop(t + 0.2); });
  } catch (e) { }
}
function title(a) {
  if (N.manual && (!a || !a.main)) return N.auto ? 'Bấm Bắt đầu đo để đọc cell' : 'Bấm Nhập cell để nối đường tới trạm';
  if (!a) return 'Đang chờ tín hiệu từ máy';
  if (!a.main) return 'Không bắt được sóng di động';
  if (a.m.cell) return a.m.siteOnly ? 'Trạm ' + (a.m.cell.site || a.m.cell.csht || shortName(a.m.cell)) : a.m.cell.name;
  return a.main.r === 'LTE' && a.main.ci != null ? 'eNodeB-CI ' + C.idText(a.main) : a.main.tech + (a.main.pci != null ? ' PCI/PSC ' + a.main.pci : '');
}
function beam(a) { return a.g && a.g.off != null && !a.m.siteOnly ? (a.g.inBeam ? 'trong búp sóng' : 'ngoài búp sóng') + ', lệch ' + Math.round(a.g.off) + '°' : ''; }
function notes(a) {
  var o = []; if (!a || !a.main) return o;
  if (a.raw.ft) { var ag = Math.round((a.t - a.raw.ft) / 1000); o.push('Đọc từ Field Test lúc ' + C.stamp(a.raw.ft).slice(11) + (ag > 15 ? ', chưa có số mới' : '')); }
  if (a.raw.manual) o.push('Cell nhập tay lúc ' + C.stamp(a.raw.manual).slice(11, 16));
  if (a.m.reason) o.push(a.m.reason);
  if (a.m.diffs.length) o.push('Khác cellfile: ' + a.m.diffs.join('; '));
  if (a.m.cell && /gần nhất/.test(a.m.how)) o.push('Suy ra từ ' + a.m.how + (a.m.amb ? ', có thể nhầm trạm' : ''));
  if (a.g && a.g.d > 35000) o.push('Trạm cách quá 35 km, nên kiểm tra lại toạ độ hoặc ID trong cellfile');
  return o;
}
function renderCard() {
  var a = S.last, m = a && a.main, l = C.levelOf(m ? m.lvl : null), h = '';
  h += '<div class="v" style="background:' + (l.idx === 2 ? '#a87c00' : l.idx === 1 ? '#2f8a12' : l.idx === 3 ? '#c4530a' : l.color) + '"><b>' + (m && m.lvl != null ? m.lvl : '-') + '</b><span>dBm ' + (m ? (m.r === 'WCDMA' ? 'RSCP' : 'RSRP') : '') + '</span></div><div><div class="n">' + E(title(a)) + '</div>';
  if (m) {
    h += '<div class="d">' + E([m.tech + (m.band ? ' ' + m.band : ''), (m.r === 'WCDMA' ? 'PSC ' : 'PCI ') + v(m.pci), m.r === 'LTE' ? 'SINR ' + v(m.snr) : '', m.rsrq != null && (P.nhieu || m.snr == null) ? (m.r === 'WCDMA' ? 'Ec/No ' : 'RSRQ ') + m.rsrq : ''].filter(Boolean).join(' · ')) + '</div>';
    if (a.g) h += '<div class="d">' + E('Cách ' + km(a.g.d) + ' về hướng ' + huong(a.g.brg) + (beam(a) ? ', ' + beam(a) : '')) + '</div>';
    var nh = C.interference(a); if (nh.q.idx >= 0 && (P.nhieu || nh.bad)) h += '<div class="d nh"><i style="background:' + nh.q.color + '"></i><b>' + E(nh.q.label) + '</b> ' + E(nh.text) + '</div>';
    notes(a).forEach(function (n) { h += '<div class="d alert">' + E(n) + '</div>'; });
  }
  h += '</div>';
  if (a && a.nr) h += '<div class="nr"><b>5G</b> ' + E([a.nrm.cell ? a.nrm.cell.name : 'chưa xác định được cell', v(a.nr.lvl, ' dBm'), a.nr.pci != null ? 'PCI ' + a.nr.pci : '', a.nrg ? km(a.nrg.d) : ''].filter(Boolean).join(' · ')) + '</div>';
  $('card').innerHTML = h;
}
var daMo = false, dangGhi = false;
window.onStatus = function (s) {
  var w = $('warn'), t = '', b = '';
  if (N.manual) s.fine = s.fine !== false;
  if (!s.fine) { t = 'App cần quyền Vị trí chính xác để đọc cell và GPS.'; b = 'Cấp quyền'; }
  else if (!s.locOn) { t = 'Định vị đang tắt nên Android không trả về thông tin cell.'; b = 'Bật định vị'; }
  w.hidden = !t; w.innerHTML = t ? E(t) + '<button>' + b + '</button>' : '';
  if (t) w.querySelector('button').onclick = function () { N.fixStatus(); };
  S.sims = s.sims || []; if ($('p-set').classList.contains('on')) renderSet();
  S.live = !!s.live; S.tam = !!s.tam;
  if ((s.rec || '') !== (S.rec ? S.rec.name : '')) S.rec = s.rec ? { name: s.rec, n: s.recN || 0, t: s.recT || Date.now(), drawn: 0 } : null;
  if (s.rec) { ganNguoi(s.rec); pa.theo(s.rec); } if (dangGhi && !S.rec) setTimeout(logT.day, 1500); dangGhi = !!S.rec;
  if (!daMo) { daMo = true; if (S.rec) page('map'); }       // mở lại app khi đang ghi: vào thẳng bản đồ
  renderRec(); var hw = $('hwarn'); hw.hidden = !t; hw.innerHTML = w.innerHTML; if (t) hw.querySelector('button').onclick = function () { N.fixStatus(); };
};

/* ================= Thông số ================= */
function renderSig() {
  var a = S.last, m = a && a.main, l = C.levelOf(m ? m.lvl : null), pc = m && m.lvl != null ? Math.max(2, Math.min(100, (m.lvl + 130) / 70 * 100)) : 0;
  var net = a && a.raw.net || {};
  var h = '<div class="big"><div class="q" style="background:conic-gradient(' + l.color + ' ' + pc + '%,#dbe2e8 0)"><b>' + (m && m.lvl != null ? m.lvl : '-') + '</b><span>dBm</span></div><div class="t"><b>' + E(title(a)) + '</b><div class="sub">' + E(l.label + (net.opName ? ' · ' + net.opName : '') + (net.op ? ' (' + net.op + ')' : '')) + '</div>' +
    (a ? notes(a).map(function (n) { return '<div class="sub alert">' + E(n) + '</div>'; }).join('') : '') + '</div></div>';
  function grid(r) { return '<div class="g">' + r.map(function (x) { return '<div><span>' + E(x[0]) + '</span><b>' + E(v(x[1])) + '</b></div>'; }).join('') + '</div>'; }
  if (m) {
    var nh = C.interference(a), nq = nh.q;
    h += '<div class="box nbox"><div class="nd"><b>Nhiễu</b><span style="color:' + (nq.idx === 2 ? '#8a6500' : nq.color) + '">' + E(nq.label + (nq.v == null ? '' : ', ' + nq.name + ' ' + v(nq.v) + ' dB')) + '</span></div><div class="nt">' + C.CLASSES.slice().reverse().map(function (c, i) { return '<i style="background:' + c.color + '" class="' + (nq.idx === 4 - i ? 'on' : '') + '"></i>'; }).join('') + '</div><p class="sub">' + E(nh.text) + '</p></div>';
    var lte = m.r === 'LTE', w = m.r === 'WCDMA', k = !a.m.siteOnly && a.m.cell || {};
    h += grid([[w ? 'EcNo (dB)' : 'RSRQ (dB)', m.rsrq], ['SINR (dB)', m.snr], ['RSSI (dBm)', m.rssi], [w ? 'PSC' : 'PCI', m.pci], [w ? 'UARFCN' : m.r === 'NR' ? 'NR-ARFCN' : 'EARFCN', m.arfcn], ['Băng tần', m.band],
      [lte ? 'eNodeB ID' : m.r === 'NR' ? 'NCI' : 'CI', m.ci == null ? null : lte ? Math.floor(m.ci / 256) : w ? m.ci % 65536 : m.ci], [lte ? 'Cell ID' : 'Cách tra', lte ? (m.ci == null ? null : m.ci % 256) : a.m.how], [w ? 'LAC' : 'TAC', m.tac],
      ['Khoảng cách', a.g ? km(a.g.d) : null], ['Theo TA', lte && m.ta != null && m.ta < 1283 ? '~' + km(m.ta * 78) : null], ['Lệch anten', a.g && a.g.off != null && !a.m.siteOnly ? Math.round(a.g.off) + '°' : null],
      ['Azimuth', k.az == null ? null : k.az + '°'], ['Tilt', k.tilt == null ? null : k.tilt + '°'], ['Cao anten', k.h == null ? null : k.h + ' m']]);
  }
  if (a && a.nr) h += '<h2>Nhánh 5G</h2>' + grid([['SS-RSRP', a.nr.lvl], ['SS-RSRQ', a.nr.rsrq], ['SS-SINR', a.nr.snr], ['PCI', a.nr.pci], ['NR-ARFCN', a.nr.arfcn], ['Cách tra', a.nrm.how || '-']]);
  $('sig').innerHTML = h;
  var nb = a ? a.neigh : [];
  $('nb').innerHTML = '<h2>Cell lân cận (' + nb.length + ')</h2>' + (nb.length ? '<table><tr><th>Cell</th><th>PCI</th><th>ARFCN</th><th>dBm</th><th>Cách</th></tr>' + nb.map(function (x) {
    return '<tr><td>' + E(x.m.cell ? (x.m.amb ? '? ' : '') + x.m.cell.name : x.c.tech + ' chưa rõ') + '</td><td>' + v(x.c.pci) + '</td><td>' + v(x.c.arfcn) + '</td><td><i class="dot" style="background:' + C.levelOf(x.c.lvl).color + '"></i>' + v(x.c.lvl) + '</td><td>' + (x.g ? km(x.g.d) : '-') + '</td></tr>'; }).join('') + '</table><p class="sub">Tên cell lân cận được suy ra từ PCI và tần số. Dấu ? là có trạm khác gần đó trùng PCI.</p>' : '<p class="sub">Máy chưa trả về cell lân cận nào.</p>');
  chart();
}
function chart() {
  var c = $('chart'), W = c.clientWidth, H = 150, q = window.devicePixelRatio || 1; if (!W) return;
  c.width = W * q; c.height = H * q; var g = c.getContext('2d'); g.scale(q, q); g.font = '11px Roboto,sans-serif';
  var y = function (d) { return 10 + (-60 - d) / 70 * (H - 28); }, now = S.hist.length ? S.hist[S.hist.length - 1].t : 0, X = function (t) { return 34 + (W - 44) * (1 - (now - t) / 180000); };
  [-70, -85, -95, -105, -115].forEach(function (d) { g.strokeStyle = '#e4eaee'; g.beginPath(); g.moveTo(34, y(d)); g.lineTo(W - 10, y(d)); g.stroke(); g.fillStyle = '#5a6b7b'; g.fillText(d, 6, y(d) + 4); });
  g.fillText('3 phút trước', 34, H - 4); g.textAlign = 'right'; g.fillText('Bây giờ', W - 10, H - 4); g.textAlign = 'left';
  [['v', '#0b5cab'], ['n', '#7a2fb5']].forEach(function (s) {
    var up = false; g.strokeStyle = s[1]; g.lineWidth = 2; g.beginPath();
    S.hist.forEach(function (p) { var d = p[s[0]]; if (d == null) { up = false; return; } d = Math.max(-130, Math.min(-60, d)); up ? g.lineTo(X(p.t), y(d)) : g.moveTo(X(p.t), y(d)); up = true; }); g.stroke();
  });
}

/* ================= Trạm, tìm kiếm ================= */
var onClose = null;
function closeSheet() { $('sheet').hidden = true; if (onClose) { var f = onClose; onClose = null; f(); } if (S.target) { S.target = null; drawLive(); } }
function sheet(h, done) { if (onClose) closeSheet(); onClose = done || null; var s = $('sheet'); s.innerHTML = h; s.hidden = false; s.scrollTop = 0; s.querySelector('.x').onclick = closeSheet; return s; }
function cellSub(c) { return [c.band, c.arfcn != null ? 'ARFCN ' + c.arfcn : '', (c.tech === '3G' ? 'PSC ' : 'PCI ') + v(c.pci), c.node != null ? (c.tech === '5G' ? 'gNB ' : 'eNB ') + c.node + (c.ci != null ? '-' + c.ci : '') : 'CI ' + v(c.ci), 'Azimuth ' + v(c.az, '°'), 'Tilt ' + v(c.tilt, '°'), 'Cao ' + v(c.h, ' m')].filter(Boolean).join(' · '); }
/* Bảng của một cell. l: các cell chồng nhau tại chỗ chạm. */
function cellSheet(s, c, l) {
  var g = S.last && C.geometry(S.last.pos, c), w = c.tech === '3G', ten = function (k) { var x = /([A-Z]\d\d)(?:[-_][A-Z]{3})?$/.exec(k.name); return k.tech + ' ' + v(k.band) + ' · ' + (x ? x[1] : k.name); };
  var h = '<div class="sh"><div><b>' + E(c.name) + '</b><div class="sub">' + E([c.site, c.csht].filter(Boolean).join(' · ')) + '</div></div><button class="x">Đóng</button></div>' +
    (l && l.length > 1 ? '<p class="sub" style="margin:10px 0 0">Chỗ này có ' + l.length + ' cell chồng nhau:</p><div class="btns cc">' + l.map(function (k) { return '<button class="b' + (k === c ? ' p' : '') + '">' + E(ten(k)) + '</button>'; }).join('') + '</div>' : '') +
    '<div class="g" style="margin-top:12px">' + [['Băng tần', c.band && c.suy ? c.band + ' (suy từ tên)' : c.band], ['ARFCN', c.arfcn], [w ? 'PSC' : 'PCI', c.pci], [w || c.node == null ? 'CI' : c.tech === '5G' ? 'gNB-CI' : 'eNB-CI', !w && c.node != null ? c.node + (c.ci != null ? '-' + c.ci : '') : c.ci], ['Azimuth', c.az == null ? null : c.az + '°'], ['Tilt', c.tilt == null ? null : c.tilt + '°'], ['Cao anten', c.h == null ? null : c.h + ' m'], [w ? 'LAC' : 'TAC', c.lac], ['Cách máy', g ? km(g.d) : null]].map(function (x) { return '<div><span>' + x[0] + '</span><b>' + E(v(x[1])) + '</b></div>'; }).join('') + '</div>' +
    '<div class="btns"><button class="b p" id="cdg">Chỉ đường</button><button class="b" id="ctr">Cả trạm</button><button class="b" id="cau">Audit trạm</button></div>';
  sheet(h, function () { cellXem = null; veChon(); }); cellXem = c.az == null ? null : c; veChon();
  var p = map.latLngToContainerPoint([c.lat, c.lon]), tr = $('card').offsetTop + $('card').offsetHeight, day = map.getSize().y - $('sheet').offsetHeight;      // bảng che mất trạm thì kéo trạm lên chỗ trống
  if (day - tr > 60 && (p.y > day - 45 || p.y < tr + 30)) map.panBy([0, p.y - (tr + day) / 2], { animate: false });
  $('sheet').querySelectorAll('.cc button').forEach(function (b, i) { b.onclick = function () { cellSheet(s, l[i], l); }; });
  $('cdg').onclick = function () { N.navigate(c.lat, c.lon); }; $('ctr').onclick = function () { siteSheet(s); }; $('cau').onclick = function () { closeSheet(); phieu.audit(s); };
}
function siteSheet(s) {
  closeSheet();
  S.target = s; drawLive();
  var c0 = s.cells[0], g = S.last && C.geometry(S.last.pos, s);
  var h = '<div class="sh"><div><b>' + E(c0.site || shortName(c0)) + '</b><div class="sub">' + E([c0.csht, g ? 'cách máy ' + km(g.d) + ' về hướng ' + huong(g.brg) : ''].filter(Boolean).join(' · ')) + '</div></div><button class="x">Đóng</button></div><div class="btns"><button class="b p">Chỉ đường</button><button class="b" id="sau">Audit trạm này</button></div><div style="margin-top:12px">' +
    s.cells.map(function (c) { return '<div class="row"><b>' + E(c.name) + '</b><div class="sub">' + E(cellSub(c)) + '</div></div>'; }).join('') + '</div>';
  sheet(h).querySelector('.b.p').onclick = function () { N.navigate(s.lat, s.lon); }; $('sau').onclick = function () { closeSheet(); phieu.audit(s); };
}
function pointSheet(a) {
  var m = a.main || {};
  sheet('<div class="sh"><div><b>' + E(title(a)) + '</b><div class="sub">' + E(C.stamp(a.t)) + '</div></div><button class="x">Đóng</button></div><div class="g" style="margin-top:12px">' +
    [['RSRP/RSCP', m.lvl], ['RSRQ/EcNo', m.rsrq], ['SINR', m.snr], ['Nhiễu', C.noiseOf(m).label], ['PCI/PSC', m.pci], ['Băng tần', m.band], ['Cách trạm', a.g ? km(a.g.d) : null], ['ARFCN', m.arfcn], ['Công nghệ', m.tech]].map(function (x) { return '<div><span>' + x[0] + '</span><b>' + E(v(x[1])) + '</b></div>'; }).join('') + '</div>' + notes(a).map(function (n) { return '<p class="sub alert">' + E(n) + '</p>'; }).join(''));
  onClose = xemChon(a);
}
function norm(s) { return String(s).toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/Đ/g, 'D').replace(/[-_\s]+/g, ' ').trim(); }
function search() {
  var q = norm($('q').value.trim()), o = $('qr'); if (q.length < 2) { o.innerHTML = '<p class="sub">Gõ ít nhất 2 ký tự.</p>'; return; }
  var isN = /^\d+$/.test(q), pos = S.last && S.last.pos, n = isN ? +q : null;
  var r = S.cells.filter(function (c) { return norm(c.name + ' ' + c.site + ' ' + c.csht).indexOf(q) >= 0 || (isN && (c.node === n || c.pci === n)); });
  if (pos) r = r.map(function (c) { return { c: c, d: C.dist(pos, c) }; }).sort(function (a, b) { return a.d - b.d; }); else r = r.map(function (c) { return { c: c, d: null }; });
  o.innerHTML = '<p class="sub">' + r.length + ' cell' + (r.length > 60 ? ', hiển thị 60 cell đầu' : '') + '</p>'; r.slice(0, 60).forEach(function (x) {
    var b = document.createElement('button'); b.className = 'row'; b.innerHTML = '<b>' + E(x.c.name) + '</b><div class="sub">' + E([x.c.site, cellSub(x.c), x.d != null ? 'cách ' + km(x.d) : ''].filter(Boolean).join(' · ')) + '</div>';
    b.onclick = function () { $('find').hidden = true; P.follow = false; $('bMe').classList.remove('on'); map.setView([x.c.lat, x.c.lon], 15, { animate: false }); map.panBy([0, map.getSize().y * 0.14], { animate: false });
      cellSheet(S.sites.filter(function (s) { return s.cells.indexOf(x.c) >= 0; })[0], x.c); };
    o.appendChild(b);
  });
}

/* ================= Ghi log ================= */
function renderRec() {
  var b = $('bRec'); b.classList.toggle('on', !!S.rec || !!S.viewLog);
  var t = N.auto ? 'Bắt đầu đo' : 'Ghi log'; if (N.auto) { var ba = $('bAuto'); ba.hidden = !S.rec === !S.live && !S.tam; ba.textContent = S.tam && S.live ? 'Ghi tiếp' : S.rec ? 'Bật lại đọc màn hình' : 'Tắt đọc màn hình'; }
  document.body.classList.toggle('xem', !!S.viewLog); var bn = $('bNoi'); bn.hidden = !S.viewLog; bn.classList.toggle('on', trail.lines); bn.textContent = trail.lines ? 'Ẩn tất cả đường nối' : 'Hiện tất cả đường nối'; if (S.last) drawLive();
  if (S.viewLog) t = 'Đóng log đang xem';
  else if (S.rec) { var s = Math.max(0, Math.floor((Date.now() - S.rec.t) / 1000)); t = S.tam ? 'Dừng · đang tạm nghỉ · ' + S.rec.n + ' điểm' : 'Dừng · ' + Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2) + ' · ' + S.rec.n + ' điểm'; }
  b.querySelector('span').textContent = t; renderHome();
}
function dongLog() { S.viewLog = null; trail.r = S.rec ? 6.5 : 5; trail.clear(); closeSheet(); renderRec(); if (S.rec) { S.rec.drawn = 0; replayRec(); } }
function stopRec() { N.stopLog(); S.rec = null; renderRec(); setTimeout(logT.day, 1500); }
/* iPhone: đọc màn hình còn bật từ lượt trước thì ghi luôn, chưa bật thì app hiện bảng bắt đầu */
function moDo() { var r = N.startAuto(); if (r) toast(r === 'tat' ? 'Đang ghi. App đang chuyển sang Field Test.' : 'Đang ghi. Vuốt ngang thanh dưới cùng để về Field Test.'); }
function startRec() {
  trail.clear(); trail.r = 6.5; closeSheet(); var n = N.startLog(); if (!n) { toast('Chưa ghi được log. Kiểm tra quyền Vị trí.'); return null; }
  ganNguoi(n); pa.theo(n); S.rec = { name: n, n: 0, t: Date.now(), drawn: 0 }; if (N.auto) moDo(); else toast('Đang ghi. ' + (N.manual ? 'Hãy giữ màn hình sáng trong lúc ghi.' : 'Có thể tắt màn hình, app vẫn đo.')); renderRec(); return n;
}
$('bRec').onclick = function () {
  if (S.viewLog) { dongLog(); return; }
  if (S.rec && Date.now() - S.rec.t < 1500) return;      // chạm hai lần liền: dịch vụ ghi chưa kịp chạy
  if (!S.rec) { startRec(); return; }
  var r = S.rec; stopRec(); if (pa.dangDo()) return;
  var e = sheet('<div class="sh"><div><b>Đã lưu log đo</b><div class="sub">' + E(r.n + ' điểm. Xem lại ở mục Nhật ký.' + (N.auto ? ' Đọc màn hình vẫn bật cho lượt sau, chỉ tự tắt khi 3 giờ không ghi.' : '')) + '</div></div><button class="x">Đóng</button></div><div id="rnd"></div>' + (r.n || N.auto ? '<div class="btns">' + (N.auto ? '<button class="b p" id="rlt">Đo lượt tiếp</button>' : '') + (r.n ? '<button class="b' + (N.auto ? '' : ' p') + '" id="rbc">Báo cáo một trang</button><button class="b" id="rpt">Tìm chỗ cần xử lý</button>' : '') + '</div>' : ''));
  oNguoi($('rnd'), r.name); if (r.n) $('rnd').insertAdjacentHTML('beforeend', '<div class="sub">' + (ND.log[r.name] && ND.log[r.name].id ? 'Log tự gửi lên máy chủ để cả tỉnh cùng xem.' : 'Đăng nhập trước khi đo thì log được gửi lên cho cả tỉnh cùng xem.') + '</div>'); if (N.auto) $('rlt').onclick = startRec;
  if (r.n) { $('rbc').onclick = function () { closeSheet(); trangLog(r.name); }; $('rpt').onclick = function () { closeSheet(); XO.muc('opt'); page('opt'); opt.chon(r.name); }; }
};
/* Người đo: gắn vào từng log lúc bắt đầu đo, đổi tài khoản sau đó không làm đổi. tk = 1: lấy từ tài khoản đăng nhập nên không sửa tay. */
var ND = (function () { try { return JSON.parse(localStorage.getItem('nguoido')) || {}; } catch (e) { return {}; } })();
if (typeof ND !== 'object') ND = {}; ND.log = ND.log || {};
function luuNd() { try { localStorage.setItem('nguoido', JSON.stringify(ND)); } catch (e) { toast('Bộ nhớ đầy, chưa lưu được tên người đo'); } }
function mTinh(n) { return n.slice(0, 5) === 'tinh:' ? logT.meta(n.slice(5)) : null; }      // log mở từ máy chủ của tỉnh mang tên tinh:mã
function tenLog(n) { var m = mTinh(n), q = ND.log[n]; return m ? m.nguoi : q ? q.ten : ''; }
function tenFile(n) { var m = mTinh(n); return m ? logT.tenFile(m) : n.replace(/\.jsonl$/, ''); }
function tenLogs(l) { return l.map(tenLog).filter(function (t, i, a) { return t && a.indexOf(t) === i; }).join(', '); }
function ganNguoi(n) { if (!n || ND.log[n] || !may) return; var u = may.nguoi(), t = u ? u.ten : ND.ten; if (!t) return; ND.log[n] = u ? logT.nhan({ ten: t, tk: 1 }) : { ten: t }; luuNd(); }
/* Dòng người đo của một log. Chưa có tên, hoặc tên gõ tay, thì điền và sửa được ngay tại chỗ. */
function oNguoi(e, n, xong) {
  var q = ND.log[n], u = may.nguoi(); e.innerHTML = '<div class="ng"><span>' + (q ? 'Người đo: <b>' + E(q.ten) + '</b>' : 'Chưa có tên người đo') + '</span>' + (q && (q.tk || q.id) ? '' : '<button class="x">' + (q ? 'Sửa' : 'Điền tên') + '</button>') + '</div>';
  var b = e.querySelector('.x'); if (b) b.onclick = function () {
    var tr = JSON.parse(N.listLogs() || '[]').filter(function (f) { return f.name !== n && !ND.log[f.name]; }).map(function (f) { return f.name; });
    e.innerHTML = '<div class="hang"><label class="o"><span>Họ tên người đo</span><input type="text" maxlength="60" autocomplete="name"></label><button class="b p">Lưu</button></div>' + (tr.length ? '<label class="f"><span>Dùng cho cả ' + tr.length + ' log khác chưa có tên</span><input type="checkbox"></label>' : '');
    var i = e.querySelector('input'), c = e.querySelector('[type=checkbox]'); i.value = q ? q.ten : u ? u.ten : ND.ten || ''; i.focus();
    i.onkeydown = function (k) { if (k.key === 'Enter') luu(); }; e.querySelector('.b').onclick = luu;
    function luu() { var t = i.value.trim().replace(/\s+/g, ' '); if (!t) { toast('Nhập họ tên người đo'); return; } ND.log[n] = { ten: t }; if (c && c.checked) tr.forEach(function (m) { ND.log[m] = { ten: t }; }); if (!u) ND.ten = t; luuNd(); if (xong) xong(); else oNguoi(e, n); }
  };
}
/* Đọc log theo từng đợt ngắn để giao diện không bị đứng. from: bỏ qua số dòng đã đọc lần trước. */
function readLog(name, from, full) {
  return (mTinh(name) ? logT.doc(name.slice(5)) : readFile('log/' + encodeURIComponent(name))).then(function (t) {
    var l = t.split('\n'), o = [], i = from || 0, n = l.length - 1;       // dòng cuối rỗng, hoặc bị cắt nếu máy tắt nguồn
    if (n - i > 4000) toast('Đang đọc log ' + n + ' điểm');
    return new Promise(function (ok) {
      (function run() {
        var end = performance.now() + 40;
        while (i < n && performance.now() < end) { var s = l[i++]; if (s) try { var a = C.analyze(JSON.parse(s), S.index, !full); a.line = s; o.push(a); } catch (e) { /* dòng hỏng */ } }
        if (i < n) setTimeout(run, 0); else { o.lines = n; ok(o); }
      })();
    });
  });
}
/* Vẽ bù những điểm ghi trong lúc app ở nền; chỉ đọc phần log chưa vẽ. */
function replayRec() {
  var r = S.rec; if (r.sync) return; r.sync = true; r.miss = false;
  readLog(r.name, r.drawn).then(function (l) {
    r.sync = false; if (S.rec !== r || S.viewLog) return; pa.bu(l);
    if (!r.drawn) trail.clear();
    trail.addAll(l.map(function (a) { return pointOf(a, a.line); })); r.drawn = l.lines; r.n = Math.max(r.n, l.lines); renderRec();
    if (r.miss) replayRec();
  }, function () { r.sync = false; });
}
window.onResumeApp = function () { mapAuto(); may.dongBo(); logT.day(); if (S.rec && S.index) replayRec(); };
function b0(d, n) { var l = d.querySelectorAll('button'), e = l[4]; e.parentNode.insertBefore(e, l[1]); e.dataset.bc = n; e.onclick = function () { trangLog(n); }; }
var tabLog = 'may';
function giuLog() { var y = $('p-log').scrollTop; renderLogs(); $('p-log').scrollTop = y; }
/* Log của cả tỉnh trên máy chủ */
function veTinh(o) {
  var h = document.createElement('div'), tim = '', hen, s, xt; h.innerHTML = '<input id="ltk" type="text" autocomplete="off" placeholder="Tìm người đo, xã hoặc ngày, ví dụ 20261229"><div id="lts"></div><div id="ltm"></div>'; o.appendChild(h); s = h.querySelector('#lts'); xt = h.querySelector('#ltm');      // giữ phần tử: hẹn giờ tìm có thể chạy khi đã rời trang
  $('ltk').oninput = function () { var v = this.value.trim(); clearTimeout(hen); hen = setTimeout(function () { if (!s.isConnected) return; tim = v; tai(0); }, 400); }; tai(0);
  function tai(truoc) {
    var cu = tim; if (!truoc) s.innerHTML = '<p class="sub">Đang tải</p>'; xt.innerHTML = '';
    logT.ds(truoc, tim).then(function (r) {
      if (!s.isConnected || cu !== tim) return; if (!truoc) s.innerHTML = (r.day >= 70 ? '<p class="sub alert">Kho log trên máy chủ đã dùng ' + r.day + '%. Admin nên xoá bớt log cũ.</p>' : '') + (r.l.length ? '' : '<p class="sub">' + (tim ? 'Không tìm thấy log nào.' : 'Tỉnh chưa có log nào trên máy chủ. Ai đăng nhập rồi đo thì log tự gửi lên đây khi bấm Dừng.') + '</p>');
      r.l.forEach(function (m) { s.appendChild(theLog({ name: 'tinh:' + m.id, size: m.byte }, m)); }); if (r.l.length === 50) { xt.innerHTML = '<div class="btns"><button class="b">Xem thêm</button></div>'; xt.querySelector('button').onclick = function () { tai(r.l[49].luc); }; }
    }, function (e) { if (s.isConnected) s.innerHTML = '<p class="sub">' + E(e.message) + '</p>'; });
  }
}
function hoiXoa(cu, dang) {
  var n = cu.length, gui = cu.filter(function (f) { var q = ND.log[f.name]; return q && q.g === 1; }).length, e = $('xhet'); e.className = 'box'; e.innerHTML = '<b>Xoá ' + n + ' log trong máy này?</b><p class="sub">' + (gui ? gui + ' log đã gửi lên máy chủ thì cả tỉnh vẫn xem được. ' : '') + (n > gui ? (gui ? n - gui + ' log còn lại' : 'Các log này') + ' chỉ có trong máy, xoá rồi không lấy lại được. Cần giữ log nào thì xuất KMZ hoặc CSV trước.' : '') + (dang ? ' Log đang ghi được giữ lại.' : '') + '</p><div class="btns"><button class="b r" id="xhy">Xoá ' + n + ' log</button><button class="b" id="xhk">Không xoá</button></div>';
  e.querySelector('#xhk').onclick = renderLogs; return e;
}
function renderLogs() {
  var o = $('logs'), u = logT.nguoi(), tb = ''; if (!u) tabLog = 'may';
  if (u) tb = '<div class="chips"><button data-t="may" class="' + (tabLog === 'may' ? 'on' : '') + '">Trong máy</button><button data-t="tinh" class="' + (tabLog === 'tinh' ? 'on' : '') + '">' + (u.tinh ? 'Cả tỉnh ' + E(u.tinh) : 'Trên máy chủ') + '</button></div>';
  if (tabLog === 'tinh') { o.innerHTML = tb; gan(); veTinh(o); return; }
  var l = JSON.parse(N.listLogs()); o.innerHTML = tb + (l.length ? '' : '<p class="sub">Chưa có log nào. Bấm ' + (N.auto ? 'Bắt đầu đo' : 'Ghi log') + ' ở màn hình Bản đồ để bắt đầu.</p>'); gan();
  function gan() { o.querySelectorAll('[data-t]').forEach(function (b) { b.onclick = function () { tabLog = b.dataset.t; renderLogs(); }; }); }
  if (N.manual && !N.auto) {
    var g = document.createElement('div'); g.className = 'box';
    g.innerHTML = '<b>Log tự động bằng Phím tắt</b><p class="sub">Phím tắt mở Field Test, tự chụp và đọc màn hình theo chu kỳ, ghi kèm toạ độ. Nhập file đó vào đây để xem đường nối tới từng cell.</p><div class="btns"><button class="b p">Nhập file Phím tắt</button></div>';
    g.querySelector('button').onclick = function () { N.pickText().then(function (f) { var r = C.parseShortcutLog(f.text, S.index); if (!r.samples.length) throw new Error('File không có lần đo nào đọc được'); return N.addLog(r.samples).then(function () { renderLogs(); toast('Đã nhập ' + r.samples.length + ' lần đo' + (r.bad ? ', bỏ ' + r.bad + ' lần không đọc được' : '')); }); }).catch(function (e) { toast(e.message); }); };
    o.appendChild(g);
  }
  var cu = l.filter(function (f) { return !S.rec || S.rec.name !== f.name; });
  if (cu.length > 1) {
    var xh = document.createElement('div'); xh.className = 'ng'; xh.id = 'xhet'; xh.innerHTML = '<span>' + l.length + ' log trong máy</span><button class="x r">Xoá tất cả trong máy</button>';
    xh.querySelector('button').onclick = function () {      // log chỉ nằm trong máy này: xoá là mất hẳn, nên hỏi lại và bỏ qua log đang ghi
      var e = hoiXoa(cu, !!S.rec); e.querySelector('#xhy').onclick = function () {
        cu.forEach(function (f) { if (S.rec && S.rec.name === f.name) return; N.deleteLog(f.name); delete ND.log[f.name]; }); luuNd(); if (S.viewLog) dongLog(); renderLogs(); toast('Đã xoá ' + cu.length + ' log');
      };
    };
    o.appendChild(xh);
  }
  l.forEach(function (f) { o.appendChild(theLog(f)); });
}
function ngayGio(a, b) { var x = C.stamp(a), y = C.stamp(b); return x.slice(8, 10) + '/' + x.slice(5, 7) + '/' + x.slice(0, 4) + ' ' + x.slice(11, 16) + ' đến ' + y.slice(11, 16); }
/* Một log. m: thông tin trên máy chủ, có khi xem log của cả tỉnh. */
function theLog(f, m) {
    var q = m ? null : ND.log[f.name], ghi = S.rec && S.rec.name === f.name, gui = !m && logT.nguoi() && !ghi, tt = !gui || !q ? '' : q.g === 1 ? (q.tinh && q.tinh !== logT.nguoi().tinh ? ' · đã gửi cho ' + q.tinh : ' · cả tỉnh xem được') : logT.cho(f) ? ' · chờ gửi lên tỉnh' : '';
    var d = document.createElement('div'); d.className = 'box';
    d.innerHTML = (m ? '<b>' + E(m.noi || tenFile(f.name)) + '</b><div class="sub">' + E(ngayGio(m.luc, m.den) + ' · ' + m.so + ' điểm' + (m.tinh && m.tinh !== may.nguoi().tinh ? ' · đo ở ' + m.tinh : '')) + '</div>' : '<b>' + E(tenFile(f.name)) + '</b><div class="sub">' + Math.max(1, Math.round(f.size / 1024)) + ' KB' + (ghi ? ' · đang ghi' : tt) + '</div>' + (gui && q && q.loi ? '<div class="sub alert">' + E('Chưa gửi lên tỉnh: ' + q.loi) + '</div>' : '')) + '<div class="ndo"></div><div class="sum"></div><div class="btns"><button class="b p">Xem trên bản đồ</button><button class="b">Xuất KMZ</button><button class="b">Xuất CSV</button><button class="b r">Xoá</button><button class="b">Báo cáo một trang</button></div>';
    b0(d, f.name); var b = d.querySelectorAll('button:not([data-bc])'), base = tenFile(f.name); if (m) d.querySelector('.ndo').innerHTML = '<div class="ng"><span>Người đo: <b>' + E(m.nguoi) + '</b>' + (m.boi !== m.nguoi ? ', ' + E(m.boi) + ' gửi' : '') + '</span></div>'; else oNguoi(d.querySelector('.ndo'), f.name, giuLog);
    var go = function (fn) { return function () { readLog(f.name).then(function (x) { if (!x.length) throw new Error('Log chưa có mẫu đo nào'); d.querySelector('.sum').innerHTML = sumHtml(x); fn(x); }).catch(function (e) { toast(e.message); }); }; };
    b[0].onclick = go(function (x) {
      closeSheet(); S.viewLog = f.name; trail.r = 5; trail.clear(); trail.addAll(x.map(function (a) { return pointOf(a, a.line); })); page('map'); renderRec();
      var pts = x.filter(function (a) { return a.pos; }).map(function (a) { return [a.pos.lat, a.pos.lon]; }); if (pts.length) map.fitBounds(pts, { paddingTopLeft: [40, 170], paddingBottomRight: [70, 90], maxZoom: 17 }); else toast('Log này không có toạ độ GPS');
    });
    b[1].onclick = go(function (x) { N.save(base + '.kmz', C.toKml(x, base, tenLog(f.name))); });
    b[2].onclick = go(function (x) { N.save(base + '.csv', C.toCsv(x, tenLog(f.name))); });
    if (m && !m.cua && !(may.la('admin') && (may.la('chu') || m.tinh === may.nguoi().tinh))) b[3].remove();
    if (gui && (!q || !q.id || q.g > 1)) { var g = document.createElement('button'); g.className = 'b'; g.textContent = 'Gửi lên tỉnh'; g.onclick = function () { ND.log[f.name] = logT.nhan(ND.log[f.name] || { ten: may.nguoi().ten, tk: 1 }); luuNd(); toast(navigator.onLine === false ? 'Log sẽ gửi khi có mạng' : 'Đang gửi log lên máy chủ'); giuLog(); logT.day(); }; b[3].parentNode.insertBefore(g, b[3]); }
    b[3].onclick = m ? function () { if (!b[3].dataset.ok) { b[3].dataset.ok = 1; b[3].textContent = 'Bấm lần nữa, cả tỉnh sẽ không xem được'; return; } b[3].disabled = true; logT.xoa(m.id).then(function () { d.remove(); toast('Đã xoá log trên máy chủ'); }, function (e) { b[3].disabled = false; toast(e.message); }); } : function () { if (S.rec && S.rec.name === f.name) { toast('Hãy dừng ghi trước khi xoá'); return; } if (b[3].dataset.ok) { N.deleteLog(f.name); delete ND.log[f.name]; luuNd(); renderLogs(); } else { b[3].dataset.ok = 1; b[3].textContent = 'Bấm lần nữa để xoá'; } };
    return d;
}
/* Báo cáo một trang của một lần đo tuyến, kèm những chỗ cần xử lý do phần phân tích tìm ra. */
var dangBc = false;
function trangLog(name) {
  if (dangBc) return; dangBc = true; toast('Đang phân tích để lập báo cáo');
  readLog(name, 0, true).then(function (x) {
    if (!x.some(function (a) { return a.pos; })) throw new Error('Log chưa có điểm đo nào có toạ độ');
    return opt.phanTich(x).catch(function () { return null; }).then(function (r) {
      var s = C.summarize(x), n = Math.max(1, s.n), pt = function (v) { return Math.round(v / n * 100) + '%'; }, tot = s.cls[0] + s.cls[1], tb = s.cls[2], yeu = s.cls[3] + s.cls[4], q = x.filter(function (a) { return a.main && C.noiseOf(a.main).idx >= 0; }), nh = q.filter(function (a) { return C.noiseOf(a.main).idx >= 3; }).length, p0 = x.filter(function (a) { return a.pos; }), giua = p0[p0.length >> 1].pos, l = r ? r.items : [], gio = function (t) { return C.stamp(t).slice(11, 16); }, ng = C.stamp(x[0].t).slice(0, 10).split('-').reverse().join('/');
      XO.baoCao({ file: tenFile(name), loai: 'Báo cáo đo tuyến', ten: opt.place(giua) || 'Tuyến đo ' + ng, dong: ['Đo ngày ' + ng + ', từ ' + gio(x[0].t) + ' đến ' + gio(x[x.length - 1].t), s.n + ' điểm trên ' + km(s.len) + ', bắt ' + s.cells + ' cell, đổi cell ' + s.changes + ' lần'].concat(tenLog(name) ? 'Người đo: ' + tenLog(name) : []), diem: x, tram: [],
        hop: [['Mức thu trung bình', s.avg == null ? '-' : Math.round(s.avg) + ' dBm'], ['Sóng tốt', pt(tot)], ['Sóng yếu', pt(yeu)], ['Mất sóng', pt(s.noSig)]],
        ket: !r ? 'Chưa phân tích được các chỗ cần xử lý' : l.length ? l.length + ' chỗ cần xử lý' : 'Không thấy chỗ nào cần xử lý',
        giai: 'Sóng tốt (từ -95 dBm) ' + pt(tot) + ', trung bình ' + pt(tb) + ', yếu (dưới -105 dBm) ' + pt(yeu) + ', mất sóng ' + pt(s.noSig) + ' số điểm đo.' + (q.length ? ' Bị nhiễu ' + Math.round(nh / q.length * 100) + '% số điểm có số đo nhiễu.' : '') + (l.length > 5 ? ' Dưới đây là 5 chỗ đầu, danh sách đủ nằm trong mục Phân tích log đo.' : ''),
        muc: l.slice(0, 5).map(function (y, i) { return { t: (i + 1) + '. ' + y.kieu[0] + ': ' + y.ten, mau: y.kieu[1], so: i + 1, pos: y.pos, viec: [{ t: y.viec[0].t, d: y.why }] }; }) });
    });
  }).catch(function (e) { toast(e.message || 'Không lập được báo cáo'); }).then(function () { dangBc = false; });
}
function sumHtml(x) {
  var s = C.summarize(x), u = Object.keys(s.unknown), df = Object.keys(s.diffs);
  return '<div class="bars">' + s.cls.map(function (n, i) { return '<i style="width:' + (s.measured ? n / s.measured * 100 : 0) + '%;background:' + C.CLASSES[i].color + '"></i>'; }).join('') + '</div><div class="sub">' +
    E(s.n + ' điểm trên ' + km(s.len) + ', trung bình ' + (s.avg == null ? '-' : s.avg.toFixed(1).replace('.', ',')) + ' dBm (thấp nhất ' + v(s.min) + ', cao nhất ' + v(s.max) + '), ' + s.cells + ' cell, đổi cell ' + s.changes + ' lần, mất sóng ' + s.noSig + ' điểm.') + '</div>' +
    (df.length ? '<div class="sub alert">' + E(df.length + ' cell khác cellfile: ' + df.slice(0, 5).map(function (k) { return k + ' (' + s.diffs[k] + ')'; }).join('; ')) + '</div>' : '') +
    (u.length ? '<div class="sub alert">' + E(u.length + ' cell không có trong cellfile: ' + u.slice(0, 8).join(', ')) + '</div>' : '');
}

/* ================= Cài đặt ================= */
function renderSet() {
  if (document.activeElement && document.activeElement.id === 'tu') return;
  var h = '<h2 style="margin-top:0">Cellfile</h2><div class="box">' + ['3G', '4G', '5G'].map(function (t) {
    return '<label class="f"><span><b>' + t + '</b><div class="sub">' + E(S.counts[t] ? S.counts[t] + ' cell · ' + (SRC[t] || 'cellfile có sẵn, xuất ngày 30/11/2026') : 'Chưa có dữ liệu') + '</div></span><span class="sub">Hiện <input type="checkbox" data-t="' + t + '"' + (P.show[t] ? ' checked' : '') + '></span></label>'; }).join('') +
    (may.la('admin') ? '<div class="btns"><button class="b p" id="im">Cập nhật cellfile của tỉnh</button></div><p class="sub">Dùng file .CEL do app CELLFILEKMZ xuất ra. App tự nhận 3G, 4G hay 5G, thay dữ liệu cũ và gửi cho mọi kỹ thuật viên trong tỉnh.</p>' : '<p class="sub">Chỉ admin tỉnh cập nhật được cellfile. Máy đã đăng nhập sẽ tự nhận bản mới.</p>') + '</div>';
  h += '<h2>Đo</h2><div class="box"><div class="f"' + (N.manual ? ' hidden' : '') + '><span>SIM để đo</span><select id="sm"><option value="-1">SIM dùng dữ liệu</option>' + (S.sims || []).map(function (s) { return '<option value="' + s.id + '"' + (P.sub === s.id ? ' selected' : '') + '>SIM ' + (s.slot + 1) + ' ' + E(s.name) + '</option>'; }).join('') + '</select></div>' +
    '<div class="f"><span>Chu kỳ lấy mẫu</span><select id="pr">' + [1, 2, 3, 5, 10].map(function (n) { return '<option value="' + n + '"' + (P.period === n ? ' selected' : '') + '>' + n + ' giây</option>'; }).join('') + '</select></div>' +
    '<label class="f"><span>Giữ màn hình sáng</span><input type="checkbox" id="aw"' + (P.awake ? ' checked' : '') + '></label><label class="f"><span>Âm báo khi ghi log<div class="sub">Báo khi mất sóng, có sóng lại, đổi cell và đủ dữ liệu</div></span><input type="checkbox" id="am"' + (P.am ? ' checked' : '') + '></label><div class="btns"' + (P.am ? '' : ' hidden') + '><button class="b" id="amt">Nghe thử</button></div></div>';
  h += '<h2>Bản đồ nền</h2><div class="box"><div class="f"><span>Nguồn</span><select id="tl">' + [['none', 'Việt Nam, có sẵn trong máy'], ['osm', 'Trực tuyến (OpenStreetMap)'], ['url', 'Địa chỉ khác']].map(function (o) { return '<option value="' + o[0] + '"' + (P.tile === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
    (P.tile === 'url' ? '<div class="f"><input type="text" id="tu" placeholder="https://.../{z}/{x}/{y}.png" value="' + E(P.url) + '"></div>' : '') + '<p class="sub">Bản đồ có sẵn gồm đường sá, sông hồ, ranh giới xã và địa danh cả nước, không cần mạng. Nếu chọn trực tuyến, chỗ nào chưa tải được thì app tự hiện bản đồ có sẵn.</p><div id="mup"></div></div>';
  if (N.updCheck) h += '<h2>Phiên bản</h2><div class="box" id="upd"></div>';
  h += '<p class="sub">Đo Kiểm Sóng ' + E(upd.ten() || N.version()) + '. Log đo chỉ nằm trong máy này. Phiếu, ảnh và cellfile của tỉnh lưu trên máy chủ chung. Bản đồ © OpenStreetMap contributors, Overture Maps. Độ cao © Copernicus DEM (ESA). Dân cư © Meta và CIESIN.</p>';
  $('set').innerHTML = h; upd.render(); mapBox();
  $('set').querySelectorAll('[data-t]').forEach(function (e) { e.onchange = function () { P.show[e.dataset.t] = e.checked; save(); drawSites(); }; });
  if ($('im')) $('im').onclick = function () { if (navigator.onLine === false) { toast('Cần có mạng để gửi cellfile cho cả tỉnh'); return; } N.importCel(); };
  $('sm').onchange = function () { P.sub = +this.value; push(); }; $('pr').onchange = function () { P.period = +this.value; push(); };
  $('aw').onchange = function () { P.awake = this.checked; push(); };
  $('am').onchange = function () { P.am = this.checked; push(); renderSet(); }; $('amt').onclick = function () { bao('mat'); };
  $('tl').onchange = function () { P.tile = this.value; push(); setTiles(); renderSet(); };
  if ($('tu')) $('tu').onchange = function () { P.url = this.value.trim(); push(); setTiles(); if (P.url && !tiles) toast('Địa chỉ cần bắt đầu bằng https:// và có {z}, {x}, {y}'); };
}
function push() { save(); N.config(JSON.stringify({ sub: P.sub, period: P.period, awake: P.awake, url: P.url, bao: P.am })); }
window.onImported = function (files) {
  var ok = [], bad = []; if (!may.la('admin')) { files.forEach(function (f) { N.dropCel(f.tmp); }); toast('Chỉ admin tỉnh cập nhật được cellfile'); return; } toast('Đang gửi cellfile lên máy chủ');
  files.reduce(function (pr, f) {
    return pr.then(function () { return readFile('cel/' + encodeURIComponent(f.tmp)); }).then(function (t) {
      var d = C.parseCel(t); return may.dayCel(d.tech, t, f.name, d.cells.length).then(function () { return d; }); }).then(function (d) {
      if (!N.commitCel(f.tmp, d.tech)) throw new Error('Không lưu được file'); SRC[d.tech] = f.name + ', nhập ' + C.stamp(Date.now()).slice(0, 16); ok.push(d.tech + ' ' + d.cells.length + ' cell');
    }).catch(function (e) { N.dropCel(f.tmp); bad.push(f.name + ': ' + e.message); });
  }, Promise.resolve()).then(function () { save(); return loadCels(); }).then(function () { return may.dongBo(); }).then(function () { renderSet(); toast((ok.length ? 'Đã nhập ' + ok.join(', ') + '. ' : '') + bad.join('. ')); });
};
function loadCels() {
  return Promise.all(['3G', '4G', '5G'].map(function (t) {
    return readFile('cel/' + t + '.cel').then(C.parseCel).catch(function () { return { tech: t, cells: [] }; });
  })).then(function (l) {
    S.cells = []; l.forEach(function (d) { S.counts[d.tech] = d.cells.length; S.cells = S.cells.concat(d.cells); });
    S.index = new C.Index(S.cells); buildSites(); drawSites();
  });
}

/* ================= Nhập cell bằng tay (iPhone) ================= */
if (N.auto) { $('bAuto').onclick = function () { if (S.rec) moDo(); else { N.endAuto(); toast('Đã tắt đọc màn hình'); } }; document.body.classList.add('auto'); $('p-sig').appendChild($('bCell')); $('bRec').querySelector('span').textContent = 'Bắt đầu đo'; }      // iPhone: bản đồ chỉ có một nút bắt đầu, nhập tay nằm ở Thông số
if (N.manual) {
  $('bCell').hidden = false;
  $('bCell').onclick = function () {
    if (N.auto) page('map');      // bảng nhập nằm trên bản đồ
    var f = load('cellForm', { r: 'LTE', id: '', tac: '', pci: '', arfcn: '', rsrp: '' });
    function inp(k, l, ph) { return '<label><span>' + l + '</span><input type="text" id="c_' + k + '" value="' + E(f[k]) + '" placeholder="' + ph + '" autocomplete="off"></label>'; }
    var s = sheet('<div class="sh"><div><b>Nhập cell đang bắt</b><div class="sub">Gọi *3001#12345# để mở Field Test, xem mục Serving Cell Info rồi nhập vào đây.</div></div><button class="x">Đóng</button></div><div class="btns"><button class="b" id="cPaste">Dán chữ từ Field Test</button></div><div class="form"><label><span>Mạng</span><select id="c_r">' +
      [['LTE', '4G'], ['NR', '5G'], ['WCDMA', '3G']].map(function (o) { return '<option value="' + o[0] + '"' + (f.r === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
      inp('id', 'Cell Identity', 'VD 107789580 hoặc 421053-12') + inp('tac', 'TAC/LAC (cần cho 3G)', '') + inp('pci', 'Physical Cell ID', '') + inp('arfcn', 'ARFCN', 'VD 1300') + inp('rsrp', 'RSRP (dBm)', 'VD -95') +
      '</div><p class="sub">Có Cell Identity thì tra chính xác. Nếu không có, nhập PCI và ARFCN để tìm trạm gần nhất.</p><div class="btns"><button class="b p">Nối đường tới trạm</button><button class="b r">Xoá cell đã nhập</button></div>');
    $('cPaste').onclick = function () {
      N.paste().then(function (t) {
        var c = C.parseFieldTest(t, S.index); if (!c) { toast('Không thấy Cell ID trong nội dung đã sao chép'); return; }
        closeSheet(); N.setCell(c); if (S.last && S.last.pos) fit(); toast('Đã nhận ' + (c.ci != null ? 'Cell ID ' + C.idText(c) : 'PCI ' + c.pci) + (c.rsrp != null ? ', ' + c.rsrp + ' dBm' : ''));
      }, function () { toast('Chưa đọc được bộ nhớ tạm. Bấm lại rồi chọn Dán.'); });
    };
    s.querySelector('.b.p').onclick = function () {
      ['r', 'id', 'tac', 'pci', 'arfcn', 'rsrp'].forEach(function (k) { f[k] = $('c_' + k).value.trim(); });
      var n = function (t) { t = t.replace(/[−–]/g, '-'); return /^-?\d+$/.test(t) ? +t : null; }, m = f.id.match(/^(\d+)\s*[-\/ ]\s*(\d+)$/), ci = m ? (f.r === 'LTE' ? +m[1] * 256 + +m[2] : null) : n(f.id), p = n(f.rsrp);
      if (f.id && ci == null) { toast('Cell Identity phải là số, hoặc dạng eNodeB-CI với 4G'); return; }
      if (ci == null && (n(f.pci) == null || n(f.arfcn) == null)) { toast('Nhập Cell Identity, hoặc cả PCI và ARFCN'); return; }
      if (f.r === 'WCDMA' && ci != null && n(f.tac) == null) { toast('3G cần nhập thêm LAC'); return; }
      try { localStorage.setItem('cellForm', JSON.stringify(f)); } catch (e) { }
      var c = { r: f.r, reg: true, st: 1, mcc: '452', mnc: '02' }; if (ci != null) c.ci = ci; if (n(f.tac) != null) c.tac = n(f.tac); if (n(f.pci) != null) c.pci = n(f.pci); if (n(f.arfcn) != null) c.arfcn = n(f.arfcn); if (p != null) c.rsrp = p > 0 ? -p : p;
      closeSheet(); N.setCell(c); if (S.last && S.last.pos) fit(); else toast('Đang chờ vị trí GPS');
    };
    s.querySelector('.b.r').onclick = function () { closeSheet(); N.setCell(null); };
  };
}

/* ================= Điều hướng ================= */
function page(p) {
  document.querySelectorAll('.page').forEach(function (e) { e.classList.toggle('on', e.id === 'p-' + p); });
  document.querySelectorAll('nav button').forEach(function (e) { e.classList.toggle('on', e.dataset.p === (p === 'opt' || p === 'ql' ? 'home' : p)); });
  if (p === 'home') renderHome(); if (p === 'sig') renderSig(); if (p === 'log') renderLogs(); if (p === 'opt') { opt.render(); den.render(); ss.render(); pci.render(); pa.render(); } if (p === 'ql') phieu.render(); if (p === 'set') renderSet(); if (p === 'map') map.invalidateSize();
}
document.querySelectorAll('nav button').forEach(function (b) { b.onclick = function () { page(b.dataset.p); }; });
window.onBack = function () {
  if (!$('bc').hidden) { $('bc').hidden = true; return true; }
  if (phieu.lui()) return true;
  if (!$('find').hidden) { $('find').hidden = true; return true; } if (!$('sheet').hidden) { closeSheet(); return true; }
  if ($('p-opt').classList.contains('on') && !$('pa').hidden && pa.lui()) return true;
  if (!$('p-home').classList.contains('on')) { page('home'); return true; } return false;
};
$('bFit').onclick = fit;
$('bMe').onclick = function () { P.follow = !P.follow; this.classList.toggle('on', P.follow); save(); if (P.follow && S.last && S.last.pos) map.setView([S.last.pos.lat, S.last.pos.lon], Math.max(map.getZoom(), 14)); };
/* Xem lại log: mặc định chỉ vẽ đường của điểm đang chạm, nút này mới vẽ hết */
$('bNoi').onclick = function () { trail.lines = !trail.lines; trail.draw(); renderRec(); };
$('bNb').onclick = function () { P.nb = !P.nb; this.classList.toggle('on', P.nb); save(); drawLive(); toast(P.nb ? 'Hiện đường nối cell lân cận' : 'Ẩn đường nối cell lân cận'); };
$('bFind').onclick = function () { $('find').hidden = false; $('q').focus(); search(); };
$('qx').onclick = function () { $('find').hidden = true; }; $('q').oninput = search;
$('bMe').classList.toggle('on', P.follow); $('bNb').classList.toggle('on', P.nb);
function legend() {      // bấm để đổi cách tô vết đo: mức thu hoặc nhiễu
  var q = !!P.nhieu; trail.mode(q ? 'j' : 'i');
  $('legend').innerHTML = '<div class="lg"><button class="' + (q ? '' : 'on') + '">Mức thu</button><button class="' + (q ? 'on' : '') + '">Nhiễu</button></div>' + (q ? ['SINR ≥ 20', '≥ 13', '≥ 5', '≥ 0', '< 0'] : ['≥ -85 dBm', '≥ -95', '≥ -105', '≥ -115', '< -115']).map(function (t, i) { return '<div><i style="background:' + C.CLASSES[i].color + '"></i>' + E(t) + '</div>'; }).join('');
  $('legend').querySelectorAll('button').forEach(function (b, i) { b.onclick = function () { P.nhieu = !!i; save(); legend(); renderCard(); }; });
}
legend();
var XO = { $: $, cao: cao, N: N, S: S, map: map, base: base, km: km, toast: toast, readFile: readFile, readLog: readLog, ND: ND, luuNd: luuNd, sanSang: function () { return daMo; }, veLog: function () { var a = document.activeElement; if ($('p-log').classList.contains('on') && tabLog === 'may' && !$('xhy') && !(a && a.tagName === 'INPUT' && $('logs').contains(a))) giuLog(); }, tenLog: tenLog, tenLogs: tenLogs, sheet: sheet, closeSheet: closeSheet, page: page, shortName: shortName, sectorPts: sectorPts, unfollow: function () { P.follow = false; $('bMe').classList.remove('on'); } };
var opt = OptUI(XO);
XO.terrain = opt.terrain; XO.planned = opt.planned; XO.place = opt.place; XO.cho = opt.cho; XO.stamp = opt.stamp; XO.csv = opt.csv; XO.huong = huong; XO.toiUu = opt.phanTich; XO.startRec = startRec; XO.stopRec = stopRec; XO.dongLog = dongLog;
XO.bao = bao; XO.baoCao = BaoCao(XO);
XO.muc = function (k) {
  ['pa', 'den', 'opt', 'ss', 'pci'].forEach(function (x) { $(x).hidden = x !== k; }); document.querySelector('.seg').hidden = k === 'pa'; $('optH').textContent = k === 'pa' ? 'Phản ánh khách hàng' : 'Phân tích';
  document.querySelectorAll('.seg button').forEach(function (e) { e.classList.toggle('on', e.dataset.s === k); });
}; XO.soSanh = function (a, b) { XO.muc('ss'); page('opt'); $('p-opt').scrollTop = 0; return ss.mo(a, b); };
XO.lop = function (t) { if ((S.lop || null) !== (t || null)) { S.lop = t || null; drawSites(); } };
XO.bar = function (t, off) { var e = $('lop'); e.hidden = false; e.querySelector('span').textContent = t; e.querySelector('button').onclick = function () { e.hidden = true; closeSheet(); off(); }; };
var den = DenUI(XO), ss = SoSanhUI(XO), pci = PciUI(XO); XO.pci = pci; XO.chep = chep; XO.nguon = function (t, s) { SRC[t] = s; save(); }; XO.napCel = function () { return loadCels().then(function () { if ($('p-set').classList.contains('on')) renderSet(); }); };
var may = XO.may = May(XO), logT = LogTinh(XO), phieu = XO.phieu = PhieuUI(XO), pa = PhanAnhUI(XO);
document.querySelectorAll('.seg button').forEach(function (b) { b.onclick = function () { XO.muc(b.dataset.s); }; });
function chep(s, xong) {
  function cu() { var e = document.createElement('textarea'); e.value = s; e.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.appendChild(e); e.focus(); e.select(); e.setSelectionRange(0, s.length); var ok = false; try { ok = document.execCommand('copy'); } catch (x) { } e.remove(); toast(ok ? xong : 'Máy không cho chép'); }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s).then(function () { toast(xong); }, cu); else cu();
}
/* ================= Trang chính ================= */
function vaoMuc(k) { XO.muc(k); page('opt'); $('p-opt').scrollTop = 0; }
document.querySelectorAll('[data-m]').forEach(function (b) { b.onclick = function () { vaoMuc(b.dataset.m); }; });
$('optB').onclick = function () { page('home'); };
$('hsig').onclick = function () { page('sig'); };
$('hpa').onclick = function () { if (pa.dangDo()) { page('map'); return; } pa.vao(); vaoMuc('pa'); };
$('hdo').onclick = function () { page('map'); if (S.rec) return; if (S.viewLog) dongLog(); startRec(); };
$('htr').onclick = function () { page('map'); $('bFind').click(); };
/* Chỉ đổi chữ, không dựng lại nút: mẫu đo tới liên tục, dựng lại sẽ làm mất lần chạm. */
function renderHome() {
  if (!$('p-home').classList.contains('on')) return; phieu.home();
  var a = S.last, m = a && a.main, l = C.levelOf(m ? m.lvl : null), n = pa.chua(), g = pa.dangDo(), chu = function (id, t) { var e = $(id).querySelector('.sub'); if (e.textContent !== t) e.textContent = t; };
  $('hsig').innerHTML = '<i style="background:' + l.color + '"></i><span><b>' + E(title(a)) + '</b><span class="sub">' + E(m ? [m.lvl == null ? '' : m.lvl + ' dBm', l.label, a.g ? 'cách ' + km(a.g.d) : ''].filter(Boolean).join(' · ') : 'Chạm để xem thông số') + '</span></span>';
  chu('hpa', g ? 'Đang đo, chạm để quay lại' : n ? n + ' phản ánh chưa xử lý xong' : 'Đo tại nhà khách, nhận nguyên nhân và cách xử lý');
  chu('hdo', S.rec ? 'Đang ghi ' + S.rec.n + ' điểm, chạm để quay lại' : 'Ghi mức sóng dọc đường, có âm báo khi mất sóng'); $('hdo').classList.toggle('on', !!S.rec); $('hpa').classList.toggle('on', g);
}
MapData.changed = function () { base.redraw(); if (names._map) names.draw(); };
/* Bản đồ tự cập nhật theo chu kỳ, chỉ khi có mạng và không ghi log. */
function mapAuto() { if (navigator.onLine === false || S.rec || !MapUpdate.due() || MapUpdate.busy()) return; MapUpdate.update(S.cells).then(function (r) { if (r && r.moi) toast('Bản đồ đã cập nhật dữ liệu ' + ngay(r.v)); }, function () { }).then(function () { if ($('p-set').classList.contains('on')) mapBox(); }); }
function ngay(v) { return v.slice(0, 10).split('-').reverse().join('/'); }
var mapMsg = '';
function mapBox() {
  var e = $('mup'); if (!e) return; var o = MapUpdate.opt(), run = MapUpdate.busy();
  function sel(id, v, l) { return '<select id="' + id + '">' + l.map(function (x) { return '<option value="' + x[0] + '"' + (String(v) === String(x[0]) ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>'; }
  e.innerHTML = '<div class="f"><span>Tự cập nhật bản đồ</span>' + sel('mky', o.ky, [[7, 'Mỗi tuần'], [30, 'Mỗi tháng'], [0, 'Tắt']]) + '</div><div class="f"><span>Phạm vi tải</span>' + sel('mvu', o.vung, [['tram', 'Vùng có trạm'], ['vn', 'Cả nước']]) + '</div><p class="sub">Dữ liệu ngày ' + ngay(MapUpdate.ver()) + '. ' + (mapMsg || (o.luc ? 'Kiểm tra lúc ' + new Date(o.luc).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) + '.' : 'Chưa kiểm tra lần nào.')) + '</p><div class="btns"><button class="b" id="mgo"' + (run ? ' disabled' : '') + '>Cập nhật bản đồ ngay</button></div>';
  $('mky').onchange = function () { MapUpdate.set('ky', +this.value); mapAuto(); }; $('mvu').onchange = function () { MapUpdate.set('vung', this.value); mapMsg = this.value === 'vn' ? 'Cả nước tải khoảng 67 MB, nên dùng Wi-Fi.' : ''; mapBox(); };
  $('mgo').onclick = function () {
    if (S.rec) { toast('Hãy dừng ghi log rồi cập nhật'); return; } mapMsg = 'Đang kiểm tra'; var p = MapUpdate.update(S.cells, function (n, t) { mapMsg = 'Đang tải ' + n + '% của ' + (t / 1048576).toFixed(1).replace('.', ',') + ' MB'; var q = $('mup') && $('mup').querySelector('p'); if (q) q.textContent = mapMsg; });
    mapBox(); p.then(function (r) { mapMsg = r && r.moi ? 'Đã cập nhật ' + r.n + ' mảnh bản đồ.' : 'Bản đồ đang là dữ liệu mới nhất.'; }, function (x) { mapMsg = x.message; }).then(mapBox);
  };
}
setTiles(); renderCard(); renderRec(); push();
var upd = UpdateUI({ N: N, E: E, toast: toast, rec: function () { return !!S.rec; } });
loadCels().then(function () { N.ready(); upd.auto(); renderHome(); may.dongBo(); setTimeout(mapAuto, 8000); if (S.rec) replayRec(); });
})();
/* Máy có WebView cũ không hỗ trợ khoảng cách trong flex thì dùng lề thay (app.css, .kogap) */
(function () {
  var d = document.createElement('div'); d.style.cssText = 'position:absolute;visibility:hidden;display:flex;flex-direction:column;row-gap:1px'; d.appendChild(document.createElement('i')); d.appendChild(document.createElement('i'));
  document.body.appendChild(d); if (d.scrollHeight !== 1) document.body.classList.add('kogap'); d.remove();
})();
