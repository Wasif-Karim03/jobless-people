import SwiftUI

/// The one thing a screen is for: its label on one pass of the brush in `accent`
/// (Controls README). Sized and placed by its 342 × 52 box; the image overhangs it by 12.
struct MainButton: View {
    let title: String
    let action: () -> Void
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale
    @Environment(\.haptics) private var haptics

    var body: some View {
        let box = FirstRunMetrics.buttonBox
        Button {
            haptics.play(.mainButton)
            action()
        } label: {
            ZStack(alignment: .topLeading) {
                ArtImage(art: .button)
                    .offset(x: -scale(FirstRunMetrics.buttonInset), y: -scale(FirstRunMetrics.buttonInset))
                Text(title)
                    .textStyle(.headline)
                    .foregroundStyle(daylight.color(.onAccent))
                    .lineLimit(1)
                    .contentTransition(.opacity)
                    .frame(width: scale(box.width), height: scale(box.height))
            }
            .frame(width: scale(box.width), height: scale(box.height), alignment: .topLeading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.ink(.brush))
    }
}
