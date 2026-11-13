import SwiftUI

/// New, In progress, Ready and Applied as four brush tabs in one row under Search jobs (decisions §9,
/// `look/tabsdrawn.html`): the open one a pass of `accent` with its word in on-accent, the others a soft
/// pass with their words in accent. While something needs him, a warning dab sits on In progress. Opened,
/// a tab's pass paints in toward where the move goes while the one left dries back (M6).
nonisolated protocol JobsPageTab: CaseIterable, Hashable {
    var title: String { get }
    var brush: Int { get }
    var attentionTab: Bool { get }
}
extension JobsTab: JobsPageTab {
    var brush: Int { switch self { case .new: 1; case .inProgress: 2; case .ready: 3; case .applied: 4 } }
    var attentionTab: Bool { self == .inProgress }
}
struct JobsTabs<Tab: JobsPageTab>: View {
    let open: Tab
    /// The tab left last.
    var from: Tab?
    var needsYou = false
    var firstTitle: String? = nil
    var titles: [Tab: String] = [:]
    let onSelect: (Tab) -> Void
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        if Array(Tab.allCases).count > 4 {
            ScrollViewReader { proxy in
                ScrollView(.horizontal) { buttons }.scrollIndicators(.hidden)
                    .onChange(of: open) { _, value in withAnimation { proxy.scrollTo(value, anchor: .center) } }
                    .onAppear { proxy.scrollTo(open, anchor: .center) }
            }.frame(width: scale(JobsMetrics.width), height: scale(JobsMetrics.tabHeight))
        } else { buttons }
    }
    @ViewBuilder private var buttons: some View {
        let m = JobsMetrics.self
        HStack(spacing: scale(m.tabGap)) {
            ForEach(Array(Array(Tab.allCases).enumerated()), id: \.element) { place, tab in
                let on = tab == open
                let art = Art.jobsTab(tab.brush)
                Button {
                    onSelect(tab)
                } label: {
                    ZStack(alignment: .topLeading) {
                        // Under the pass only while it paints in.
                        SoftPass(art: art)
                            .opacity(on ? 0 : 1)
                            .animation(
                                on && !reduceMotion ? .linear(duration: 0).delay(JobsPagerMotion.paint) : nil, value: on
                            )
                        pass(art, on: on, of: tab)
                        Text(titles[tab] ?? (place == 0 ? firstTitle ?? tab.title : tab.title))
                            .textStyle(.callout, weight: 600)
                            .foregroundStyle(daylight.color(on ? .onAccent : .accent))
                            .animation(.easeOut(duration: JobsPagerMotion.paint), value: on)
                            .lineLimit(1)
                            .fixedSize()
                            // The brush runs dry over its last 11: the word sits 3 left of the middle.
                            .offset(x: -scale(m.tabWordShift))
                            .frame(width: scale(art.size.width), height: scale(art.size.height))
                        if tab.attentionTab && needsYou {
                            Image(Art.dayDone(1).assetName(for: daylight))
                                .resizable()
                                .renderingMode(.template)
                                .foregroundStyle(daylight.color(.warning))
                                .frame(width: scale(m.dab), height: scale(m.dab))
                                .offset(x: scale(art.size.width - m.dabRight - m.dab), y: -scale(m.dabAbove))
                                .accessibilityHidden(true)
                        }
                    }
                    .frame(width: scale(art.size.width), height: scale(art.size.height), alignment: .topLeading)
                    .contentShape(Rectangle())
                }
                .id(tab)
                .buttonStyle(.ink)
                .accessibilityLabel(tab.attentionTab && needsYou ? "In progress, something needs you" : (titles[tab] ?? (place == 0 ? firstTitle ?? tab.title : tab.title)))
                .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
            }
        }
    }

    /// The open tab's pass of accent: painted in from the side the move comes from, or the one left
    /// drying back to its soft pass; with Reduce Motion, a fade.
    private func pass(_ art: Art, on: Bool, of tab: Tab) -> some View {
        let width = scale(art.size.width)
        let tabs = Array(Tab.allCases)
        let rightward = (tabs.firstIndex(of: open) ?? 0) > (from.flatMap { tabs.firstIndex(of: $0) } ?? 0)
        let painted = on || tab == from || reduceMotion
        return ArtImage(art: art)
            .mask(alignment: rightward ? .leading : .trailing) {
                Rectangle()
                    .frame(width: painted ? width : 0)
                    .animation(on && !reduceMotion ? .easeOut(duration: JobsPagerMotion.paint) : nil, value: on)
            }
            .opacity(on ? 1 : 0)
            .animation(on && !reduceMotion ? nil : .easeOut(duration: JobsPagerMotion.paint), value: on)
    }
}
