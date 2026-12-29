/* Phần "Phiên bản" trong Cài đặt: kiểm tra, tải và áp dụng bản mới. App gốc lo việc tải và xác thực chữ ký. */
(function () {
'use strict';
function mb(n) { return (n / 1048576).toFixed(n < 1e7 ? 1 : 0).replace('.', ',') + ' MB'; }
window.UpdateUI = function (X) {
  var N = X.N, E = X.E, st = { st: '' }, last = 0, quiet = false, KEY = 'capnhat';
  if (!N.updCheck) return { render: function () {}, auto: function () {}, ten: function () { return ''; } };
  function me() { try { return JSON.parse(N.updInfo()); } catch (e) { return {}; } }
  function offer(m) {
    var i = me(), g = m && m.goi, a = m && m.app;
    return { goi: g && g.so > i.so && g.can <= i.app && g.so !== i.hong ? g : null, app: a && a.so > i.app ? a : null };
  }
  var man = null; try { man = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
  man = man || {};
  function best() { var o = offer(man.moi); return o.app || o.goi; }
  function dot() { var b = document.querySelector('nav [data-p=set]'); if (b) b.classList.toggle('co-moi', !!best()); }
  function render() {
    var el = document.getElementById('upd'); if (!el) return;
    var i = me(), o = offer(man.moi), b = o.app || o.goi, busy = /^(xem|tai|cai)$/.test(st.st), h = '<div class="f"><span><b>Phiên bản ' + E(i.ten) + '</b><div class="sub">';
    if (st.st === 'xem') h += 'Đang kiểm tra'; else if (st.st === 'tai') h += 'Đang tải ' + st.pct + '%'; else if (st.st === 'cai') h += 'Đang mở trình cài đặt';
    else if (st.st === 'quyen') h += 'Bật "Cho phép từ nguồn này" rồi quay lại bấm Cập nhật.'; else if (st.st === 'loi') h += '<span class="alert">' + E(st.loi) + '</span>';
    else if (b) h += b === o.app && b.so <= i.so ? 'Giao diện đã mới nhất. Phần lõi của app có bản ' + E(b.ten) + ', cần cài lại để dùng đủ chức năng.' : 'Có bản ' + E(b.ten); else if (i.hong && man.moi && man.moi.goi.so === i.hong) h += 'Bản ' + E(man.moi.goi.ten) + ' không chạy được trên máy này nên app đã quay về bản cũ.'; else h += man.t ? 'Đang dùng bản mới nhất. Kiểm tra lúc ' + new Date(man.t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : 'Chưa kiểm tra lần nào';
    h += '</div></span></div>';
    if (st.st === 'tai') h += '<div class="bar2"><i style="width:' + st.pct + '%"></i></div>';
    if (b && b.moi && b.moi.length) h += '<ul class="moi">' + b.moi.map(function (x) { return '<li>' + E(x) + '</li>'; }).join('') + '</ul>';
    if (b && o.app && i.may === 'iphone') h += '<p class="sub">Bản này thay cả phần lõi của app nên iPhone không tự cài được. Mở trang tải trên máy tính, tải file IPA rồi cài đè bằng Sideloadly. Log và cellfile vẫn còn.</p>';
    h += '<div class="btns">';
    if (b) h += '<button class="b p" data-u="' + (o.app ? 'app' : 'goi') + '"' + (busy ? ' disabled' : '') + '>' + (o.app && i.may === 'iphone' ? 'Mở trang tải' : 'Cập nhật (' + mb(b.size) + ')') + '</button>';
    if (o.app && o.goi) h += '<button class="b" data-u="goi"' + (busy ? ' disabled' : '') + '>Chỉ cập nhật giao diện (' + mb(o.goi.size) + ')</button>';
    h += '<button class="b" data-u="xem"' + (busy ? ' disabled' : '') + '>Kiểm tra bản mới</button>';
    if (i.goi) h += '<button class="b" data-u="goc"' + (busy ? ' disabled' : '') + '>Về bản gốc</button>';
    el.innerHTML = h + '</div>';
    el.querySelectorAll('[data-u]').forEach(function (e) { e.onclick = function () { act(e.dataset.u, e); }; });
  }
  function act(k, e) {
    if (k === 'xem') return check(false);
    if (X.rec()) return X.toast('Hãy dừng ghi log rồi cập nhật');
    if (k === 'goc') { if (!e.dataset.ok) { e.dataset.ok = 1; e.textContent = 'Bấm lần nữa để về bản gốc'; return; } return N.updReset(); }
    if (!last) { want = k; return check(false); }      // danh sách lưu từ lần trước: lấy lại cho đúng bản mới nhất rồi mới tải
    go(k);
  }
  var want = null;
  function go(k) { if (k === 'app' && me().may === 'iphone') return N.openPage(offer(man.moi).app.trang); st = { st: 'tai', pct: 0 }; render(); if (k === 'app') N.updApp(); else N.updGet(); }
  function check(q) { quiet = q; if (!q) { st = { st: 'xem' }; render(); } N.updCheck(); }
  window.onUpdate = function (s) {
    var q = quiet; if (s.st === 'xong') {
      last = Date.now(); man = { t: last, moi: s.moi }; try { localStorage.setItem(KEY, JSON.stringify(man)); } catch (e) { } st = { st: '' }; dot();
      var o = offer(man.moi), w = want; want = null; quiet = false;
      if (w && o[w]) { go(w); return; }
      if (q && best() && best().so > me().so && man.moi && !X.rec()) X.toast('Có bản ' + best().ten + '. Vào Cài đặt để cập nhật.');
    } else { if (s.st === 'loi') { want = null; quiet = false; if (q) return; } st = s; }
    render();
  };
  return { render: render, ten: function () { return (me() || {}).ten; }, auto: function () { dot(); if (navigator.onLine !== false && Date.now() - (man.t || 0) > 12 * 3600e3) setTimeout(function () { check(true); }, 4000); } };
};
})();
