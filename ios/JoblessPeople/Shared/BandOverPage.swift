import SwiftUI

/// A sheet over a painting, on a scrolling page (critique #8): the painting and the sheet under the
/// page, and over it the painting and the sheet's top down to `clearBelow` under its `line`, the page
/// fading in over `fade` under that. The sheet rides up with the page by `sheet`, the painting by
/// `drift` (none with Reduce Motion when it's `parallax`), growing with a pull by `pull`. Laid on the scroll view's content, so it moves as each frame is drawn (`ScrollRide`),
/// and only the strip at the cover's foot is masked.
private struct BandOverPage<Painting: View>: ViewModifier {
    let line: CGFloat
    let clearBelow: CGFloat
    let fade: CGFloat
    let sheet: ScrollRide
    let drift: ScrollRide
    let parallax: Bool
    let pull: PaintingPull?
    let painting: Painting
    @Environment(\.designScale) private var scale
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        // The ground reaches the bottom of the screen however far it has ridden, under a short page too.
        let ground = TodaySheetGround(top: line)
            .frame(height: scale.screenHeight + scale(max(0, sheet.travel * sheet.share)))
        // Under the page as over it, so the painting shows through the edge's brush in the fade too.
        let drift = parallax && reduceMotion ? .still : drift
        let sheetTop = ZStack(alignment: .topLeading) {
            painting.rides(drift, scale: scale, pull: pull)
            ground.rides(sheet, scale: scale)
        }
        content
            .background(alignment: .topLeading) {
                sheetTop.accessibilityHidden(true)
            }
            .overlay(alignment: .topLeading) {
                sheetTop
                    .mask { SheetCover(clear: line + clearBelow, fade: fade).rides(sheet, scale: scale) }
                    .allowsHitTesting(false)
                // What it hides isn't tapped.
                SheetCover(clear: line + clearBelow, fade: 0, holdsTaps: true)
                    .accessibilityHidden(true)
                    .rides(sheet, scale: scale)
            }
    }
}

extension View {
    /// `painting` and a sheet whose line is at `line` at rest, over this scroll view's content: see
    /// `BandOverPage`.
    func sheetOverPage<Painting: View>(
        line: CGFloat, clearBelow: CGFloat, fade: CGFloat, sheet: ScrollRide, drift: ScrollRide = .still,
        parallax: Bool = false, pull: PaintingPull? = nil, @ViewBuilder painting: () -> Painting
    ) -> some View {
        modifier(
            BandOverPage(
                line: line, clearBelow: clearBelow, fade: fade, sheet: sheet, drift: drift, parallax: parallax,
                pull: pull, painting: painting()))
    }

    /// `band` over this scroll view's content, its sheet riding up until the band is `pinned` tall.
    func bandOverPage(
        _ band: SceneBand, clearBelow: CGFloat, fade: CGFloat, pinned: CGFloat = SceneBand.pinnedHeight
    ) -> some View {
        sheetOverPage(
            line: band.line, clearBelow: clearBelow, fade: fade, sheet: band.ride(pinned: pinned),
            drift: band.drift(pinned: pinned), parallax: true, pull: band.pull
        ) {
            BandPainting(band: band)
        }
    }
}
