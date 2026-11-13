import SwiftUI

extension View {
    /// The count in this text rolls up or down to a new `value` on Snap (M7); with Reduce Motion it
    /// changes in place (M11). `nil`, as for words, changes in place.
    func rolls(_ value: Double?) -> some View {
        modifier(NumberRoll(value: value))
    }

    func rolls(_ value: Int) -> some View {
        rolls(Double(value))
    }
}

private struct NumberRoll: ViewModifier {
    let value: Double?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        let rolls = !reduceMotion && value != nil
        content
            .contentTransition(rolls ? .numericText(value: value ?? 0) : .identity)
            .animation(rolls ? MotionToken.snap.animation() : nil, value: value)
    }
}

/// A tick's check painted in from the left (M8).
struct PaintIn: ViewModifier {
    let painted: CGFloat

    func body(content: Content) -> some View {
        content.mask(alignment: .leading) {
            Rectangle().scaleEffect(x: painted, anchor: .leading)
        }
    }
}
