import AVKit
import UIKit

/// Cửa sổ nổi: vẽ bản đồ nhỏ có đường nối tới trạm, đưa vào Picture in Picture để nằm trên màn hình Field Test.
final class MiniMap: NSObject, AVPictureInPictureControllerDelegate, AVPictureInPictureSampleBufferPlaybackDelegate {
    let view = UIView()
    private let layer = AVSampleBufferDisplayLayer()
    private(set) var pip: AVPictureInPictureController?
    private let size = CGSize(width: 720, height: 540)
    private let map = OfflineMap()
    private var info: [String: Any] = [:]
    /// Người dùng bấm chạy hoặc tạm dừng trên cửa sổ nổi
    var onGhi: ((Bool) -> Void)?
    var dangGhi: () -> Bool = { false }

    func setup() {
        map.onReady = { [weak self] in self?.redraw() }
        view.layer.addSublayer(layer)
        layer.videoGravity = .resizeAspect
        layer.preventsDisplaySleepDuringVideoPlayback = true      // đang mở Field Test thì màn hình không tự khoá, khoá là mất chia sẻ
        guard AVPictureInPictureController.isPictureInPictureSupported() else { return }
        let p = AVPictureInPictureController(contentSource: .init(sampleBufferDisplayLayer: layer, playbackDelegate: self))
        p.delegate = self
        p.canStartPictureInPictureAutomaticallyFromInline = true
        p.requiresLinearPlayback = true
        pip = p
    }
    func layout() { layer.frame = view.bounds }

    func activate(_ on: Bool) {
        let s = AVAudioSession.sharedInstance()
        if on { render(); try? s.setCategory(.playback, mode: .moviePlayback, options: .mixWithOthers); try? s.setActive(true) } else { pip?.stopPictureInPicture(); try? s.setActive(false, options: .notifyOthersOnDeactivation) }
    }

    /// Chỉ vẽ khi có người xem: cửa sổ nổi đang bật hoặc bảng Đo tự động đang mở.
    func update(_ b: [String: Any]) { info = b; redraw() }
    private func redraw() { if view.window != nil && !view.isHidden || pip?.isPictureInPictureActive == true { render() } }

    private func render() {
        var pb: CVPixelBuffer?
        CVPixelBufferCreate(nil, Int(size.width), Int(size.height), kCVPixelFormatType_32BGRA, [kCVPixelBufferIOSurfacePropertiesKey: [:], kCVPixelBufferCGBitmapContextCompatibilityKey: true] as CFDictionary, &pb)
        guard let px = pb else { return }
        CVPixelBufferLockBaseAddress(px, [])
        if let c = CGContext(data: CVPixelBufferGetBaseAddress(px), width: Int(size.width), height: Int(size.height), bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(px),
                             space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue) {
            c.translateBy(x: 0, y: size.height); c.scaleBy(x: 1, y: -1)
            UIGraphicsPushContext(c); draw(c); UIGraphicsPopContext()
        }
        CVPixelBufferUnlockBaseAddress(px, [])
        var fd: CMVideoFormatDescription?
        CMVideoFormatDescriptionCreateForImageBuffer(allocator: nil, imageBuffer: px, formatDescriptionOut: &fd)
        guard let f = fd else { return }
        var t = CMSampleTimingInfo(duration: .invalid, presentationTimeStamp: CMClockGetTime(CMClockGetHostTimeClock()), decodeTimeStamp: .invalid), sb: CMSampleBuffer?
        CMSampleBufferCreateReadyWithImageBuffer(allocator: nil, imageBuffer: px, formatDescription: f, sampleTiming: &t, sampleBufferOut: &sb)
        guard let s = sb else { return }
        if let a = CMSampleBufferGetSampleAttachmentsArray(s, createIfNecessary: true) as? [NSMutableDictionary] { a.first?[kCMSampleAttachmentKey_DisplayImmediately as String] = true }
        if layer.status == .failed { layer.flush() }
        layer.enqueue(s)
    }

    private func world(_ lat: Double, _ lon: Double, _ z: Int) -> CGPoint {
        let n = 256 * pow(2, Double(z)), s = sin(lat * .pi / 180)
        return CGPoint(x: (lon / 360 + 0.5) * n, y: (0.5 - log((1 + s) / (1 - s)) / (4 * .pi)) * n)
    }
    private func num(_ k: String) -> Double? { (info[k] as? NSNumber)?.doubleValue }
    private func color(_ hex: String?) -> UIColor {
        guard let h = hex, h.count == 7, let v = UInt32(h.dropFirst(), radix: 16) else { return .gray }
        return UIColor(red: CGFloat(v >> 16 & 255) / 255, green: CGFloat(v >> 8 & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1)
    }
    private func text(_ s: String, _ p: CGPoint, _ f: UIFont, _ c: UIColor, width: CGFloat) {
        let st = NSMutableParagraphStyle(); st.lineBreakMode = .byTruncatingTail
        (s as NSString).draw(with: CGRect(origin: p, size: CGSize(width: width, height: f.lineHeight + 2)), options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine], attributes: [.font: f, .foregroundColor: c, .paragraphStyle: st], context: nil)
    }

