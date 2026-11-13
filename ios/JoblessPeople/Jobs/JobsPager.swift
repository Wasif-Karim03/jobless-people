import SwiftUI

/// The four tabs and their lists side by side under them (M6): a tap on a tab or a sideways swipe on the
/// list slides the lists a full width on Push, the swipe following the finger; the new tab's brush paints
/// in. Each tab keeps its scroll place: a list coming in shows where it was left, and once it's in, the
/// page scrolls there under it. Only the lists near the screen are drawn (S5). With Reduce Motion the
/// lists crossfade, a swipe still following the finger (M11).
struct JobsPager<Tab: JobsPageTab, Pane: View>: View {
    @Binding var tab: Tab
    /// The tab being left while the lists slide.
    @Binding var leaving: Tab?
    var needsYou = false
    var firstTitle: String? = nil
    var titles: [Tab: String] = [:]
    /// Where the page's top is in the scroll view with the page at its top, in design points.
    let top: CGFloat
    /// The page's height with each tab open, in design points.
    let height: (Tab) -> CGFloat
    /// A tab's list, from the page's top, drawing only its pieces inside the range (design points).
    /// The sideways swipe, read on the screen outside the scroll view (a drag inside it stops the scroll).
    let swipe: JobsPagerSwipe
    @ViewBuilder let pane: (Tab, ClosedRange<CGFloat>) -> Pane
    @State private var dragged: CGFloat = 0
    /// The tab whose brush dries back.
    @State private var from: Tab?
    /// Each tab's page top in the scroll view as it was left.
    @State private var places: [Tab: CGFloat] = [:]
    /// How far a list coming in is moved down to show its place.
    @State private var shift: [Tab: CGFloat] = [:]
    @State private var scrolled = Scrolled()
    @State private var window = 0
    /// The page is scrolling under a list just in: the lists keep what they draw until it stops.
    @State private var landing = false
    @Environment(\.sectionScroll) private var scroll
    @Environment(\.designScale) private var scale
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    /// The page's top in the scroll view, read as it scrolls without drawing anything again.
    private final class Scrolled {
        var top: CGFloat = 0
    }

    private static var tabs: [Tab] { Array(Tab.allCases) }
    private static var marker: String { JobsPagerMotion.marker }
    private static var markerHeight: CGFloat { JobsPagerMotion.markerHeight }

    var body: some View {
        let width = scale(DesignScale.designWidth)
        let at = Self.index(of: tab)
        let slides = !reduceMotion || swipe.moved != nil
        ZStack(alignment: .topLeading) {
            ForEach(Array(Self.tabs.enumerated()), id: \.element) { place, pane in
                let down = shift[pane] ?? 0
                self.pane(pane, range(of: pane))
                    .frame(width: width, height: scale(height(pane)), alignment: .topLeading)
                    .offset(x: slides ? CGFloat(place - at) * width + dragged : 0, y: down)
                    .clipShape(Below(top: scale(JobsMetrics.tabsBottom)))
                    .opacity(slides || pane == tab ? 1 : 0)
                    .allowsHitTesting(pane == tab)
                    .accessibilityHidden(pane != tab)
            }
            JobsTabs(open: tab, from: from, needsYou: needsYou, firstTitle: firstTitle, titles: titles) { go(to: $0, speed: 0) }
                .place(JobsMetrics.margin, JobsMetrics.tabsY, scale)
        }
        .disabled(swipe.swiped)
        .frame(width: width, alignment: .topLeading)
        .background(alignment: .top) {
            Color.clear.frame(width: 1, height: Self.markerHeight).id(Self.marker).accessibilityHidden(true)
        }
        .onGeometryChange(for: CGFloat.self) {
            $0.frame(in: .scrollView).minY
        } action: { top in
            scrolled.top = top
            let step = Self.window(at: top, scale: scale)
            if step != window, !landing { window = step }
        }
        .onChange(of: swipe.moved) { was, moved in follow(moved, starting: was == nil) }
        .onChange(of: swipe.letGo) { _, speed in
            guard let speed else { return }
            swipe.letGo = nil
            swipe.moved = nil
            letGo(speed)
        }
    }

    /// What of a list is drawn: the open tab's, give or take a screen, where the page is; the others'
    /// only what shows where each was left, so a list coming in has its rows before it moves (a row made
    /// mid-slide drew its text in the slide's frames). The lists in a slide keep theirs until it stops.
    private func range(of pane: Tab) -> ClosedRange<CGFloat> {
        let screen = scale.points(of: scale.screenHeight)
        if pane == tab, shift[pane] == nil, !landing { return ListWindow.range(window, screen: screen) }
        let place = places[pane] ?? scale(top)
        if pane == leaving || (landing && pane == from) {
            return ListWindow.range(Self.window(at: place, scale: scale), screen: screen)
        }
        return ListWindow.screen(scrolled: -place / scale.factor, screen: screen)
    }

