import CoreGraphics

/// The note page (my design; the open note isn't drawn), in design points. Its top row is the
/// agent screen's: `back.svg` at x 20 (y 56 on the agent's pages), the links right-aligned 24 from
/// the right; on its band the row sits on the sheet (`BandPageMetrics`).
enum NotePageMetrics {
    static let backX: CGFloat = 20
    static let rowY: CGFloat = 56
    static let icon: CGFloat = 24
    static let tapSize: CGFloat = 44
    static let linkGap: CGFloat = 24
    /// What scrolls up under the top row fades out over its last 12 points.
    static let pageFade: CGFloat = 12
    /// The title 8 below when it was written; a saved note's line 8 below the title; the words 20
    /// below that.
    static let titleGap: CGFloat = 8
    static let savedGap: CGFloat = 8
    static let textGap: CGFloat = 20
    /// A checklist line's words start past its ring: Plan's 17-point ring, then 11 (my call).
    static let checkIndent: CGFloat = 28
    /// Below the words, room you can tap to write, and room to scroll clear of the keyboard.
    static let writeRoom: CGFloat = 240
    static let bottomRoom: CGFloat = 40
    /// Typing pauses this long before the note is stored.
    static let saveDelay: Duration = .milliseconds(600)
}
