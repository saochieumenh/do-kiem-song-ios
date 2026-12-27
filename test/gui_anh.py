import socket, struct, sys
# Gửi một ảnh cho app như phần mở rộng ghi màn hình vẫn làm
d = b"" if sys.argv[1] == "nhu-cu" else open(sys.argv[1], "rb").read()
if sys.argv[1].endswith(".txt"): d = b"TXT" + d
s = socket.create_connection(("127.0.0.1", 47811), 5)
s.sendall(struct.pack(">I", len(d)) + d)
s.settimeout(2)
try: print('trả lời:', s.recv(1))
except OSError as e: print('trả lời: lỗi', e)
s.close()
