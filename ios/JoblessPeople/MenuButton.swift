import SwiftUI

/// The three lines at the top right, over the painting or the band: three round strokes in `text`,
/// 24 in a 44 box, level with Back. It opens Morrow's Settings. (`more.svg` is the More tab's mark, not
/// three lines, so they are drawn here until the set has them.)
struct MenuButton: View {
    var action: () -> Void = {}
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let m = NotePageMetrics.self
        let inset = (m.tapSize - m.icon) / 2
        Button(action: action) {
            MenuLines()
                .frame(width: scale(m.icon), height: scale(m.icon))
                .foregroundStyle(daylight.color(.text))
                .frame(width: scale(m.tapSize), height: scale(m.tapSize))
                .contentShape(Rectangle())
        }
        .buttonStyle(.ink)
        .accessibilityLabel("Menu")
        .place(DesignScale.designWidth - MorrowMetrics.linkMargin - m.icon - inset, m.rowY - inset, scale)
    }
}

/// Three strokes, 18 wide and 2 thick, 6 apart, centred in a 24 box.
private nonisolated struct MenuLines: Shape {
    func path(in rect: CGRect) -> Path {
        let unit = rect.width / 24
        var path = Path()
        for row in [-1.0, 0, 1] {
            let y = rect.midY + row * 6 * unit
            path.move(to: CGPoint(x: rect.midX - 9 * unit, y: y))
            path.addLine(to: CGPoint(x: rect.midX + 9 * unit, y: y))
        }
        return path.strokedPath(StrokeStyle(lineWidth: 2 * unit, lineCap: .round))
    }
}
