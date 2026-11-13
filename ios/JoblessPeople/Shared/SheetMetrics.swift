import CoreGraphics

/// A sheet and its fields (Controls README and preview), in design points. Everything is measured
/// from the sheet's top line, which sits at 458 on the 844 screen and keeps its distance from the
/// bottom on taller ones.
enum SheetMetrics {
    static let top: CGFloat = 458
    static let scrim: Double = 0.42
    static let edgeX: CGFloat = -56
    static let edgeAbove: CGFloat = 56
    static let surfaceBelow: CGFloat = 55
    /// The surface goes on this far below the screen (M2: a settle or a pull up shows no gap).
    static let runOn: CGFloat = 120
    /// The edge's paint starts up to this far above the top line and is solid by this far below
    /// it (`sheet-edge-*.png`): words in between are cut, so a sheet's line goes in a gap.
    static let edgePaintAbove: CGFloat = 18.5
    static let edgeSolidBelow: CGFloat = 7.5
    static let titleBelow: CGFloat = 30
    static let cancelBelow: CGFloat = 22
    static let firstFieldBelow: CGFloat = 90
    static let fieldStep: CGFloat = 80
    /// The main button's box at 734, 276 below the top line.
    static let buttonBelow: CGFloat = 276
    /// Above the keyboard the button keeps this much room (my call).
    static let keyboardGap: CGFloat = 12
    /// A field: the words 20 below the label's top, the line 50 below it.
    static let wordsBelow: CGFloat = 20
    static let lineBelow: CGFloat = 50
    static let fieldHeight: CGFloat = 56
    static let fieldWidth: CGFloat = 342
    /// Between two quiet buttons at the top (my call).
    static let linkGap: CGFloat = 24
    /// More's sheet: its first row's top (my call). Its line is the open screen's own (`MoreSheet`).
    static let moreRowBelow: CGFloat = 70
}
