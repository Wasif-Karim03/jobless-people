import CoreGraphics

/// The painted trail of one cut as a line to walk along: where its middle is, how wide it is and
/// which way it runs, by fraction of its length. 0 is the near end (bottom of the cut), 1 the far
/// end. Pure maths on `SceneLayers.trail`; nothing here draws.
nonisolated struct PathTrace: Equatable, Sendable {
    /// A place on the trail, in points of the cut.
    struct Sample: Equatable, Sendable {
        var position: CGPoint
        /// How far the painted edge is from the middle.
        var halfWidth: CGFloat
        /// Unit vector toward the far end.
        var tangent: CGVector
    }

    let points: [TrailPoint]
    /// Distance from the near end to each point.
    private let lengths: [Double]

    init(points: [TrailPoint]) {
        self.points = points
        var run = 0.0
        var lengths = [0.0]
        for (a, b) in zip(points, points.dropFirst()) {
            run += hypot(b.x - a.x, b.y - a.y)
            lengths.append(run)
        }
        self.lengths = lengths
    }

    @MainActor init(scene: Painting, cut: PaintingCut) {
        self.init(points: SceneLayers.trail(scene: scene, cut: cut))
    }

    var length: Double { lengths.last ?? 0 }

    /// The trail at `fraction` of its length (clamped to 0...1). Half-width and direction blend
    /// between the points either side, so the trail turns smoothly.
    func point(at fraction: Double) -> Sample {
        guard let first = points.first else {
            return Sample(position: .zero, halfWidth: 0, tangent: CGVector(dx: 0, dy: -1))
        }
        guard points.count > 1, length > 0 else {
            return Sample(
                position: CGPoint(x: first.x, y: first.y), halfWidth: first.halfWidth, tangent: CGVector(dx: 0, dy: -1))
        }
        let target = min(max(fraction, 0), 1) * length
        let i = segment(containing: target)
        let a = points[i]
        let b = points[i + 1]
        let span = lengths[i + 1] - lengths[i]
        let t = span > 0 ? (target - lengths[i]) / span : 0
        let from = direction(at: i)
        let to = direction(at: i + 1)
        let dx = from.dx + (to.dx - from.dx) * t
        let dy = from.dy + (to.dy - from.dy) * t
        let size = hypot(dx, dy)
        return Sample(
            position: CGPoint(x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t),
            halfWidth: a.halfWidth + (b.halfWidth - a.halfWidth) * t,
            tangent: size > 0 ? CGVector(dx: dx / size, dy: dy / size) : CGVector(dx: 0, dy: -1)
        )
    }

    /// The stretch of the trail above `edge` (a y in the cut's points, such as Today's sheet at
    /// 456), as fractions of its length. The trail climbs toward the far end, so it runs from where
    /// it crosses `edge` to 1. `nil` when none of it is above.
    func visibleRange(above edge: Double) -> ClosedRange<Double>? {
        guard let last = points.last, length > 0, last.y < edge else { return nil }
        guard let first = points.first, first.y >= edge else { return 0...1 }
        for (i, (a, b)) in zip(points, points.dropFirst()).enumerated() where b.y < edge {
            let t = a.y == b.y ? 0 : (a.y - edge) / (a.y - b.y)
            let at = lengths[i] + (lengths[i + 1] - lengths[i]) * min(max(t, 0), 1)
            return (at / length)...1
        }
        return nil
    }

    /// The `i`th of `n` places spread evenly along `range` (the whole trail by default), each in
    /// the middle of its own share, as a fraction of the trail's length.
    func spot(_ i: Int, of n: Int, in range: ClosedRange<Double> = 0...1) -> Double {
        guard n > 0 else { return range.lowerBound }
        let share = (Double(min(max(i, 0), n - 1)) + 0.5) / Double(n)
        return range.lowerBound + (range.upperBound - range.lowerBound) * share
    }

    /// The fraction of the trail's length at the point on its middle line closest to `point`.
    func nearest(to point: CGPoint) -> Double {
        guard points.count > 1, length > 0 else { return 0 }
        var best = (distance: Double.infinity, along: 0.0)
        for (i, (a, b)) in zip(points, points.dropFirst()).enumerated() {
            let dx = b.x - a.x
            let dy = b.y - a.y
            let size = dx * dx + dy * dy
            let raw = size > 0 ? ((Double(point.x) - a.x) * dx + (Double(point.y) - a.y) * dy) / size : 0
            let t = min(max(raw, 0), 1)
            let distance = hypot(Double(point.x) - (a.x + dx * t), Double(point.y) - (a.y + dy * t))
            if distance < best.distance {
                best = (distance, lengths[i] + (lengths[i + 1] - lengths[i]) * t)
            }
        }
        return best.along / length
    }

    /// The index of the segment holding a distance from the near end.
    private func segment(containing distance: Double) -> Int {
        var i = 0
        while i < points.count - 2, lengths[i + 1] < distance { i += 1 }
        return i
    }

    /// The unit direction of the trail at a point: along the line from the point before to the one
    /// after.
    private func direction(at i: Int) -> (dx: Double, dy: Double) {
        let a = points[max(i - 1, 0)]
        let b = points[min(i + 1, points.count - 1)]
        let dx = b.x - a.x
        let dy = b.y - a.y
        let size = hypot(dx, dy)
        return size > 0 ? (dx / size, dy / size) : (0, -1)
    }
}
