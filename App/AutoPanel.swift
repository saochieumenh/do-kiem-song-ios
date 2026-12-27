import ReplayKit
import UIKit

/// Bảng bắt đầu đo. Mở ra là tự bật cửa sổ nổi và gọi bảng phát sóng của iOS, có hình thì tự sang Field Test.
/// iOS buộc người dùng tự bấm "Bắt đầu phát sóng". App cũng không được gọi mã có * và #, nên mở Field Test qua Phím tắt (iOS 26 trở lên).
final class AutoPanel: UIViewController {
    static let tenPhimTat = "Field Test", ma = "*3001#12345#*"
    /// Cách mở Field Test: "tat" qua Phím tắt, "ma" tự gọi mã, rỗng là chưa chọn
    private var cach: String { get { UserDefaults.standard.string(forKey: "ft") ?? "" } set { UserDefaults.standard.set(newValue, forKey: "ft") } }

    let mini: MiniMap
    private let state = UILabel(), pick = RPSystemBroadcastPickerView(frame: CGRect(x: 0, y: 0, width: 60, height: 60)), chinh = UIStackView(), cai = UIStackView()
    private var timer: Timer?, mo = false
    private var cho: Date?          // đang chờ hình đầu tiên từ phần đọc màn hình
    private var sang: Date?         // lúc chuyển sang Field Test
    private var daRa = false        // app đã thật sự xuống nền sau lúc đó
    init(_ m: MiniMap) { mini = m; super.init(nibName: nil, bundle: nil) }
    required init?(coder: NSCoder) { nil }

