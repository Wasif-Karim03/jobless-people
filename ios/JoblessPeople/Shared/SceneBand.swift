import CoreGraphics

/// The part of the day's painting a screen shows above its sheet (critique #8), as Plan shows the
/// sun and the ridge: the screen's top meets the cut at `top`, and the sheet's brushed edge is solid
/// `height` lower, where the section's label starts. Each section shows its own part, so moving
/// between them is moving around one valley; a page opened from a section shows the same part, shorter.
struct SceneBand: Equatable, Sendable {
    var cut = PaintingCut.wide
    /// The cut's y at the top of the screen, in its points.
    let top: CGFloat
    /// From the top of the screen to where the sheet is solid, in design points.
    let height: CGFloat

    /// A page opened from a section: its band at this height.
    static let pageHeight: CGFloat = 120
    /// Scrolled, the sheet and its top ride up until the band is this tall, just under the status
    /// bar; then the top stays.
    static let pinnedHeight: CGFloat = 64

    /// Plan's, unchanged: Today's tall cut risen as with its sheet at the top, the sun and the ridge.
    static let plan = SceneBand(
        cut: .tall, top: PlanMetrics.paintingRise, height: PlanMetrics.line + TodaySheetMetrics.solidBelow)
    /// The sky, the ridge, and the sun or the moon going down behind the sheet.
    static let settings = SceneBand(top: 60, height: 150)
    /// The far hills, the birds and the sun.
    static let habits = SceneBand(top: 110, height: 150)
    /// The lake and its glints, low enough that the moon is gone from its top.
    static let notes = SceneBand(top: 210, height: 150)
    /// The meadow and the trail. Shorter, so the week sits as high as it can.
    static let puzzles = SceneBand(top: 240, height: 130)
    /// Between Habits' hills and Notes' lake: the far shore and its trees (my call). As short as
    /// Puzzles', so the card sits high.
    static let jobs = SceneBand(top: 160, height: 130)
    /// A game's page: the sky alone, since What's missing? and Put it back use the painting's things.
    static let game = SceneBand(top: 0, height: pageHeight)

    /// The sheet's line at rest: its brushed edge is solid `TodaySheetMetrics.solidBelow` under it.
    var line: CGFloat { height - TodaySheetMetrics.solidBelow }

    /// The same part of the valley on a page opened from the section.
    var page: SceneBand { SceneBand(cut: cut, top: top, height: Self.pageHeight) }

    /// The sheet's line once the page has scrolled `scrolled` design points: it rides up with the
    /// page until the band is `pinned` tall, and comes down with a pull past the top (M10).
    func line(scrolled: CGFloat, pinned: CGFloat = pinnedHeight) -> CGFloat {
        line - ride(pinned: pinned).lift(scrolled: scrolled)
    }

    /// How the sheet rides as the page scrolls (`line(scrolled:pinned:)`).
    func ride(pinned: CGFloat = pinnedHeight) -> ScrollRide {
        ScrollRide(travel: line - min(line, pinned - TodaySheetMetrics.solidBelow), followsPull: true)
    }

    /// The painting drifts up at a third of the sheet's speed as it rides, so it sits behind the
    /// page (M10).
    func drift(pinned: CGFloat = pinnedHeight) -> ScrollRide {
        ScrollRide(travel: ride(pinned: pinned).travel, share: Self.driftShare)
    }

    static let driftShare: CGFloat = 1 / 3

    /// How the band's painting answers a pull past the top.
    var pull: PaintingPull {
        PaintingPull(height: cut.art.size.height, above: top, solid: height)
    }
}
