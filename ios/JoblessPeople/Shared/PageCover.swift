import SwiftUI

/// How a page over a screen covers it (M3).
enum PageCover: Equatable {
    case none
    /// Under a page with another page between.
    case full
    /// Right under the top page: it follows that page's swipe.
    case underTop
}

extension View {
    /// Drifts this screen left and dims it as a page covers it (M3), on the transaction that opens or
    /// closes the page; with Reduce Motion it only dims (M11).
    func coveredByPage(_ cover: PageCover) -> some View {
        modifier(CoveredByPage(cover: cover))
    }
}

private struct CoveredByPage: ViewModifier {
    let cover: PageCover
    @Environment(PageSwipe.self) private var swipe: PageSwipe?
    @Environment(\.designScale) private var scale
    @Environment(\.daylight) private var daylight
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        let m = PageMotionMetrics.self
        let amount: CGFloat =
            switch cover {
            case .none: 0
            case .full: 1
            case .underTop: 1 - (swipe?.progress ?? 0)
            }
        content
            .offset(x: reduceMotion ? 0 : -m.drift * scale(DesignScale.designWidth) * amount)
            .overlay {
                daylight.color(.scrim).opacity(m.dim * amount).allowsHitTesting(false)
            }
            .accessibilityHidden(cover != .none)
    }
}
