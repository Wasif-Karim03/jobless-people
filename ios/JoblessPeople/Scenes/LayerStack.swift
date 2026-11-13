import SwiftUI

/// A painting's layers stacked back to front, each in its pose (at rest unless told otherwise),
/// in a frame the size of their cut. Drawn as one picture, so a crossfade fades the painting
/// instead of each layer through the ones in front of it.
struct LayerStack: View {
    let layers: [SceneLayer]
    let images: [String: UIImage]
    var cut = PaintingCut.wide
    var pose: (SceneLayer) -> LayerPose = { _ in LayerPose() }
    @Environment(\.designScale) private var scale

    var body: some View {
        let size = cut.art.size
        ZStack(alignment: .topLeading) {
            ForEach(layers, id: \.asset) { layer in
                if let image = images[layer.asset] {
                    PlacedLayer(layer: layer, image: image, pose: pose(layer))
                }
            }
        }
        .frame(width: scale(size.width), height: scale(size.height), alignment: .topLeading)
        .clipped()
        .compositingGroup()
    }
}
