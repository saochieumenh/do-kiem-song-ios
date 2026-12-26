import UIKit

/// Bản đồ Việt Nam nằm sẵn trong app (www/bd). Cùng định dạng và cách vẽ với basemap.js.
final class OfflineMap {
    private final class Chunk {
        var xy: [Double] = [], start: [Int] = [], cls: [Int] = [], box: [Double] = [], names: [String] = []
        var labels: [(name: String, x: Double, y: Double, rank: Int)] = []
    }
    private struct Style { let fill: UIColor, edge: UIColor?, width: [CGFloat], from: Int }
    private static func rgb(_ v: UInt32) -> UIColor { UIColor(red: CGFloat(v >> 16 & 255) / 255, green: CGFloat(v >> 8 & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1) }
    private static func st(_ f: UInt32, _ e: UInt32?, _ w: [CGFloat], _ z: Int) -> Style { Style(fill: rgb(f), edge: e.map(rgb), width: w, from: z) }
    private let styles: [(String, Style)] = [
        ("water", st(0xaed3e6, nil, [0, 0, 0, 0], 4)), ("stream", st(0xb4d5e6, nil, [0.5, 1, 2, 4], 12)), ("river", st(0x9cc6df, nil, [1, 2, 4, 9], 8)),
        ("commune", st(0xa98fbe, nil, [0.6, 1, 1.6, 2.5], 10)), ("province", st(0x8f6bb0, nil, [1.4, 2.2, 3.2, 5], 6)),
        ("track", st(0xffffff, 0xc3bcae, [0.3, 0.7, 2.4, 6], 14)), ("service", st(0xffffff, 0xc3cad0, [0.3, 0.7, 2.6, 7], 15)), ("residential", st(0xffffff, 0xb4bdc5, [0.4, 1, 4.4, 11], 13)),
        ("unclassified", st(0xffffff, 0xaab4bd, [0.6, 1.5, 5, 12], 12)), ("rail", st(0x7b8794, nil, [0.8, 1.4, 2.5, 4], 9)), ("tertiary", st(0xffffff, 0x9aa6b0, [0.9, 2.2, 6, 14], 10)),
        ("secondary", st(0xffffff, 0x8d9aa5, [1.2, 2.8, 7, 16], 9)), ("primary", st(0xf8cf6a, 0xbd9427, [1.8, 3.4, 8, 18], 8)), ("trunk", st(0xf3a93c, 0xb8730f, [2.2, 4, 9, 20], 6))]
    private let queue = DispatchQueue(label: "ban-do", qos: .userInitiated)
    private var chunks: [String: Chunk] = [:], order: [String] = []                 // chỉ dùng trong queue
    private var tiles: [String: UIImage] = [:], loading = Set<String>()             // chỉ dùng ở luồng chính
    /// Tên xã, thôn, thành phố cả nước, toạ độ 0..1.
    private(set) var labels: [(name: String, x: Double, y: Double, rank: Int)] = []
    /// Gọi ở luồng chính khi có thêm mảnh để vẽ.
    var onReady: (() -> Void)?

    init() { queue.async { let l = self.chunk(0, 0, 0)?.labels ?? []; DispatchQueue.main.async { self.labels = l; self.onReady?() } } }

    func tile(_ z: Int, _ x: Int, _ y: Int) -> UIImage? {
        let k = "\(z)/\(x)/\(y)"
        if let t = tiles[k] { return t }
        guard loading.insert(k).inserted else { return nil }
        queue.async {
            let i = autoreleasepool { self.paint(z, x, y) }
            DispatchQueue.main.async { self.loading.remove(k); if self.tiles.count > 48 { self.tiles.removeAll() }; self.tiles[k] = i; if self.loading.isEmpty { self.onReady?() } }
        }
        return nil
    }

    private func chunk(_ lv: Int, _ x: Int, _ y: Int) -> Chunk? {
        let k = "\(lv)/\(x)_\(y)"
        if let c = chunks[k] { return c }
        guard let d = try? Data(contentsOf: Bundle.main.bundleURL.appendingPathComponent("www/bd/\(k).bin")), let c = decode(d) else { return nil }
        if order.count > 4, let i = order.firstIndex(where: { $0 != "0/0_0" }) { chunks[order.remove(at: i)] = nil }
        chunks[k] = c; order.append(k); return c
    }

    private func decode(_ d: Data) -> Chunk? {
        let u = [UInt8](d); guard u.count > 4 else { return nil }
        let hl = Int(u[0]) | Int(u[1]) << 8 | Int(u[2]) << 16 | Int(u[3]) << 24
        guard hl > 0, u.count >= 4 + hl, let h = try? JSONSerialization.jsonObject(with: Data(u[4..<(4 + hl)])) as? [String: Any],
              let n = h["n"] as? Int, let pts = h["pts"] as? Int, let unit = (h["unit"] as? NSNumber)?.doubleValue, let names = h["cls"] as? [String] else { return nil }
        let c = Chunk(); c.names = names; c.xy.reserveCapacity(pts * 2); c.start.reserveCapacity(n + 1); c.cls.reserveCapacity(n); c.box.reserveCapacity(n * 4)
        func my(_ lat: Double) -> Double { let s = sin(lat * .pi / 180); return 0.5 - log((1 + s) / (1 - s)) / (4 * .pi) }
        var p = 4 + hl, px = 0, py = 0, bad = false
        func uv() -> Int { var r = 0, s = 0; while p < u.count, s < 56 { let b = Int(u[p]); p += 1; r |= (b & 127) << s; if b < 128 { return r }; s += 7 }; bad = true; return 0 }
        func sv() -> Int { let v = uv(); return v & 1 == 1 ? -(v + 1) / 2 : v / 2 }
        for _ in 0..<n {
            guard p < u.count else { return nil }
            c.cls.append(Int(u[p])); p += 1; _ = uv(); let m = uv(); guard !bad else { return nil }
            px += sv(); py += sv(); var x = px, y = py, a = 9.0, b = 9.0, e = -9.0, f = -9.0; c.start.append(c.xy.count / 2)
            for j in 0..<m {
                if j > 0 { x += sv(); y += sv() }
                let mx = Double(x) / unit / 360 + 0.5, ny = my(Double(y) / unit)
                c.xy.append(mx); c.xy.append(ny); a = min(a, mx); e = max(e, mx); b = min(b, ny); f = max(f, ny)
            }
            guard !bad else { return nil }
            c.box.append(a); c.box.append(b); c.box.append(e); c.box.append(f)
        }
        c.start.append(c.xy.count / 2)
        for l in h["labels"] as? [[Any]] ?? [] {
            guard l.count > 3, let s = l[0] as? String, let lo = l[1] as? NSNumber, let la = l[2] as? NSNumber, let r = l[3] as? NSNumber else { continue }
            c.labels.append((s, lo.doubleValue / 360 + 0.5, my(la.doubleValue), r.intValue))
        }
        return c
    }

    private func width(_ a: [CGFloat], _ z: Int) -> CGFloat {
        if z <= 10 { return a[0] * max(0.35, 1 - CGFloat(10 - z) * 0.17) }
        let s = [10, 13, 16, 19]
        for i in 1..<4 where z <= s[i] { return a[i - 1] + (a[i] - a[i - 1]) * CGFloat(z - s[i - 1]) / 3 }
        return a[3]
    }

    private func paint(_ z: Int, _ x: Int, _ y: Int) -> UIImage {
        let f = UIGraphicsImageRendererFormat(); f.scale = 1; f.opaque = true
        return UIGraphicsImageRenderer(size: CGSize(width: 256, height: 256), format: f).image { r in
            let c = r.cgContext; Self.rgb(0xeef0ea).setFill(); c.fill(CGRect(x: 0, y: 0, width: 256, height: 256))
            let lv = z < 10 ? 0 : z < 12 ? 1 : 2, s = z - [0, 8, 11][lv]
            guard let d = chunk(lv, x >> s, y >> s) else { return }
            let n = pow(2, Double(z)), pad = 12 / 256 / n, x0 = Double(x) / n - pad, x1 = Double(x + 1) / n + pad, y0 = Double(y) / n - pad, y1 = Double(y + 1) / n + pad
            var by = [Int: [Int]]()
            for i in 0..<d.cls.count { let b = i * 4; if d.box[b] < x1, d.box[b + 2] > x0, d.box[b + 1] < y1, d.box[b + 3] > y0 { by[d.cls[i], default: []].append(i) } }
            func path(_ l: [Int], _ close: Bool) -> CGPath {
                let p = CGMutablePath()
                for i in l {
                    for j in d.start[i]..<d.start[i + 1] {
                        let q = CGPoint(x: (d.xy[j * 2] * n - Double(x)) * 256, y: (d.xy[j * 2 + 1] * n - Double(y)) * 256)
                        if j == d.start[i] { p.move(to: q) } else { p.addLine(to: q) }
                    }
                    if close { p.closeSubpath() }
                }
                return p
            }
            // Cửa sổ nổi được thu nhỏ khi hiện, nên vẽ nét dày hơn bản đồ chính
            var lines: [(Style, CGPath, CGFloat, String)] = []
            for (k, s) in styles where z >= s.from {
                guard let i = d.names.firstIndex(of: k), let l = by[i] else { continue }
                if k == "water" { c.addPath(path(l, true)); s.fill.setFill(); c.fillPath(using: .evenOdd) } else { lines.append((s, path(l, false), width(s.width, z) * 1.5, k)) }
            }
            c.setLineJoin(.round); c.setLineCap(.round)
            for (s, p, w, _) in lines { if let e = s.edge { c.addPath(p); e.setStroke(); c.setLineWidth(w + 2.4); c.strokePath() } }
            for (s, p, w, k) in lines {
                c.saveGState(); if k == "commune" || k == "province" { c.setLineDash(phase: 0, lengths: [8, 5]) }
                c.addPath(p); s.fill.setStroke(); c.setLineWidth(w); c.strokePath(); c.restoreGState()
            }
        }
    }
}
