import CoreGraphics

/// Positions from Today's first layout that the screens built on it still share, in design
/// points on the 390 × 844 screen.
enum TodayMetrics {
    static let margin = SpaceToken.screenMargin.points
    static let paintingFadeStart: CGFloat = 330
    static let labelY: CGFloat = 62
    static let titleY: CGFloat = 80

    static let copyWidth: CGFloat = 264

    static let listTop: CGFloat = 480
    static let labelToRow: CGFloat = 22
    static let rowHeight = SpaceToken.rowMinHeight.points
    static let rowWidth: CGFloat = 342
    static let groupGap: CGFloat = 16
    static let dividerOffset: CGFloat = 61
    static let rowIcon: CGFloat = 24
    static let rowCheckWidth: CGFloat = 22
    static let rowGap: CGFloat = 12

    /// Room under the last row, so it can scroll clear of the fade above the tabs.
    static let bottomRoom = DesignScale.designHeight - DockMetrics.fadeTop
}