    private func draw(_ c: CGContext) {
        let head: CGFloat = 132, area = CGRect(x: 0, y: head, width: size.width, height: size.height - head)
        UIColor(red: 0.9, green: 0.92, blue: 0.93, alpha: 1).setFill(); c.fill(CGRect(origin: .zero, size: size))
        let col = color(info["color"] as? String)
        if let la = num("lat"), let lo = num("lon") {
            var z = 16, a = world(la, lo, z), b: CGPoint?
            if let sa = num("slat"), let so = num("slon") {
                b = world(sa, so, z)
                while z > 8, abs(a.x - b!.x) > area.width - 180 || abs(a.y - b!.y) > area.height - 110 { z -= 1; a = world(la, lo, z); b = world(sa, so, z) }
            }
            // Phần giao diện chọn sẵn khung nhìn khi đo theo tuyến
            var giua: CGPoint?
            if let k = num("z"), let y = num("clat"), let x = num("clon") { z = min(17, max(5, Int(k))); a = world(la, lo, z); giua = world(y, x, z); if let sa = num("slat"), let so = num("slon") { b = world(sa, so, z) } }
            let mid = giua ?? b.map { CGPoint(x: (a.x + $0.x) / 2, y: (a.y + $0.y) / 2) } ?? a
            let o = CGPoint(x: mid.x - area.midX, y: mid.y - area.midY)
            c.saveGState(); c.clip(to: area)
            for x in Int(floor((o.x) / 256))...Int(floor((o.x + size.width) / 256)) {
                for y in Int(floor((o.y + head) / 256))...Int(floor((o.y + size.height) / 256)) {
                    map.tile(z, x, y)?.draw(in: CGRect(x: CGFloat(x) * 256 - o.x, y: CGFloat(y) * 256 - o.y, width: 256, height: 256))
                }
            }
            places(z, o, area); hinh(z, o)
            let pa = CGPoint(x: a.x - o.x, y: a.y - o.y), day = CGFloat(num("lw") ?? 8)
            if let w = b {
                let pb = CGPoint(x: w.x - o.x, y: w.y - o.y)
                if let az = num("az") {
                    let p = UIBezierPath(); p.move(to: pb)
                    p.addArc(withCenter: pb, radius: 58, startAngle: CGFloat(az - 120) * .pi / 180, endAngle: CGFloat(az - 60) * .pi / 180, clockwise: true); p.close()
                    col.withAlphaComponent(0.4).setFill(); p.fill(); col.setStroke(); p.lineWidth = 3; p.stroke()
                }
                for (lw, k) in [(day + 6, UIColor.white), (day, col)] as [(CGFloat, UIColor)] { let p = UIBezierPath(); p.move(to: pa); p.addLine(to: pb); p.lineWidth = lw; p.lineCapStyle = .round; k.setStroke(); p.stroke() }
                dot(pb, 13, col)
            }
            dot(pa, 14, UIColor(red: 0.04, green: 0.36, blue: 0.67, alpha: 1))
            c.restoreGState()
            text("© OSM, Overture", CGPoint(x: size.width - 190, y: size.height - 30), .systemFont(ofSize: 20), .darkGray, width: 186)
        } else { text("Đang chờ GPS", CGPoint(x: 24, y: head + 24), .systemFont(ofSize: 34, weight: .semibold), .darkGray, width: 600) }
        UIColor.white.setFill(); c.fill(CGRect(x: 0, y: 0, width: size.width, height: head))
        col.setFill(); UIBezierPath(roundedRect: CGRect(x: 14, y: 14, width: 150, height: 104), cornerRadius: 16).fill()
        text(num("dbm").map { String(Int($0)) } ?? "-", CGPoint(x: 30, y: 18), .monospacedDigitSystemFont(ofSize: 54, weight: .bold), .white, width: 130)
        text("dBm", CGPoint(x: 32, y: 80), .systemFont(ofSize: 26), .white, width: 120)
        text(info["title"] as? String ?? "", CGPoint(x: 182, y: 12), .systemFont(ofSize: 36, weight: .bold), .black, width: size.width - 196)
        text(info["sub"] as? String ?? "", CGPoint(x: 182, y: 56), .systemFont(ofSize: 27), .darkGray, width: size.width - 196)
        // Chấm nhấp nháy: báo app còn chạy, và làm màn hình luôn thay đổi để iOS tiếp tục gửi hình
        beat.toggle(); if beat { (dangGhi() ? UIColor(red: 0.83, green: 0.13, blue: 0.16, alpha: 1) : UIColor(white: 0.6, alpha: 1)).setFill(); UIBezierPath(ovalIn: CGRect(x: size.width - 26, y: 100, width: 16, height: 16)).fill() }
        text(info["note"] as? String ?? "", CGPoint(x: 182, y: 90), .systemFont(ofSize: 25), UIColor(red: 0.54, green: 0.24, blue: 0, alpha: 1), width: size.width - 216)
    }
    /// Tuyến đo và các điểm đã đo, do native-core.js chọn hình, màu và cỡ.
    private func hinh(_ z: Int, _ o: CGPoint) {
        for h in info["ve"] as? [[String: Any]] ?? [] {
            func so(_ k: String) -> CGFloat { CGFloat((h[k] as? NSNumber)?.doubleValue ?? 0) }
            let l = (h["p"] as? [NSNumber] ?? []).map { $0.doubleValue }, m = color(h["m"] as? String), v = so("v")
            let d = stride(from: 0, to: l.count - 1, by: 2).map { i -> CGPoint in let w = world(l[i], l[i + 1], z); return CGPoint(x: w.x - o.x, y: w.y - o.y) }
            if h["k"] as? String == "d", d.count > 1 {
                let p = UIBezierPath(); p.move(to: d[0]); d.dropFirst().forEach { p.addLine(to: $0) }; p.lineCapStyle = .round; p.lineJoinStyle = .round
                if v > 0 { p.lineWidth = so("w") + v * 2; UIColor.white.setStroke(); p.stroke() }
                p.lineWidth = so("w"); m.setStroke(); p.stroke()
            } else if h["k"] as? String == "c" {
                for q in d where q.x > -30 && q.y > -30 && q.x < size.width + 30 && q.y < size.height + 30 {
                    if v > 0 { UIColor.white.setFill(); UIBezierPath(arcCenter: q, radius: so("r") + v, startAngle: 0, endAngle: 7, clockwise: true).fill() }
                    m.setFill(); UIBezierPath(arcCenter: q, radius: so("r"), startAngle: 0, endAngle: 7, clockwise: true).fill()
                }
            }
        }
    }
    /// Địa danh, thành phố trước rồi tới xã, thôn; tên nào đè lên tên đã ghi thì bỏ.
    private func places(_ z: Int, _ o: CGPoint, _ area: CGRect) {
        let n = 256 * pow(2, Double(z)), from = [5, 9, 11, 12, 13], f = UIFont.systemFont(ofSize: 24, weight: .semibold)
        var used: [CGRect] = []
        for l in map.labels where z >= from[min(max(l.rank, 0), 4)] {
            let p = CGPoint(x: l.x * n - o.x, y: l.y * n - o.y); guard area.contains(p), used.count < 14 else { continue }
            let s = (l.name as NSString).size(withAttributes: [.font: f]), r = CGRect(x: p.x - s.width / 2, y: p.y - s.height / 2, width: s.width, height: s.height)
            if used.contains(where: { $0.insetBy(dx: -10, dy: -8).intersects(r) }) { continue }
            used.append(r)
            for (k, w) in [(UIColor.white, 16), (l.rank == 2 ? UIColor(red: 0.42, green: 0.29, blue: 0.53, alpha: 1) : UIColor(white: 0.2, alpha: 1), 0)] as [(UIColor, CGFloat)] {
                (l.name as NSString).draw(at: r.origin, withAttributes: w > 0 ? [.font: f, .strokeColor: k, .strokeWidth: w] : [.font: f, .foregroundColor: k])
            }
        }
    }
    private var beat = false
    private func dot(_ p: CGPoint, _ r: CGFloat, _ k: UIColor) {
        UIColor.white.setFill(); UIBezierPath(arcCenter: p, radius: r + 4, startAngle: 0, endAngle: 7, clockwise: true).fill()
        k.setFill(); UIBezierPath(arcCenter: p, radius: r, startAngle: 0, endAngle: 7, clockwise: true).fill()
    }
    func pictureInPictureController(_ p: AVPictureInPictureController, setPlaying playing: Bool) { onGhi?(playing); p.invalidatePlaybackState() }
    func pictureInPictureControllerTimeRangeForPlayback(_ p: AVPictureInPictureController) -> CMTimeRange { CMTimeRange(start: .negativeInfinity, duration: .positiveInfinity) }
    func pictureInPictureControllerIsPlaybackPaused(_ p: AVPictureInPictureController) -> Bool { !dangGhi() }
    func pictureInPictureController(_ p: AVPictureInPictureController, didTransitionToRenderSize s: CMVideoDimensions) { }
    func pictureInPictureController(_ p: AVPictureInPictureController, skipByInterval i: CMTime, completion: @escaping () -> Void) { completion() }
    func pictureInPictureControllerDidStartPictureInPicture(_ p: AVPictureInPictureController) { }
    func pictureInPictureControllerDidStopPictureInPicture(_ p: AVPictureInPictureController) { }
    func pictureInPictureController(_ p: AVPictureInPictureController, restoreUserInterfaceForPictureInPictureStopWithCompletionHandler done: @escaping (Bool) -> Void) { done(true) }
}
