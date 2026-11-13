import Foundation

nonisolated enum RelayMessage: Equatable, Sendable {
    case jobsAsk(sent: Date), act(JobAct), answersAsk(id: String), file(id: String, path: String), sheetAsk(SheetAsk)
    case jobs(JobsList), jobLine(num: Int, line: String), done(Done), answers(id: String?, YourAnswers), fileBack(FileBack), sheet(JobSheetData)
    struct SheetAsk: Equatable, Sendable { var id: String; var nums: [Int] }
    struct Done: Equatable, Sendable { var id: String; var ok: Bool; var why: String?; var at: Date? }
    struct FileBack: Equatable, Sendable { var id: String; var path: String; var name: String?; var kind: String?; var data: Data?; var error: String? }
    static func ints(_ value: Any?) -> [Int] { (value as? [Int] ?? []).filter { $0 > 0 } }
    static func string(_ date: Date, milliseconds: Bool = false) -> String {
        let f = ISO8601DateFormatter(); f.formatOptions = milliseconds ? [.withInternetDateTime, .withFractionalSeconds] : [.withInternetDateTime]; return f.string(from: date)
    }
    static func date(_ text: String) -> Date? {
        let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = f.date(from: text) { return d }; f.formatOptions = [.withInternetDateTime]; return f.date(from: text)
    }
    var object: [String: Any] {
        switch self {
        case .jobsAsk(let sent): ["type": "jobs-ask", "sent": Self.string(sent)]
        case .act(let act): act.message
        case .answersAsk(let id): ["type": "answers-ask", "id": id]
        case .file(let id, let path): ["type": "file", "id": id, "path": path]
        case .sheetAsk(let ask): ["type": "sheet-ask", "id": ask.id, "nums": ask.nums]
        default: [:]
        }
    }
    init?(data: Data) throws {
        guard let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
        let decoder = JSONDecoder()
        switch obj["type"] as? String {
        case "jobs": self = .jobs(try decoder.decode(JobsList.self, from: data))
        case "sheet": self = .sheet(try decoder.decode(JobSheetData.self, from: data))
        case "answers": self = .answers(id: obj["id"] as? String, try decoder.decode(YourAnswers.self, from: data))
        case "job-line": guard let num = obj["num"] as? Int, let line = obj["line"] as? String else { return nil }; self = .jobLine(num: num, line: line)
        case "done": guard let id = obj["id"] as? String else { return nil }; self = .done(.init(id: id, ok: obj["ok"] as? Bool ?? false, why: obj["why"] as? String, at: (obj["at"] as? String).flatMap(Self.date)))
        case "file-back": guard let id = obj["id"] as? String, let path = obj["path"] as? String else { return nil }; self = .fileBack(.init(id: id, path: path, name: obj["name"] as? String, kind: obj["kind"] as? String, data: (obj["data"] as? String).flatMap { Data(base64Encoded: $0) }, error: obj["error"] as? String))
        default: return nil
        }
    }
}
