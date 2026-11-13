import SwiftUI

/// A page that slid in from the right follows a swipe right from anywhere on it, the screen under
/// it with it (`PageSwipe`), and let go far enough or flicked, goes back the way its Back button
/// does (M3). Not over what holds its own drag (`holdsSwipeBack`): a puzzle board, a wheel, a row
/// swiped to delete.
struct SwipeBack: ViewModifier {
    let back: () -> Void
    @Environment(PageSwipe.self) private var swipe: PageSwipe?
    @Environment(\.designScale) private var scale
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var dragged: CGFloat = 0
    /// Whether this drag is a swipe back, decided as it starts.
    @State private var swiping: Bool?
    /// A swipe was recognized: the page's controls don't take its touch as a tap, until it settles.
    @State private var swiped = false
    /// Let go to go back: the page is on its way off.
    @State private var leaving = false
    @State private var gate = SwipeGate()
    /// The finger is down: a drag the system cancels (Control Center, a call) ends without `letGo`.
    @GestureState private var held = false

    func body(content: Content) -> some View {
        let m = PageMotionMetrics.self
        content
            .disabled(swiped)
            .environment(\.swipeGate, gate)
            .offset(x: dragged)
            // Global, so the page moving with the finger doesn't move the drag.
            .simultaneousGesture(
                DragGesture(minimumDistance: scale(m.minimumDistance), coordinateSpace: .global)
                    .updating($held) { _, held, _ in held = true }
                    .onChanged(follow)
                    .onEnded(letGo)
            )
            .onChange(of: held) { _, held in
                // A drag that ended normally has cleared `swiping`; a cancelled one hasn't.
                guard !held, let was = swiping else { return }
                swiping = nil
                if was { settle() }
            }
            // A page over another page: a swipe on it is its own, not the one under's too.
            .holdsSwipeBack()
    }

    private func follow(_ value: DragGesture.Value) {
        let move = value.translation
        if swiping == nil {
            // Not while it goes: a second swipe would bring it back, and send it back twice.
            swiping = !leaving && !gate.holds(value.startLocation) && move.width > 0 && move.width > abs(move.height)
            if swiping == true { swiped = true }
        }
        guard swiping == true else { return }
        dragged = Self.offset(for: move.width)
        swipe?.progress = dragged / width
    }

    private func letGo(_ value: DragGesture.Value) {
        defer { swiping = nil }
        guard swiping == true else { return }
        let speed = value.velocity.width
        if Self.goesBack(offset: dragged / scale.factor, velocity: speed / scale.factor) {
            let left = width - dragged
            let leave = MotionToken.leave.animation(
                reduceMotion: reduceMotion, velocity: left > 0 ? max(0, speed) / left : nil)
            leaving = true
            withAnimation(leave, completionCriteria: .logicallyComplete) {
                dragged = width
                swipe?.progress = 1
            } completion: {
                leaving = false
                back()
                // The screen under is no longer under a page as the swipe ends.
                swipe?.progress = 0
                swiped = false
            }
        } else {
            settle(velocity: dragged != 0 ? -speed / dragged : nil)
        }
    }

    /// Back in place on Push.
    private func settle(velocity: Double? = nil) {
        withAnimation(
            MotionToken.push.animation(reduceMotion: reduceMotion, velocity: velocity),
            completionCriteria: .logicallyComplete
        ) {
            dragged = 0
            swipe?.progress = 0
        } completion: {
            swiped = false
        }
    }

    private var width: CGFloat { scale(DesignScale.designWidth) }

    static func offset(for translation: CGFloat) -> CGFloat { max(0, translation) }

    /// Let go at `offset` moving at `velocity`, in design points: past a third of the width, unless
    /// moving back left, or flicked right, the page goes back.
    static func goesBack(offset: CGFloat, velocity: CGFloat) -> Bool {
        let m = PageMotionMetrics.self
        return velocity > m.flick || (offset > DesignScale.designWidth * m.far && velocity > m.backLeft)
    }
}

/// Where things with their own drag are on the screen, so a drag starting there isn't a swipe back. Read
/// from their frames rather than a gesture of theirs: a drag inside a scroll view stops it scrolling.
final class SwipeGate {
    private var zones: [UUID: CGRect] = [:]

    func set(_ zone: UUID, _ frame: CGRect?) { zones[zone] = frame }

    func holds(_ point: CGPoint) -> Bool { zones.values.contains { $0.contains(point) } }
}

extension EnvironmentValues {
    @Entry var swipeGate: SwipeGate?
}

extension View {
    func swipesBack(_ back: @escaping () -> Void) -> some View {
        modifier(SwipeBack(back: back))
    }

    /// A drag that starts here isn't a swipe back: a puzzle board, a wheel, a row swiped to delete.
    func holdsSwipeBack() -> some View {
        modifier(HoldsSwipeBack())
    }
}

private struct HoldsSwipeBack: ViewModifier {
    @Environment(\.swipeGate) private var gate
    @State private var zone = UUID()

    func body(content: Content) -> some View {
        content
            .onGeometryChange(for: CGRect.self) {
                $0.frame(in: .global)
            } action: {
                gate?.set(zone, $0)
            }
            .onDisappear { gate?.set(zone, nil) }
    }
}
