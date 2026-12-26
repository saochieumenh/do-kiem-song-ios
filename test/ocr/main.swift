import Foundation
let r = ocrRows(try! Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1])))
FileHandle.standardError.write(Data(("lỗi: " + r.error + "\n").utf8))
print(r.text ?? "")
