import SwiftUI

/// A section with nothing to list (EmptyState README): the painting at full height, a line
/// saying what will appear, one more saying how, and the main button.
struct EmptySection: View {
    let label: String
    let title: String
    let headline: String
    let how: String
    let button: String
    let active: AppTab
    let action: () -> Void
    /// A link at the title's height, as on a full section (Habits: Settings).
    var corner: SectionAction?
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let margin = SectionMetrics.margin
        ZStack(alignment: .topLeading) {
            PaperGround(.bg)
            PaintingWide()
            SectionHeading(label: label, title: title)
            if let corner {
                let margin = SectionMetrics.margin
                SectionActionLink(action: corner)
                    .frame(width: scale(DesignScale.designWidth - 2 * margin), alignment: .trailing)
                    .place(margin, SectionMetrics.actionY, scale)
            }
            VStack(alignment: .leading, spacing: 0) {
                Text(headline)
                    .textStyle(.title2)
                    .foregroundStyle(daylight.color(.text))
                    .lineLimit(1)
                Text(how)
                    .textStyle(.body)
                    .foregroundStyle(daylight.color(.textMuted))
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.top, scale(EmptySectionMetrics.howGap))
                MainButton(title: button, action: action)
                    .padding(.top, scale(EmptySectionMetrics.buttonGap))
            }
            .frame(width: scale(DesignScale.designWidth - 2 * margin), alignment: .leading)
            .place(margin, EmptySectionMetrics.headlineY, scale)
            Dock(active: active)
        }
        .ignoresSafeArea()
        .reportsSheetLine(EmptySectionMetrics.sheetLine, of: active)
    }
}
