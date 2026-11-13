import SwiftUI

/// A mark that paints itself on while a stroke is under way above it (`InkStrokes`, or the step's
/// Done), and lifts as it goes (critique 11). With no stroke it shows as it is: on first showing,
/// coming back to the app, under Reduce Motion.
struct InkMark: ViewModifier {
    let timing: PaintOnTiming
    /// How it lifts off (`PaintOn.lift` unless a mark takes its own time).
    var lift = PaintOn.lift
    @Environment(\.paintStroke) private var stroke
    @Environment(\.paintOnFrozen) private var frozen
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        // Its own ways of showing swap at once; only the mark as a whole comes and goes.
        ZStack {
            if let frozen {
                content.modifier(PaintOn(progress: frozen, timing: timing))
                    .transition(.identity)
            } else if let stroke {
                TimelineView(.animation(paused: stroke.start == nil)) { context in
                    content.modifier(
                        PaintOn(
                            progress: stroke.progress(at: context.date, timing: timing), from: stroke.from,
                            timing: timing))
                }
                .transition(.identity)
            } else {
                content.transition(.identity)
            }
        }
        // Painting, it comes in through its own front; otherwise it fades in as before.
        .transition(
            .asymmetric(
                insertion: stroke == nil ? .opacity : .identity, removal: reduceMotion ? .opacity : lift))
    }
}

extension View {
    /// Paints this mark on, on `timing`, while a stroke is under way above it; it goes with `lift`.
    func inkMark(_ timing: PaintOnTiming, lift: AnyTransition = PaintOn.lift) -> some View {
        modifier(InkMark(timing: timing, lift: lift))
    }
}
