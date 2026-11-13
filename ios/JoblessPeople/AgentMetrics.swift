import CoreGraphics

/// The agent's words, results and write line (Agent README, "Layout"), in design points. Where
/// they sit on the Morrow tab is `MorrowMetrics`.
enum AgentMetrics {
    /// A page's fade where it scrolls under the strip (Earlier, Settings), as the note page's.
    static let pageFade = NotePageMetrics.pageFade
    /// The agent's mark; its words 24 below the mark's top, 342 wide.
    static let mark = CGSize(width: 30, height: 12)
    static let replyGap: CGFloat = 24
    static let width: CGFloat = 342
    static let paragraphGap: CGFloat = 12
    static let bulletDot: CGFloat = 5
    static let bulletIndent: CGFloat = 18
    static let itemGap: CGFloat = 8
    /// The result: rows 22 below the heading's top, the link 16 below the last row.
    static let headingToRow: CGFloat = 22
    static let linkGap: CGFloat = 16
    /// The field (October 12): words 16 in from the left, the arrow 12 in from the right, a 1 point
    /// border inside the well.
    static let fieldInset: CGFloat = 16
    static let sendInset: CGFloat = 12
    static let fieldBorder: CGFloat = 1
    static let send: CGFloat = 24
    /// Send's tap area reaches this far past the arrow.
    static let sendSlop: CGFloat = 10
    /// With the keyboard up, the divider sits this far above it.
    static let keyboardGap: CGFloat = 8
    /// A page ends this far above what's under it.
    static let pageEndGap: CGFloat = 16
}
