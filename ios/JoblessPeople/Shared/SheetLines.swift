import SwiftUI

/// Where each tab's sheet line is now, in design points from the top of the screen, so More's sheet
/// opens on it and never cuts through the page (critique #10). A plain class: screens write it as
/// their sheet moves, and nothing redraws for it.
final class SheetLines {
    private var lines: [AppTab: CGFloat] = [:]

    func set(_ line: CGFloat, for tab: AppTab) { lines[tab] = line }

    /// The tab's line as last shown; `nil` before it has shown.
    func line(of tab: AppTab) -> CGFloat? { lines[tab] }
}

extension EnvironmentValues {
    @Entry var sheetLines: SheetLines? = nil
}

extension View {
    /// Keeps `tab`'s sheet line, `line` design points from the top, in `sheetLines`.
    func reportsSheetLine(_ line: CGFloat, of tab: AppTab?) -> some View {
        modifier(SheetLineReport(line: line, tab: tab))
    }
}

extension View {
    /// Keeps `tab`'s sheet line in `sheetLines` as the page under it scrolls: at `rest` design points
    /// from the top, lifted by `ride`. On the scroll view's content.
    func reportsSheetLine(rest: CGFloat, ride: ScrollRide, of tab: AppTab?, scale: DesignScale) -> some View {
        modifier(ScrollingSheetLineReport(rest: rest, ride: ride, tab: tab, scale: scale))
    }
}

private struct ScrollingSheetLineReport: ViewModifier {
    let rest: CGFloat
    let ride: ScrollRide
    let tab: AppTab?
    let scale: DesignScale
    @Environment(\.sheetLines) private var lines

    func body(content: Content) -> some View {
        content
            .reportsScroll(scale: scale) { scrolled in
                // Pulled past the top, it's still opened on the line at rest.
                if let tab { lines?.set(rest - max(0, ride.lift(scrolled: scrolled)), for: tab) }
            }
            .onAppear {
                if let tab, lines?.line(of: tab) == nil { lines?.set(rest, for: tab) }
            }
    }
}

private struct SheetLineReport: ViewModifier {
    let line: CGFloat
    let tab: AppTab?
    @Environment(\.sheetLines) private var lines

    func body(content: Content) -> some View {
        content.onChange(of: line, initial: true) {
            if let tab { lines?.set(line, for: tab) }
        }
    }
}
