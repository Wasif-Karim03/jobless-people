import SwiftUI

/// The day's wide painting at the top, its last 50 points fading into the page.
struct PaintingWide: View {
    var body: some View {
        ArtImage(art: .paintingWide)
            .mask {
                LinearGradient(
                    stops: [
                        .init(color: .black, location: TodayMetrics.paintingFadeStart / Art.paintingWide.size.height),
                        .init(color: .clear, location: 1),
                    ], startPoint: .top, endPoint: .bottom)
            }
    }
}
