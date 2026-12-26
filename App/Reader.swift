import Network
import UIKit
import Vision

/// Nhận ảnh màn hình từ phần mở rộng ghi màn hình và đọc chữ.
final class Reader {
    static let shared = Reader()
    private var listener: NWListener?
    private let net = DispatchQueue(label: "net"), ocr = DispatchQueue(label: "ocr", qos: .userInitiated)
    private var working = false       // chỉ dùng trên net
    private(set) var error = ""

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
                guard n > 0, n < 5_000_000 else { c.cancel(); return }
                c.receive(minimumIncompleteLength: n, maximumLength: n) { d, _, _, _ in
                    c.cancel()
                    guard let d = d, d.count == n, !self.working else { return }
                    self.working = true
                    self.ocr.async { self.read(d); self.net.async { self.working = false } }
                }
            }
        }
        l.start(queue: net)
        listener = l
    }

    private func read(_ jpg: Data) {
        let r = VNRecognizeTextRequest()
        r.recognitionLevel = .accurate
        r.recognitionLanguages = ["en-US"]
        r.usesLanguageCorrection = false
        do { try VNImageRequestHandler(data: jpg).perform([r]); error = "" } catch {
            self.error = error.localizedDescription
            r.recognitionLevel = .fast               // chế độ nhẹ hơn, phòng khi iOS hạn chế xử lý ở nền
            guard (try? VNImageRequestHandler(data: jpg).perform([r])) != nil else { return }
        }
        // Ghép các mẩu chữ cùng hàng, để mỗi nhãn đứng ngay trước số của nó
        var rows: [(y: CGFloat, items: [(CGFloat, String)])] = []
        for o in (r.results ?? []).sorted(by: { $0.boundingBox.midY > $1.boundingBox.midY }) {
            guard let t = o.topCandidates(1).first?.string else { continue }
            if let l = rows.last, abs(l.y - o.boundingBox.midY) < 0.012 { rows[rows.count - 1].items.append((o.boundingBox.minX, t)) } else { rows.append((o.boundingBox.midY, [(o.boundingBox.minX, t)])) }
        }
        let text = rows.map { $0.items.sorted { $0.0 < $1.0 }.map { $0.1 }.joined(separator: " ") }.joined(separator: "\n")
        DispatchQueue.main.async { Engine.shared.fieldTest(text) }
    }
}
