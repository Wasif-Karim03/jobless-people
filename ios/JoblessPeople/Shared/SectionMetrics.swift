import CoreGraphics

/// The frame Habits, Notes, Plan and Puzzles share (brand book, "Section screens"), in design points.
enum SectionMetrics {
    static let margin = SpaceToken.screenMargin.points
    /// Where the drawn pages have the label and the title. On the sheet the label starts where the
    /// sheet is solid, the band's height down; the title stays 18 under it, and the page under them
    /// moves down with them.
    static let labelY: CGFloat = 62
    static let titleY: CGFloat = 80
    /// The action at the right of the title: a row 44 tall from y 80, the icon 24, 8 before the words.
    static let actionY: CGFloat = 80
    static let actionHeight: CGFloat = 44
    static let actionIcon: CGFloat = 24
    static let actionGap: CGFloat = 8
    /// From the sheet's line to the bottom of the title: what scrolls up under the top is gone by
    /// there, fading in over `TodaySheetMetrics.maskFade` under it.
    static let headBelow = TodaySheetMetrics.solidBelow + titleY - labelY + TextStyle.title1.spec.lineHeight
    /// Below the last row the page keeps room to scroll clear of the tabs.
    static let bottomRoom = TodayMetrics.bottomRoom
}
