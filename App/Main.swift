import UIKit
import UniformTypeIdentifiers
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate { }

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let s = scene as? UIWindowScene else { return }
        window = UIWindow(windowScene: s)
        window?.rootViewController = MainController()
        window?.makeKeyAndVisible()
    }
}

/// Màn hình chính: dùng lại giao diện web của bản Android, nạp từ trong gói app.
final class MainController: UIViewController, WKUIDelegate, WKNavigationDelegate, WKURLSchemeHandler, UIDocumentPickerDelegate {
    private var web: WKWebView!
    private let mini = MiniMap()
    private var ready = false
    private let engine = Engine.shared

    override var preferredStatusBarStyle: UIStatusBarStyle { .darkContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .white
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(self, forURLScheme: "dks")
        web = WKWebView(frame: view.bounds, configuration: c)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.isScrollEnabled = false
        web.customUserAgent = "DoKiemSong/2.0 (iOS field test app)"
        web.uiDelegate = self; web.navigationDelegate = self
        view.addSubview(web)
        mini.setup(); mini.dangGhi = { Engine.shared.recName != nil && !Engine.shared.tam }; mini.onGhi = { Engine.shared.ghi($0) }
        datNen()
        engine.onHetGio = { [weak self] in self?.tatDoc(); Engine.shared.say("Đã tắt đọc màn hình") }
        engine.onSample = { [weak self] json, brief in
            guard let self = self else { return }
            self.mini.update(brief)
            if UIApplication.shared.applicationState == .active { self.run("onSample(\(json))") }
        }
        engine.onError = { [weak self] s in self?.toast(s) }
        engine.onStatus = { [weak self] in guard let s = self else { return }; s.mini.pip?.invalidatePlaybackState(); s.mini.view.isHidden = !Engine.shared.live && s.mini.view.superview == s.view; s.status() }
        engine.start()
        Reader.shared.start()
        NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            Reader.shared.start(); self?.engine.resume(); self?.status(); self?.run("onResumeApp()")
        }
        Updater.shared.bao = { [weak self] o in guard let s = self else { return }; s.run("window.onUpdate&&onUpdate(\(s.json(o)))") }
        Updater.shared.napLai = { [weak self] in self?.engine.loadScripts(); self?.engine.reloadCells(); self?.nap() }
        nap()
    }

    /// Nạp giao diện. Gói vừa cập nhật mà 25 giây chưa chạy thì quay về bản cũ.
    private func nap() {
        ready = false; lan += 1; let k = lan
        web.load(URLRequest(url: URL(string: "dks://app/index.html")!))
        if Updater.shared.dangThu { DispatchQueue.main.asyncAfter(deadline: .now() + 25) { [weak self] in if let s = self, s.lan == k, !s.ready { Updater.shared.quaGio() } } }
    }
    private var lan = 0, daThu = false

    /// Để bản đồ nhỏ nằm sau giao diện: iOS chỉ mở được cửa sổ nổi khi phần hình này còn trong màn hình.
    private func datNen() {
        let v = mini.view; v.translatesAutoresizingMaskIntoConstraints = true
        v.frame = CGRect(x: 0, y: 80, width: view.bounds.width, height: view.bounds.width * 0.75); view.insertSubview(v, at: 0)
        v.isHidden = !engine.live; mini.layout()
    }
    private func tatDoc() { engine.quenHinh(); Reader.shared.nghi(true); mini.activate(false); mini.view.isHidden = mini.view.superview == view; status() }

    private func run(_ s: String) { if ready { web.evaluateJavaScript(s) } }
    private func json(_ v: Any) -> String { (try? JSONSerialization.data(withJSONObject: v, options: .fragmentsAllowed)).flatMap { String(data: $0, encoding: .utf8) } ?? "null" }
    private func toast(_ s: String) { run("nativeToast(\(json(s)))") }
    private func status() {
        var s: [String: Any] = ["fine": !engine.denied, "locOn": true, "sims": [Any](), "live": engine.live, "tam": engine.tam]
        if let r = engine.recName { s["rec"] = r; s["recN"] = engine.recCount; s["recT"] = Int(engine.recSince.timeIntervalSince1970 * 1000) }
        run("onStatus(\(json(s)))")
    }

    // MARK: Cầu nối: giao diện gọi prompt("dks", [tên, tham số]) và nhận kết quả ngay
    func webView(_ w: WKWebView, runJavaScriptTextInputPanelWithPrompt p: String, defaultText t: String?, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping (String?) -> Void) {
        guard p == "dks", f.isMainFrame, let d = t?.data(using: .utf8), let a = (try? JSONSerialization.jsonObject(with: d)) as? [Any], let n = a.first as? String else { done(nil); return }
        done(json(call(n, Array(a.dropFirst()))))
    }
    private func safe(_ s: Any?) -> String { ((s as? String ?? "") as NSString).lastPathComponent }

    private func call(_ n: String, _ a: [Any]) -> Any {
        let fm = FileManager.default, cel = Engine.dir("cel"), logs = Engine.dir("logs")
        switch n {
        case "ready":
            ready = true; Updater.shared.moDuoc(); status()
            #if targetEnvironment(simulator)      // chỉ để chạy thử tự động khi build
            if CommandLine.arguments.contains("-panel"), presentedViewController == nil { present(AutoPanel(mini), animated: false) }
            engine.onLenh = { [weak self] in self?.run($0) }
            if CommandLine.arguments.contains("-log"), engine.recName == nil { _ = engine.startLog(); status() }
            if CommandLine.arguments.contains("-bando") {
                run("MapUpdate.update([{lat:14,lon:108}],null,true).then(function(r){return MapUpdate.get('0/0_0').then(function(b){return MapUpdate.get('1/204_117').then(function(c){nativeToast('Bản đồ: '+r.n+' mảnh, '+(b&&b.byteLength)+', '+(c&&c.byteLength));document.querySelector('nav [data-p=set]').click();setTimeout(function(){document.getElementById('mup').scrollIntoView()},300)})})}).catch(function(e){nativeToast('LỖI '+e.message)})")
            }
            if CommandLine.arguments.contains("-kiem"), !daThu, let s = try? String(contentsOf: Engine.dir("logs").deletingLastPathComponent().appendingPathComponent("kiem.js"), encoding: .utf8) { daThu = true; run("window.KIEM_BAO=function(t){prompt('dks',JSON.stringify(['kiemGhi',t]))};" + s) }
            if CommandLine.arguments.contains("-diemden") { run("document.querySelector('[data-m=den]').click();document.getElementById('dgo').click()") }
            if CommandLine.arguments.contains("-capnhat") {
                run("document.querySelector('nav [data-p=set]').click();document.getElementById('upd').scrollIntoView()")
                if !daThu { daThu = true; run("setTimeout(function(){document.querySelector('#upd [data-u=xem]').click();setTimeout(function(){var b=document.querySelector('#upd [data-u=goi]');if(b)b.click()},2000)},500)") }
            }
            #endif
        #if targetEnvironment(simulator)
        case "kiemGhi": try? (a.first as? String ?? "").write(to: logs.deletingLastPathComponent().appendingPathComponent("kiem.txt"), atomically: true, encoding: .utf8)
        #endif
        case "config":
            guard let d = (a.first as? String)?.data(using: .utf8), let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] else { break }
            let p = (o["period"] as? NSNumber)?.doubleValue ?? 2
            if p != engine.period { engine.period = p; engine.schedule() }
            UIApplication.shared.isIdleTimerDisabled = o["awake"] as? Bool ?? true
            engine.voiceOn = o["bao"] as? Bool ?? true
        case "bao": engine.say(a.count > 1 ? a[1] as? String ?? "" : "", a.first as? String ?? ""); return true
        case "updInfo": return json(Updater.shared.tinhTrang)
        case "updCheck": Updater.shared.kiemTra()
        case "updGet": Updater.shared.taiGoi()
        case "updReset": DispatchQueue.main.async { Updater.shared.veBanGoc() }
        case "openPage": if let s = a.first as? String, s.hasPrefix(Updater.trang), let u = URL(string: s) { UIApplication.shared.open(u) }
        case "setCell": engine.setManual(a.first as? [String: Any])
        case "startAuto":
            Reader.shared.nghi(false)
            if engine.live {      // đang đọc màn hình sẵn: chỉ cần ghi tiếp, không hiện bảng
                engine.ghi(true); mini.activate(true); mini.pip?.startPictureInPicture()
                if AutoPanel.cach == "tat" { DispatchQueue.main.asyncAfter(deadline: .now() + 0.7) { AutoPanel.sangFieldTest() }; return "tat" }
                return true
            }
            if presentedViewController == nil { let v = AutoPanel(mini); v.onDong = { [weak self] in self?.datNen() }; present(v, animated: true) }
            return false
        case "fixStatus": if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) }
        case "tuyen": engine.setTuyen(a.first as? String ?? "null")
        case "startLog": return engine.startLog()
        case "stopLog": engine.stopLog(); mini.pip?.invalidatePlaybackState()      // đọc màn hình vẫn bật cho lượt sau
        case "endAuto": tatDoc()
        #if targetEnvironment(simulator)
        case "thuGhi": engine.ghi(a.first as? Bool ?? false)
        #endif
        case "listLogs":
            let l = ((try? fm.contentsOfDirectory(at: logs, includingPropertiesForKeys: [.fileSizeKey])) ?? []).filter { $0.pathExtension == "jsonl" }.sorted { $0.lastPathComponent > $1.lastPathComponent }
            return json(l.map { ["name": $0.lastPathComponent, "size": (try? $0.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0] as [String: Any] })
        case "deleteLog": try? fm.removeItem(at: logs.appendingPathComponent(safe(a.first)))
        case "importCel":
            let v = UIDocumentPickerViewController(forOpeningContentTypes: [.item], asCopy: true); v.allowsMultipleSelection = true; v.delegate = self; present(v, animated: true)
        case "commitCel":
            guard a.count == 2, let t = a[1] as? String, ["3G", "4G", "5G"].contains(t) else { return false }
            let to = cel.appendingPathComponent(t + ".cel"); try? fm.removeItem(at: to)
            guard (try? fm.moveItem(at: cel.appendingPathComponent(safe(a[0])), to: to)) != nil else { return false }
            engine.reloadCells(); return true
        case "ghiCel":
            guard a.count == 2, let t = a[0] as? String, ["3G", "4G", "5G"].contains(t), let d = (a[1] as? String)?.data(using: .utf8), (try? d.write(to: cel.appendingPathComponent(t + ".cel"), options: .atomic)) != nil else { return false }
            engine.reloadCells(); return true
        case "dropCel": if safe(a.first).hasPrefix("in_") { try? fm.removeItem(at: cel.appendingPathComponent(safe(a.first))) }
        case "save": share(safe(a.first), a.count > 1 ? a[1] as? String ?? "" : "")
        case "paste": return UIPasteboard.general.string ?? ""
        case "navigate":
            if let x = (a.first as? NSNumber)?.doubleValue, let y = (a.last as? NSNumber)?.doubleValue, let u = URL(string: String(format: "https://www.google.com/maps/dir/?api=1&destination=%.6f,%.6f", locale: Locale(identifier: "en_US_POSIX"), x, y)) { UIApplication.shared.open(u) }
        default: break
        }
        return NSNull()
    }

    /// Nội dung .kmz do giao diện đóng gói sẵn và gửi dạng base64.
    private func share(_ name: String, _ body: String) {
        let u = FileManager.default.temporaryDirectory.appendingPathComponent(name)
        let d = name.hasSuffix(".kmz") || name.hasSuffix(".xlsx") ? Data(base64Encoded: body) : body.data(using: .utf8)
        guard let x = d, (try? x.write(to: u)) != nil else { toast("Không tạo được file"); return }
        present(UIActivityViewController(activityItems: [u], applicationActivities: nil), animated: true)
    }

    func documentPicker(_ c: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        var l: [[String: String]] = []
        for (i, u) in urls.enumerated() {
            let to = Engine.dir("cel").appendingPathComponent("in_\(i)"); try? FileManager.default.removeItem(at: to)
            if (try? FileManager.default.copyItem(at: u, to: to)) != nil { l.append(["tmp": "in_\(i)", "name": u.lastPathComponent]) }
        }
        if l.isEmpty { toast("Không đọc được file") } else { run("onImported(\(json(l)))") }
    }

    // MARK: Nạp giao diện, cellfile và log từ trong máy
    func webView(_ w: WKWebView, start task: WKURLSchemeTask) {
        let p = task.request.url!.pathComponents.filter { $0 != "/" }
        var f = Updater.shared.file(p.filter { $0 != ".." }.joined(separator: "/"))
        if p.count == 2, p[0] == "cel" || p[0] == "log" { f = Engine.dir(p[0] == "cel" ? "cel" : "logs").appendingPathComponent(p[1]) }
        let mime = ["html": "text/html", "js": "text/javascript", "css": "text/css", "png": "image/png"][f.pathExtension] ?? "application/octet-stream"
        let d = try? Data(contentsOf: f)
        task.didReceive(HTTPURLResponse(url: task.request.url!, statusCode: d == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": mime + (mime.hasPrefix("text") ? "; charset=utf-8" : ""), "Cache-Control": "no-store"])!)
        task.didReceive(d ?? Data()); task.didFinish()
    }
    func webView(_ w: WKWebView, stop task: WKURLSchemeTask) { }
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler h: @escaping (WKNavigationActionPolicy) -> Void) { h(a.request.url?.scheme == "dks" ? .allow : .cancel) }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { ready = false; w.reload() }
}
