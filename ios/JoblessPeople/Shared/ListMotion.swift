import SwiftUI

/// Rows coming and going in a list (M9). A job moving on to another tab slides off to the right on
/// Leave, a step after the one above it, then the rows under glide up into the gap on Fold; coming back,
/// it slides back in. A deleted row fades in place while the gap closes on Fold. With Reduce Motion, a
/// crossfade (M11).
enum ListMotion {
    /// Only the first six step; the rest go with the sixth.
    static let steps = 6
    /// How far along Leave a row starts after the one above it: about 40 ms.
    static let lag: CGFloat = 0.12
    /// The rows under wait this long for the rows leaving before they glide up.
    static let after: Double = 0.16
    /// A row coming back waits this long for its gap to open.
    static let back: Double = 0.14
    /// How much faster than its spring a fading row goes: gone in about 0.15 s on Fold, 0.12 s on Leave.
    static let fade: CGFloat = 1.3

    /// A row of a tab coming back.
    static func slidesIn(width: CGFloat, reduceMotion: Bool) -> AnyTransition {
        if reduceMotion { return .opacity }
        return AnyTransition.offset(x: width).combined(with: .opacity)
            .animation(MotionToken.settle.animation().delay(back))
    }

    /// A row of a tab going: how is read as it goes, since a row's transition is the one it came in with.
    static func goes(_ job: Int, how: RowGoing) -> AnyTransition {
        .modifier(active: Going(job: job, how: how, gone: 1), identity: Going(job: job, how: how, gone: 0))
    }

    /// A deleted row: it fades in place, gone well before its gap has closed.
    static var deleted: AnyTransition {
        .asymmetric(insertion: .opacity, removal: .modifier(active: Fading(gone: 1), identity: Fading(gone: 0)))
    }
}

/// How the rows of a tab go, read as they go: folded away, they fade; moved on, they slide off to the
/// right, the ticked ones of a Prepare one after another.
final class RowGoing {
    /// A fold is turning.
    var folding = false
    /// The jobs a Prepare took, top first.
    var prepared: [Int] = []
    /// The jobs in each tab as last drawn.
    var shown: [JobsTab: Set<Int>] = [:]

    /// Whether `job` just came to `tab`, rather than into the part of its list that's drawn (S5).
    func comes(_ job: Int, to tab: JobsTab) -> Bool { shown[tab].map { !$0.contains(job) } ?? false }
}

extension View {
    /// When rows with these ids go or come back with no animation of their own (the computer moved a
    /// job, Prepare), they go on Leave (M9).
    func listMoves(_ ids: [Int], reduceMotion: Bool) -> some View {
        transaction(value: ids) { transaction in
            if transaction.animation == nil {
                transaction.animation = MotionToken.leave.animation(reduceMotion: reduceMotion)
            }
        }
    }

    /// A row moved by rows going or coming back glides on Fold once they've slid off; a fold turning
    /// keeps its own motion.
    func glides(_ y: CGFloat, how: RowGoing, reduceMotion: Bool) -> some View {
        transaction(value: y) { transaction in
            guard !how.folding else { return }
            let fold = MotionToken.fold.animation(reduceMotion: reduceMotion)
            transaction.animation = reduceMotion ? fold : fold.delay(ListMotion.after)
        }
    }
}

private struct Going: ViewModifier, Animatable {
    let job: Int
    let how: RowGoing
    var gone: CGFloat
    @Environment(\.designScale) private var scale
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var animatableData: CGFloat {
        get { gone }
        set { gone = newValue }
    }

    func body(content: Content) -> some View {
        if how.folding || reduceMotion {
            content.opacity(1 - min(1, gone * ListMotion.fade))
        } else {
            let order = min(how.prepared.firstIndex(of: job) ?? 0, ListMotion.steps - 1)
            let lag = CGFloat(order) * ListMotion.lag
            let slid = max(0, (gone - lag) / (1 - lag))
            content.offset(x: slid * scale(DesignScale.designWidth)).opacity(1 - slid)
        }
    }
}

/// A row fading out faster than the spring moving the rows around it.
private struct Fading: ViewModifier, Animatable {
    var gone: CGFloat

    var animatableData: CGFloat {
        get { gone }
        set { gone = newValue }
    }

    func body(content: Content) -> some View {
        content.opacity(1 - min(1, gone * ListMotion.fade))
    }
}
