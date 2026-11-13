import SwiftUI

/// A section's label in `accent` at `labelY` (62 unless it's on a sheet) and its name in `title-1`
/// 18 under it.
struct SectionHeading: View {
    /// `nil` on first run's screens, which have no label.
    let label: String?
    let title: String
    var labelY = SectionMetrics.labelY
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        ZStack(alignment: .topLeading) {
            if let label {
                Text(label)
                    .textStyle(.label)
                    .foregroundStyle(daylight.color(.accent))
                    .place(SectionMetrics.margin, labelY, scale)
            }
            Text(title)
                .textStyle(.title1)
                .foregroundStyle(daylight.color(.text))
                .accessibilityAddTraits(.isHeader)
                .place(SectionMetrics.margin, labelY + SectionMetrics.titleY - SectionMetrics.labelY, scale)
        }
    }
}
