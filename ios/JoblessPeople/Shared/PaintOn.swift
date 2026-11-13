import SwiftUI

/// A mark painted on as far as `progress` (critique 11): it shows from the left through the
/// sheet's brushed edge turned on its side, so the paint's front is ragged rather than a straight
/// wipe, and a dab swells a little on the way. `lift` takes a mark off again.
struct PaintOn: ViewModifier {
    var progress: Double
    /// Where across the mark the paint starts, 0 to 1: a part dab already inked that far.
    var from: Double = 0
    var timing: PaintOnTiming

    func body(content: Content) -> some View {
        content
            .mask { Front(progress: progress, from: from) }
            .scaleEffect(timing.scale(at: progress))
    }

    /// Across the edge turned on its side, as shares of its width: solid ink up to `edgeSolid`,
    /// its ragged tips out to `edgeTips` (rows 215 and 114 of the image's 348; both looks alike).
    static let edgeSolid: CGFloat = 0.38
    static let edgeTips: CGFloat = 0.67
    /// The edge is as wide as the mark, so its ragged band is about a third of it (my call).
    static let edgeWidth: CGFloat = 1

    /// Where the turned edge's left side sits on a mark `width` wide. At progress 0 on a bare mark
    /// its tips end at the left edge, so nothing shows yet; on a part dab its solid ink reaches
    /// `from`, so the ink already there stays. At 1 its solid ink covers the whole mark.
    static func edgeX(progress: Double, from: Double, width: CGFloat) -> CGFloat {
        let edge = width * edgeWidth
        let start = width * CGFloat(from) - edge * (from > 0 ? edgeSolid : edgeTips)
        let end = width - edge * edgeSolid
        return start + (end - start) * CGFloat(min(1, max(0, progress)))
    }

    /// A lift: the mark shrinks a little and fades.
    static let lift = lifting(on: PaintOnTiming.lift)

    /// A lift on `animation`.
    static func lifting(on animation: Animation) -> AnyTransition {
        AnyTransition.scale(scale: PaintOnTiming.liftScale).combined(with: .opacity).animation(animation)
    }

    /// The paint's front: solid ink, then the edge turned on its side, its ink to the left.
    private struct Front: View {
        let progress: Double
        let from: Double

        var body: some View {
            // Only the edge's alpha counts, and it's the same in both looks.
            let edgeImage = Image(Art.sheetEdge.assetName(for: .morning))
            let along = Art.sheetEdge.size.width / Art.sheetEdge.size.height
            Canvas { context, size in
                let edge = size.width * PaintOn.edgeWidth
                let x = PaintOn.edgeX(progress: progress, from: from, width: size.width)
                // The solid ink runs into the edge's own solid part, so no seam shows.
                let solid = x + edge * PaintOn.edgeSolid / 2
                context.fill(
                    Path(CGRect(x: -size.width, y: -size.height, width: solid + size.width, height: size.height * 3)),
                    with: .color(.black))
                // Turned a quarter clockwise, the image's top (no ink) faces right; its middle sits on
                // the mark's middle.
                let length = edge * along
                var turned = context
                turned.translateBy(x: x + edge / 2, y: size.height / 2)
                turned.rotate(by: .degrees(90))
                turned.draw(
                    context.resolve(edgeImage), in: CGRect(x: -length / 2, y: -edge / 2, width: length, height: edge))
            }
        }
    }
}
