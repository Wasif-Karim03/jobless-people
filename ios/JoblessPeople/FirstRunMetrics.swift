import CoreGraphics

/// First run's positions from design/components/FirstRun (README and preview) and the time
/// wheel's from design/components/Controls, in design points on the 390 × 844 screen.
enum FirstRunMetrics {
    // Landing (my layout, October 13): the tall painting fades out over its last 100, and the name
    // and the line under it sit between the painting and the button.
    static let landingFadeStart: CGFloat = 380
    static let landingNameY: CGFloat = 556
    /// The name's gap to the line under it, as the wake-up's question and its line.
    static let landingGap = questionNoteY - questionY - TextStyle.title2.spec.lineHeight

    // Screen 1
    static let questionY: CGFloat = 408
    static let questionNoteY: CGFloat = 444
    static let wheelTop: CGFloat = 492
    static let wheelSize = CGSize(width: 342, height: 176)
    static let wheelColumnWidth: CGFloat = 64
    static let wheelColumnGap: CGFloat = 28
    static let wheelBandX: CGFloat = 12
    static let wheelBandY: CGFloat = 546
    /// The wheel's top and bottom thirds fade out.
    static let wheelFade: CGFloat = 0.34
    /// The colon sits 16 left of the minutes and 2 higher.
    static let colonOffset = CGSize(width: -16, height: -2)
    static let wheelLineY: CGFloat = 680
    /// The wheel's rows next to the middle one: 20 points at weight 400, the only size outside
    /// the type scale with the 17 of the outer rows (made by scaling these).
    static let wheelSide = TypeSpec(
        family: .sans, size: 20, lineHeight: 44, weight: 400, trackingEm: 0, uppercase: false)
    /// A touch that moves less than this is a tap on a row.
    static let wheelTapSlop: CGFloat = 6
    /// Screen 1's scrolling height, where the screen is shorter than the design: the whole
    /// design, so the wheel can scroll clear of the button that stays at the bottom.
    static let wakeUpPageHeight = DesignScale.designHeight

    // Screen 2
    static let backHeight: CGFloat = 44
    static let countY: CGFloat = 132
    static let listTop: CGFloat = 200
    static let switchBox = CGSize(width: 46, height: 24)
    static let fadeTop: CGFloat = 676
    static let fadeHeight: CGFloat = 34

    // Both
    static let buttonBoxY: CGFloat = 734
    static let buttonBox = CGSize(width: 342, height: 52)
    static let buttonInset: CGFloat = 12
    /// Room under the last row, so it can scroll clear of the fade above the button.
    static let bottomRoom = DesignScale.designHeight - fadeTop
}
