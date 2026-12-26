import CryptoKit
import UIKit

/// Cập nhật phần giao diện và phần tính toán ngay trong app. Chỉ nhận gói có chữ ký khớp khoá công khai bên dưới.
/// Phần lõi (đọc màn hình, cửa sổ nổi) vẫn phải cài file IPA mới, vì iOS không cho app tự cài app.
final class Updater {
    static let shared = Updater()
    private static var kho = "https://raw.githubusercontent.com/saochieumenh/do-kiem-song-cap-nhat/main/"
    private static var khoa = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE+HvqqKoM2yoZ9ns2UUCljYol2Kgknm/oQiBTBD/VaOf3YwXeXy1+D2BcY5WSYHgMK5dzVhgffOjbzeVhDwrNkA=="
    static let trang = "https://github.com/saochieumenh/do-kiem-song-cap-nhat/"

    /// Gọi trên main.
    var bao: (([String: Any]) -> Void)?
    var napLai: (() -> Void)?

    private struct Loi: Error { let chu: String }
    private let ud = UserDefaults.standard, fm = FileManager.default
    private let sanCo = Bundle.main.bundleURL.appendingPathComponent("www")
    private var goc: URL?, moi: [String: Any]?, ban = false, soGoc = 0

    private init() {
        #if targetEnvironment(simulator)      // chạy thử tự động khi build: kho và khoá giả
        let a = CommandLine.arguments
        if let i = a.firstIndex(of: "-kho"), a.count > i + 2 { Self.kho = a[i + 1]; Self.khoa = a[i + 2] }
        #endif
        soGoc = Self.docBan(sanCo).0
        let so = ud.integer(forKey: "goi"), d = dir(so)
        guard so > 0 else { return }
        guard so > soGoc, fm.fileExists(atPath: d.appendingPathComponent("index.html").path) else { boGoi(); return }
        let thu = ud.integer(forKey: "goiThu") + 1
        if ud.integer(forKey: "goiOk") != so, thu > 2 { loai(so) } else { ud.set(thu, forKey: "goiThu"); goc = d }
    }

