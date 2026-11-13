import SwiftUI

/// A text field made with the brush (Controls README): a small label, the words, and a brushed
/// line under them. No box. An empty field shows its hint in `text-faint`. A tap anywhere on its
/// 56 points (the label, the line) puts the cursor in it.
struct BrushField: View {
    let label: String
    let hint: String
    @Binding var text: String
    /// Which of the two field lines: 1 or 2.
    let line: Int
    var isFocused: FocusState<Bool>.Binding
    var submit: SubmitLabel = .next
    var onSubmit: () -> Void = {}
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let m = SheetMetrics.self
        ZStack(alignment: .topLeading) {
            Text(label)
                .textStyle(.label)
                .foregroundStyle(daylight.color(.textFaint))
                .allowsHitTesting(false)
                .accessibilityHidden(true)
            ZStack(alignment: .leading) {
                if text.isEmpty {
                    Text(hint)
                        .textStyle(.body)
                        .foregroundStyle(daylight.color(.textFaint))
                        .lineLimit(1)
                        .allowsHitTesting(false)
                        .accessibilityHidden(true)
                }
                TextField("", text: $text)
                    .textStyle(.body)
                    .foregroundStyle(daylight.color(.text))
                    .tint(daylight.color(.accent))
                    .textFieldStyle(.plain)
                    .focused(isFocused)
                    .submitLabel(submit)
                    .onSubmit(onSubmit)
                    .accessibilityLabel(label)
                    .accessibilityHint(text.isEmpty ? hint : "")
            }
            .frame(width: scale(m.fieldWidth), alignment: .leading)
            .offset(y: scale(m.wordsBelow))
            ArtImage(art: .fieldLine(line))
                .offset(y: scale(m.lineBelow))
                .allowsHitTesting(false)
        }
        .frame(width: scale(m.fieldWidth), height: scale(m.fieldHeight), alignment: .topLeading)
        .background {
            Button {
                isFocused.wrappedValue = true
            } label: {
                Color.clear.contentShape(Rectangle())
            }
            .buttonStyle(.ink(.blank))
            .accessibilityHidden(true)
        }
    }
}
