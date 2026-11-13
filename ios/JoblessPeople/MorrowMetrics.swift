import CoreGraphics

/// The Morrow tab, in design points. The overview sits on Today's composition (critique #23): the
/// day's tall painting and Today's brush sheet, the day's skill on the sheet, the conversations
/// that need you under it, and the field docked above the tabs.
enum MorrowMetrics {
    static let width: CGFloat = 342

    /// The sheet's line rests at 456 with 0 or 1 rows and rises 56 for each more, so the rows end
    /// where they did (my call, from the approved mock).
    static let restWithOneRow = TodaySheetMetrics.restTop
    /// The skill: title-2, 22 under the line as Today's content is (Bamyani, October 16: smaller and
    /// higher), at most three lines. The rows 32 under it, 56 tall.
    static let leadGap = TodaySheetMetrics.contentInset
    static let rowsGap: CGFloat = 32
    static let rowHeight: CGFloat = 56
    /// A row in the Conversations list slides this far left to show Delete (my call: the word with
    /// room either side), once a drag passes 12.
    static let deleteReveal: CGFloat = 88
    static let deleteDragStart: CGFloat = 12
    static let leadLines = 3
    /// The word at the right of a row and the page's "Conversations" link: 44 for the finger.
    static let linkHeight: CGFloat = 44
    /// "Conversations" over the painting: right margin 24, y 56.
    static let linkY: CGFloat = 56
    static let linkMargin: CGFloat = 24

    /// From the line to the foot of the rows, with a three-line skill.
    static func openingHeight(rows: Int) -> CGFloat {
        leadGap + CGFloat(leadLines) * TextStyle.title2.spec.lineHeight
            + (rows > 0 ? rowsGap + CGFloat(rows) * rowHeight : 0)
    }

    /// What the opening needs above the tabs' fade: itself, and the 50 from where the page fades
    /// out above the docked field down to the tabs' fade.
    static func restHead(rows: Int) -> CGFloat {
        openingHeight(rows: max(1, rows)) + DockMetrics.fadeTop - (writeY - groundAbove)
    }

    /// The sheet's line at rest on a screen `screenHeight` design points tall: 456 with 0 or 1 rows,
    /// 400 with 2, 344 with 3. The layout scales by width only, so on 375 × 667 (694 design points)
    /// the rows would sit under the field; there the line rises until they clear its fade, as
    /// Today's rises for its step.
    static func rest(screenHeight: CGFloat, rows: Int = 0) -> CGFloat {
        let wanted = restWithOneRow - CGFloat(max(0, min(rows, 3) - 1)) * rowHeight
        let fits = TodaySheetMetrics.rest(screenHeight: screenHeight, head: restHead(rows: rows))
        return min(wanted, fits)
    }

    /// The line under a conversation's title (talking straight, full access): 4 below it.
    static let underGap: CGFloat = 4

    /// The Conversations page: a day's label 24 under the last row, 4 over its first.
    static let groupGap: CGFloat = 24
    static let groupLabelGap: CGFloat = 4

    /// A conversation's exchanges: 24 between your words and the reply, 32 between exchanges.
    static let exchangeGap: CGFloat = 32
    /// A conversation draws its last 20 exchanges, and 20 more each time its top shows (S5).
    static let shownExchanges = 20
    static let turnGap: CGFloat = 24
    /// Your words: right-aligned, at most as wide as Today's copy.
    static let wordsWidth = TodayMetrics.copyWidth
    /// The field: 48 tall, its top at 696 on the 390 × 844 screen. The page fades out over 24 from
    /// 36 above it.
    static let writeY: CGFloat = 696
    static let writeHeight: CGFloat = 48
    static let groundAbove: CGFloat = 36
    static let groundFade: CGFloat = 24
    /// Scrolled to the end, the last words stop this far above the field: clear of its fade.
    static let pageEndGap: CGFloat = 40

    /// The write line's top on the screen, in screen points: docked above the tabs whether or not
    /// anything has been written, and 8 above the keyboard (`keyboard` points of the screen) while
    /// it's up.
    static func writeTop(scale: DesignScale, keyboard: CGFloat) -> CGFloat {
        let docked = scale.fromBottom(writeY)
        guard keyboard > 0 else { return docked }
        return min(docked, scale.screenHeight - keyboard - scale(AgentMetrics.keyboardGap + writeHeight))
    }
}
