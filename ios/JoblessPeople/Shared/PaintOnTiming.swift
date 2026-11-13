import SwiftUI

/// How a mark paints itself on and lifts off again (critique 11), in seconds.
struct PaintOnTiming: Equatable, Sendable {
    var duration: TimeInterval
    /// The stroke's pace: a cubic Bézier from (0, 0) to (1, 1) through (x1, y1) and (x2, y2).
    var x1: Double
    var y1: Double
    var x2: Double
    var y2: Double
    /// How large the mark grows at the stroke's middle before it settles; 1 for not at all.
    var swell: CGFloat = 1

    /// The step's check, drawn on Done.
    static let check = PaintOnTiming(duration: 0.42, x1: 0.3, y1: 0, x2: 0.2, y2: 1)
    /// A habit's dab, settling 1.0 → 1.06 → 1.0.
    static let dab = PaintOnTiming(duration: 0.28, x1: 0.2, y1: 0.7, x2: 0.3, y2: 1, swell: 1.06)
    /// A part-done dab's ink: the dab's pace without its swell, so the ink stays on its faint
    /// whole (my call).
    static let partDab = PaintOnTiming(duration: dab.duration, x1: dab.x1, y1: dab.y1, x2: dab.x2, y2: dab.y2)
    /// A task's dab over its fading ring, at the dab's pace (my call).
    static let task = PaintOnTiming(duration: 0.25, x1: dab.x1, y1: dab.y1, x2: dab.x2, y2: dab.y2)

    /// A lift takes a mark off: it shrinks to `liftScale` and fades over `liftDuration`.
    static let liftDuration = 0.18
    static let liftScale: CGFloat = 0.94
    static let lift = Animation.easeOut(duration: liftDuration)

    var curve: UnitCurve {
        .bezier(startControlPoint: UnitPoint(x: x1, y: y1), endControlPoint: UnitPoint(x: x2, y: y2))
    }

    /// How far the stroke has got `elapsed` seconds in: 0 before it starts, 1 once it's over.
    func progress(after elapsed: TimeInterval) -> Double {
        guard elapsed < duration else { return 1 }
        guard elapsed > 0 else { return 0 }
        return curve.value(at: elapsed / duration)
    }

    /// The mark's scale at `progress`: 1 at either end, `swell` at the middle.
    func scale(at progress: Double) -> CGFloat {
        1 + (swell - 1) * CGFloat(sin(.pi * min(1, max(0, progress))))
    }
}
