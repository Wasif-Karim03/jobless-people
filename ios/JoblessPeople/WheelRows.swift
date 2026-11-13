import SwiftUI

/// The rows of one wheel column around `position`, each styled by its distance from the middle.
/// Animatable, so a settling wheel turns through its rows instead of fading between them.
struct WheelRows: View, Animatable {
    let dial: WheelDial
    var position: Double
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    nonisolated var animatableData: Double {
        get { position }
        set { position = newValue }
    }

    var body: some View {
        let first = Int(position.rounded(.down)) - 3
        ZStack {
            ForEach(Array(first...first + 7), id: \.self) { row in
                if let value = dial.spin.value(forRow: row) {
                    let look = WheelRowLook(distance: Double(row) - position)
                    ZStack {
                        Text(dial.labels[value])
                            .textStyle(FirstRunMetrics.wheelSide)
                            .foregroundStyle(daylight.color(.textFaint))
                            .scaleEffect(look.sideScale)
                            .opacity(look.sideOpacity)
                        chosen(dial.labels[value])
                            .scaleEffect(look.chosenScale)
                            .opacity(look.chosenOpacity)
                    }
                    .offset(y: scale(look.offset))
                }
            }
        }
        .frame(width: scale(dial.width), height: scale(FirstRunMetrics.wheelSize.height))
    }

    /// The middle row in `numeral`; the minutes carry the colon.
    private func chosen(_ label: String) -> some View {
        Text(label)
            .textStyle(.numeral)
            .foregroundStyle(daylight.color(.text))
            .overlay(alignment: .leading) {
                if dial.colon {
                    Text(":")
                        .textStyle(.numeral)
                        .foregroundStyle(daylight.color(.text))
                        .fixedSize()
                        .offset(
                            x: scale(FirstRunMetrics.colonOffset.width), y: scale(FirstRunMetrics.colonOffset.height))
                }
            }
    }
}
