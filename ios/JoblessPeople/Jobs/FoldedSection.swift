import SwiftUI

/// A New section while it's folded (Bamyani, October 29): its name big with the count after it in accent,
/// what picking from it means under it, the arrow at the right. A tap opens it in place.
struct FoldedSection: View {
    let kind: JobsSection.Kind
    let count: Int
    /// The line under it.
    let divider: Int
    /// Folded just now by a tap: its arrow turns down.
    var turning = false
    let action: () -> Void
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let m = JobsMetrics.self
        let countFont = Font(TextStyle.headline.spec.metrics(factor: scale.factor, weight: 500).font)
        Button(action: action) {
            VStack(alignment: .leading, spacing: scale(m.sectionFoldGap)) {
                HStack(spacing: scale(SpaceToken.space3.points)) {
                    (Text(verbatim: kind.title + " ")
                        + Text(verbatim: "\(count)").font(countFont).foregroundStyle(daylight.color(.accent)))
                        .textStyle(.title2)
                        .foregroundStyle(daylight.color(.text))
                        .lineLimit(1)
                        .rolls(count)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    FoldArrow(open: false, turning: turning)
                }
                if let means = kind.means {
                    Text(verbatim: means)
                        .textStyle(.body)
                        .foregroundStyle(daylight.color(.textMuted))
                        .lineLimit(1)
                }
            }
            .padding(.top, scale(m.sectionFoldTop))
            .frame(width: scale(m.width), height: scale(m.sectionFoldHeight), alignment: .topLeading)
            .overlay(alignment: .bottomLeading) { BrushDivider(index: divider).accessibilityHidden(true) }
            .contentShape(Rectangle())
            .accessibilityElement(children: .combine)
        }
        .buttonStyle(.ink(.row))
        .accessibilityHint("Opens the list")
    }
}
