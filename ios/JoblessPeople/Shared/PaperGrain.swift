import SwiftUI

/// The paper's tooth (brand book, "Paper"): one seamless tile repeated over a ground, about 3% either
/// way in Light and 1.5% in Evening (verify issue 35), so the page averages the ground's own colour.
/// Laid in the ground, which doesn't scroll, and never over a painting.
struct PaperGrain: View {
    @Environment(\.daylight) private var daylight
    @Environment(\.paperGrainShown) private var shown

    var body: some View {
        if shown {
            Image(Art.paperGrain.assetName(for: daylight))
                .resizable(resizingMode: .tile)
                .allowsHitTesting(false)
                .accessibilityHidden(true)
        }
    }
}

/// A ground colour with the paper's tooth over it.
struct PaperGround: View {
    let token: ColorToken
    @Environment(\.daylight) private var daylight

    init(_ token: ColorToken) { self.token = token }

    var body: some View {
        daylight.color(token).overlay { PaperGrain() }
    }
}

extension View {
    /// The tooth over this view's own paint: for the brushed sheet edges, so the sheet's grain doesn't
    /// stop at its flat part.
    func paperGrained() -> some View {
        overlay { PaperGrain().mask { self } }
    }
}

extension EnvironmentValues {
    /// Off only in snapshot tests, where the grain would triple every image for nothing.
    @Entry var paperGrainShown = true
}
