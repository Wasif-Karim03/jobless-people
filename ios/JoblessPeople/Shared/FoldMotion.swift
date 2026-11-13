import SwiftUI

/// A fold opening and closing (M5): what's under it glides down on Fold while its rows fade in rising,
/// one after another, the first six stepping; folding, the rows fade out and what's under glides up on
/// Leave. With Reduce Motion, a crossfade (M11).
enum FoldMotion {
    static let rise: CGFloat = 8
    static let step: Double = 0.04
    static let steps = 6
    static let fadeIn: Double = 0.22
    static let fadeOut: Double = 0.12

    static func animation(opening: Bool, reduceMotion: Bool) -> Animation {
        (opening ? MotionToken.fold : .leave).animation(reduceMotion: reduceMotion)
    }

    /// The row at `place` under a fold.
    static func row(_ place: Int, scale: DesignScale, reduceMotion: Bool) -> AnyTransition {
        if reduceMotion { return .opacity }
        return .asymmetric(
            insertion: rises(place, scale: scale, reduceMotion: reduceMotion),
            removal: AnyTransition.opacity.animation(.easeOut(duration: fadeOut)))
    }

    /// The row at `place` coming in as a fold opens.
    static func rises(_ place: Int, scale: DesignScale, reduceMotion: Bool) -> AnyTransition {
        if reduceMotion { return .opacity }
        let delay = Double(min(place, steps - 1)) * step
        return AnyTransition.opacity.combined(with: .offset(y: scale(rise)))
            .animation(.easeOut(duration: fadeIn).delay(delay))
    }
}
