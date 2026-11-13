import SwiftUI

/// Gives a screen its width factor, from the root view's width, and its look.
struct ScreenFrame<Content: View>: View {
    let daylight: Daylight
    @ViewBuilder let content: Content

    var body: some View {
        GeometryReader { geo in
            content
                .environment(\.designScale, DesignScale(screen: geo.size))
                .environment(\.daylight, daylight)
                .task(id: geo.size.width) { TypeSpec.warmFonts(factor: DesignScale(screen: geo.size).factor) }
        }
        .ignoresSafeArea()
        // Only steers the status bar and system parts; every color comes from the tokens.
        .preferredColorScheme(daylight.look == .evening ? .dark : .light)
    }
}
