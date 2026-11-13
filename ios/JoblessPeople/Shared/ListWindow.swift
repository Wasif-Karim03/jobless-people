import SwiftUI

/// The part of a long list near the screen (S5): only its rows from a step or two above the screen
/// to a step below are drawn. It moves a step at a time, so a scroll draws the list again only as
/// it crosses one.
nonisolated enum ListWindow {
    /// In design points.
    static let step: CGFloat = 400

    /// The window a list is in, scrolled `scrolled` design points past its top.
    static func window(scrolled: CGFloat) -> Int { Int((scrolled / step).rounded(.down)) }

    /// What of a list drawn `down` design points lower shows in `window`, give or take, on a screen
    /// `screen` design points tall.
    static func range(_ window: Int, screen: CGFloat, down: CGFloat = 0) -> ClosedRange<CGFloat> {
        let from = CGFloat(window - 1) * step - down
        return from...(from + step * 2 + screen)
    }

    /// What of a list scrolled `scrolled` design points past its top is on a screen `screen` design points
    /// tall, with a piece starting above it.
    static func screen(scrolled: CGFloat, screen: CGFloat) -> ClosedRange<CGFloat> {
        (scrolled - step / 2)...(scrolled + screen)
    }
}

extension View {
    /// Keeps `window` on the window of this list, in the scroll view it's in.
    func tracksListWindow(_ window: Binding<Int>, scale: DesignScale) -> some View {
        let factor = scale.factor
        return onGeometryChange(for: Int.self) { geometry in
            ListWindow.window(scrolled: -geometry.frame(in: .scrollView).minY / factor)
        } action: {
            window.wrappedValue = $0
        }
    }
}
