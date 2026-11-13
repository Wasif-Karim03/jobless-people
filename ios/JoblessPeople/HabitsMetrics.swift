import CoreGraphics

/// Habits in design points on the 390 × 844 screen (Habits README and preview).
enum HabitsMetrics {
    static let margin = SpaceToken.screenMargin.points
    static let listTop: CGFloat = 140
    static let labelToRow: CGFloat = 22
    static let rowHeight = SpaceToken.rowMinHeight.points
    static let rowWidth: CGFloat = 342
    static let lead: CGFloat = 24
    static let gap: CGFloat = 12
    static let ownDot: CGFloat = 6.4
    /// "Add a habit": 10 below the last habit of your own, 44 tall; the next label 20 below it.
    static let addGap: CGFloat = 10
    static let addHeight: CGFloat = 44
    static let addIcon: CGFloat = 24
    static let afterAdd: CGFloat = 20
    /// Seven day cells, right-aligned 24 from the right.
    static let dayCell = CGSize(width: 20, height: 24)
    static var weekWidth: CGFloat { dayCell.width * 7 }
    static var weekX: CGFloat { DesignScale.designWidth - margin - weekWidth }
    static let notDoneDot: CGFloat = 3.2
    static let notDoneOpacity: Double = 0.55
    /// A part-done day: the whole dab this faint under the part drawn, with a soft edge. The dab's
    /// ink spans this much of its image's width, so the part drawn is measured on the ink.
    static let partFaint: Double = 0.22
    static let partEdge: CGFloat = 0.06
    static let partInk: ClosedRange<CGFloat> = 0.1...0.89
    /// Today's mark takes taps in a box wider than its cell.
    static let todayTapWidth: CGFloat = 44
}
