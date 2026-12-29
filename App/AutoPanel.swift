import ReplayKit
import UIKit

/// Bảng bắt đầu đo. Mở ra là tự bật cửa sổ nổi và gọi bảng phát sóng của iOS, có hình thì tự sang Field Test.
/// iOS buộc người dùng tự bấm nút bắt đầu trên bảng đó (Engine.nut), app không bấm thay được. App không được tự gọi mã, nên mở Field Test qua một phím tắt tên "Field Test" (máy tiếng Việt gọi ứng dụng này là Thực nghiệm).
final class AutoPanel: UIViewController {
    static let ma = "*3001#12345#*"
    /// Cách mở Field Test: "tat" qua phím tắt, "ma" tự gọi mã, rỗng là chưa hỏi
    static var cach: String { get { UserDefaults.standard.string(forKey: "ft") ?? "" } set { UserDefaults.standard.set(newValue, forKey: "ft") } }
    /// Chạy phím tắt để sang Field Test. xong(false) khi máy không có app Phím tắt.
    static func sangFieldTest(_ xong: ((Bool) -> Void)? = nil) {
        UIApplication.shared.open(URL(string: "shortcuts://run-shortcut?name=Field%20Test")!) { Engine.ghiThu("mở Phím tắt: \($0)"); xong?($0) }
    }

    let mini: MiniMap
    var onDong: (() -> Void)?
    private let state = UILabel(), pick = RPSystemBroadcastPickerView(frame: CGRect(x: 0, y: 0, width: 60, height: 60)), chinh = UIStackView(), cai = UIStackView()
    private var timer: Timer?, mo = false
    private var cho: Date?          // đang chờ hình đầu tiên từ phần đọc màn hình
    private var sang: Date?         // lúc báo mở Field Test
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
        for v in [label("1. Bấm \(Engine.nut) trên bảng của iOS, rồi bấm ra ngoài bảng để đóng.\n2. App tự mở Field Test, hoặc báo gọi mã nếu chưa cài phím tắt.\nChỉ làm một lần đầu buổi, lượt sau không hiện bảng này nữa. Đừng khoá màn hình giữa buổi, vì khoá máy thì iOS dừng chia sẻ.", body), state,
                  button("Bắt đầu lại") { [weak self] in self?.batDau() },
                  button("Đổi cách mở Field Test", phu: true) { [weak self] in self?.hoi(true) }] as [UIView] { chinh.addArrangedSubview(v) }
        for v in [label("Cài một lần: app tự mở Field Test", .systemFont(ofSize: 18, weight: .bold)),
                  label("1. Bấm Tạo phím tắt.\n2. Tìm tác vụ Mở ứng dụng, chọn ứng dụng tên Thực nghiệm. Máy tiếng Anh ghi là Field Test.\n3. Đặt tên phím tắt là Field Test. Tên đã được sao chép sẵn, chỉ cần dán.\n4. Quay lại đây, bấm Đã có phím tắt.", body),
                  button("Đã có phím tắt Field Test") { [weak self] in AutoPanel.cach = "tat"; self?.hoi(false); self?.batDau() },
                  button("Tạo phím tắt", phu: true) { UIPasteboard.general.string = "Field Test"; UIApplication.shared.open(URL(string: "shortcuts://create-shortcut")!) },
                  button("Không dùng phím tắt, tôi tự gọi mã", phu: true) { [weak self] in AutoPanel.cach = "ma"; self?.hoi(false); self?.batDau() }] as [UIView] { cai.addArrangedSubview(v) }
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
        mini.view.isHidden = false; mini.view.translatesAutoresizingMaskIntoConstraints = false
        mini.activate(true)
        hoi(AutoPanel.cach.isEmpty)
        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(xuongNen), name: UIApplication.didEnterBackgroundNotification, object: nil)
        nc.addObserver(self, selector: #selector(troLai), name: UIApplication.didBecomeActiveNotification, object: nil)
        timer = Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in self?.refresh() }
    }
    override func viewDidLayoutSubviews() { super.viewDidLayoutSubviews(); mini.layout() }
    override func viewDidAppear(_ a: Bool) { super.viewDidAppear(a); if !mo { mo = true; if !AutoPanel.cach.isEmpty { batDau() } } }
    override func viewDidDisappear(_ a: Bool) { super.viewDidDisappear(a); timer?.invalidate(); onDong?() }

    private func hoi(_ on: Bool) { cai.isHidden = !on; chinh.isHidden = on; cho = nil; bao("") }
    private func bao(_ s: String, _ c: UIColor = .secondaryLabel) { state.text = s; state.textColor = c; state.isHidden = s.isEmpty }

    private func batDau() {
        mini.pip?.startPictureInPicture()
        if Engine.shared.live { moFieldTest(); return }     // đang đọc màn hình sẵn
        cho = Date(); bao("Đang chờ bấm \(Engine.nut).")
        // Chờ cửa sổ nổi hiện xong rồi mới gọi bảng của iOS
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.7) { [weak self] in self?.pick.subviews.compactMap { $0 as? UIButton }.first?.sendActions(for: .touchUpInside) }
    }

    private func moFieldTest() {
        cho = nil; sang = Date(); daRa = false
        if AutoPanel.cach == "tat" {
            bao("Đang mở Field Test.")
            AutoPanel.sangFieldTest { [weak self] ok in if !ok { self?.bao("Không mở được app Phím tắt. Bấm Đổi cách mở Field Test.", .systemOrange) } }
            return
        }
        UIPasteboard.general.string = AutoPanel.ma
        Engine.ghiThu("báo mở Field Test")
        bao("Đã sẵn sàng. Giờ mở Field Test.\nField Test còn mở sẵn: vuốt ngang thanh dưới cùng màn hình để chuyển sang.\nChưa mở: vào Điện thoại, Bàn phím, giữ ô số để dán mã \(AutoPanel.ma) rồi bấm gọi.", UIColor(red: 0.04, green: 0.48, blue: 0.23, alpha: 1))
    }

    @objc private func xuongNen() { if sang != nil { daRa = true } }
    @objc private func troLai() {
        guard daRa, let t = sang else { return }
        daRa = false
        if let r = Engine.shared.lastRead, r > t { dismiss(animated: true); return }
        // Hiện vài dòng đọc được lúc ở ngoài app để biết vì sao chưa nhận ra Field Test; bỏ dòng có số điện thoại
        let l = Engine.shared.awayText.split(separator: "\n").filter { !$0.contains("Phone") && !$0.contains("+") }.prefix(5).joined(separator: " | ")
        bao("Chưa đọc được Field Test. " + (AutoPanel.cach == "tat" ? "Nếu Field Test không tự mở, kiểm tra phím tắt có đúng tên Field Test không. " : "") + "Nếu Field Test đã mở, kéo cửa sổ nổi xuống dưới để không che dòng Cell Id." + (l.isEmpty ? "" : "\nChữ đọc được: " + l) + (Reader.shared.error.isEmpty ? "" : "\nLỗi: " + Reader.shared.error), .systemOrange)
    }

    private func refresh() {
        guard let t = cho, UIApplication.shared.applicationState == .active, Engine.shared.live, -t.timeIntervalSinceNow > 0.7 else { return }
        moFieldTest()
    }
}
