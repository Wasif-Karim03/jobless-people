import SwiftUI

/// A section's or a page's band of the painting, risen to the band's top.
struct BandPainting: View {
    let band: SceneBand
    @Environment(\.designScale) private var scale

    var body: some View {
        ArtImage(art: band.cut.art)
            .offset(y: -scale(band.top))
            .allowsHitTesting(false)
    }
}