    /// The window of a list with the page's top at `top` in the scroll view.
    private static func window(at top: CGFloat, scale: DesignScale) -> Int {
        ListWindow.window(scrolled: -top / scale.factor)
    }

    private static func index(of tab: Tab) -> Int { tabs.firstIndex(of: tab) ?? 0 }

    private func follow(_ moved: CGFloat?, starting: Bool) {
        guard let moved else { return }
        // The neighbours come in where they were left.
        if starting { for pane in Self.tabs where pane != tab { show(pane) } }
        dragged = scale(
            JobsPagerMotion.offset(
                for: moved / scale.factor, at: Self.index(of: tab), count: Self.tabs.count,
                width: DesignScale.designWidth))
    }

    private func letGo(_ speed: CGFloat) {
        let to = JobsPagerMotion.target(
            from: Self.index(of: tab), count: Self.tabs.count, offset: dragged / scale.factor,
            velocity: speed / scale.factor, width: DesignScale.designWidth)
        go(to: Self.tabs[to], speed: speed)
    }

    /// Moves a list coming in down or up by as much as shows it at its place.
    private func show(_ pane: Tab) {
        shift[pane] = (places[pane] ?? scale(top)) - scrolled.top
    }

    /// Slides to `new` on Push, carrying `speed`; once in, the page scrolls to its place.
    private func go(to new: Tab, speed: CGFloat) {
        let old = tab
        let width = scale(DesignScale.designWidth)
        let left = CGFloat(Self.index(of: old) - Self.index(of: new)) * width - dragged
        if new != old {
            places[old] = scrolled.top
            show(new)
            from = old
            leaving = old
        }
        let push = MotionToken.push.animation(
            reduceMotion: reduceMotion, velocity: left != 0 ? Double(max(0, speed / left)) : nil)
        withAnimation(push, completionCriteria: .logicallyComplete) {
            tab = new
            dragged = 0
        } completion: {
            swipe.swiped = false
            if new != old, tab == new { land(new) }
        }
    }

    /// The list in, the page scrolls to where it shows it and it stops being moved.
    private func land(_ pane: Tab) {
        let place = scrolled.top + (shift[pane] ?? 0)
        let moved = shift.values.contains { $0 != 0 }
        guard moved, let scroll else {
            shift = [:]
            leaving = nil
            return
        }
        landing = true
        // The list stays put while the page scrolls under it and the band and tabs settle to its place.
        withAnimation(MotionToken.push.animation(reduceMotion: reduceMotion), completionCriteria: .logicallyComplete) {
            shift = [:]
            leaving = nil
            // The marker's top is the page's: put its point at this share where the screen's is.
            let share = -place / (Self.markerHeight - scale.screenHeight)
            scroll.scrollTo(Self.marker, anchor: UnitPoint(x: 0, y: share))
        } completion: {
            landing = false
            window = Self.window(at: scrolled.top, scale: scale)
        }
    }
}

/// Everything from `top` down, wide enough for a list slid either way.
private nonisolated struct Below: Shape {
    let top: CGFloat

    func path(in rect: CGRect) -> Path {
        Path(CGRect(x: rect.minX - rect.width * 4, y: top, width: rect.width * 9, height: rect.height * 4 + 100_000))
    }
}

/// A sideways swipe on Jobs as the screen reads it, for `JobsPager` to follow.
@Observable final class JobsPagerSwipe {
    /// The finger's sideways move while a swipe is on, in points.
    var moved: CGFloat?
    /// A swipe was recognized: the lists' controls don't take its touch as a tap, until they settle.
    var swiped = false
    /// The finger's speed as it lets go.
    var letGo: CGFloat?
    @ObservationIgnored private var swiping: Bool?

    /// The drag on the screen, sideways or not, decided as it starts.
    func follow(_ value: DragGesture.Value) {
        let move = value.translation
        if swiping == nil {
            swiping = abs(move.width) > abs(move.height)
            if swiping == true { swiped = true }
        }
        if swiping == true { moved = move.width }
    }

    func end(_ value: DragGesture.Value) {
        defer { swiping = nil }
        if swiping == true { letGo = value.velocity.width }
    }

    /// The system cancelled the drag (Control Center, a call): let go where it is, if `end` hasn't.
    func cancel() {
        defer { swiping = nil }
        if swiping == true { letGo = 0 }
    }
}
