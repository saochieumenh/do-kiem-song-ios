"""Kho cập nhật giả cho máy giả lập: kho_gia.py <www> <thư mục kho> <số bản> tot|hong|sua"""
import base64, hashlib, json, os, subprocess, sys
www, kho, so, kieu = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]; os.makedirs(kho, exist_ok=True); os.makedirs('out', exist_ok=True); K = 'out/khoa.pem'
if not os.path.exists(K): subprocess.run(f'openssl ecparam -name prime256v1 -genkey -noout -out {K}', shell=True, check=True)
f = {n: open(f'{www}/{n}', 'rb').read() for n in os.listdir(www) if n.endswith(('.js', '.css', '.html'))}
f['ban.json'] = json.dumps({'so': so, 'ten': f'{so}.0'}).encode()
if kieu == 'hong': f['app.js'] = b'throw new Error("goi hong");'
g = json.dumps({k: base64.b64encode(v).decode() for k, v in f.items()}).encode(); open(f'{kho}/goi.json', 'wb').write(g)
x = {'so': so, 'ten': f'{so}.0', 'size': len(g), 'sha': hashlib.sha256(g).hexdigest(), 'file': 'goi.json', 'can': 1, 'moi': ['Bản thử']}
d = json.dumps({'iphone': {'goi': x, 'app': None}}).encode(); open('out/d', 'wb').write(d); s = subprocess.run(['openssl', 'dgst', '-sha256', '-sign', K, 'out/d'], check=True, capture_output=True).stdout
if kieu == 'sua': d = d.replace(b'101.0', b'101.1')
json.dump({'d': base64.b64encode(d).decode(), 's': base64.b64encode(s).decode()}, open(f'{kho}/ban-moi.json', 'w'))
