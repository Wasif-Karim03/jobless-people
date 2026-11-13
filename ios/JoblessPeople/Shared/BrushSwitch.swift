import SwiftUI

/// A short pass of the brush with a round dab: right and `accent` for on, left and `switch-off`
/// for off (Controls README). Drawn only; the row around it is what you tap. The two images
/// crossfade, so the dab doesn't slide as the README describes (open.md).
struct BrushSwitch: View {
    let isOn: Bool
    @Environment(\.designScale) private var scale

    /// The inks `switch-off-*.png` is painted in (`gen_controls.py`): the pass, at 3:1 on every
    /// ground in both looks and in Light a step lighter than `border-strong` (verify issue 34), and
    /// the dab on it.
    nonisolated static let offPass = ColorToken.switchOff
    nonisolated static let offDab = ColorToken.surface

    var body: some View {
        ZStack {
            ArtImage(art: .switchOff).opacity(isOn ? 0 : 1)
            ArtImage(art: .switchOn).opacity(isOn ? 1 : 0)
        }
        // The images are 54 × 32: the 46 × 24 switch with 4 clear on every side.
        .frame(width: scale(FirstRunMetrics.switchBox.width), height: scale(FirstRunMetrics.switchBox.height))
        .feel(.switchLands, trigger: isOn)
    }
}
