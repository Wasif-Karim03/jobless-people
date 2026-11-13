import SwiftUI

/// A section's label on a Settings page: `label` in `text-faint`.
struct SettingsLabel: View {
    let words: String
    @Environment(\.daylight) private var daylight

    init(_ words: String) { self.words = words }

    var body: some View {
        Text(words.uppercased())
            .textStyle(.label)
            .foregroundStyle(daylight.color(.textFaint))
            .accessibilityAddTraits(.isHeader)
    }
}
