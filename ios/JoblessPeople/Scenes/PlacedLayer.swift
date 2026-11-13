import SwiftUI

/// One layer at its place in the painting, moved, faded and stretched by its pose.
struct PlacedLayer: View {
    let layer: SceneLayer
    let image: UIImage
    var pose = LayerPose()
    @Environment(\.designScale) private var scale

    var body: some View {
        Image(uiImage: image)
            .resizable()
            .interpolation(.high)
            .frame(width: scale(layer.frame.width), height: scale(layer.frame.height))
            .scaleEffect(x: 1, y: pose.scaleY, anchor: layer.anchor)
            .opacity(pose.opacity)
            .offset(x: scale(layer.frame.minX + pose.offset.width), y: scale(layer.frame.minY + pose.offset.height))
    }
}
