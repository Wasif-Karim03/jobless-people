import CoreGraphics

/// Notes in design points on the 390 × 844 screen (Notes README and preview).
enum NotesMetrics {
    static let margin = SpaceToken.screenMargin.points
    static let width: CGFloat = 342
    /// The search line: words at 140, its divider at 172.
    static let searchY: CGFloat = 140
    static let searchDividerY: CGFloat = 172
    /// The filters' words at 192, 24 apart; the active one's mark 26 × 10, 19 below the words' top.
    static let filtersY: CGFloat = 192
    static let filterGap: CGFloat = 24
    static let filterMark = CGSize(width: 26, height: 10)
    static let filterMarkBelow: CGFloat = 19
    /// Taps on a filter or "Clear" land in a row this tall around the words.
    static let tapHeight: CGFloat = 44
    /// Groups: the first label at 240, rows 22 below a label, 16 after a group's last row.
    static let listTop: CGFloat = 240
    static let labelToRow: CGFloat = 22
    static let afterGroup: CGFloat = 16
    static let rowHeight = SpaceToken.rowMinHeight.points
    /// The title and the line under it, 44 together, centred in the row; the time 12 below its top.
    static let rowTextTop: CGFloat = 10
    static let whenTop: CGFloat = 12
    static let whenGap: CGFloat = 12
    /// A saved note's mark, 22 × 9, 6 before "Saved for you".
    static let savedMark = CGSize(width: 22, height: 9)
    static let savedMarkGap: CGFloat = 6
}
