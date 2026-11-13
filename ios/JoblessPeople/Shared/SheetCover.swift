import SwiftUI

/// Opaque from far above the screen down to `clear` design points, fading out over `fade`: what of a
/// sheet's top is drawn over its scrolling page. With `holdsTaps`, drawn clear and only taking the
/// taps on what it covers.
struct SheetCover: View {
    let clear: CGFloat
    let fade: CGFloat
    var holdsTaps = false
    @Environment(\.designScale) private var scale

    /// Room above the top, so a cover that has ridden up, or come down with a pull, still reaches it.
    private static let above: CGFloat = 1000

    var body: some View {
        VStack(spacing: 0) {
            (holdsTaps ? Color.clear : Color.black)
                .frame(height: scale(Self.above + max(0, clear)))
                .contentShape(Rectangle())
            if !holdsTaps {
                LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom)
                    .frame(height: scale(fade))
            }
        }
        .frame(width: scale(DesignScale.designWidth))
        .offset(y: -scale(Self.above))
    }
}
