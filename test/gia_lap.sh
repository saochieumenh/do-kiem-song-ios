#!/bin/bash
# Chạy app trên iPhone giả lập với cellfile giả, gửi hai ảnh Field Test giả và kiểm tra app có đổi cell.
set -ex
APP=out/Build/Products/Release-iphonesimulator/DoKiemSong.app ID=vn.gialai.dokiemsong
mkdir -p kq
# Phần đọc chữ chạy bằng Vision của macOS, cùng mã nguồn với app
swiftc -O App/Ocr.swift test/ocr/main.swift -o out/ocr
for i in 1 2; do out/ocr test/man-hinh-$i.jpg > kq/chu-$i.txt; cat kq/chu-$i.txt; done
gui() {   # gửi ảnh, nếu máy giả lập không đọc được ảnh thì gửi chữ đã đọc ở trên
  [ "$TEXT" = 1 ] || { python3 test/gui_anh.py test/man-hinh-$1.jpg || true; sleep 5; }
  if ! grep -q "Cell" "$DATA/Documents/logs/debug.txt" || [ "$TEXT" = 1 ]; then TEXT=1; echo "KQ: gửi chữ $1"; python3 test/gui_anh.py kq/chu-$1.txt || true; sleep 4; fi
}
DEV=$(xcrun simctl list devices available -j | python3 -c "import json,sys;d=json.load(sys.stdin)['devices'];l=[(k,x['udid']) for k,v in d.items() if 'iOS' in k for x in v if x['name'].startswith('iPhone')];print(sorted(l)[-1][1])")
xcrun simctl bootstatus "$DEV" -b
# Ghép cellfile giả vào app như lúc làm file cài
mkdir -p "$APP/www/cel" && cp test/mau-4G.txt "$APP/www/cel/4G.cel"
xcrun simctl install "$DEV" "$APP"
xcrun simctl privacy "$DEV" grant location "$ID"
xcrun simctl location "$DEV" set 14.0062,108.0071
DATA=$(xcrun simctl get_app_container "$DEV" $ID data)
xcrun simctl launch "$DEV" $ID -log; sleep 12
gui 1; sleep 6
xcrun simctl io "$DEV" screenshot kq/1.png
# Đưa app xuống nền rồi mới gửi ảnh cell thứ hai, giống lúc đang mở Field Test
xcrun simctl launch "$DEV" com.apple.Preferences; sleep 8
gui 2; sleep 8
for i in 1 2 3; do python3 test/gui_anh.py nhu-cu; sleep 3; done      # màn hình không đổi: vẫn phải ghi tiếp
xcrun simctl io "$DEV" screenshot kq/2-nen.png
cp "$DATA"/Documents/logs/* kq/; cat "$DATA/Documents/logs/debug.txt"
xcrun simctl launch "$DEV" $ID; sleep 4
xcrun simctl io "$DEV" screenshot kq/3.png
xcrun simctl terminate "$DEV" $ID
xcrun simctl launch "$DEV" $ID -panel; sleep 8
xcrun simctl io "$DEV" screenshot kq/4-bang.png
xcrun simctl terminate "$DEV" $ID
xcrun simctl launch "$DEV" $ID -panel -ft tat; sleep 6; gui 2; sleep 4; xcrun simctl io "$DEV" screenshot kq/4d-phim-tat.png
grep -q "mở Phím tắt: true" "$DATA/Documents/logs/debug.txt"; echo "KQ: có hình thì tự chạy phím tắt"
xcrun simctl terminate "$DEV" $ID
xcrun simctl launch "$DEV" $ID -panel -ft ma; sleep 6; xcrun simctl io "$DEV" screenshot kq/4b-cho.png; gui 2; sleep 3; xcrun simctl io "$DEV" screenshot kq/4c-ma.png
grep -q "báo mở Field Test" "$DATA/Documents/logs/debug.txt"; echo "KQ: có hình thì báo mở Field Test"
xcrun simctl launch "$DEV" com.apple.Preferences; sleep 4; gui 1; sleep 3      # giống đang ở Field Test
xcrun simctl launch "$DEV" $ID; sleep 4; xcrun simctl io "$DEV" screenshot kq/4e-tro-lai.png
# Phát màn hình một lần, đo nhiều lượt: tạm dừng trên cửa sổ nổi, Dừng vẫn giữ đọc màn hình, chỉ nút tắt mới gửi lệnh "S"
xcrun simctl terminate "$DEV" $ID; rm -f "$DATA"/Documents/logs/*.jsonl
dem() { cat "$DATA"/Documents/logs/*.jsonl | wc -l | tr -d ' '; }
so() { ls "$DATA"/Documents/logs/*.jsonl | wc -l | tr -d ' '; }
# Chờ tới khi log có nhiều hơn $1 điểm, máy thử có lúc rất chậm
hon() { for k in $(seq 10); do test "$(dem)" -gt "$1" && return 0; gui $2; done; return 1; }
lenh() { python3 test/gui_anh.py "JS:$1"; sleep 3; }
ghi() { lenh "prompt('dks',JSON.stringify(['thuGhi',$1]))"; }
xcrun simctl launch "$DEV" $ID -log; sleep 8; python3 test/gui_anh.py nhip; gui 1; hon 0 1
ghi false; a=$(dem); gui 2; python3 test/gui_anh.py nhu-cu; sleep 3; test "$(dem)" = "$a"; xcrun simctl io "$DEV" screenshot kq/4f-tam-dung.png
ghi true; gui 1; hon "$a" 1; test "$(so)" = 1; echo "KQ: tạm dừng không ghi, ghi tiếp vào cùng log"
lenh "document.querySelector('nav [data-p=map]').click();document.getElementById('bRec').click()"; python3 test/gui_anh.py nhip | tee kq/tra-loi.txt; grep -q "b''" kq/tra-loi.txt
xcrun simctl io "$DEV" screenshot kq/4g-dung.png
lenh "document.getElementById('bRec').click()"; gui 2; test "$(so)" = 2; xcrun simctl io "$DEV" screenshot kq/4h-luot-2.png; echo "KQ: lượt hai ghi luôn, không phải bật lại"
lenh "document.getElementById('bRec').click()"; lenh "document.getElementById('bAuto').click()"; python3 test/gui_anh.py nhip | tee kq/tra-loi.txt; grep -q "b'S'" kq/tra-loi.txt; echo "KQ: tắt đọc màn hình"
xcrun simctl io "$DEV" screenshot kq/4i-tat.png
# Đang ghi mà mất chia sẻ thì phải báo; không ghi quá hạn thì tự tắt, chưa tới hạn thì vẫn giữ
xcrun simctl terminate "$DEV" $ID; rm -f "$DATA/Documents/logs/debug.txt"
xcrun simctl launch "$DEV" $ID -log -han 40; sleep 12; python3 test/gui_anh.py nhip; sleep 20
for k in $(seq 10); do grep -q "mất chia sẻ" "$DATA/Documents/logs/debug.txt" && break; sleep 3; done; grep "mất chia sẻ" "$DATA/Documents/logs/debug.txt"; echo "KQ: mất chia sẻ thì báo"
lenh "document.querySelector('nav [data-p=map]').click();document.getElementById('bRec').click()"
python3 test/gui_anh.py nhip | tee kq/tra-loi.txt; grep -q "b''" kq/tra-loi.txt; echo "KQ: chưa tới hạn thì giữ"
for k in $(seq 40); do python3 test/gui_anh.py nhip | tee kq/tra-loi.txt; grep -q "b'S'" kq/tra-loi.txt && break; sleep 3; done; grep -q "b'S'" kq/tra-loi.txt; echo "KQ: quá hạn thì tự tắt"
rm -f "$DATA"/Documents/logs/*.jsonl
python3 - <<'P'
import glob, json
seen = []
for f in glob.glob('kq/*.jsonl'):
    for l in open(f):
        s = json.loads(l); c = s['cells'][0]; k = (c['ci'], c.get('pci'), c.get('rsrp'), c.get('tac'), c.get('arfcn'), c.get('snr'), 'loc' in s)
        if k not in seen: seen.append(k)
n = {}
for f in glob.glob('kq/*.jsonl'):
    for l in open(f): s = json.loads(l); n.setdefault(s['cells'][0]['ci'], []).append(s['ft'])
print('KQ số điểm:', {k: len(v) for k, v in n.items()})
assert all(len(set(v)) == len(v) for v in n.values()), 'ghi trùng một lần đọc'
assert len(n[102400012]) in (3, 4), n      # máy thử chậm: hai lần đọc rơi vào cùng một nhịp ghi thì chỉ ghi một điểm
print('KQ:', seen)
assert all(k[6] for k in seen), 'mất vị trí'
assert [k[:6] for k in seen] == [(102400011, 100, -92, 4999, 1300, 16.4), (102400012, 101, -104, 4999, 1300, 16.4)], seen
P

# Cập nhật trong app: ký một kho giả, tải gói 99, rồi thử một gói hỏng phải tự quay về
xcrun simctl terminate "$DEV" $ID
python3 test/kho_gia.py "$APP/www" "$DATA/Documents/kho" 99 tot; PUB=$(openssl ec -in out/khoa.pem -pubout -outform DER | base64 | tr -d '\n')
xcrun simctl launch "$DEV" $ID -capnhat -kho "file://$DATA/Documents/kho/" "$PUB"; sleep 14
xcrun simctl io "$DEV" screenshot kq/5-cap-nhat.png
P="$DATA/Library/Application Support"; ls "$P"; echo "KQ gói:" $(cat "$P/goi-99/ban.json")
xcrun simctl terminate "$DEV" $ID; python3 test/kho_gia.py "$APP/www" "$DATA/Documents/kho" 100 hong
xcrun simctl launch "$DEV" $ID -capnhat -kho "file://$DATA/Documents/kho/" "$PUB"; sleep 45
xcrun simctl io "$DEV" screenshot kq/6-goi-hong.png
test ! -e "$P/goi-100" && echo "KQ: gói hỏng đã bị bỏ"
python3 test/kho_gia.py "$APP/www" "$DATA/Documents/kho" 101 sua; xcrun simctl terminate "$DEV" $ID
xcrun simctl launch "$DEV" $ID -capnhat -kho "file://$DATA/Documents/kho/" "$PUB"; sleep 12
xcrun simctl io "$DEV" screenshot kq/7-sai-chu-ky.png
test ! -e "$P/goi-101" && echo "KQ: không nhận gói sai chữ ký"

# Bản đồ tự cập nhật từ kho thật, và màn hình Điểm đen
xcrun simctl terminate "$DEV" $ID; xcrun simctl launch "$DEV" $ID -bando; sleep 12
xcrun simctl io "$DEV" screenshot kq/8-ban-do.png
xcrun simctl terminate "$DEV" $ID; xcrun simctl launch "$DEV" $ID -diemden; sleep 45
xcrun simctl io "$DEV" screenshot kq/9-diem-den.png

# Cửa sổ nổi khi đo theo tuyến: có tuyến tím, điểm đo tô màu, vẫn có đường nối tới trạm
xcrun simctl terminate "$DEV" $ID; rm -f "$DATA"/Documents/logs/*.jsonl; xcrun simctl location "$DEV" set 14.0062,108.0071
xcrun simctl launch "$DEV" $ID -log -panel; sleep 10
lenh "prompt('dks',JSON.stringify(['tuyen',JSON.stringify({p:[[14.0062,108.0071],[14.0062,108.0080],[14.0062,108.0090],[14.0062,108.0100],[14.0072,108.0100],[14.0082,108.0100],[14.0082,108.0090],[14.0082,108.0080]],nha:[14.0062,108.0071]})]))"
i=1; for v in 14.0062,108.0071 14.0062,108.0075 14.0062,108.0080 14.0062,108.0085 14.0062,108.0090 14.0062,108.0095; do xcrun simctl location "$DEV" set $v; sleep 2; gui $i; i=$((3 - i)); done
hon 3 1; sleep 3; xcrun simctl io "$DEV" screenshot kq/12-tuyen.png; echo "KQ: vẽ tuyến trên cửa sổ nổi"

# Đăng nhập, phiếu audit kèm ảnh, la bàn, cellfile: chạy test/kiem.js ngay trong app
xcrun simctl terminate "$DEV" $ID; rm -f "$DATA/Documents/logs/"*.jsonl; cp test/kiem.js "$DATA/Documents/kiem.js"
xcrun simctl launch "$DEV" $ID -kiem; for i in $(seq 40); do sleep 2; test -e "$DATA/Documents/kiem.txt" && break; [ $i = 16 ] && xcrun simctl io "$DEV" screenshot kq/10-kiem-giua.png; done
xcrun simctl io "$DEV" screenshot kq/11-kiem.png; cp "$DATA/Documents/kiem.txt" kq/; cat kq/kiem.txt; grep -q "KIỂM TRA ĐẠT" kq/kiem.txt; ! grep -q "LỖI" kq/kiem.txt
