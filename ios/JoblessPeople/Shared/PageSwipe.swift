import CoreGraphics
import Observation

/// How far the top page is swiped back, 0 to 1 of the width, for the screen under it to follow (M3).
@Observable final class PageSwipe {
    var progress: CGFloat = 0
}
