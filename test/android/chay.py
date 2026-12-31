"""Chạy app trên Android giả lập: điều khiển trang trong WebView qua cổng gỡ lỗi, bấm nút thật bằng adb."""
import json, re, subprocess, sys, time, urllib.request
import websocket
def adb(*a, bo=False): r = subprocess.run(['adb', *a], capture_output=True, text=True); assert bo or r.returncode == 0, (a, r.stdout, r.stderr); return r.stdout
def chup(n): open(f'kq/{n}.png', 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
P = 'vn.gialai.dokiemsong'; n = [0]
def noi():
    for _ in range(40):
        pid = adb('shell', 'pidof', P, bo=True).strip()
        if pid:
            adb('forward', 'tcp:9222', 'localabstract:webview_devtools_remote_' + pid, bo=True)
            try: l = [x for x in json.load(urllib.request.urlopen('http://127.0.0.1:9222/json', timeout=5)) if x['type'] == 'page']; w = websocket.create_connection(l[0]['webSocketDebuggerUrl'], timeout=120, suppress_origin=True); return w
            except Exception as e: loi = e
        time.sleep(1)
    raise SystemExit(f'không nối được WebView: {loi}')
def js(s, cho=True):
    n[0] += 1; w.send(json.dumps({'id': n[0], 'method': 'Runtime.evaluate', 'params': {'expression': s, 'awaitPromise': cho, 'returnByValue': True, 'userGesture': True}}))
    while True:
        r = json.loads(w.recv())
        if r.get('id') == n[0]: assert 'exceptionDetails' not in r['result'], r['result']['exceptionDetails']; return r['result']['result'].get('value')
def doi(s, t, ms=30):
    h = time.time() + ms
    while time.time() < h:
        v = js(s)
        if v: return v
        time.sleep(.4)
    chup('het-gio'); raise SystemExit('hết giờ chờ ' + t + ' | ' + str(js("document.querySelector('.page.on').innerText.slice(0,400)")) + str(js('window.KIEM')))
def nut(*chu):      # bấm nút của màn hình hệ thống theo chữ hoặc mô tả
    for _ in range(20):
        adb('shell', 'uiautomator', 'dump', '/sdcard/u.xml', bo=True); x = adb('shell', 'cat', '/sdcard/u.xml', bo=True)
        for m in re.finditer(r'<node [^>]*>', x):
            g = m.group(); 
            if any(re.search(r'(text|content-desc|resource-id)="%s"' % c, g, re.I) for c in chu): a = [int(v) for v in re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', g).groups()]; adb('shell', 'input', 'tap', str((a[0] + a[2]) // 2), str((a[1] + a[3]) // 2)); return True
        time.sleep(1)
    chup('khong-thay-nut'); open('kq/u.xml', 'w').write(x); return False
def cham(sel):      # chạm thật vào một phần tử của trang
    q = js(f"(()=>{{const e=document.querySelector({json.dumps(sel)});e.scrollIntoView({{block:'center'}});const r=e.getBoundingClientRect();return [(r.x+r.width/2)*devicePixelRatio,(r.y+r.height/2)*devicePixelRatio]}})()"); y0 = tren[0]; adb('shell', 'input', 'tap', str(int(q[0])), str(int(q[1] + y0)))
adb('install', '-r', 'test/android/app.apk')
for q in ('ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'READ_PHONE_STATE', 'POST_NOTIFICATIONS'): adb('shell', 'pm', 'grant', P, 'android.permission.' + q, bo=True)
adb('shell', 'settings', 'put', 'secure', 'location_mode', '3', bo=True); adb('emu', 'geo', 'fix', '108.0071', '14.0062'); adb('shell', 'am', 'start', '-W', '-n', P + '/.MainActivity')
w = noi(); doi("!!window.Native&&!document.querySelector('#p-home.on .khong')&&((document.querySelector('#hql')||{children:[]}).children.length>0)", 'mở app', 60); time.sleep(3); chup('1-mo-app')
x = adb('shell', 'dumpsys', 'window', 'windows'); m = re.search(r'type=statusBars[^\n]*frame=\[0,0\]\[\d+,(\d+)\]', x + adb('shell', 'dumpsys', 'window')); sb = int(m.group(1)) if m else 0
H = int(re.search(r'(\d+)x(\d+)', adb('shell', 'wm', 'size')).group(2)); tren = [sb if js('innerHeight*devicePixelRatio') < H - 5 else 0]; print('thanh trạng thái', sb, 'lệch', tren, 'cao', H, js('innerHeight*devicePixelRatio'))
print('phiên bản', js('Native.version()'), js('navigator.userAgent')); print('đáy trang và thanh dưới', js("[document.querySelector('.page.on').getBoundingClientRect().bottom,document.querySelector('nav').getBoundingClientRect().top,document.body.className]+''")); assert js("document.querySelector('.page.on').getBoundingClientRect().bottom<=document.querySelector('nav').getBoundingClientRect().top+1"); assert not js("document.querySelector('#warn').hidden===false"), js("document.querySelector('#warn').innerText")
# Giọng thu sẵn: phần lõi phát được đủ năm câu (khi tắt màn hình), trang cũng phát được (khi đang mở app)
adb('logcat', '-c'); [(js(f"Native.bao('{k}','x')"), time.sleep(1.6)) for k in ('mat', 'co', 'doi', 'du', 'phieu')]; l = adb('logcat', '-d'); open('kq/am-thanh.txt', 'w').write(l); assert 'phat ' not in ''.join(x for x in l.split('\n') if 'AmThanh' in x), 'lõi không phát được giọng'
print('giọng', js("fetch('giong/doi.mp3').then(r=>r.arrayBuffer()).then(b=>new AudioContext().decodeAudioData(b)).then(b=>'trang đọc được '+b.duration.toFixed(2)+' giây')"), '| lõi mở trình phát', len(re.findall('MediaPlayer|NuPlayer', l)), 'dòng')
for i in range(3): adb('emu', 'geo', 'fix', '108.0071', '14.0062'); time.sleep(1)
print('mẫu đo', js("document.querySelector('#hsig').innerText")); js('window.KIEM_DUNG=1'); js(open('test/kiem.js', encoding='utf-8').read().rstrip().rstrip(';'), False)
h = time.time() + 90
while time.time() < h and not re.search('DỪNG|HỎNG', str(js('window.KIEM'))): adb('emu', 'geo', 'fix', '108.0071', '14.0062'); time.sleep(1)
print('\n'.join(js('window.KIEM') or [])); chup('2-phieu'); assert 'DỪNG' in str(js('window.KIEM'))
# Chụp bằng máy ảnh thật của giả lập
a = js("document.querySelectorAll('#ql .al img').length"); cham('#ql .ac'); time.sleep(4); chup('3-may-anh')
nut('Shutter', 'Shutter button', 'Take photo', '.*shutter_button', 'Capture photo'); time.sleep(4); chup('4-da-chup'); nut('Done', 'OK', '.*done_button', '.*btn_done', 'Accept') or (print('máy ảnh giả lập không trả nút Xong, chụp lại'), nut('Shutter', '.*shutter_button'), time.sleep(8), nut('Done', 'OK', '.*done_button', '.*btn_done')); time.sleep(3); chup('5-ve-phieu')
if 'camera2' in adb('shell', 'dumpsys', 'window', bo=True).split('mCurrentFocus')[-1][:120]: print('MÁY ẢNH GIẢ LẬP TREO, bỏ qua bước chụp'); adb('shell', 'input', 'keyevent', '4'); time.sleep(3); chup('5-huy-chup'); assert js("document.querySelectorAll('#ql .al img').length") == a; js("document.querySelector('#ql .ac').disabled&&0")
else: b = doi(f"document.querySelectorAll('#ql .al img').length>{a}&&document.querySelectorAll('#ql .al img').length", 'ảnh chụp vào phiếu', 25); print('ảnh từ máy ảnh', a, '->', b, js("[...document.querySelectorAll('#ql .al img')].map(i=>i.naturalWidth+'x'+i.naturalHeight).join(', ')"))
js('window.KIEM_GUI().catch(e=>KIEM.push("HỎNG "+e.message))'); k = js('window.KIEM'); print('\n'.join(k[-3:])); assert 'KIỂM TRA ĐẠT' in str(k) and 'LỖI' not in str(k); chup('6-da-gui')
# Ghi log khi tắt màn hình, rồi mở lại
js("document.querySelector('nav [data-p=map]').click();document.querySelector('#bRec').click()"); time.sleep(4); adb('shell', 'input', 'keyevent', '26')
for i in range(12): adb('emu', 'geo', 'fix', str(108.0071 + i * 2e-4), '14.0062'); time.sleep(1)
adb('shell', 'input', 'keyevent', '224'); adb('shell', 'wm', 'dismiss-keyguard', bo=True); time.sleep(3); chup('7-ghi-log'); t = js("document.querySelector('#bRec').innerText"); print('ghi log', t); d = int(re.search(r'(\d+) điểm', t).group(1)); assert d >= 6, t
js("document.querySelector('#bRec').click()"); time.sleep(1); l = json.loads(js('Native.listLogs()')); print(l); assert l and l[0]['size'] > 500
# App bị hệ thống tắt giữa lúc đang ghi: log đã ghi phải còn
js("document.querySelector('#bRec').click()")
for i in range(8): adb('emu', 'geo', 'fix', str(108.0071 + i * 2e-4), '14.0062'); time.sleep(1)
adb('shell', 'am', 'force-stop', P)
# Mất mạng: app vẫn mở, báo đúng
adb('shell', 'svc', 'wifi', 'disable'); adb('shell', 'svc', 'data', 'disable'); time.sleep(20); adb('shell', 'am', 'start', '-W', '-n', P + '/.MainActivity'); w = noi(); doi("((document.querySelector('#hql')||{children:[]}).children.length>0)", 'mở lại khi mất mạng', 40); js("document.querySelector('nav [data-p=map]').click()"); time.sleep(3); chup('8-mat-mang'); print('onLine khi tắt mạng', js('navigator.onLine'), 'vẫn đăng nhập', js("!!localStorage.taikhoan")); l = json.loads(js('Native.listLogs()')); print('log sau khi app bị tắt', l); assert len(l) == 2 and min(x['size'] for x in l) > 500
c = adb('logcat', '-d', '-s', 'AndroidRuntime:E', 'chromium:E'); open('kq/logcat.txt', 'w').write(adb('logcat', '-d')); assert P not in ''.join(x for x in c.split('\n') if 'FATAL' in x or 'Process:' in x), c; print('ANDROID ĐẠT')
