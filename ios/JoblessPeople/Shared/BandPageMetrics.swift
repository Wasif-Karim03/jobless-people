import CoreGraphics

/// A page on a band of the painting (critique #8), in design points under the sheet's line.
enum BandPageMetrics {
    // Settings and a game's page: Back sits over the band in the agent pages' top row, where the
    // design's Settings has it, and the page has no row of its own (verify issue 31).

    /// The page's label and name where the sheet is solid, as a section's label.
    static let labelBelow = TodaySheetMetrics.solidBelow
    /// What sits under the label and the name (a game's board, Settings' rows), as a game page had
    /// it: 76 under the label.
    static let contentBelow = labelBelow + GamePageMetrics.boardY - GamePageMetrics.levelY
    /// Scrolled, the sheet rides up only until it is solid just under Back's row.
    static let pinnedHeight = PageMotionMetrics.backRowBottom

    // A habit's page and a note's: Back and the page's links in a row on the sheet, not over the
    // painting, where some bands leave them too faint (my call; the lake by day reads at 2:1).

    /// The row, 44 tall: Back's icon is where a section's label is.
    static let rowBelow = TodaySheetMetrics.solidBelow - (NotePageMetrics.tapSize - NotePageMetrics.icon) / 2
    static let rowBottom = rowBelow + NotePageMetrics.tapSize
    /// The page's label and name, 4 under the row.
    static let labelUnderRow: CGFloat = rowBottom + 4
}
