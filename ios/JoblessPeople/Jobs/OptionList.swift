import SwiftUI

/// A list question's options (fixes-plan B1; `look/full/choice`, `question`): every one in place, however
/// many, each on a 44 tall row with the painted ring at its left and its words in `body`; the answer's
/// options have the check, their words in 600.
struct OptionList: View {
    let options: [String]
    let chosen: [String]
    /// The rings' shapes, from what they're under.
    let id: String
    let onPick: (String) -> Void
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let m = JobPageMetrics.self
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(options.enumerated()), id: \.offset) { place, option in
                let on = chosen.contains(option)
                Button {
                    onPick(option)
                } label: {
                    HStack(spacing: scale(m.tickGap)) {
                        ZStack {
                            if on {
                                CheckMark(width: JobsMetrics.tickMark).foregroundStyle(daylight.color(.accent))
                            } else {
                                ArtImage(art: .ringOpen(Art.variant(for: "\(id)-\(place)")))
                            }
                        }
                        .frame(width: scale(m.tickColumn), height: scale(m.tickColumn))
                        Text(verbatim: option)
                            .textStyle(.body, weight: on ? 600 : nil)
                            .foregroundStyle(daylight.color(.text))
                            .fixedSize(horizontal: false, vertical: true)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .frame(minHeight: scale(m.optionHeight))
                    .contentShape(Rectangle())
                }
                .buttonStyle(.ink(.row))
                .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
            }
        }
        .frame(width: scale(JobsMetrics.width), alignment: .leading)
        .feel(.markOn, trigger: chosen)
    }
}

/// An option's row, in design points: a 44 tall tap.
extension JobPageMetrics {
    static let optionHeight: CGFloat = 44
}
