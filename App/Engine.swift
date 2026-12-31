import AVFoundation
import CoreLocation
import JavaScriptCore
import UIKit

/// Bộ não chạy nền: giữ vị trí, cell đọc được, tra cellfile bằng core.js và ghi log.
/// WKWebView bị iOS dừng khi app ở nền, nên phần này chạy core.js riêng bằng JavaScriptCore.
final class Engine: NSObject, CLLocationManagerDelegate {
    static let shared = Engine()
    static let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    static func dir(_ n: String) -> URL { let u = docs.appendingPathComponent(n); try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true); return u }

    /// Gọi trên main: (mẫu JSON thô, kết quả rút gọn cho cửa sổ nổi)
    var onSample: ((String, [String: Any]) -> Void)?
    var onStatus: (() -> Void)?
    private(set) var recName: String?, recCount = 0, recSince = Date()
    private(set) var lastRead: Date?, lastFrame: Date?, awayText = ""        // awayText: chữ đọc được khi đang ở app khác
    /// Tạm dừng: giữ file đang ghi nhưng không thêm điểm, để ghi tiếp vào cùng một log.
    private(set) var tam = false
    private var lastAlive: Date?, ranh = Date()
    /// Phần đọc màn hình còn chạy. Bật một lần dùng cho nhiều lượt đo.
    private(set) var live = false
    /// Tên nút trên bảng của iOS: từ iOS 27 đổi từ phát sóng sang chia sẻ
    static let nut: String = { if #available(iOS 27, *) { return "Bắt đầu chia sẻ" }; return "Bắt đầu phát sóng" }()
    /// Không ghi lâu chừng này thì tự tắt đọc màn hình. Để dài cho đủ lúc đi giữa các điểm đo và nghỉ trưa, vì bật lại phải bấm bảng của iOS.
    private let han: TimeInterval = {
        #if targetEnvironment(simulator)
        let t = UserDefaults.standard.double(forKey: "han"); if t > 0 { return t }
        #endif
        return 3 * 3600
    }()
    /// Gọi trên main khi đọc màn hình bật mà không ghi quá thời gian trên
    var onHetGio: (() -> Void)?
    #if targetEnvironment(simulator)
    var onLenh: ((String) -> Void)?      // bài thử tự động sai giao diện bấm nút
    #endif
    var period = 2.0
    /// Người dùng bật âm báo trong Cài đặt
    var voiceOn = true
    private let voice = AVSpeechSynthesizer()
    private var cho: [AVAudioPlayer] = []

    private let q = DispatchQueue(label: "engine")
    private let js = JSContext()!
    private let lm = CLLocationManager()
    private var loc: CLLocation?
    private var cell: [String: Any]?, cellAt = Date.distantPast, manual = false
    private var file: FileHandle?, loggedAt = Date.distantPast, gotScreen = false, locating = false
    /// Báo lỗi cho giao diện (gọi trên main)
    var onError: ((String) -> Void)?
    private var timer: Timer?

    var located: Bool { [.authorizedWhenInUse, .authorizedAlways].contains(lm.authorizationStatus) && lm.accuracyAuthorization == .fullAccuracy }
    var denied: Bool { [.denied, .restricted].contains(lm.authorizationStatus) }

    func start() {
        js.exceptionHandler = { _, e in NSLog("core.js: %@", e?.toString() ?? "") }
        let www = Bundle.main.bundleURL.appendingPathComponent("www")
        loadScripts()
        // Cellfile có sẵn được ghép vào file cài sau khi build, chép ra lần đầu mở app
        for t in ["3G.cel", "4G.cel", "5G.cel", "de-xuat.json"] {
            let to = Engine.dir("cel").appendingPathComponent(t)
            if !FileManager.default.fileExists(atPath: to.path) { try? FileManager.default.copyItem(at: www.appendingPathComponent("cel").appendingPathComponent(t), to: to) }
        }
        reloadCells()
        lm.delegate = self
        lm.desiredAccuracy = kCLLocationAccuracyBest
        lm.pausesLocationUpdatesAutomatically = false
        lm.requestWhenInUseAuthorization()
        schedule()
    }

    /// Nạp lại phần tính toán, gọi cả khi app vừa cập nhật gói mới.
    func loadScripts() {
        let l = ["core.js", "native-core.js"].map { Updater.shared.file($0) }
        q.async { for f in l { if let s = try? String(contentsOf: f, encoding: .utf8) { self.js.evaluateScript(s) } } }
    }

    func reloadCells() {
        q.async {
            for t in ["3G", "4G", "5G"] {
                let s = (try? String(contentsOf: Engine.dir("cel").appendingPathComponent(t + ".cel"), encoding: .utf8)) ?? ""
                self.js.objectForKeyedSubscript("setCel").call(withArguments: [t, s])
            }
        }
    }

    /// Tuyến đo đề xuất để vẽ trên cửa sổ nổi; "null" là bỏ tuyến.
    func setTuyen(_ json: String) { q.async { self.js.objectForKeyedSubscript("setTuyen").call(withArguments: [json]) }; tick() }

    func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        if [.authorizedWhenInUse, .authorizedAlways].contains(m.authorizationStatus) {
            m.allowsBackgroundLocationUpdates = true        // giữ app chạy khi đang mở Field Test
            m.showsBackgroundLocationIndicator = true
            m.startUpdatingLocation(); locating = true
        }
        onStatus?()
    }
    func locationManager(_ m: CLLocationManager, didUpdateLocations l: [CLLocation]) { loc = l.last }
    func locationManager(_ m: CLLocationManager, didFailWithError e: Error) { }

    func schedule() {
        timer?.invalidate()
        let t = Timer(timeInterval: max(1, period), repeats: true) { [weak self] _ in self?.tick() }
        RunLoop.main.add(t, forMode: .common)           // vẫn chạy khi đang cuộn màn hình
        timer = t
    }

    func setManual(_ c: [String: Any]?) { cell = c; cellAt = Date(); manual = c != nil; tick() }

    /// Màn hình y hệt lần trước (gọi trên main): số đọc cũ vẫn đúng, không cần đọc chữ lại.
    func sameScreen() {
        lastFrame = Date()
        if gotScreen, cell != nil, !manual { cellAt = Date(); lastRead = Date() }
    }

    /// Mở app lại thì bật định vị; ở nền mà không ghi log và không đọc màn hình thì tắt để đỡ tốn pin.
    func resume() {
        guard !locating, [.authorizedWhenInUse, .authorizedAlways].contains(lm.authorizationStatus) else { return }
        lm.startUpdatingLocation(); locating = true
    }
    private func rest() {
        guard locating, UIApplication.shared.applicationState == .background, file == nil, !live else { idleSince = nil; return }
        let s = idleSince ?? Date(); idleSince = s
        if -s.timeIntervalSinceNow > 90, -(lastFrame ?? .distantPast).timeIntervalSinceNow > 90 { lm.stopUpdatingLocation(); locating = false; idleSince = nil }
    }
    private var idleSince: Date?

    /// Chữ đọc được từ một ảnh màn hình (gọi trên main).
    func fieldTest(_ text: String) {
        lastFrame = Date(); if UIApplication.shared.applicationState != .active { awayText = text }
        q.async {
            let r = self.js.objectForKeyedSubscript("readScreen").call(withArguments: [text])?.toString() ?? "null"
            guard let d = r.data(using: .utf8), let c = (try? JSONSerialization.jsonObject(with: d, options: .fragmentsAllowed)) as? [String: Any] else {
                DispatchQueue.main.async { self.gotScreen = false }
                return
            }
            DispatchQueue.main.async {
                self.gotScreen = true
                let changed = (self.cell?["ci"] as? NSNumber) != (c["ci"] as? NSNumber)
                self.cell = c; self.cellAt = Date(); self.lastRead = Date(); self.manual = false
                if changed { self.tick() }
            }
        }
    }

    private func tick() {
        rest()
        if live, -(lastAlive ?? .distantPast).timeIntervalSinceNow > 14 {
            live = false; onStatus?()
            // Khoá màn hình hoặc bấm nút đỏ thì iOS dừng chia sẻ. Báo ngay để khỏi chạy cả đoạn mà không có số đo.
            if file != nil, !tam { Engine.ghiThu("mất chia sẻ màn hình"); say("Đã mất chia sẻ màn hình. Mở app để bật lại.") }
        }
        if file != nil, !tam { ranh = Date() } else if live, -ranh.timeIntervalSinceNow > han { onHetGio?() }
        var s: [String: Any] = ["t": Int(Date().timeIntervalSince1970 * 1000), "sig": [Any]()]
        // Đứng yên thì iOS có thể ngừng báo vị trí mới, nên giữ vị trí cũ lâu hơn khi máy không di chuyển
        if let l = loc, l.horizontalAccuracy >= 0, -l.timestamp.timeIntervalSinceNow < (l.speed < 1 ? 600 : 30) {
            var p: [String: Any] = ["lat": l.coordinate.latitude, "lon": l.coordinate.longitude, "acc": (l.horizontalAccuracy * 10).rounded() / 10, "src": "gps"]
            if l.speed >= 0 { p["spd"] = (l.speed * 100).rounded() / 100 }
            if l.verticalAccuracy > 0 { p["alt"] = l.altitude.rounded() }
            s["loc"] = p
        }
        let age = -cellAt.timeIntervalSinceNow, fresh = manual || (age <= 6 && cellAt > loggedAt)
        // Mỗi lần đọc chỉ ghi một điểm. Số đọc cũ giữ để xem tối đa 5 phút, không ghi: chạy xe 60 km/h thì 6 giây đã đi 100 m.
        let use = cell != nil && (manual || age <= 300)
        s["cells"] = use ? [cell!] : [Any]()
        s["net"] = ["op": "45202", "opName": "VinaPhone", "disp": "", "type": use ? (cell!["r"] ?? "") : ""]
        if use { s[manual ? "manual" : "ft"] = Int(cellAt.timeIntervalSince1970 * 1000) }
        guard let d = try? JSONSerialization.data(withJSONObject: s) else { return }
        if let f = file, !tam, use, fresh {
            do { try f.write(contentsOf: d + Data([10])); recCount += 1; loggedAt = cellAt } catch {
                stopLog(); onStatus?(); onError?("Đã dừng ghi log vì không ghi được file. Hãy kiểm tra bộ nhớ máy.")
            }
        }
        if recName != nil { s["recN"] = recCount }
        if tam { s["tam"] = true }; if live { s["live"] = true }
        let json = String(decoding: (try? JSONSerialization.data(withJSONObject: s)) ?? d, as: UTF8.self)
        q.async {
            let r = self.js.objectForKeyedSubscript("brief").call(withArguments: [json])?.toString() ?? "{}"
            let b = (try? JSONSerialization.jsonObject(with: Data(r.utf8))) as? [String: Any] ?? [:]
            DispatchQueue.main.async {
                self.onSample?(json, b)
                // Đang mở giao diện thì giao diện tự báo; ở đây chỉ báo khi đang ở Field Test hoặc app khác
                if let t = b["noi"] as? String, UIApplication.shared.applicationState != .active { self.say(t, b["noiK"] as? String ?? "") }
            }
        }
    }

    /// Đọc câu báo ngắn (gọi trên main), không dừng nhạc hay chỉ đường của app khác.
    /// Có file thu sẵn trong thư mục giong của giao diện thì phát file, không có mới dùng giọng của máy.
    func say(_ t: String, _ k: String = "") {
        guard voiceOn else { return }
        let s = AVAudioSession.sharedInstance()
        if s.category != .playback { try? s.setCategory(.playback, options: .mixWithOthers) }
        try? s.setActive(true)
        if !k.isEmpty, k.allSatisfy({ $0.isASCII && $0.isLetter }), let p = try? AVAudioPlayer(contentsOf: Updater.shared.file("giong/\(k).mp3")) {
            p.volume = 1; cho.removeAll { !$0.isPlaying }
            if let c = cho.last { p.play(atTime: c.deviceCurrentTime + max(0, c.duration - c.currentTime) + 0.1) } else { p.play() }      // câu sau chờ câu trước đọc xong
            if cho.count < 3 { cho.append(p) }; return
        }
        let u = AVSpeechUtterance(string: t); u.voice = AVSpeechSynthesisVoice(language: "vi-VN")
        voice.speak(u)
    }

    func startLog() -> String {
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyyMMdd_HHmmss"
        let n = "do_" + f.string(from: Date()) + ".jsonl", u = Engine.dir("logs").appendingPathComponent(n)
        guard FileManager.default.createFile(atPath: u.path, contents: nil, attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication]),
              let h = try? FileHandle(forWritingTo: u) else { return "" }
        file = h; tam = false; recName = n; recCount = 0; recSince = Date(); loggedAt = .distantPast
        return n
    }
    func stopLog() { try? file?.close(); file = nil; recName = nil; tam = false; ranh = Date() }
    /// Đã tắt đọc màn hình: lần đo sau phải bật lại.
    func quenHinh() { lastFrame = nil; lastAlive = nil; awayText = ""; live = false }
    /// Phần đọc màn hình vừa liên lạc (gọi trên main).
    func conChay() { lastAlive = Date(); if !live { live = true; ranh = Date(); onStatus?() } }
    /// Nút tạm dừng và chạy trên cửa sổ nổi. Chưa có log thì chạy là mở log mới.
    func ghi(_ on: Bool) {
        if on == (file != nil && !tam) { return }
        if on { if file == nil { if startLog().isEmpty { return } } else { tam = false; loggedAt = Date() } } else { tam = true }
        onStatus?(); tick(); say(on ? "Đang ghi" : "Tạm dừng ghi")
    }
    /// Chỉ ghi khi chạy thử trên máy giả lập.
    static func ghiThu(_ s: String) {
        #if targetEnvironment(simulator)
        let u = dir("logs").appendingPathComponent("debug.txt")
        try? ((try? String(contentsOf: u, encoding: .utf8)) ?? "").appending(s + "\n").write(to: u, atomically: true, encoding: .utf8)
        #endif
    }
}
