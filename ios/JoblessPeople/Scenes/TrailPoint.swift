/// One point of a painting's trail centreline, in points of its cut (`PaintingCut`): where the
/// middle of the painted path is, and how far its edge is to either side.
nonisolated struct TrailPoint: Equatable, Sendable {
    var x: Double
    var y: Double
    var halfWidth: Double
}
