import Foundation

/// A career-ops report or saved posting, read from its Markdown into blocks the file page draws:
/// headings, lines (each kept on its own line, as the reports' "**Score:** 4.4" heads), lists,
/// tables, code and rules. Inline, only bold stays; links keep their words. Postings are data: their
/// words are shown, never followed.
struct ReportText: Equatable, Sendable {
    typealias Runs = [AgentText.Run]

    struct Item: Equatable, Sendable {
        /// "•", or the number as written ("1.").
        let mark: String
        let runs: Runs
    }

    enum Block: Equatable, Sendable {
        case heading(level: Int, Runs)
        /// Lines written together, each on its own line.
        case lines([Runs])
        case list([Item])
        /// The first row is the header.
        case table([[Runs]])
        case code(String)
        case rule
    }

    let blocks: [Block]

    init(_ text: String) {
        var blocks: [Block] = []
        var lines: [Runs] = []
        var items: [Item] = []
        var rows: [[Runs]] = []
        var code: [String]?

        func end() {
            if !lines.isEmpty { blocks.append(.lines(lines)) }
            if !items.isEmpty { blocks.append(.list(items)) }
            if !rows.isEmpty { blocks.append(.table(rows)) }
            lines = []
            items = []
            rows = []
        }

        for raw in text.replacingOccurrences(of: "\r\n", with: "\n").split(
            separator: "\n", omittingEmptySubsequences: false)
        {
            let line = raw.trimmingCharacters(in: .whitespaces)
            if var open = code {
                if line.hasPrefix("```") || line.hasPrefix("~~~") {
                    blocks.append(.code(open.joined(separator: "\n")))
                    code = nil
                } else {
                    open.append(String(raw))
                    code = open
                }
                continue
            }
            if line.hasPrefix("```") || line.hasPrefix("~~~") {
                end()
                code = []
            } else if line.isEmpty {
                end()
            } else if Self.isRule(line) {
                end()
                blocks.append(.rule)
            } else if let (level, words) = Self.heading(line) {
                end()
                blocks.append(.heading(level: level, Self.inline(words)))
            } else if line.hasPrefix("|") {
                if !lines.isEmpty || !items.isEmpty {
                    let kept = rows
                    rows = []
                    end()
                    rows = kept
                }
                let cells = Self.cells(line)
                if !Self.isDivider(cells) { rows.append(cells.map(Self.inline)) }
            } else if let (mark, words) = Self.item(line) {
                if !lines.isEmpty || !rows.isEmpty {
                    let kept = items
                    items = []
                    end()
                    items = kept
                }
                items.append(Item(mark: mark, runs: Self.inline(words)))
            } else if !items.isEmpty, raw.first == " " {
                // An indented line carries on the item before it.
                let last = items.removeLast()
                items.append(Item(mark: last.mark, runs: last.runs + Self.inline(" " + line)))
            } else {
                if !items.isEmpty || !rows.isEmpty { end() }
                lines.append(
                    Self.inline(
                        line.hasPrefix(">") ? String(line.dropFirst()).trimmingCharacters(in: .whitespaces) : line))
            }
        }
        if let open = code { blocks.append(.code(open.joined(separator: "\n"))) }
        end()
        self.blocks = blocks
    }

    // MARK: Lines

    private static func isRule(_ line: String) -> Bool {
        let chars = line.filter { $0 != " " }
        guard chars.count >= 3, let first = chars.first, "-*_".contains(first) else { return false }
        return chars.allSatisfy { $0 == first }
    }

    /// "## Why it fits" gives (2, "Why it fits").
    private static func heading(_ line: String) -> (Int, String)? {
        let hashes = line.prefix { $0 == "#" }
        guard !hashes.isEmpty, hashes.count <= 6, line.dropFirst(hashes.count).hasPrefix(" ") else { return nil }
        let words = line.dropFirst(hashes.count).trimmingCharacters(in: .whitespaces)
        return (hashes.count, words.trimmingCharacters(in: CharacterSet(charactersIn: "# ")))
    }

    /// "- x" gives ("•", "x"); "2. x" gives ("2.", "x").
    private static func item(_ line: String) -> (String, String)? {
        for mark in ["- ", "* ", "+ ", "• "] where line.hasPrefix(mark) {
            var words = String(line.dropFirst(mark.count)).trimmingCharacters(in: .whitespaces)
            // A task list's box: "[ ] x" or "[x] x".
            for box in ["[ ] ", "[x] ", "[X] "] where words.hasPrefix(box) {
                words = String(words.dropFirst(box.count))
            }
            return ("•", words)
        }
        let digits = line.prefix { $0.isNumber }
        if !digits.isEmpty, digits.count <= 3 {
            let rest = line.dropFirst(digits.count)
            if rest.hasPrefix(". ") || rest.hasPrefix(") ") {
                return ("\(digits).", String(rest.dropFirst(2)).trimmingCharacters(in: .whitespaces))
            }
        }
        return nil
    }

    /// "| a | b \| c |" gives ["a", "b | c"].
    private static func cells(_ line: String) -> [String] {
        var cells: [String] = []
        var cell = ""
        var escaped = false
        for char in line.dropFirst() {
            if escaped {
                cell.append(char)
                escaped = false
            } else if char == "\\" {
                escaped = true
            } else if char == "|" {
                cells.append(cell.trimmingCharacters(in: .whitespaces))
                cell = ""
            } else {
                cell.append(char)
            }
        }
        let last = cell.trimmingCharacters(in: .whitespaces)
        if !last.isEmpty { cells.append(last) }
        return cells
    }

    /// "| --- | :---: |": the line under a table's header.
    private static func isDivider(_ cells: [String]) -> Bool {
        !cells.isEmpty
            && cells.allSatisfy { cell in
                let core = cell.trimmingCharacters(in: CharacterSet(charactersIn: ":"))
                return !core.isEmpty && core.allSatisfy { $0 == "-" }
            }
    }

    /// Bold runs, with links as their words and line breaks as spaces.
    static func inline(_ text: String) -> Runs {
        var words = text.replacingOccurrences(of: "<br>", with: " ").replacingOccurrences(of: "<br/>", with: " ")
        words = words.replacing(/!?\[([^\]]*)\]\(([^)\s]*)\)/) { String($0.output.1) }
        return AgentText.runs(words)
    }
}
