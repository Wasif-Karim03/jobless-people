import SwiftUI

/// A paint under way (critique 11), handed down to the marks that paint themselves on (`inkMark`).
struct PaintStroke: Equatable, Sendable {
    /// When it started; `nil` for the frame before it does, drawn at progress 0.
    var start: Date?
    /// Where across the mark it starts, 0 to 1 (`PaintOn.from`).
    var from: Double = 0

    /// How far a stroke on `timing` has got at `date`.
    func progress(at date: Date, timing: PaintOnTiming) -> Double {
        start.map { timing.progress(after: date.timeIntervalSince($0)) } ?? 0
    }
}

extension EnvironmentValues {
    @Entry var paintStroke: PaintStroke?
    /// Draws every mark that paints itself on at this progress. For snapshot tests only.
    @Entry var paintOnFrozen: Double?
}
