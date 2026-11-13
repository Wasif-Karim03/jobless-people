import SwiftUI

extension MotionToken {
    /// The token as an animation. Springs pick up from wherever the last one left off, so every
    /// move can be interrupted. `velocity` carries a finger's speed into a spring, as a share of
    /// the distance left per second.
    func animation(velocity: Double? = nil) -> Animation {
        switch spec {
        case .spring(let response, let damping):
            let spring = Spring(response: response, dampingRatio: damping)
            if let velocity { return .interpolatingSpring(spring, initialVelocity: velocity) }
            return .spring(spring)
        case .easeOut(let duration):
            return .easeOut(duration: duration)
        }
    }

    /// As `animation(velocity:)`, or with Reduce Motion on, the reduced crossfade. Where this is
    /// used, the slide itself becomes a fade too (`MotionToken.transition`).
    func animation(reduceMotion: Bool, velocity: Double? = nil) -> Animation {
        reduceMotion ? MotionToken.reduced.animation() : animation(velocity: velocity)
    }

    /// `moving`, or with Reduce Motion on, a fade.
    static func transition(_ moving: AnyTransition, reduceMotion: Bool) -> AnyTransition {
        reduceMotion ? .opacity : moving
    }
}
