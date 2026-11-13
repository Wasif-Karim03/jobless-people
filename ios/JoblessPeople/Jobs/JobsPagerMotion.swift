import CoreGraphics

/// The Jobs tabs as a pager (M6), in design points: a sideways swipe on the list follows the finger and
/// gives a little past New and Applied; let go flicked, or past a third of the width and not moving back,
/// it moves one tab.
enum JobsPagerMotion {
    static let far: CGFloat = 1 / 3
    /// 1.4 tabs a second on the design's width.
    static let flick: CGFloat = 560
    static let back: CGFloat = 150
    /// Past either end the lists follow the pull's share of the width to this power, times `endGive`.
    static let give: CGFloat = 0.6
    static let endGive: CGFloat = 0.3
    /// The new tab's brush paints in, and the old one dries back, over this.
    static let paint: Double = 0.22
    /// A view as tall as this at the page's top: any place on a list is a share of it to scroll to.
    static let marker = "jobs-pager-place"
    static let markerHeight: CGFloat = 100_000

    /// Where the lists sit for a drag of `translation` (right is positive) on tab `at` of `count`.
    static func offset(for translation: CGFloat, at: Int, count: Int, width: CGFloat) -> CGFloat {
        let past = (translation > 0 && at == 0) || (translation < 0 && at == count - 1)
        guard past else { return translation }
        let pulled = pow(abs(translation) / width, give) * endGive * width
        return translation < 0 ? -pulled : pulled
    }

    /// The tab the lists land on, let go at `offset` moving at `velocity`.
    static func target(from at: Int, count: Int, offset: CGFloat, velocity: CGFloat, width: CGFloat) -> Int {
        var to = at
        if velocity < -flick || (offset < -width * far && velocity < back) {
            to = at + 1
        } else if velocity > flick || (offset > width * far && velocity > -back) {
            to = at - 1
        }
        return min(max(to, 0), count - 1)
    }
}
