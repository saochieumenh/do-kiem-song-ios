import Network
import UIKit

/// Nhận ảnh màn hình từ phần mở rộng ghi màn hình và đọc chữ.
final class Reader {
    static let shared = Reader()
    private var listener: NWListener?
    private let net = DispatchQueue(label: "net"), ocr = DispatchQueue(label: "ocr", qos: .userInitiated)
    private var working = false       // chỉ dùng trên net
    private(set) var error = ""
    private var dung = false          // chỉ dùng trên net: đã bấm Dừng, bảo phần đọc màn hình tắt

    func nghi(_ on: Bool) { net.async { self.dung = on } }
    /// Trả lời rồi đóng: gửi "S" thì phần đọc màn hình tự tắt.
    private func xong(_ c: NWConnection) {
        if dung { c.send(content: Data("S".utf8), completion: .contentProcessed { _ in c.cancel() }) } else { c.cancel() }
    }

    func start() {
        if let l = listener { if case .ready = l.state { return }; l.cancel() }
        let p = NWParameters.tcp
        p.allowLocalEndpointReuse = true
        p.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: 47811)     // chỉ nhận từ trong máy
        guard let l = try? NWListener(using: p) else { error = "Không mở được cổng nội bộ"; return }
        l.newConnectionHandler = { [weak self] c in
            guard let self = self else { return }
            c.start(queue: self.net)
            c.receive(minimumIncompleteLength: 4, maximumLength: 4) { d, _, _, _ in
                guard let d = d, d.count == 4 else { c.cancel(); return }
                let n = d.reduce(0) { $0 << 8 | Int($1) }
                if !self.dung { DispatchQueue.main.async { Engine.shared.conChay() } }
                if n == 0xFFFF_FFFF { self.xong(c); return }      // nhịp báo còn chạy, không có hình
                if n == 0 { self.xong(c); if !self.dung { DispatchQueue.main.async { Engine.shared.sameScreen() } }; return }
                guard n < 5_000_000 else { c.cancel(); return }
                c.receive(minimumIncompleteLength: n, maximumLength: n) { d, _, _, _ in
                    self.xong(c)
                    guard let d = d, d.count == n, !self.working, !self.dung else { return }
                    self.working = true
                    self.ocr.async { self.read(d); self.net.async { self.working = false } }
                }
            }
        }
        l.start(queue: net)
        listener = l
    }

    private func read(_ jpg: Data) {
        var text: String?
        #if targetEnvironment(simulator)      // máy giả lập trên GitHub có thể không chạy được Vision
        if jpg.starts(with: Data("JS:".utf8)) { let s = String(decoding: jpg.dropFirst(3), as: UTF8.self); DispatchQueue.main.async { Engine.shared.onLenh?(s) }; return }
        if jpg.starts(with: Data("TXT".utf8)) { text = String(decoding: jpg.dropFirst(3), as: UTF8.self) }
        #endif
        if text == nil { (text, error) = ocrRows(jpg) }
        Engine.ghiThu("== \(jpg.count) byte, lỗi: \(error)\n\(text ?? "nil")")
        guard let t = text else { return }
        DispatchQueue.main.async { Engine.shared.fieldTest(t) }
    }
}
