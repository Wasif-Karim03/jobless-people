import SwiftUI

/// Plain words in `accent`, in a row 44 tall: everything you can tap that isn't the main button
/// (Controls README).
struct QuietButton: View {
    let title: String
    let action: () -> Void
    /// The word's colour: `accent`, or `error` for a word that erases.
    var color: ColorToken = .accent
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        Button(action: action) {
            Text(title)
                .textStyle(.callout, weight: 600)
                .foregroundStyle(daylight.color(color))
                .lineLimit(1)
                .frame(height: scale(FirstRunMetrics.backHeight))
                .contentShape(Rectangle())
        }
        .buttonStyle(.ink(.word))
    }
}
