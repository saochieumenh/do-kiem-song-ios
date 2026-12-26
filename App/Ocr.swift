import Foundation
import Vision

/// Đọc chữ trong ảnh, trả về từng hàng để mỗi nhãn đứng ngay trước số của nó.
func ocrRows(_ jpg: Data) -> (text: String?, error: String) {
    let r = VNRecognizeTextRequest()
    r.recognitionLanguages = ["en-US"]
    r.usesLanguageCorrection = false
    r.recognitionLevel = .accurate
    var err = ""
    do { try VNImageRequestHandler(data: jpg).perform([r]) } catch {
        err = error.localizedDescription
        r.recognitionLevel = .fast               // chế độ nhẹ hơn, phòng khi iOS hạn chế xử lý ở nền
        do { try VNImageRequestHandler(data: jpg).perform([r]) } catch { return (nil, err) }
    }
    var rows: [(y: CGFloat, items: [(x: CGFloat, s: String)])] = []
    for o in (r.results ?? []).sorted(by: { $0.boundingBox.midY > $1.boundingBox.midY }) {
        guard let t = o.topCandidates(1).first?.string else { continue }
        let b = o.boundingBox
        if let l = rows.last, abs(l.y - b.midY) < 0.012 { rows[rows.count - 1].items.append((b.minX, t)) } else { rows.append((b.midY, [(b.minX, t)])) }
    }
    return (rows.map { $0.items.sorted { $0.x < $1.x }.map { $0.s }.joined(separator: " ") }.joined(separator: "\n"), err)
}
