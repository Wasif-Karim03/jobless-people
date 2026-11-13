import SwiftUI

/// Why it fits, on a job's page (decisions §9, §10 #8; `look/full/fits`, `newjob`): a row with the score
/// at its right; a tap opens the agent's reasons under it as bullets, another closes them. On a New job's
/// page it stays open, its score after the name in accent, and doesn't close.
struct WhyItFits: View {
    var title: LocalizedStringKey = "Why it fits"
    let score: String?
    let reasons: [String]
    let isOpen: Bool
    let divider: Int
    /// Always open, as on a New job's page.
    var stays = false
    var onToggle: () -> Void = {}
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let m = JobPageMetrics.self
        let open = isOpen || stays
        VStack(alignment: .leading, spacing: 0) {
            Button(action: onToggle) {
                HStack(spacing: scale(SpaceToken.space3.points)) {
                    // Open for good, the score follows the name in accent, as a section's count.
                    (Text(title)
                        + Text(verbatim: stays ? score.map { " " + $0 } ?? "" : "")
                        .foregroundStyle(daylight.color(.accent)))
                        .textStyle(.headline)
                        .foregroundStyle(daylight.color(.text))
                        .frame(maxWidth: .infinity, alignment: .leading)
                    if let score, !stays {
                        Text(verbatim: score)
                            .textStyle(.callout)
                            .foregroundStyle(daylight.color(.textMuted))
                            .fixedSize()
                    }
                }
                .lineLimit(1)
                .frame(
                    width: scale(JobsMetrics.width),
                    height: scale(open ? m.rowPad + TextStyle.headline.spec.lineHeight : m.rowHeight),
                    alignment: open ? .bottom : .center
                )
                .contentShape(Rectangle())
                .accessibilityElement(children: .combine)
            }
            .buttonStyle(.ink(.row))
            .disabled(stays)
            .accessibilityHint(stays ? "" : open ? "Closes the reasons" : "Opens the reasons")
            // One by one as it opens (M5).
            if open {
                ForEach(Array(reasons.enumerated()), id: \.offset) { place, reason in
                    JobBullet(item: AttributedString(reason))
                        .padding(.top, scale(place == 0 ? m.fitsTop : m.bulletGap))
                        .padding(.bottom, scale(place == reasons.count - 1 ? m.fitsBottom : 0))
                        .transition(FoldMotion.row(place, scale: scale, reduceMotion: reduceMotion))
                }
            }
        }
        .frame(width: scale(JobsMetrics.width), alignment: .leading)
        .overlay(alignment: .bottomLeading) { BrushDivider(index: divider).accessibilityHidden(true) }
    }
}

/// The agent's reasons as bullets (`look/full/fits`): a dot at the left, the words in `body` 18 in, 4
/// between items.
struct JobBullets: View {
    let items: [AttributedString]
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    init(items: [String]) { self.items = items.map { AttributedString($0) } }

    /// Items with bold runs (a posting's).
    init(styled items: [AttributedString]) { self.items = items }

    var body: some View {
        VStack(alignment: .leading, spacing: scale(JobPageMetrics.bulletGap)) {
            ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                JobBullet(item: item)
            }
        }
        .frame(width: scale(JobsMetrics.width), alignment: .leading)
    }
}

/// One of `JobBullets`.
struct JobBullet: View {
    let item: AttributedString
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let a = AgentMetrics.self
        HStack(alignment: .top, spacing: 0) {
            Circle()
                .fill(daylight.color(.text))
                .frame(width: scale(a.bulletDot), height: scale(a.bulletDot))
                .padding(.top, scale((TextStyle.body.spec.lineHeight - a.bulletDot) / 2))
                .padding(.leading, scale(JobPageMetrics.bulletIn))
                .frame(width: scale(a.bulletIndent), alignment: .leading)
                .accessibilityHidden(true)
            Text(item)
                .textStyle(.body)
                .foregroundStyle(daylight.color(.text))
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(width: scale(JobsMetrics.width), alignment: .leading)
    }
}

/// A page's rows, in design points (`look/full/fits`): 56 tall, the words 16 from the top; open, the
/// reasons 8 under the heading and 18 above the line; a bullet's dot 4 in, the items 4 apart.
extension JobPageMetrics {
    static let rowHeight = JobsMetrics.foldHeight
    static let rowPad = SpaceToken.space4.points
    static let fitsTop = SpaceToken.space2.points
    static let fitsBottom: CGFloat = 18
    static let bulletGap = SpaceToken.space1.points
    static let bulletIn = SpaceToken.space1.points
}
