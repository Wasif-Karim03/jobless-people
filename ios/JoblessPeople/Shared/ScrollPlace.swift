import CoreGraphics

/// How far a page has scrolled, in design points, as last reported (`reportsScroll`). A plain class
/// kept in `@State`: read when it's needed, as on a tap, so nothing redraws as it changes.
final class ScrollPlace {
    var scrolled: CGFloat = 0
}
