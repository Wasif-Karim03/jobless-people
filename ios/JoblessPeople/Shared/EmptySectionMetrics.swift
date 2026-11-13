import CoreGraphics

/// The empty screen (EmptyState README): words at 408, the how line 8 below, the button 32 below that.
enum EmptySectionMetrics {
    static let headlineY: CGFloat = 408
    static let howGap: CGFloat = 8
    static let buttonGap: CGFloat = 32
    /// The screen has no sheet: More's opens with its line as far above the words as a sheet's
    /// words sit under its line, so it covers them whole (my call).
    static let sheetLine = headlineY - TodaySheetMetrics.contentInset
}
