import SwiftUI

/// The divider under row `index`. It cycles divider-2, -3, -1 and flips every other one,
/// as the pictures do, so no two neighbors match.
struct BrushDivider: View {
    let index: Int

    static func art(for index: Int) -> Art { .divider((index + 1) % 3 + 1) }
    static func isFlipped(_ index: Int) -> Bool { index.isMultiple(of: 2) }

    var body: some View {
        ArtImage(art: Self.art(for: index))
            .scaleEffect(x: Self.isFlipped(index) ? -1 : 1, y: 1)
    }
}
