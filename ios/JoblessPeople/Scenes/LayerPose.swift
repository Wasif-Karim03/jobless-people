import CoreGraphics

/// Where a layer is at one moment: moved, faded and stretched from its place in the painting.
struct LayerPose: Equatable, Sendable {
    var offset: CGSize = .zero
    var opacity: Double = 1
    var scaleY: Double = 1
}
