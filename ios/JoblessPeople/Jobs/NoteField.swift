import SwiftUI

/// A note being written (decisions §5, §9; `look/full/keyboard`): the words in `body` on the field line,
/// two lines tall at least and growing as they wrap, then Remember this. It takes the keyboard as it
/// opens; once the keyboard goes, `onDone` closes it. Also Now on a Fixed answer, typed into straight
/// away, where it doesn't take the keyboard by itself.
struct NoteField: View {
    @Binding var text: String
    @Binding var remember: Bool
    /// The ring's shape and the field's line.
    let id: String
    /// Faint words while it's empty ("What should change?").
    var hint: String?
    /// Takes the keyboard as it shows.
    var focusesAtOnce = true
    /// Remember this under it; none under What to change.
    var remembers = true
    /// The words' color: `accent` for his note on a question's own page.
    var tone = ColorToken.text
    var onRemove: (() -> Void)?
    var onDone: () -> Void = {}
    @FocusState private var focused: Bool
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let m = JobPageMetrics.self
        VStack(alignment: .leading, spacing: 0) {
            ZStack(alignment: .topLeading) {
                if let hint, text.isEmpty {
                    Text(verbatim: hint)
                        .textStyle(.body)
                        .foregroundStyle(daylight.color(.textFaint))
                        .accessibilityHidden(true)
                }
                TextField("", text: $text, axis: .vertical)
                    .textStyle(.body)
                    .foregroundStyle(daylight.color(tone))
                    .tint(daylight.color(.accent))
                    .textFieldStyle(.plain)
                    .textInputAutocapitalization(.sentences)
                    .focused($focused)
                    .accessibilityLabel(hint ?? "Note")
            }
            .frame(width: scale(JobsMetrics.width), alignment: .topLeading)
            .frame(minHeight: scale(m.fieldMin), alignment: .topLeading)
            .padding(.bottom, scale(m.fieldBelow))
            ArtImage(art: .fieldLine(Art.variant(for: id) % 2 + 1))
                .accessibilityHidden(true)
            if remembers {
                RememberTick(on: $remember, id: id, onRemove: onRemove)
                    .padding(.top, scale(m.tickTop))
            }
        }
        .task { if focusesAtOnce { focused = true } }
        .onChange(of: focused) { _, now in
            if !now { onDone() }
        }
    }
}
