import Foundation

/// One tap that needs the computer (protocol v9, `act`): kept on the phone until the computer says it took
/// it (`done`), sent again on each connection, in the order they were made. With the computer off it
/// waits here and the job moves at once, as if the computer had heard (decisions, "When the Mac is off").
nonisolated struct JobAct: Codable, Equatable, Identifiable, Sendable {
    enum Kind: String, Codable, Sendable {
        case prepare, drop
        case putBack = "put-back"
        case confirm, send
        case sendBack = "send-back"
        case undo, allow, deny
        case did, answered, retry
        case sentByHand = "sent-by-hand"
        case fixThem = "fix-them"
        case answer
        case findPeople = "find-people"
    }

    /// A note sent back: on one answer (`label`, exactly as the sheet gives it) or on the whole application.
    struct Note: Codable, Equatable, Sendable {
        var label: String?
        var text: String
        var remember: Bool
    }

    /// What he typed into Now on a Fixed answer: kept as it is.
    struct Typed: Codable, Equatable, Sendable {
        var label: String
        var value: String
        var remember: Bool
    }

    /// A change to Your answers.
    struct Change: Codable, Equatable, Sendable {
        enum Op: String, Codable, Sendable { case set, delete, restore, untidy }
        var answer: String
        var op: Op
        var value: String?
    }

    var epoch: Int? = nil
    var id: String
    var sent: Date
    var kind: Kind
    var nums: [Int] = []
    /// Confirm and Send: the hash of the sheet he read.
    var sheet: String?
    var notes: [Note] = []
    var typed: [Typed] = []
    /// Allow, Deny, I'm at my computer, Send answer: the ask they answer.
    var ask: String?
    var remember = false
    /// Deny: "Do this instead".
    var instead: String?
    var change: Change?

    /// The one job it is about.
    var num: Int? { nums.first }

    /// The act as the wire carries it, fields it doesn't use left out.
    var message: [String: Any] {
        var object: [String: Any] = [
            "type": "act", "id": id, "sent": ISO8601DateFormatter().string(from: sent), "kind": kind.rawValue,
            "nums": nums,
        ]
        if let epoch { object["epoch"] = epoch }
        if let sheet { object["sheet"] = sheet }
        if !notes.isEmpty {
            object["notes"] = notes.map { note -> [String: Any] in
                var fields: [String: Any] = ["text": note.text, "remember": note.remember]
                if let label = note.label { fields["label"] = label }
                return fields
            }
        }
        if !typed.isEmpty {
            object["typed"] = typed.map { ["label": $0.label, "value": $0.value, "remember": $0.remember] }
        }
        if let ask { object["ask"] = ask }
        if kind == .allow { object["remember"] = remember }
        if let instead { object["instead"] = instead }
        if let change {
            object["answer"] = change.answer
            object["op"] = change.op.rawValue
            if let value = change.value { object["value"] = value }
        }
        return object
    }

    /// Where the act moves the job at once (`nil`: it stays where it is).
    func moves(_ job: JobsList.Job) -> JobState? {
        switch kind {
        case .prepare: .line
        case .drop: .dropped
        case .putBack: job.wall == "account" ? .account : .new
        case .confirm: .ready
        case .send: .sending
        case .sendBack, .fixThem: .fixing
        case .undo: job.state == .sending ? .ready : nil
        case .allow, .deny, .did, .answered, .retry: .line
        case .sentByHand: .sent
        case .answer, .findPeople: nil
        }
    }
}

nonisolated extension JobAct {
    /// An act as the wire carries it; `nil` without its id, time or kind.
    init?(wire object: [String: Any]) {
        guard let id = object["id"] as? String, let sent = (object["sent"] as? String).flatMap(RelayMessage.date),
            let kind = (object["kind"] as? String).flatMap(Kind.init(rawValue:))
        else { return nil }
        self.init(id: id, sent: sent, kind: kind, nums: RelayMessage.ints(object["nums"]))
        epoch = object["epoch"] as? Int
        sheet = object["sheet"] as? String
        notes = (object["notes"] as? [[String: Any]] ?? []).compactMap { note in
            guard let text = note["text"] as? String else { return nil }
            return Note(label: note["label"] as? String, text: text, remember: note["remember"] as? Bool ?? false)
        }
        typed = (object["typed"] as? [[String: Any]] ?? []).compactMap { typed in
            guard let label = typed["label"] as? String, let value = typed["value"] as? String else { return nil }
            return Typed(label: label, value: value, remember: typed["remember"] as? Bool ?? false)
        }
        ask = object["ask"] as? String
        remember = object["remember"] as? Bool ?? false
        instead = object["instead"] as? String
        if let answer = object["answer"] as? String, let op = (object["op"] as? String).flatMap(Change.Op.init(rawValue:)) {
            change = Change(answer: answer, op: op, value: object["value"] as? String)
        }
    }
}
