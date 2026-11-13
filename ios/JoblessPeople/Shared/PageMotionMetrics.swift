import CoreGraphics

/// A page coming in over the screen and swiped back (M3), in design points and shares of the width.
enum PageMotionMetrics {
    /// Back's row bottom on a band page: the sheet rides up until it's solid just under it.
    static let backRowBottom: CGFloat =
        NotePageMetrics.rowY - (NotePageMetrics.tapSize - NotePageMetrics.icon) / 2 + NotePageMetrics.tapSize
    /// A drag this long starts a swipe, a sheet's drag too.
    static let minimumDistance: CGFloat = 10
    /// The screen under a page drifts left this share of the width and dims this much.
    static let drift: CGFloat = 0.3
    static let dim: Double = 0.22
    /// Let go past a third of the width, unless moving back left, or flicked right, and the page goes.
    static let far: CGFloat = 1 / 3
    static let flick: CGFloat = 500
    static let backLeft: CGFloat = -150
    /// A row's words show in it again once its page has gone back down into it: Leave has settled (M4).
    static let carriedBack: Duration = .milliseconds(500)
}
