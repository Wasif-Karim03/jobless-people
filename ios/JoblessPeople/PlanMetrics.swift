import CoreGraphics

/// Plan's places and sizes (C8, my design from the mock Bamyani chose, October 12), in design
/// points on the 390 × 844 screen.
enum PlanMetrics {
    static let margin: CGFloat = 24
    static let width: CGFloat = 342
    /// The sheet's line: the painting, risen as Today's is at its top, shows above it.
    static let line: CGFloat = 132
    static let paintingRise = TodaySheetMetrics.paintingRise
    /// The day's name, 22 under the line, with Add at its right.
    static let headingY: CGFloat = line + TodaySheetMetrics.contentInset
    static let headingHeight: CGFloat = 28
    static let dateGap: CGFloat = 10
    /// The strip: seven cells across, the weekday letter over the date.
    static let stripY: CGFloat = line + 62
    static let letterHeight: CGFloat = 16
    static let dateLine: CGFloat = 28
    static let cellHeight: CGFloat = 44
    static let mark = CGSize(width: 26, height: 10)
    /// The mark's bottom, below the cell's.
    static let markBelow: CGFloat = 8
    /// A cell's tap area reaches down over its mark.
    static let cellTapHeight: CGFloat = 52
    /// Another day crossfades in (my call).
    static let dayFade: Double = 0.2
    /// A day with nothing planned is faint in the strip.
    static let emptyDay: Double = 0.5
    /// The day starts here; the page scrolls under the strip from `listTop`, fading in over `listFade`.
    static let dayY: CGFloat = line + 134
    static let listFade: CGFloat = 16
    static let listTop: CGFloat = dayY - listFade
    /// Now on today's line: its words in the time column, the tab mark on the line.
    static let nowHeight: CGFloat = 14
    static let nowMarkY: CGFloat = 3
    /// The line runs from 12 under the day's timed rows' top to 4 past their end.
    static let lineFromTop: CGFloat = 12
    static let linePast: CGFloat = 4
    /// The line's middle, from the screen's left; a task's ring sits on it.
    static let lineX: CGFloat = 100
    static let lineWidth: CGFloat = 5
    /// The name starts 16 right of the line.
    static let lead: CGFloat = 92
    static let rowHeight: CGFloat = 64
    /// Any time comes 20 after the timed rows.
    static let anyTimeGap: CGFloat = 20
    /// The task ring's span (its painted image, `ring-open`, is 20 with room for the brush).
    static let ring: CGFloat = 17
    static let tapSize: CGFloat = 44
    /// A row with a note shows the notes icon at its right (improvement 2, my design).
    static let noteMark: CGFloat = 20
    static let noteGap: CGFloat = 12
    /// "Nothing planned" on a day without rows (my call).
    static let nothingHeight: CGFloat = 44
}
