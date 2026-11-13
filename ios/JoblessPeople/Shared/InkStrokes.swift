import SwiftUI

/// Starts a mark's paint (critique 11): as `ink` grows, the marks under it (`inkMark`) paint
/// themselves on from where the ink was, and what they cover fades; as it falls to nothing they
/// lift, and what was under them fades back. Only on a change: nothing moves on first showing, and
/// under Reduce Motion nothing moves at all.
struct InkStrokes: ViewModifier {
    /// What a change of ink does.
    enum Change: Equatable {
        case paint(from: Double)
        case lift
        case none
    }

    /// How far across the mark the ink reaches, 0 to 1.
    let ink: Double
    let timing: PaintOnTiming
    /// The ink as last seen: a change's first frame already starts the stroke, at progress 0.
    @State private var shown: Double
    @State private var start: Date?
    @State private var from: Double = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    init(ink: Double, timing: PaintOnTiming) {
        self.ink = ink
        self.timing = timing
        _shown = State(initialValue: ink)
    }

    func body(content: Content) -> some View {
        let change = reduceMotion ? .none : Self.change(from: shown, to: ink)
        let giveWay = Self.animation(for: change, timing: timing)
        content
            .environment(\.paintStroke, stroke(for: change))
            .transaction(value: ink) { transaction in
                if let giveWay, !transaction.disablesAnimations { transaction.animation = giveWay }
            }
            .onChange(of: ink) { old, new in
                shown = new
                guard !reduceMotion, case .paint(let at) = Self.change(from: old, to: new) else { return }
                from = at
                start = .now
            }
            .task(id: start) {
                guard start != nil else { return }
                try? await Task.sleep(for: .seconds(timing.duration))
                guard !Task.isCancelled else { return }
                start = nil
            }
    }

    private func stroke(for change: Change) -> PaintStroke? {
        if case .paint(let at) = change { return PaintStroke(start: nil, from: at) }
        return start.map { PaintStroke(start: $0, from: from) }
    }

    /// What the marks coming and going under it move with: what a growing mark covers fades over
    /// its stroke, a lift takes its own time; anything else moves as it was going to.
    static func animation(for change: Change, timing: PaintOnTiming) -> Animation? {
        switch change {
        case .paint: .easeOut(duration: timing.duration)
        case .lift: PaintOnTiming.lift
        case .none: nil
        }
    }

    /// Ink that grows paints on from where it was; ink gone lifts; anything else just shows.
    static func change(from old: Double, to new: Double) -> Change {
        if new > old { return .paint(from: old) }
        if new <= 0, old > 0 { return .lift }
        return .none
    }
}

extension View {
    /// Paints the marks under this one on as `ink` grows, and lifts them as it goes.
    func inkStrokes(ink: Double, timing: PaintOnTiming) -> some View {
        modifier(InkStrokes(ink: ink, timing: timing))
    }
}
