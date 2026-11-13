import CoreGraphics

/// The tabs at the bottom of every screen (Today README), in design points on the 390 × 844
/// screen. On a taller screen they keep their distance from the bottom edge. With the agent bar
/// gone, the page goes on down to the tabs (my call: the fade ends 13 above the tab mark).
enum DockMetrics {
    static let fadeTop: CGFloat = 728
    static let fadeHeight: CGFloat = 24
    static let top: CGFloat = 752
    /// Undo after a delete, for a moment where the agent bar was, in its size.
    static let undoTop: CGFloat = 702
    static let undoSize = CGSize(width: 342, height: 56)
    static let undoPadding: CGFloat = 14
    /// "Nothing is being saved today": a caption line in the fade, ending where the tabs' ground
    /// starts (my call).
    static let notSavingHeight = TextStyle.caption.spec.lineHeight + 2 * SpaceToken.space1.points
    static let notSavingTop = top - notSavingHeight
    static let tabsTop: CGFloat = 768
    static let tabsInset: CGFloat = 8
    /// Three tabs and More: 68 each, with equal space around them in the 374 between the insets.
    static let tabWidth: CGFloat = 68
    static let tabIconY: CGFloat = 777
    static let tabIcon: CGFloat = 24
    static let tabGap: CGFloat = 3
    static let tabMarkY: CGFloat = 765
    /// The 36-point mark in the middle of its tab.
    static let tabMarkInset: CGFloat = 16
    /// News waiting in Morrow: an accent dot on its icon's top right (my call).
    static let newsDot: CGFloat = 6
}
