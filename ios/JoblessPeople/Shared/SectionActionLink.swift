import SwiftUI

/// The action's icon (`add.svg` unless it says, none for words alone) and the words in `callout` 600 `accent`, 8 apart, in a row 44 tall, right-aligned
/// 24 from the right at the title's height.
struct SectionActionLink: View {
    let action: SectionAction
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        Button(action: action.run) {
            HStack(spacing: scale(SectionMetrics.actionGap)) {
                if let icon = action.icon { Icon(name: icon, size: SectionMetrics.actionIcon) }
                Text(action.title).textStyle(.callout, weight: 600)
            }
            .foregroundStyle(daylight.color(.accent))
            .frame(height: scale(SectionMetrics.actionHeight))
            .contentShape(Rectangle())
        }
        .buttonStyle(.ink(.word))
    }
}
