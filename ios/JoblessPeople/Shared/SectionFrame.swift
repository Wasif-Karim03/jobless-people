import SwiftUI

/// Habits, Notes and Puzzles on Plan's frame (critique #8): the section's band of the living
/// painting, the sheet's brushed edge over it, and on the sheet the label, the section's name and
/// the page, which scrolls down to the tabs. Scrolled, the sheet and its top ride up over the band
/// until it is 64 tall; then the top stays and the page goes under it (`bandOverPage`). First run's screens 2 and 3
/// use it too, with Settings' band and no tabs (verify issue 32).
struct SectionFrame<Page: View>: View {
    /// `nil` for no label (first run's screens 2 and 3).
    let label: String?
    let title: String
    /// The tab it's on; `nil` for a screen with no tabs.
    let active: AppTab?
    /// The part of the painting above the sheet.
    let band: SceneBand
    /// The page's height in design points as it's drawn: from the top of the screen, with the label
    /// at 62. On the sheet it starts lower by as much as the label does.
    let height: CGFloat
    var action: SectionAction?
    @ViewBuilder let page: Page
    @Environment(\.designScale) private var scale

    var body: some View {
        let ride = band.ride()
        ZStack(alignment: .topLeading) {
            PaperGround(.surface)
            ScrollViewReader { proxy in
                ScrollView {
                    page.frame(width: scale(DesignScale.designWidth), height: scale(height), alignment: .topLeading)
                        .environment(\.sectionScroll, proxy)
                        .padding(.top, scale(band.height - SectionMetrics.labelY))
                        .bandOverPage(band, clearBelow: SectionMetrics.headBelow, fade: TodaySheetMetrics.maskFade)
                        .overlay(alignment: .topLeading) {
                            SectionTop(label: label, title: title, action: action, line: band.line)
                                .rides(ride, scale: scale)
                        }
                        .reportsSheetLine(rest: band.line, ride: ride, of: active, scale: scale)
                }
                .scrollIndicators(.hidden)
                .plainScrollEdges()
                .scrollDismissesKeyboard(.immediately)
                .ignoresSafeArea()
            }
            if let active { Dock(active: active, ground: .surface) }
        }
        .ignoresSafeArea()
    }
}

extension EnvironmentValues {
    /// The section's scroll view, for a page that scrolls it itself (the Jobs tabs' places, M6).
    @Entry var sectionScroll: ScrollViewProxy?
}
