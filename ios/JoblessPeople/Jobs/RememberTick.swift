import SwiftUI

/// Remember this, under a note (decisions §1, §9): the painted ring, or the check once ticked, then the
/// words in `body`. Ticked, the note becomes a rule for every job. Remove sits at the right once the note
/// was written; Delete-like words are in `error` (`look/full/removenote`).
struct RememberTick: View {
    @Binding var on: Bool
    /// The ring's shape, from what it's under.
    let id: String
    var onRemove: (() -> Void)?
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let m = JobPageMetrics.self
        HStack(spacing: 0) {
            Button {
                on.toggle()
            } label: {
                HStack(spacing: scale(m.tickGap)) {
                    ZStack {
                        if on {
                            CheckMark(width: JobsMetrics.tickMark).foregroundStyle(daylight.color(.accent))
                        } else {
                            ArtImage(art: .ringOpen(Art.variant(for: id)))
                        }
                    }
                    .frame(width: scale(m.tickColumn), height: scale(m.tickColumn))
                    Text("Remember this")
                        .textStyle(.body)
                        .foregroundStyle(daylight.color(.text))
                }
                .frame(height: scale(TextStyle.body.spec.lineHeight))
                .contentShape(Rectangle().inset(by: -scale(m.tickReach)))
            }
            .buttonStyle(.ink)
            .feel(on ? .markOn : .markOff, trigger: on)
            .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
            Spacer(minLength: 0)
            if let onRemove {
                QuietButton(title: "Remove", action: onRemove, color: .error)
                    .frame(height: scale(TextStyle.body.spec.lineHeight))
            }
        }
        .frame(width: scale(JobsMetrics.width), alignment: .leading)
    }
}

/// A note's field and its tick, in design points (`look/full/keyboard`): the field 14 under what it's
/// on, its words 48 tall at least with the line 5 under them; Remember this 14 under the line, its
/// ring in a 22 column, the words 10 to its right.
extension JobPageMetrics {
    static let noteTop: CGFloat = 14
    static let fieldMin: CGFloat = 48
    static let fieldBelow: CGFloat = 5
    static let tickTop: CGFloat = 14
    static let tickColumn: CGFloat = 22
    static let tickGap: CGFloat = 10
    /// The tick answers 10 around its line: a 44 tall tap.
    static let tickReach: CGFloat = 10
}