    private static func docBan(_ d: URL) -> (Int, String) {
        let o = (try? Data(contentsOf: d.appendingPathComponent("ban.json"))).flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any]
        return ((o?["so"] as? NSNumber)?.intValue ?? 0, o?["ten"] as? String ?? "")
    }
    private func dir(_ so: Int) -> URL {
        let u = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]; try? fm.createDirectory(at: u, withIntermediateDirectories: true)
        return u.appendingPathComponent("goi-\(so)")
    }
    private func boGoi() { let so = ud.integer(forKey: "goi"); goc = nil; ["goi", "goiThu", "goiOk"].forEach(ud.removeObject); if so > 0 { try? fm.removeItem(at: dir(so)) } }
    /// Gói mở không lên: xoá, nhớ số để không mời cài lại.
    private func loai(_ so: Int) { boGoi(); ud.set(so, forKey: "goiHong") }

    /// File giao diện: ưu tiên gói đã cập nhật.
    func file(_ path: String) -> URL {
        if let g = goc?.appendingPathComponent(path), fm.fileExists(atPath: g.path) { return g }
        return sanCo.appendingPathComponent(path)
    }
    var dangThu: Bool { goc != nil && ud.integer(forKey: "goiOk") != ud.integer(forKey: "goi") }
    func moDuoc() { if goc != nil { ud.set(ud.integer(forKey: "goi"), forKey: "goiOk"); ud.set(0, forKey: "goiThu") } }
    /// Quá giờ mà giao diện mới chưa chạy.
    func quaGio() { if dangThu { loai(ud.integer(forKey: "goi")); napLai?() } }

    var tinhTrang: [String: Any] {
        let b = Self.docBan(goc ?? sanCo)
        return ["may": "iphone", "app": soGoc, "so": b.0, "ten": b.1, "goi": goc != nil, "hong": ud.integer(forKey: "goiHong")]
    }

    // MARK: Tải
    private func loi(_ s: String) { ban = false; bao?(["st": "loi", "loi": s]) }
    private func tai(_ url: String, _ max: Int, _ xong: @escaping (Data) -> Void) {
        guard let u = URL(string: url) else { loi("Danh sách bản mới không hợp lệ"); return }
        var r = URLRequest(url: u, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20); r.setValue("DoKiemSong", forHTTPHeaderField: "User-Agent")
        URLSession.shared.dataTask(with: r) { d, p, e in
            DispatchQueue.main.async {
                let k = (p as? HTTPURLResponse)?.statusCode ?? 200
                guard e == nil, let d = d else { self.loi("Không kết nối được kho cập nhật. Hãy kiểm tra mạng."); return }
                guard k == 200 else { self.loi(k == 404 ? "Chưa có bản cập nhật nào được đăng" : "Kho cập nhật báo lỗi \(k)"); return }
                guard d.count <= max else { self.loi("File tải về không đúng"); return }
                xong(d)
            }
        }.resume()
    }

    func kiemTra() {
        guard !ban else { return }; ban = true
        tai(Self.kho + "ban-moi.json" + (Self.kho.hasPrefix("https") ? "?t=\(Int(Date().timeIntervalSince1970 / 60))" : ""), 200_000) { d in
            do { let o = try Self.danhSach(d); guard let m = o["iphone"] as? [String: Any] else { throw Loi(chu: "Danh sách bản mới không hợp lệ") }; self.moi = m; self.ban = false; self.bao?(["st": "xong", "moi": m]) }
            catch { self.loi((error as? Loi)?.chu ?? "Danh sách bản mới không hợp lệ") }
        }
    }
    private static func danhSach(_ raw: Data) throws -> [String: Any] {
        guard let o = try JSONSerialization.jsonObject(with: raw) as? [String: String], let d = Data(base64Encoded: o["d"] ?? ""), let s = Data(base64Encoded: o["s"] ?? ""), let k = Data(base64Encoded: khoa) else { throw Loi(chu: "Danh sách bản mới không hợp lệ") }
        guard try P256.Signing.PublicKey(derRepresentation: k).isValidSignature(P256.Signing.ECDSASignature(derRepresentation: s), for: d) else { throw Loi(chu: "Chữ ký không đúng") }
        return try JSONSerialization.jsonObject(with: d) as? [String: Any] ?? [:]
    }

    func taiGoi() {
        guard !ban, let g = moi?["goi"] as? [String: Any], let so = (g["so"] as? NSNumber)?.intValue, let can = (g["can"] as? NSNumber)?.intValue,
              let f = g["file"] as? String, let size = (g["size"] as? NSNumber)?.intValue, let sha = g["sha"] as? String else { return }
        guard so > soGoc, can <= soGoc else { loi("Gói này không dùng được cho bản đang cài"); return }
        ban = true
        tai(Self.kho + f, 30 << 20) { d in
            guard d.count == size, SHA256.hash(data: d).map({ String(format: "%02x", $0) }).joined() == sha else { self.loi("File tải về không đúng, hãy thử lại"); return }
            guard Engine.shared.recName == nil else { self.loi("Hãy dừng ghi log rồi cập nhật"); return }
            let to = self.dir(so)
            do { try self.bung(d, to) } catch { try? self.fm.removeItem(at: to); self.loi("Gói cập nhật không hợp lệ"); return }
            let cu = self.ud.integer(forKey: "goi"); if cu > 0, cu != so { try? self.fm.removeItem(at: self.dir(cu)) }
            self.ud.set(so, forKey: "goi"); self.ud.set(1, forKey: "goiThu"); self.ud.removeObject(forKey: "goiOk")
            self.goc = to; self.ban = false; self.napLai?()
        }
    }
    private func bung(_ d: Data, _ to: URL) throws {
        guard let o = try JSONSerialization.jsonObject(with: d) as? [String: String], o["index.html"] != nil, o["ban.json"] != nil else { throw Loi(chu: "") }
        try? fm.removeItem(at: to)
        for (k, v) in o {
            guard k.range(of: #"^[\w-]+(/[\w-]+)*(\.[\w-]+)+$"#, options: .regularExpression) != nil, let b = Data(base64Encoded: v) else { throw Loi(chu: "") }
            let f = to.appendingPathComponent(k); try fm.createDirectory(at: f.deletingLastPathComponent(), withIntermediateDirectories: true); try b.write(to: f, options: .atomic)
        }
    }
    func veBanGoc() { boGoi(); napLai?() }
}
