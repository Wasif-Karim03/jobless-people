/// Claude's words as the agent screen shows them (Agent README, "How the agent writes"):
/// paragraphs and bullet points, with bold runs. Anything else Markdown can say becomes plain
/// words: a heading is a bold line, code marks and single stars go, a numbered list is bullets.
struct AgentText: Equatable, Sendable {
    struct Run: Equatable, Sendable {
        let text: String
        let bold: Bool
        init(_ text: String, bold: Bool = false) {
            self.text = text
            self.bold = bold
        }
    }

    enum Block: Equatable, Sendable {
        case paragraph([Run])
        /// One list; each item is its runs.
        case bullets([[Run]])
    }

    let blocks: [Block]

    init(_ text: String) {
        var blocks: [Block] = []
        var lines: [String] = []
        var items: [String] = []
        func endParagraph() {
            if !lines.isEmpty { blocks.append(.paragraph(Self.runs(lines.joined(separator: " ")))) }
            lines = []
        }
        func endList() {
            if !items.isEmpty { blocks.append(.bullets(items.map(Self.runs))) }
            items = []
        }
        for raw in text.split(separator: "\n", omittingEmptySubsequences: false) {
            let line = raw.trimmingCharacters(in: .whitespaces)
            if line.isEmpty {
                endParagraph()
                endList()
            } else if let item = Self.item(line) {
                endParagraph()
                items.append(item)
            } else if let heading = Self.heading(line) {
                endParagraph()
                endList()
                blocks.append(.paragraph([Run(heading, bold: true)]))
            } else if !items.isEmpty {
                // A line straight after an item carries on that item.
                items[items.count - 1] += " " + line
            } else {
                lines.append(line)
            }
        }
        endParagraph()
        endList()
        self.blocks = blocks
    }

    /// The words alone, first paragraph only: for a row in Earlier.
    var plain: String {
        guard let first = blocks.first else { return "" }
        switch first {
        case .paragraph(let runs): return runs.map(\.text).joined()
        case .bullets(let items): return items.first.map { $0.map(\.text).joined() } ?? ""
        }
    }

    /// The text as written, for keeping or sending: `AgentText(text.markdown) == text`.
    var markdown: String {
        blocks.map { block in
            switch block {
            case .paragraph(let runs): return Self.written(runs)
            case .bullets(let items): return items.map { "- " + Self.written($0) }.joined(separator: "\n")
            }
        }.joined(separator: "\n\n")
    }

    private static func written(_ runs: [Run]) -> String {
        runs.map { $0.bold ? "**\($0.text)**" : $0.text }.joined()
    }

    /// "- x", "* x", "• x" or "1. x" gives "x".
    private static func item(_ line: String) -> String? {
        for mark in ["- ", "* ", "• "] where line.hasPrefix(mark) {
            return String(line.dropFirst(mark.count)).trimmingCharacters(in: .whitespaces)
        }
        let digits = line.prefix { $0.isNumber }
        if !digits.isEmpty, digits.count <= 3 {
            let rest = line.dropFirst(digits.count)
            if rest.hasPrefix(". ") || rest.hasPrefix(") ") {
                return String(rest.dropFirst(2)).trimmingCharacters(in: .whitespaces)
            }
        }
        return nil
    }

    /// "## x" gives "x".
    private static func heading(_ line: String) -> String? {
        let hashes = line.prefix { $0 == "#" }
        guard !hashes.isEmpty, hashes.count <= 6, line.dropFirst(hashes.count).hasPrefix(" ") else { return nil }
        return String(line.dropFirst(hashes.count)).trimmingCharacters(in: .whitespaces)
    }

    /// Splits on `**` pairs; an unclosed `**` stays as it is.
    static func runs(_ text: String) -> [Run] {
        let parts = text.components(separatedBy: "**")
        var runs: [Run] = []
        for (index, part) in parts.enumerated() {
            let isLast = index == parts.count - 1
            // With an odd count of `**`, the last one has no partner.
            let bold = index % 2 == 1 && !(isLast && parts.count % 2 == 0)
            var words = plainWords(part)
            if index % 2 == 1 && isLast && parts.count % 2 == 0 { words = "**" + words }
            guard !words.isEmpty else { continue }
            if let last = runs.last, last.bold == bold {
                runs[runs.count - 1] = Run(last.text + words, bold: bold)
            } else {
                runs.append(Run(words, bold: bold))
            }
        }
        return runs
    }

    /// Drops code marks and single-star or underscore emphasis around words.
    private static func plainWords(_ text: String) -> String {
        var out = text.replacingOccurrences(of: "`", with: "")
        for mark: Character in ["*", "_"] {
            out = stripPairs(out, mark: mark)
        }
        return out
    }

    /// `*word*` gives `word`; a mark with a space on its inner side (`5 * 3`) stays.
    private static func stripPairs(_ text: String, mark: Character) -> String {
        let chars = Array(text)
        var keep = Array(repeating: true, count: chars.count)
        var open: Int?
        for (i, c) in chars.enumerated() where c == mark {
            let before = i > 0 ? chars[i - 1] : " "
            let after = i + 1 < chars.count ? chars[i + 1] : " "
            if let start = open, !before.isWhitespace, before != mark {
                keep[start] = false
                keep[i] = false
                open = nil
            } else if !after.isWhitespace, after != mark, before.isWhitespace || before.isPunctuation {
                open = i
            }
        }
        return String(zip(chars, keep).filter(\.1).map(\.0))
    }
}
