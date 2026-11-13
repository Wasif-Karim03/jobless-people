import SwiftUI

/// A posting's own text in the app's type (decisions §6, `look/full/posting`): its headings in `headline`,
/// its words in `body`, its bullets as the agent's; 22 above a heading, 6 under it and between the rest.
/// From the copy his computer saved, without the header it was saved with.
struct PostingText: View {
    let blocks: [ReportText.Block]
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    init(_ text: String) {
        blocks = ReportText(Self.posting(text)).blocks.filter { $0 != .rule }
    }

    var body: some View {
        let m = JobPageMetrics.self
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(blocks.enumerated()), id: \.offset) { place, block in
                self.block(block)
                    .padding(.top, scale(place == 0 || Self.heads(block) ? m.postingTop : m.postingGap))
            }
        }
        .frame(width: scale(JobsMetrics.width), alignment: .leading)
    }

    @ViewBuilder private func block(_ block: ReportText.Block) -> some View {
        switch block {
        case .heading(_, let runs):
            Text(verbatim: runs.map(\.text).joined())
                .textStyle(.headline)
                .foregroundStyle(daylight.color(.text))
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
        case .lines(let lines):
            words(lines)
        case .list(let items):
            JobBullets(styled: items.map { attributed($0.runs) })
        case .table(let rows):
            words(rows.map { row in row.flatMap { $0 + [AgentText.Run("  ")] }.dropLast() })
        case .code(let code):
            words([[AgentText.Run(code)]])
        case .rule:
            EmptyView()
        }
    }

    private func words(_ lines: [ReportText.Runs]) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(lines.enumerated()), id: \.offset) { _, runs in
                Text(attributed(runs))
                    .textStyle(.body)
                    .foregroundStyle(daylight.color(.text))
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    /// Bold runs at 600.
    private func attributed(_ runs: some Sequence<AgentText.Run>) -> AttributedString {
        let bold = Font(TextStyle.body.spec.metrics(factor: scale.factor, weight: 600).font)
        var out = AttributedString()
        for run in runs {
            var piece = AttributedString(run.text)
            if run.bold { piece.font = bold }
            out += piece
        }
        return out
    }

    private static func heads(_ block: ReportText.Block) -> Bool {
        if case .heading = block { return true }
        return false
    }

    /// The posting as it was posted: the title the copy was saved under, its facts ("Source: …",
    /// "LOCATION: …", "- Captured: …") and links, up to a `---`, left out; each line's own indent too.
    static func posting(_ saved: String) -> String {
        let lines = saved.replacingOccurrences(of: "\r\n", with: "\n").components(separatedBy: "\n")
            .map { $0.trimmingCharacters(in: .whitespaces) }
        var start = lines.firstIndex { !$0.isEmpty } ?? lines.count
        if start < lines.count, lines[start].hasPrefix("# ") { start += 1 }
        while start < lines.count {
            let line = lines[start]
            if line.isEmpty || line.wholeMatch(of: fact) != nil || line.wholeMatch(of: link) != nil {
                start += 1
            } else {
                if line == "---" { start += 1 }
                break
            }
        }
        return lines[start...].joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static let fact = /(?:- )?[A-Za-z][\w &\/()'-]{0,30}:\s+\S.*/
    private static let link = /<?https?:\/\/\S+>?/
}

/// A posting's text, in design points (`look/full/posting`): 22 above a heading, 6 under it and between
/// the rest.
extension JobPageMetrics {
    static let postingTop: CGFloat = 22
    static let postingGap: CGFloat = 6
}
