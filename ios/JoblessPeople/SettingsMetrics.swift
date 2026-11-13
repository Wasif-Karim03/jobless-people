import CoreGraphics

/// Settings' page (my call; not drawn), in design points. It is laid out as the game page: the
/// heading at 104, the page from 180.
enum SettingsMetrics {
    /// Between the sections.
    static let sectionGap = SpaceToken.space8.points
    /// From a section's label to its first line.
    static let labelGap = SpaceToken.gapLine.points
    /// From the wheel's row to the wheel, and the wheel to its line.
    static let wheelGap = SpaceToken.gapLine.points
    /// From a step group's label to its first row.
    static let groupGap = SpaceToken.space4.points
    /// "Add a step": 10 below the last row, as "Add a habit".
    static let addGap = HabitsMetrics.addGap
    /// The home's first row sits 2 above where a page's first label does (mock: row at 226, label at 228).
    static let homeRowsShift: CGFloat = -2
    /// Delete all data sits this far under the last row (mock: 40).
    static let deleteGap: CGFloat = 40
    /// From the asking words to Keep and Delete all data.
    static let deleteAskGap = SpaceToken.gapLine.points
    /// The chosen look's mark on the Look page.
    static let choiceIcon: CGFloat = 24
    /// A switch row with its second line (mock: 66).
    static let switchRowHeight: CGFloat = 66
    /// A tall sheet over Settings (How Morrow talks, a step with its wheel) starts here, from the
    /// top as the page is laid out: its edge falls in the gap under "Settings" (verify issue 2).
    static let sheetTop = SceneBand.settings.line + BandPageMetrics.contentBelow - 4
}
