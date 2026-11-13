import CoreGraphics

/// Jobs in design points on the 390 × 844 screen (the Jobs snapshot baselines,
/// `app/AppIdea2Tests/__Snapshots__/JobsSnapshotTests/`), on the section frame: the page is drawn with the label at 62
/// and the title at 80, as every section's.
enum JobsMetrics {
    static let margin = SpaceToken.screenMargin.points
    static let width: CGFloat = 342
    /// "Search jobs" on top, as Notes' search line: words at 140, its divider at 172.
    static let searchY = NotesMetrics.searchY
    static let searchDividerY = NotesMetrics.searchDividerY
    static let dividerHeight: CGFloat = 5

    // The tabs

    /// The four brush tabs, 18 under the search's divider, 8 apart, 41 tall.
    static let tabsY = searchDividerY + dividerHeight + 18
    static let tabHeight: CGFloat = 41
    static let tabGap = SpaceToken.space2.points
    static let tabWordShift: CGFloat = 3
    /// The warning dab on In progress: 10 square, 1 in from the tab's right, 2 above it.
    static let dab: CGFloat = 10
    static let dabRight: CGFloat = 1
    static let dabAbove: CGFloat = 2
    static let tabsBottom = tabsY + tabHeight

    // The list

    /// A line under the tabs (the computer is off, the new rule, a refused tap) and an empty tab's line.
    static let lineGap: CGFloat = 22
    static let emptyGap: CGFloat = 26
    /// The first heading under the tabs or a line; under the rule line it sits closer.
    static let firstHeadingGap: CGFloat = 26
    static let afterRuleGap: CGFloat = 18
    /// The next section's heading under the last row of one.
    static let headingGap: CGFloat = 28
    static let headingHeight = TextStyle.headline.spec.lineHeight
    /// A row: the company 10 from its top, the role under it, the divider at its foot; 88 with a third
    /// line (a live line, a reply).
    static let rowHeight: CGFloat = 64
    static let tallRowHeight: CGFloat = 88
    static let rowTop: CGFloat = 10
    /// The plain words at a row's right sit 2 lower than the company; the paper mark 3 higher.
    static let plainDown: CGFloat = 2
    static let markUp: CGFloat = 3
    static let markSize = CGSize(width: 100, height: 30)
    static let rightGap: CGFloat = 10
    /// A folded New section: its name 18 from its top, what it means 4 under it, 20 more to the divider; the
    /// arrow at the right, 20 square.
    static let sectionFoldTop: CGFloat = 18
    static let sectionFoldGap = SpaceToken.space1.points
    static let sectionFoldHeight =
        sectionFoldTop + TextStyle.title2.spec.lineHeight + sectionFoldGap + TextStyle.body.spec.lineHeight + 20
    static let foldArrow: CGFloat = 20
    /// Folds (Dropped, Closed): 18 under the last row, 56 each.
    static let foldGap: CGFloat = 18
    static let foldHeight: CGFloat = 56
    /// A folded list's first row, 6 under the page's top.
    static let foldListTop: CGFloat = 6
    /// Prepare N, pinned 12 above the tabs, on a fade 18 tall.
    static let pinnedBottom = DockMetrics.top - SpaceToken.space3.points
    static let pinnedTop = pinnedBottom - FirstRunMetrics.buttonBox.height
    static let pinnedFade: CGFloat = 18
}

/// The ticks on New (Bamyani, October 20: pick and apply).
extension JobsMetrics {
    /// A row with a tick: the words start 36 in; the tick's tap area is 44 square around the ring,
    /// whose middle is 11 from the row's left and 22 from its top.
    static let tickColumn: CGFloat = 36
    static let tickTap: CGFloat = 44
    /// A tick's check paints in over this (M8).
    static let tickPaint: Double = 0.2
    static let tickMiddle: CGFloat = 11
    static let tickMiddleY: CGFloat = 22
    static let ring: CGFloat = 20
    /// The done check at a tick, as the Look page's.
    static let tickMark: CGFloat = 20
}
