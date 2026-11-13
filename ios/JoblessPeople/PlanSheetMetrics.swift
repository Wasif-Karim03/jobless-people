import CoreGraphics

/// The Add to your week sheet (my design, in the New habit sheet's style), in design points
/// below its top line. The main button's bottom stays at 786 on the 844 screen, as on New habit,
/// so the sheet is taller while the time wheel shows.
enum PlanSheetMetrics {
    static let nameBelow = SheetMetrics.firstFieldBelow
    static let dayLabelBelow: CGFloat = 170
    static let daysBelow: CGFloat = 192
    static let switchBelow: CGFloat = 260
    static let switchHeight: CGFloat = 44
    /// "Repeats" under the switch, as tall (improvement 4, my design).
    static let repeatsBelow: CGFloat = 312
    static let wheelBelow: CGFloat = 364
    /// The pale pass of the brush under the wheel's chosen row.
    static let bandX: CGFloat = 12
    static let bandBelowWheel: CGFloat = 54
    static let buttonBelow: CGFloat = 380
    static let buttonBelowTimed: CGFloat = 564
    private static let buttonBottom: CGFloat = 786
    static let topLine = buttonBottom - buttonBelow - FirstRunMetrics.buttonBox.height
    static let topLineTimed = buttonBottom - buttonBelowTimed - FirstRunMetrics.buttonBox.height
    /// A stored item's note link under Repeats, as "Add a habit" (improvement 2, my design):
    /// what's below it moves down, and the sheet grows up.
    static let noteBelow: CGFloat = 364
    static let noteHeight: CGFloat = 44
    static let noteIcon: CGFloat = 24
    static let noteRoom: CGFloat = 52
    /// A stored item's sheet (not timed) starts in the gap between the day strip and the day's
    /// first row, so its brushed edge cuts none of the page's words (verify issue 25). It is taller
    /// than Add by the note link, and the button keeps its bottom at 786.
    static let noteTopLine = PlanMetrics.dayY - SheetMetrics.edgeSolidBelow
    static let buttonBelowNote = buttonBottom - FirstRunMetrics.buttonBox.height - noteTopLine
    /// "Later" on the Day label's line, right-aligned.
    static let laterHeight: CGFloat = 44
    /// With the keyboard up, only the name must stay above it.
    static let keepAbove = nameBelow + SheetMetrics.fieldHeight
    /// A new event starts at 9:00 AM.
    static let defaultMinutes = 9 * 60
}
