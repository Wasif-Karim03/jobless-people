import SwiftUI

/// A brush image at its design size, scaled to the screen. A change of look crossfades.
/// Swapping to an image of another size goes through separate views: changing `art` in place
/// would stretch the outgoing image while the frame animates.
struct ArtImage: View {
    let art: Art
    /// The design asks for a few images at another size (the tab mark under a filter or a saved
    /// note); otherwise the image's own.
    var size: CGSize?
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let name = art.assetName(for: daylight)
        ZStack {
            Image(name)
                .resizable()
                .interpolation(.high)
                .id(name)
                .transition(.opacity)
        }
        .frame(width: scale((size ?? art.size).width), height: scale((size ?? art.size).height))
        .accessibilityHidden(true)
    }
}
