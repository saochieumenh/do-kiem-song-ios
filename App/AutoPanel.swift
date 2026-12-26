import ReplayKit
import UIKit

/// Bảng "Đo tự động": bật cửa sổ nổi, bật ghi màn hình, rồi hướng dẫn mở Field Test.
final class AutoPanel: UIViewController {
    let mini: MiniMap
    private let state = UILabel()
    private var timer: Timer?
    init(_ m: MiniMap) { mini = m; super.init(nibName: nil, bundle: nil) }
    required init?(coder: NSCoder) { nil }

    private func label(_ s: String, _ f: UIFont, _ c: UIColor = .label) -> UILabel { let l = UILabel(); l.text = s; l.font = f; l.textColor = c; l.numberOfLines = 0; return l }
    private func button(_ s: String, _ a: @escaping () -> Void) -> UIButton {
        var c = UIButton.Configuration.filled(); c.title = s; c.cornerStyle = .large; c.baseBackgroundColor = UIColor(red: 0.04, green: 0.36, blue: 0.67, alpha: 1)
        let b = UIButton(configuration: c, primaryAction: UIAction { _ in a() }); b.heightAnchor.constraint(equalToConstant: 48).isActive = true; return b
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        overrideUserInterfaceStyle = .light
        view.backgroundColor = .systemBackground
        let pick = RPSystemBroadcastPickerView(frame: CGRect(x: 0, y: 0, width: 60, height: 60))
        pick.showsMicrophoneButton = false
        // Mã của phần mở rộng đổi theo tài khoản ký app, nên đọc từ gói cài thay vì ghi cứng
        if let u = Bundle.main.builtInPlugInsURL, let e = try? FileManager.default.contentsOfDirectory(at: u, includingPropertiesForKeys: nil) { pick.preferredExtension = e.compactMap { Bundle(url: $0)?.bundleIdentifier }.first }
        pick.isHidden = true
        let body = UIFont.systemFont(ofSize: 15), s = UIStackView(arrangedSubviews: [
            label("Đo tự động", .systemFont(ofSize: 24, weight: .bold)),
            mini.view,
            label("1. Bật cửa sổ nổi có bản đồ", body), button("Bật cửa sổ nổi") { [weak self] in self?.mini.activate(true); self?.mini.pip?.startPictureInPicture() },
            label("2. Bật đọc màn hình. iOS hiện một bảng, bấm Bắt đầu phát sóng.", body), button("Bật đọc màn hình") { pick.subviews.compactMap { $0 as? UIButton }.first?.sendActions(for: .touchUpInside) },
            label("3. Mở app Điện thoại, gọi *3001#12345#* để vào Field Test. Kéo cửa sổ nổi xuống nửa dưới màn hình.", body),
            state, pick,
            label("Khi đang đọc màn hình, đừng mở nội dung riêng tư. Ảnh chỉ xử lý trong máy, không lưu và không gửi đi. Nên đặt Tự động khoá là Không bao giờ trong lúc đo.", .systemFont(ofSize: 13), .secondaryLabel)
        ])
        s.axis = .vertical; s.spacing = 11; s.translatesAutoresizingMaskIntoConstraints = false
        let sv = UIScrollView(); sv.translatesAutoresizingMaskIntoConstraints = false; view.addSubview(sv); sv.addSubview(s)
        state.numberOfLines = 0; state.font = .systemFont(ofSize: 15, weight: .semibold)
        NSLayoutConstraint.activate([
            sv.topAnchor.constraint(equalTo: view.topAnchor), sv.bottomAnchor.constraint(equalTo: view.bottomAnchor), sv.leadingAnchor.constraint(equalTo: view.leadingAnchor), sv.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            s.topAnchor.constraint(equalTo: sv.contentLayoutGuide.topAnchor, constant: 24), s.bottomAnchor.constraint(equalTo: sv.contentLayoutGuide.bottomAnchor, constant: -24),
            s.leadingAnchor.constraint(equalTo: sv.frameLayoutGuide.leadingAnchor, constant: 20), s.trailingAnchor.constraint(equalTo: sv.frameLayoutGuide.trailingAnchor, constant: -20),
            mini.view.heightAnchor.constraint(equalTo: mini.view.widthAnchor, multiplier: 0.75)
        ])
        mini.activate(true)
        timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.refresh() }
        refresh()
    }
    override func viewDidLayoutSubviews() { super.viewDidLayoutSubviews(); mini.layout() }
    override func viewDidDisappear(_ a: Bool) { super.viewDidDisappear(a); timer?.invalidate() }

    private func refresh() {
        let e = Engine.shared
        func ago(_ d: Date?) -> Int? { d.map { Int(-$0.timeIntervalSinceNow) } }
        if let r = ago(e.lastRead), r < 60 { state.text = "Đã đọc được cell cách đây \(r) giây."; state.textColor = .systemGreen }
        else if let f = ago(e.lastFrame), f < 10 { 
            // Hiện vài dòng đọc được để biết vì sao chưa nhận ra Field Test; bỏ dòng có số điện thoại
            let l = e.lastText.split(separator: "\n").filter { !$0.contains("Phone") && !$0.contains("+") }.prefix(6).joined(separator: " | ")
            state.text = "Đang đọc màn hình, chưa thấy Field Test." + (l.isEmpty ? " Không đọc được chữ nào. " + Reader.shared.error : "\nChữ đọc được: " + l); state.textColor = .systemOrange }
        else { state.text = Reader.shared.error.isEmpty ? "Chưa bật đọc màn hình." : "Lỗi đọc màn hình: " + Reader.shared.error; state.textColor = .secondaryLabel }
    }
}
