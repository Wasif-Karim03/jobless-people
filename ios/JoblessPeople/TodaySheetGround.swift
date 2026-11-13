import SwiftUI

/// Under Today's words: the sheet's brushed edge at `top` and flat `surface` from there to the
/// bottom, as the other sheets have them.
struct TodaySheetGround: View {
    /// The sheet's line, in design points.
    let top: CGFloat
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let m = SheetMetrics.self
        ZStack(alignment: .topLeading) {
            ArtImage(art: .sheetEdge)
                .paperGrained()
                .offset(x: scale(m.edgeX), y: scale(top - m.edgeAbove))
            PaperGround(.surface)
                .frame(width: scale(DesignScale.designWidth))
                .frame(maxHeight: .infinity)
                .padding(.top, scale(top + m.surfaceBelow))
        }
        .frame(width: scale(DesignScale.designWidth), alignment: .topLeading)
        .frame(maxHeight: .infinity, alignment: .top)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}
