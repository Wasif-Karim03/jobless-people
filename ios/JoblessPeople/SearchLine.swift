import SwiftUI

/// "Search notes": a line, not a box (Notes README). While there is text, "Clear" sits at the
/// right (my call; the icon set has no search or clear icon). Jobs has it too, as "Search jobs".
struct SearchLine: View {
    @Binding var query: String
    /// Held by the list, so opening a note can put the keyboard away.
    var focused: FocusState<Bool>.Binding
    var prompt = "Search notes"
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let m = NotesMetrics.self
        HStack(spacing: scale(m.whenGap)) {
            ZStack(alignment: .leading) {
                if query.isEmpty {
                    Text(prompt)
                        .textStyle(.body)
                        .foregroundStyle(daylight.color(.textFaint))
                        .lineLimit(1)
                        .accessibilityHidden(true)
                }
                TextField("", text: $query)
                    .textStyle(.body)
                    .foregroundStyle(daylight.color(.text))
                    .tint(daylight.color(.accent))
                    .textFieldStyle(.plain)
                    .focused(focused)
                    .submitLabel(.search)
                    .autocorrectionDisabled()
                    .accessibilityLabel(prompt)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if !query.isEmpty {
                QuietButton(title: "Clear") { query = "" }
                    .accessibilityLabel("Clear search")
            }
        }
        .frame(width: scale(m.width), height: scale(m.tapHeight))
    }
}
