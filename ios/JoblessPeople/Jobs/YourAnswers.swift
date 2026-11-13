import Foundation

/// Every saved answer and rule, as the computer last sent them (protocol v8, `answers`): what every
/// application draws from. Shown in Settings → Your answers.
nonisolated struct YourAnswers: Codable, Equatable, Sendable {
    struct Item: Codable, Equatable, Identifiable, Sendable {
        enum Group: String, Codable, CaseIterable, Sendable {
            case about, work, rules

            /// Settings' label over the group (decisions §9, Claude's names).
            var title: String {
                switch self {
                case .about: "About you"
                case .work: "Work"
                case .rules: "Rules"
                }
            }
        }

        /// What the weekly tidy merged into it, and until when it says so.
        struct Tidied: Codable, Equatable, Sendable {
            var from: [String] = []
            var until: Date?
        }

        var id: String
        var group: Group = .work
        /// Its plain name ("Salary"), or a rule's sentence.
        var name: String
        var value: String = ""
        var rule = false
        var tidied: Tidied?
    }

    var at: Date?
    var items: [Item] = []

    private enum Keys: String, CodingKey { case at, items }

    init(at: Date? = nil, items: [Item] = []) {
        self.at = at
        self.items = items
    }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        at = c.text(.at).flatMap { RelayMessage.date($0) }
        items = c.lenient([Item].self, .items)
    }

    func encode(to encoder: any Encoder) throws {
        var c = encoder.container(keyedBy: Keys.self)
        try c.encodeIfPresent(at.map(JobsList.string), forKey: .at)
        try c.encode(items, forKey: .items)
    }

    /// The items of a group, in the computer's order.
    func items(in group: Item.Group) -> [Item] { items.filter { $0.group == group } }
}

nonisolated extension YourAnswers.Item {
    private enum Keys: String, CodingKey { case id, group, name, value, rule, tidied }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(String.self, forKey: .id)
        group = c.text(.group).flatMap(Group.init(rawValue:)) ?? .work
        name = c.text(.name) ?? ""
        value = c.text(.value) ?? ""
        rule = (try? c.decodeIfPresent(Bool.self, forKey: .rule)) ?? false
        tidied = (try? c.decodeIfPresent(Tidied.self, forKey: .tidied)) ?? nil
    }

    func encode(to encoder: any Encoder) throws {
        var c = encoder.container(keyedBy: Keys.self)
        try c.encode(id, forKey: .id)
        try c.encode(group, forKey: .group)
        try c.encode(name, forKey: .name)
        try c.encode(value, forKey: .value)
        try c.encode(rule, forKey: .rule)
        try c.encodeIfPresent(tidied, forKey: .tidied)
    }

    /// An old answer a tidy undone brings back, from the computer's words for it ("Notice: Two weeks after
    /// an offer"), until the computer sends it.
    func untidied(_ words: String, n: Int) -> Self {
        var old = Self(id: "\(id)\(Self.untidiedMark)\(n)", group: group, name: words, rule: rule)
        if !rule, let colon = words.range(of: ": ") {
            old.name = String(words[..<colon.lowerBound])
            old.value = String(words[colon.upperBound...])
        }
        return old
    }

    static let untidiedMark = "~"

    /// "Tidied from 3" shows while the tidy's week lasts.
    func tidiedNow(at now: Date) -> Bool {
        guard let tidied, !tidied.from.isEmpty else { return false }
        return tidied.until.map { now < $0 } ?? true
    }
}

nonisolated extension YourAnswers.Item.Tidied {
    private enum Keys: String, CodingKey { case from, until }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        from = c.lenient([String].self, .from)
        until = c.text(.until).flatMap { RelayMessage.date($0) }
    }

    func encode(to encoder: any Encoder) throws {
        var c = encoder.container(keyedBy: Keys.self)
        try c.encode(from, forKey: .from)
        try c.encodeIfPresent(until.map(JobsList.string), forKey: .until)
    }
}
