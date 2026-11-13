import CoreGraphics

/// Today as a brush sheet over the painting (my design, October 11; Bamyani chose it from the
/// mocks), in design points on the 390 × 844 screen. The sheet's line is where its brushed edge
/// sits: the brush reaches 10 above it and is solid from 22 below.
enum TodaySheetMetrics {
    /// The sheet's line at rest, as the mock has it: Today's tall painting (390 × 480, at full
    /// scale) ends 24 under it, past where the edge is solid. A short screen lifts it
    /// (`rest(screenHeight:)`).
    static let restTop: CGFloat = 456
    /// Where the line stops as the page scrolls up.
    static let pinnedTop: CGFloat = 108
    /// The brushed edge is opaque from this far under the line.
    static let solidBelow: CGFloat = 22
    /// Its brush reaches this far above the line: the day's trail shows above that (critique 13).
    static let brushAbove: CGFloat = 10
    /// What scrolls past the stopped edge fades out over these points under its line.
    static let maskStart: CGFloat = 6
    static let maskFade: CGFloat = 16

    /// From the line to the top of the "Now" row.
    static let contentInset: CGFloat = 22
    static let headIcon: CGFloat = 24
    static let headGap: CGFloat = 10
    static let titleGap: CGFloat = 6
    static let copyGap: CGFloat = 6
    static let whyGap = SpaceToken.gapLine.points
    /// Start, Done, Later and Why this? sit in a row 44 tall, 4 under the words.
    static let actionsGap: CGFloat = 4
    static let actionsHeight: CGFloat = 44
    static let actionSpacing: CGFloat = 26
    /// From the actions to the first group label.
    static let listGap: CGFloat = 20

    static let labelAbove: CGFloat = 18
    static let labelBelow: CGFloat = 4
    static let rowHeight: CGFloat = 52
    static let rowIcon: CGFloat = 24
    static let rowCheckWidth: CGFloat = 22
    static let iconColumn: CGFloat = 36
    /// Undo after a moved row's time (critique 21, my call).
    static let undoGap = SpaceToken.space4.points

    /// From the line to the bottom of the current step's actions, with a one-line name and two
    /// lines of copy: 194.
    static let nowHeight =
        contentInset + headIcon + titleGap + TextStyle.display.spec.lineHeight + copyGap
        + 2 * TextStyle.body.spec.lineHeight + actionsGap + actionsHeight

    /// The closed day's Look back sits this far under how tomorrow starts.
    static let closedButtonGap = SpaceToken.gapBlock.points

    /// From the line to the bottom of the closed day's Look back: 222.
    static let closedHeight =
        contentInset + headIcon + titleGap + TextStyle.display.spec.lineHeight + copyGap
        + TextStyle.body.spec.lineHeight + whyGap + TextStyle.callout.spec.lineHeight + closedButtonGap
        + FirstRunMetrics.buttonBox.height

    /// From the line to the bottom of "You're up"'s Earlier (critique 16): Start the day as the
    /// closed day's Look back, under one line of copy, and Earlier 4 under it, as the actions sit
    /// under the words: 242.
    static let openerHeight =
        contentInset + headIcon + titleGap + TextStyle.display.spec.lineHeight + copyGap
        + TextStyle.body.spec.lineHeight + closedButtonGap + FirstRunMetrics.buttonBox.height + actionsGap
        + FirstRunMetrics.backHeight

    /// The line at rest on a screen `screenHeight` design points tall, over a head `head` tall. The
    /// layout scales by width only, so a short phone has less height: on 375 × 667 (694 design
    /// points) the current step's actions would sit under the tabs. There the line rises until they
    /// clear the fade above the tabs (my call); the tall painting reaches 480, so a higher line
    /// never shows its bottom edge.
    static func rest(screenHeight: CGFloat, head: CGFloat = nowHeight) -> CGFloat {
        let actionsClear = screenHeight - (DesignScale.designHeight - DockMetrics.fadeTop) - head
        return max(pinnedTop, min(restTop, actionsClear))
    }

    /// How far the sheet slides from `rest` before it stops.
    static func travel(rest: CGFloat) -> CGFloat {
        rest - pinnedTop
    }

    /// How far the painting rises as the sheet slides to its stop, so the band left above the
    /// stopped edge is the sun or the moon over the mountains rather than empty sky, which in
    /// Evening hid the edge (my call, from frames at 90, 100 and 110).
    static let paintingRise: CGFloat = 100

    /// How far the painting has risen once the page has scrolled `scrolled` design points from
    /// `rest`: none at rest or on a pull-down, all of `paintingRise` once the sheet stops. It rises
    /// slower than the sheet, so its bottom stays under the solid edge all the way.
    static func paintingLift(scrolled: CGFloat, rest: CGFloat) -> CGFloat {
        paintingRide(rest: rest).lift(scrolled: scrolled)
    }

    /// The painting's ride with the page: `paintingRise` over the sheet's travel.
    static func paintingRide(rest: CGFloat) -> ScrollRide {
        let travel = travel(rest: rest)
        return ScrollRide(travel: travel, share: travel > 0 ? paintingRise / travel : 0)
    }

    /// The sheet's line once the page has scrolled `scrolled` design points from `rest`. A pull
    /// past the top brings it down with the page, the painting growing over it (M10).
    static func top(scrolled: CGFloat, rest: CGFloat) -> CGFloat {
        rest - sheetRide(rest: rest).lift(scrolled: scrolled)
    }

    /// The sheet's ride with the page: up with it until its line reaches `pinnedTop`.
    static func sheetRide(rest: CGFloat) -> ScrollRide {
        ScrollRide(travel: travel(rest: rest), followsPull: true)
    }

    /// How the tall painting answers a pull past the top: it has nothing above the screen, so it grows.
    static func paintingPull(rest: CGFloat) -> PaintingPull {
        PaintingPull(height: Art.paintingTall.size.height, above: 0, solid: rest + solidBelow)
    }
}
