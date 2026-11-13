import SwiftUI

/// A brush image as a soft pass of `accent`: its shape in accent at low opacity, as the Jobs tabs not
/// open and the soft buttons (Deny, Not now) are drawn (Jobs decisions §9).
struct SoftPass: View {
    let art: Art
    var size: CGSize?
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    /// The approved pictures' soft pass: accent at 14% on Light, 20% on Evening.
    static func opacity(_ look: Look) -> Double { look == .evening ? 0.2 : 0.14 }

    var body: some View {
        let name = art.assetName(for: daylight)
        ZStack {
            Image(name)
                .resizable()
                .renderingMode(.template)
                .interpolation(.high)
                .foregroundStyle(daylight.color(.accent).opacity(Self.opacity(daylight.look)))
                .id(name)
                .transition(.opacity)
        }
        .frame(width: scale((size ?? art.size).width), height: scale((size ?? art.size).height))
        .accessibilityHidden(true)
    }
}
