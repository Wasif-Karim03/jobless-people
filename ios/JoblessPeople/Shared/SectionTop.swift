import SwiftUI

/// The top of a section on its sheet: the label where the sheet is solid, `TodaySheetMetrics.solidBelow`
/// under its `line`, the section's name under it and its action, if it has one, at the name's right.
struct SectionTop: View {
    let label: String?
    let title: String
    var action: SectionAction?
    /// The sheet's line now, in design points.
    let line: CGFloat
    @Environment(\.designScale) private var scale

    var body: some View {
        let labelY = line + TodaySheetMetrics.solidBelow
        ZStack(alignment: .topLeading) {
            SectionHeading(label: label, title: title, labelY: labelY)
            if let action {
                let margin = SectionMetrics.margin
                SectionActionLink(action: action)
                    .frame(width: scale(DesignScale.designWidth - 2 * margin), alignment: .trailing)
                    .place(margin, labelY + SectionMetrics.actionY - SectionMetrics.labelY, scale)
            }
        }
        .frame(width: scale(DesignScale.designWidth), alignment: .topLeading)
    }
}
