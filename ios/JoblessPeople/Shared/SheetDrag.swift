import CoreGraphics

/// A sheet dragged by hand (M2), in design points: it follows the finger down and gives a little
/// when pulled up; let go, a flick or a long enough pull closes it, anything less springs back.
enum SheetDrag {
    /// A flick down faster than this closes the sheet.
    static let flick: CGFloat = 650
    /// Pulled down past this, the sheet closes unless it's let go moving back up.
    static let far: CGFloat = 150
    static let backUp: CGFloat = -200
    /// How much a pull it doesn't follow still shows: the pull to this power.
    static let give: CGFloat = 0.7

    /// Where the sheet is for a drag of `translation`; one that `holds` gives a little both ways.
    static func offset(for translation: CGFloat, holds: Bool) -> CGFloat {
        if translation < 0 { return -pow(-translation, give) }
        return holds ? pow(translation, give) : translation
    }

    /// Let go at `offset` moving at `velocity` (down is positive), the sheet closes.
    static func closes(offset: CGFloat, velocity: CGFloat) -> Bool {
        velocity > flick || (offset > far && velocity > backUp)
    }
}
