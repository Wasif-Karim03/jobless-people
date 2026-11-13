import SwiftUI

/// A report drawn on the page (my design): `body` in `text`, bold runs at 600; the title in title-2,
/// a section in `headline`, smaller headings in `callout` at 600; lists as the agent's bullets;
/// tables sideways in their own scroll, the header at 600 and a `border` hairline between rows; code
/// in `callout` on a `surface-muted` well.
struct ReportView: View {
    let text: ReportText
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    /// A table's column is as wide as its longest words ask, between these.
    static let column: ClosedRange<CGFloat> = 96...240
    static let cellPadding = SpaceToken.space2.points

    var body: some View {
        LazyVStack(alignment: .leading, spacing: scale(SpaceToken.space3.points)) {
            ForEach(Array(text.blocks.enumerated()), id: \.offset) { _, block in
                self.block(block)
            }
        }
        .frame(width: scale(JobsMetrics.width), alignment: .leading)
    }

    @ViewBuilder private func block(_ block: ReportText.Block) -> some View {
        switch block {
        case .heading(let level, let runs):
            heading(level, runs)
        case .lines(let lines):
            VStack(alignment: .leading, spacing: 0) {
                ForEach(Array(lines.enumerated()), id: \.offset) { _, runs in
                    words(runs, style: .body)
                }
            }
        case .list(let items):
            VStack(alignment: .leading, spacing: scale(AgentMetrics.itemGap)) {
                ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                    listItem(item)
                }
            }
        case .table(let rows):
            table(rows)
        case .code(let code):
            Text(code)
                .textStyle(.callout)
                .foregroundStyle(daylight.color(.textMuted))
                .fixedSize(horizontal: false, vertical: true)
                .padding(scale(SpaceToken.space3.points))
                .frame(width: scale(JobsMetrics.width), alignment: .leading)
                .background(
                    daylight.color(.surfaceMuted),
                    in: RoundedRectangle(cornerRadius: scale(RadiusToken.radiusMd.points)))
        case .rule:
            BrushDivider(index: 0).accessibilityHidden(true)
        }
    }

    private func heading(_ level: Int, _ runs: ReportText.Runs) -> some View {
        let style: TextStyle = level == 1 ? .title2 : level == 2 ? .headline : .callout
        let plain = runs.map { AgentText.Run($0.text) }
        return Text(attributed(plain, style: style, bold: level > 2 ? 600 : nil))
            .textStyle(style, weight: level > 2 ? 600 : nil)
            .foregroundStyle(daylight.color(.text))
            .fixedSize(horizontal: false, vertical: true)
            .padding(.top, scale(level == 1 ? 0 : SpaceToken.space3.points))
            .accessibilityAddTraits(.isHeader)
    }

    private func words(_ runs: ReportText.Runs, style: TextStyle, color: ColorToken = .text) -> some View {
        Text(attributed(runs, style: style))
            .textStyle(style)
            .foregroundStyle(daylight.color(color))
            .fixedSize(horizontal: false, vertical: true)
    }

    private func listItem(_ item: ReportText.Item) -> some View {
        let m = AgentMetrics.self
        return HStack(alignment: .top, spacing: 0) {
            Group {
                if item.mark == "•" {
                    Circle()
                        .fill(daylight.color(.textMuted))
                        .frame(width: scale(m.bulletDot), height: scale(m.bulletDot))
                        .padding(.top, scale((TextStyle.body.spec.lineHeight - m.bulletDot) / 2))
                } else {
                    Text(item.mark)
                        .textStyle(.body)
                        .foregroundStyle(daylight.color(.textMuted))
                        .fixedSize()
                }
            }
            .frame(width: scale(item.mark == "•" ? m.bulletIndent : m.bulletIndent + 8), alignment: .leading)
            .accessibilityHidden(true)
            words(item.runs, style: .body)
        }
    }

    private func table(_ rows: [[ReportText.Runs]]) -> some View {
        let columns = rows.map(\.count).max() ?? 0
        let widths = (0..<columns).map { column in
            Self.width(of: rows.compactMap { $0.indices.contains(column) ? $0[column] : nil })
        }
        return ScrollView(.horizontal) {
            VStack(alignment: .leading, spacing: 0) {
                ForEach(Array(rows.enumerated()), id: \.offset) { index, row in
                    HStack(alignment: .top, spacing: 0) {
                        ForEach(0..<columns, id: \.self) { column in
                            let runs = row.indices.contains(column) ? row[column] : []
                            Text(attributed(runs, style: .callout, bold: index == 0 ? 600 : nil))
                                .textStyle(.callout, weight: index == 0 ? 600 : nil)
                                .foregroundStyle(daylight.color(index == 0 ? .text : .textMuted))
                                .fixedSize(horizontal: false, vertical: true)
                                .padding(.vertical, scale(Self.cellPadding))
                                .padding(.trailing, scale(Self.cellPadding * 2))
                                .frame(width: scale(widths[column]), alignment: .topLeading)
                        }
                    }
                    Rectangle()
                        .fill(daylight.color(.border))
                        .frame(height: 1)
                        .accessibilityHidden(true)
                }
            }
        }
        .scrollIndicators(.hidden)
        // A swipe on a wide table scrolls it, not the page back.
        .holdsSwipeBack()
        .frame(width: scale(DesignScale.designWidth - JobsMetrics.margin), alignment: .leading)
    }

    /// About 7 points a character, between the column's least and most.
    private static func width(of cells: [ReportText.Runs]) -> CGFloat {
        let longest = cells.map { $0.map(\.text.count).reduce(0, +) }.max() ?? 0
        return min(column.upperBound, max(column.lowerBound, CGFloat(longest) * 7 + cellPadding * 2))
    }

    /// Bold runs at 600 (`bold`: everything at that weight, for a header).
    private func attributed(_ runs: ReportText.Runs, style: TextStyle, bold all: CGFloat? = nil) -> AttributedString {
        let bold = Font(style.spec.metrics(factor: scale.factor, weight: 600).font)
        var out = AttributedString()
        for run in runs {
            var piece = AttributedString(run.text)
            if run.bold && all == nil { piece.font = bold }
            out += piece
        }
        return out
    }
}

#if DEBUG
    #Preview("Report, Light") {
        ScreenFrame(daylight: .morning) {
            ScrollView { ReportView(text: ReportText(SampleJobs.report)).padding(24) }
                .background { PaperGround(.surface) }
        }
    }
#endif
