import SwiftUI

/// The top of a page that doesn't scroll under it, as Plan's (critique #8): its band of the
/// painting, and over it the sheet's brushed edge at the band's line with flat `surface` from there
/// down. Nothing fades into the ground; the sheet covers the painting. A scrolling page has it
/// through `bandOverPage`.
struct PaintedBand: View {
    let band: SceneBand

    var body: some View {
        ZStack(alignment: .topLeading) {
            BandPainting(band: band)
            TodaySheetGround(top: band.line)
        }
        .allowsHitTesting(false)
    }
}
