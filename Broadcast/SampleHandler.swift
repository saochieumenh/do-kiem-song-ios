import CoreImage
import ImageIO
import Network
import ReplayKit

/// Nhận hình màn hình từ iOS, cứ 2 giây gửi một ảnh thu nhỏ cho app chính qua cổng nội bộ 127.0.0.1.
/// Không đọc chữ ở đây vì phần mở rộng chỉ được dùng khoảng 50 MB bộ nhớ. Ảnh không lưu lại và không ra khỏi máy.
class SampleHandler: RPBroadcastSampleHandler {
    private let queue = DispatchQueue(label: "send")
    private let ci = CIContext(options: [.useSoftwareRenderer: false, .cacheIntermediates: false])
    private var last = Date.distantPast
    private var busy = false          // chỉ dùng trên queue
    private var misses = 0
    private var nhip: DispatchSourceTimer?, guiLuc = Date()     // chỉ dùng trên queue
    private var sent = Data(), same = 0   // ảnh app đã nhận gần nhất, chỉ dùng trên queue

    /// Màn hình đứng yên thì iOS không đưa hình mới. Báo nhịp để app biết phần này còn chạy và để nhận lệnh tắt.
    override func broadcastStarted(withSetupInfo setupInfo: [String: NSObject]?) {
        let t = DispatchSource.makeTimerSource(queue: queue)
        t.schedule(deadline: .now() + 4, repeating: 4)
        t.setEventHandler { [weak self] in if let s = self, -s.guiLuc.timeIntervalSinceNow > 3.5 { s.send(nil) } }
        t.resume(); nhip = t
    }
    override func broadcastFinished() { nhip?.cancel() }

    override func processSampleBuffer(_ sb: CMSampleBuffer, with type: RPSampleBufferType) {
        guard type == .video, Date().timeIntervalSince(last) >= 2, let px = CMSampleBufferGetImageBuffer(sb) else { return }
        last = Date()
        autoreleasepool {
            let img = CIImage(cvPixelBuffer: px)
            // Bỏ 32% dưới màn hình: chỗ đó để cửa sổ nổi, chữ trong đó sẽ làm nhiễu
            let h = img.extent.height, top = CGRect(x: 0, y: h * 0.32, width: img.extent.width, height: h * 0.68)
            let k = min(1, 900 / img.extent.width)
            let small = img.cropped(to: top).transformed(by: CGAffineTransform(translationX: 0, y: -top.minY)).transformed(by: CGAffineTransform(scaleX: k, y: k))
            let q = kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption
            guard let jpg = ci.jpegRepresentation(of: small, colorSpace: CGColorSpaceCreateDeviceRGB(), options: [q: 0.8]) else { return }
            queue.async { self.send(jpg) }
        }
    }

    /// jpg rỗng là nhịp báo còn chạy, không kèm hình.
    private func send(_ jpg: Data?) {
        if busy { return }
        busy = true; guiLuc = Date()
        // Màn hình không đổi thì chỉ báo "như cũ" để app khỏi đọc chữ lại, đỡ nóng máy; cứ 10 lần gửi lại ảnh một lần
        let again = jpg != nil && jpg == sent && same < 9, body = again ? Data() : jpg ?? Data()
        let c = NWConnection(host: "127.0.0.1", port: 47811, using: .tcp)
        var done = false, gui = false
        func finish(_ ok: Bool) {
            if done { return }
            done = true; busy = false; c.cancel()
            misses = ok ? 0 : misses + 1
            if let j = jpg { if ok { same = again ? same + 1 : 0; sent = j } else { sent = Data() } }
            if misses >= 30 {        // app chính đã đóng khoảng 1 phút
                misses = 0
                finishBroadcastWithError(NSError(domain: "DoKiemSong", code: 1, userInfo: [NSLocalizedDescriptionKey: "App Đo Kiểm Sóng đã đóng. Hãy mở lại app rồi bắt đầu đo."]))
            }
        }
        c.stateUpdateHandler = { s in
            switch s {
            case .ready:
                var n = (jpg == nil ? UInt32.max : UInt32(body.count)).bigEndian
                c.send(content: Data(bytes: &n, count: 4) + body, contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { e in
                    guard e == nil else { finish(false); return }
                    gui = true
                    // App trả lời "S" khi người dùng đã bấm Dừng, còn lại chỉ đóng kết nối
                    c.receive(minimumIncompleteLength: 1, maximumLength: 1) { d, _, _, _ in finish(true); if d == Data("S".utf8) { self.tat() } }
                })
            case .failed, .waiting: finish(false)
            default: break
            }
        }
        c.start(queue: queue)
        queue.asyncAfter(deadline: .now() + 1.8) { finish(gui) }
    }
    /// Kết thúc không kèm lỗi thì iOS không hiện hộp báo lỗi. Swift không cho truyền nil trực tiếp.
    private func tat() { perform(#selector(finishBroadcastWithError(_:)), with: nil) }
}
