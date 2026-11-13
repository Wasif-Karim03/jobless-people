import SwiftUI

/// How a layer over or under a scrolling page moves on screen as the page scrolls, in design points:
/// up with the page by `share` of each point, until it has gone `travel`; then it stays. Worked out
/// as each frame is drawn (`rides`), so scrolling runs no view's body.
nonisolated struct ScrollRide: Sendable, Equatable {
    var travel: CGFloat
    /// 1 goes with the sheet; less lags behind it, as the painting does.
    var share: CGFloat = 1
    /// Pulled down past the top, it comes down with the page; otherwise it stays.
    var followsPull = false

    /// Stays where it is.
    static let still = ScrollRide(travel: 0, share: 0)

    /// How far above its place it is once the page has scrolled `scrolled` (below it, pulled down).
    func lift(scrolled: CGFloat) -> CGFloat {
        guard scrolled >= 0 else { return followsPull ? scrolled : 0 }
        return min(scrolled, travel) * share
    }

    /// With Reduce Motion (M11): nothing comes down with a pull.
    var calm: ScrollRide {
        var ride = self
        ride.followsPull = false
        return ride
    }

    /// How much of its travel it has gone, 0 to 1.
    func gone(scrolled: CGFloat) -> CGFloat {
        travel > 0 ? min(max(0, scrolled), travel) / travel : 0
    }
}

extension View {
    /// Moves this view by `ride` as the scroll view it's in scrolls; `fading`, it fades out as it
    /// goes; with `pull`, a painting, it grows as the page is pulled past the top. It fills the scroll
    /// view's content from the top (an overlay or a background of it), so the scroll is its own top.
    func rides(_ ride: ScrollRide, scale: DesignScale, fading: Bool = false, pull: PaintingPull? = nil) -> some View {
        modifier(Riding(ride: ride, factor: scale.factor, fading: fading, pull: pull))
    }
}

/// See `rides`. Worked out as each frame is drawn (`visualEffect`), so scrolling runs no body.
private struct Riding: ViewModifier {
    let ride: ScrollRide
    let factor: CGFloat
    let fading: Bool
    let pull: PaintingPull?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.displayScale) private var displayScale

    func body(content: Content) -> some View {
        let ride = reduceMotion ? ride.calm : ride
        let pull = reduceMotion ? nil : pull
        let factor = factor
        let fading = fading
        let pixel = displayScale
        return
            content
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .visualEffect { content, geo in
                // On whole pixels: a hair off them (the scroll's own rounding) redraws a layer a
                // shade off, and a pull of a hair scales the painting.
                let scrolled = (-geo.frame(in: .scrollView).minY * pixel).rounded() / pixel / factor
                let pose = pull?.pose(pull: -scrolled) ?? .rest
                return
                    content
                    .scaleEffect(pose.scale, anchor: .top)
                    .offset(
                        y: ((scrolled - ride.lift(scrolled: scrolled) + pose.down) * factor * pixel).rounded() / pixel
                    )
                    .opacity(fading ? 1 - ride.gone(scrolled: scrolled) : 1)
            }
    }
}
