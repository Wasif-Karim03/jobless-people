import SwiftUI

/// The quieter of two buttons (Send back, Deny, Not now, Not for me): the main button's brush as a soft
/// pass of `accent`, its label in accent (Jobs decisions §9). The same 342 × 52 box as `MainButton`.
struct SoftButton: View {
    let title: String
    let action: () -> Void
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let box = FirstRunMetrics.buttonBox
        Button(action: action) {
            ZStack(alignment: .topLeading) {
                SoftPass(art: .button)
                    .offset(x: -scale(FirstRunMetrics.buttonInset), y: -scale(FirstRunMetrics.buttonInset))
                Text(title)
                    .textStyle(.headline)
                    .foregroundStyle(daylight.color(.accent))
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
