import SwiftUI

/// The second tap before something goes (my call, approved with the note's Delete): "Keep" in
/// `text-muted`, then the word that removes it as a quiet button.
struct KeepOrRemove: View {
    /// "Delete note", "Remove the key".
    let remove: String
    /// What the second tap does, for VoiceOver.
    var hint = ""
    /// The removing word's colour: `accent`, or `error` for one that erases.
    var removeColor: ColorToken = .accent
    /// `false` fades the removing word and holds it still (Delete all data, until its word is typed).
    var ready = true
    let onKeep: () -> Void
    let onRemove: () -> Void
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        HStack(spacing: scale(NotePageMetrics.linkGap)) {
            Button(action: onKeep) {
                Text("Keep")
                    .textStyle(.callout, weight: 600)
                    .foregroundStyle(daylight.color(.textMuted))
                    .frame(height: scale(NotePageMetrics.tapSize))
                    .contentShape(Rectangle())
            }
            .buttonStyle(.ink(.word))
            QuietButton(title: remove, action: onRemove, color: removeColor)
                .accessibilityHint(hint)
                .opacity(ready ? 1 : JobPageMetrics.guardedOpacity)
                .disabled(!ready)
                .animation(.easeOut(duration: 0.2), value: ready)
        }
    }
}
