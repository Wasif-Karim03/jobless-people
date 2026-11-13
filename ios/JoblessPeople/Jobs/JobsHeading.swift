import SwiftUI

/// A section's heading on a list (decisions §9): its name in bold with the count after it in accent,
/// "To check 3". In New, Select all at the right (Clear when all are ticked), then the arrow that folds it;
/// a tap on its name folds it too.
struct JobsHeading: View {
    let title: String
    let count: Int
    /// New's sections: whether every job in it is ticked; `nil` for no Select all.
    var allTicked: Bool?
    var onSelectAll: () -> Void = {}
    /// New's sections: folds it back; `nil` for a heading that doesn't fold.
    var onFold: (() -> Void)?
    /// Opened just now by a tap: its arrow turns up.
    var turning = false
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let m = JobsMetrics.self
        name
            .frame(width: scale(m.width), height: scale(m.headingHeight), alignment: .leading)
            .overlay(alignment: .trailing) {
                HStack(spacing: scale(SpaceToken.space3.points)) {
                    if let allTicked {
                        Button(action: onSelectAll) {
                            Text(allTicked ? "Clear" : "Select all")
                                .textStyle(.callout, weight: 600)
                                .foregroundStyle(daylight.color(.accent))
                                .lineLimit(1)
                                .frame(minWidth: scale(m.tickTap), minHeight: scale(m.tickTap), alignment: .trailing)
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.ink(.word))
                        .accessibilityHint(allTicked ? "Unticks every job here" : "Ticks every job here")
                    }
                    if let onFold {
                        Button(action: onFold) {
                            FoldArrow(open: true, turning: turning)
                                .frame(minHeight: scale(m.tickTap))
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.ink(.word))
                        .accessibilityLabel("Fold \(title)")
                    }
                }
            }
    }

    @ViewBuilder private var name: some View {
        let words = (Text(verbatim: title + " ") + Text(verbatim: "\(count)").foregroundStyle(daylight.color(.accent)))
            .textStyle(.headline)
            .foregroundStyle(daylight.color(.text))
            .lineLimit(1)
            .rolls(count)
            .accessibilityAddTraits(.isHeader)
        if let onFold {
            Button(action: onFold) {
                words
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.ink(.word))
            .accessibilityHint("Folds the list")
        } else {
            words
        }
    }
}

/// A row that opens a list or a page (decisions §9, folds): its name in bold, a count or a word at the
/// right, muted; Dropped 6, Closed 4, People 9.
struct FoldRow: View {
    let title: String
    var right: String?
    /// Muted for the way out, Not for me on a Ready job (fixes-plan B3).
    var ink = ColorToken.text
    /// The line under it; none under the last.
    let divider: Int?
    let action: () -> Void
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let m = JobsMetrics.self
        Button(action: action) {
            HStack(spacing: scale(SpaceToken.space3.points)) {
                Text(verbatim: title)
                    .textStyle(.headline)
                    .foregroundStyle(daylight.color(ink))
                    .lineLimit(1)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if let right {
                    Text(verbatim: right)
                        .textStyle(.callout)
                        .foregroundStyle(daylight.color(.textMuted))
                        .lineLimit(1)
                        .fixedSize()
                        .rolls(Double(right))
                }
            }
            .frame(width: scale(m.width), height: scale(m.foldHeight))
            .overlay(alignment: .bottomLeading) {
                if let divider { BrushDivider(index: divider).accessibilityHidden(true) }
            }
            .contentShape(Rectangle())
            .accessibilityElement(children: .combine)
        }
        .buttonStyle(.ink(.row))
    }
}