    private func label(_ s: String, _ f: UIFont, _ c: UIColor = .label) -> UILabel { let l = UILabel(); l.text = s; l.font = f; l.textColor = c; l.numberOfLines = 0; return l }
    private func button(_ s: String, phu: Bool = false, _ a: @escaping () -> Void) -> UIButton {
        let xanh = UIColor(red: 0.04, green: 0.36, blue: 0.67, alpha: 1)
        var c = phu ? UIButton.Configuration.plain() : UIButton.Configuration.filled(); c.title = s; c.cornerStyle = .large
        if phu { c.baseForegroundColor = xanh } else { c.baseBackgroundColor = xanh }
        let b = UIButton(configuration: c, primaryAction: UIAction { _ in a() }); b.heightAnchor.constraint(equalToConstant: phu ? 40 : 50).isActive = true; return b
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        overrideUserInterfaceStyle = .light
        view.backgroundColor = .systemBackground
        pick.showsMicrophoneButton = false
        // Mã của phần mở rộng đổi theo tài khoản ký app, nên đọc từ gói cài thay vì ghi cứng
        if let u = Bundle.main.builtInPlugInsURL, let e = try? FileManager.default.contentsOfDirectory(at: u, includingPropertiesForKeys: nil) { pick.preferredExtension = e.compactMap { Bundle(url: $0)?.bundleIdentifier }.first }
        pick.isHidden = true
        let body = UIFont.systemFont(ofSize: 16)
        for v in [label("Khi iOS hỏi, bấm Bắt đầu phát sóng. Sau đó app tự mở Field Test. Nếu bảng của iOS còn hiện, bấm ra ngoài bảng để đóng.", body), state,
                  button("Mở Field Test") { [weak self] in self?.batDau() },
                  button("Đổi cách mở Field Test", phu: true) { [weak self] in self?.cach = ""; self?.chonMan() }] as [UIView] { chinh.addArrangedSubview(v) }
        for v in [label("Cài một lần để app tự mở Field Test", .systemFont(ofSize: 18, weight: .bold)),
                  label("1. Bấm Mở Phím tắt. App Phím tắt hiện một phím tắt trống.\n2. Tìm tác vụ Mở ứng dụng (Open App), chọn ứng dụng Field Test.\n3. Đổi tên phím tắt thành Field Test. Tên đã được sao chép sẵn, chỉ cần dán.\n4. Quay lại đây, bấm Đã cài xong.", body),
                  button("Mở Phím tắt") { UIPasteboard.general.string = AutoPanel.tenPhimTat; if let u = URL(string: "shortcuts://create-shortcut") { UIApplication.shared.open(u) } },
                  button("Đã cài xong, bắt đầu đo") { [weak self] in self?.cach = "tat"; self?.chonMan(); self?.batDau() },
                  button("Không thấy Field Test, tôi tự gọi mã", phu: true) { [weak self] in self?.cach = "ma"; self?.chonMan(); self?.batDau() }] as [UIView] { cai.addArrangedSubview(v) }
        for v in [chinh, cai] { v.axis = .vertical; v.spacing = 11 }
        let s = UIStackView(arrangedSubviews: [
            label("Đo sóng", .systemFont(ofSize: 24, weight: .bold)), mini.view, chinh, cai, pick, button("Đóng", phu: true) { [weak self] in self?.dismiss(animated: true) },
            label("Khi đang đo, đừng mở nội dung riêng tư. Ảnh màn hình chỉ xử lý trong máy, không lưu và không gửi đi. Nên đặt Tự động khoá là Không bao giờ trong lúc đo.", .systemFont(ofSize: 13), .secondaryLabel)
        ])
        s.axis = .vertical; s.spacing = 11; s.translatesAutoresizingMaskIntoConstraints = false
        let sv = UIScrollView(); sv.translatesAutoresizingMaskIntoConstraints = false; view.addSubview(sv); sv.addSubview(s)
        state.numberOfLines = 0; state.font = .systemFont(ofSize: 16, weight: .semibold)
        NSLayoutConstraint.activate([
            sv.topAnchor.constraint(equalTo: view.topAnchor), sv.bottomAnchor.constraint(equalTo: view.bottomAnchor), sv.leadingAnchor.constraint(equalTo: view.leadingAnchor), sv.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            s.topAnchor.constraint(equalTo: sv.contentLayoutGuide.topAnchor, constant: 24), s.bottomAnchor.constraint(equalTo: sv.contentLayoutGuide.bottomAnchor, constant: -24),
            s.leadingAnchor.constraint(equalTo: sv.frameLayoutGuide.leadingAnchor, constant: 20), s.trailingAnchor.constraint(equalTo: sv.frameLayoutGuide.trailingAnchor, constant: -20),
            mini.view.heightAnchor.constraint(equalTo: mini.view.widthAnchor, multiplier: 0.75)
        ])
        mini.activate(true)
        chonMan()
        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(xuongNen), name: UIApplication.didEnterBackgroundNotification, object: nil)
        nc.addObserver(self, selector: #selector(troLai), name: UIApplication.didBecomeActiveNotification, object: nil)
        timer = Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in self?.refresh() }
    }
    override func viewDidLayoutSubviews() { super.viewDidLayoutSubviews(); mini.layout() }
    override func viewDidAppear(_ a: Bool) { super.viewDidAppear(a); if !mo { mo = true; if !cach.isEmpty { batDau() } } }
    override func viewDidDisappear(_ a: Bool) { super.viewDidDisappear(a); timer?.invalidate() }

    private func chonMan() { chinh.isHidden = cach.isEmpty; cai.isHidden = !cach.isEmpty; bao("") }
    private func bao(_ s: String, _ c: UIColor = .secondaryLabel) { state.text = s; state.textColor = c; state.isHidden = s.isEmpty }

    private func batDau() {
        mini.pip?.startPictureInPicture()
        if let f = Engine.shared.lastFrame, -f.timeIntervalSinceNow < 10 { moFieldTest(); return }     // đang đọc màn hình sẵn
        cho = Date(); bao("Đang chờ bấm Bắt đầu phát sóng.")
        // Chờ cửa sổ nổi hiện xong rồi mới gọi bảng của iOS
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.7) { [weak self] in self?.pick.subviews.compactMap { $0 as? UIButton }.first?.sendActions(for: .touchUpInside) }
    }

    private func moFieldTest() {
        cho = nil; sang = Date(); daRa = false
        if cach == "tat", let n = AutoPanel.tenPhimTat.addingPercentEncoding(withAllowedCharacters: .alphanumerics), let u = URL(string: "shortcuts://run-shortcut?name=" + n) {
            bao("Đang mở Field Test.")
            UIApplication.shared.open(u) { [weak self] ok in
                Engine.ghiThu("mở Phím tắt: \(ok)")
                if !ok { self?.bao("Không mở được app Phím tắt. Bấm Đổi cách mở Field Test.", .systemOrange) }
            }
        } else {
            UIPasteboard.general.string = AutoPanel.ma
            bao("Đã bật đo. Mở app Điện thoại, gọi \(AutoPanel.ma). Mã đã được sao chép, có thể dán vào bàn phím số. Lần sau Field Test còn trong danh sách app đang mở thì chỉ cần chuyển sang.", .label)
        }
    }

    @objc private func xuongNen() { if sang != nil { daRa = true } }
    @objc private func troLai() {
        guard daRa, let t = sang else { return }
        daRa = false
        if let r = Engine.shared.lastRead, r > t { dismiss(animated: true); return }
        // Hiện vài dòng đọc được lúc ở ngoài app để biết vì sao chưa nhận ra Field Test; bỏ dòng có số điện thoại
        let l = Engine.shared.awayText.split(separator: "\n").filter { !$0.contains("Phone") && !$0.contains("+") }.prefix(5).joined(separator: " | ")
        bao((cach == "tat" ? "Chưa đọc được Field Test. Nếu Field Test không tự mở, bấm Đổi cách mở Field Test để cài lại. " : "Chưa đọc được Field Test. ") + "Nếu Field Test đã mở, kéo cửa sổ nổi xuống dưới để không che dòng Cell Id." + (l.isEmpty ? "" : "\nChữ đọc được: " + l) + (Reader.shared.error.isEmpty ? "" : "\nLỗi: " + Reader.shared.error), .systemOrange)
    }

    private func refresh() {
        guard let t = cho, UIApplication.shared.applicationState == .active, let f = Engine.shared.lastFrame, f > t else { return }
        moFieldTest()
    }
}
