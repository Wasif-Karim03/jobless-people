import SwiftUI

/// The frame of Morrow's two pages (a conversation, the Conversations list), as a Settings sub-page
/// has it: the painted band, Back over it, the title in `title-1` where the section name sits (no
/// label), and the page scrolling under it. The tabs are docked below; the field, when a page has
/// one, is its `foot`, and the page fades out above it.
struct MorrowPageFrame<Trailing: View, Content: View, Foot: View>: View {
    let title: String
    var onBack: () -> Void = {}
    /// Room under the page's last words: the field and its fade, or the tabs.
    var endRoom: CGFloat = 0
    /// The field's top on the screen, in screen points; `nil` when the page has none.
    var writeTop: CGFloat?
    /// Opens scrolled to the end, and again each time this changes.
    var follow: String?
    /// Opens with this in the middle in place of the end (the steps a job waits on).
    var jump: String?
    /// Shows the three lines at the top right, opening this.
    var onMenu: (() -> Void)?
    /// A line under the title, over the page's top like the title.
    var under: AnyView?
    /// While the keyboard is up the page ends above it, and `focus` (a view's id) scrolls to sit just
    /// over it (Your answers, a row being changed).
    var keyboard: CGFloat = 0
    var focus: String?
    @ViewBuilder var trailing: Trailing
    @ViewBuilder var content: Content
    @ViewBuilder var foot: Foot
    @State private var jumped = false
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    private static var end: String { "end" }

    var body: some View {
        let p = BandPageMetrics.self
        let band = SceneBand.settings
        ZStack(alignment: .topLeading) {
            PaperGround(.surface)
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        content
                            .padding(.leading, scale(SectionMetrics.margin))
                            .padding(.top, scale(SceneBand.settings.line + p.contentBelow))
                        Color.clear.frame(height: endRoom).id(Self.end)
                    }
                    .frame(width: scale(DesignScale.designWidth), alignment: .topLeading)
                    .bandOverPage(
                        band, clearBelow: p.contentBelow - TodaySheetMetrics.maskFade, fade: TodaySheetMetrics.maskFade,
                        pinned: p.pinnedHeight
                    )
                    .overlay(alignment: .topLeading) {
                        titles(line: band.line).rides(band.ride(pinned: p.pinnedHeight), scale: scale)
                    }
                }
                .scrollIndicators(.hidden)
                .plainScrollEdges()
                .scrollDismissesKeyboard(.interactively)
                .frame(
                    width: scale(DesignScale.designWidth),
                    height: keyboard > 0 ? max(0, scale.screenHeight - keyboard) : nil
                )
                .ignoresSafeArea()
                .onAppear {
                    if let jump {
                        proxy.scrollTo(jump, anchor: .center)
                    } else if follow != nil {
                        proxy.scrollTo(Self.end, anchor: .bottom)
                    }
                }
                .onChange(of: follow) { if follow != nil { toEnd(proxy) } }
                .onChange(of: "\(keyboard > 0) \(focus ?? "")") {
                    guard keyboard > 0, let focus else { return }
                    withAnimation(.easeOut(duration: 0.25)) { proxy.scrollTo(focus, anchor: .bottom) }
                }
                // With the keyboard up the page has grown by its height: the end shows above the field.
                // Opened on a jump, the first settle goes there instead.
                .task(id: writeTop) {
                    guard follow != nil || jump != nil else { return }
                    try? await Task.sleep(for: .milliseconds(300))
                    guard !Task.isCancelled else { return }
                    if let jump, !jumped {
                        jumped = true
                        withAnimation(.easeOut(duration: 0.3)) { proxy.scrollTo(jump, anchor: .center) }
                    } else if follow != nil {
                        toEnd(proxy)
                    }
                }
            }
            overWriting
            back
            if let onMenu { MenuButton(action: onMenu) }
            foot
        }
        .frame(width: scale(DesignScale.designWidth), height: scale.screenHeight, alignment: .topLeading)
        .swipesBack(onBack)
        .ignoresSafeArea()
    }

    /// The title, one line with an ellipsis, and what sits at the right of its line.
    private var titleRow: some View {
        HStack(spacing: scale(SpaceToken.space3.points)) {
            Text(title)
                .textStyle(.title1)
                .foregroundStyle(daylight.color(.text))
                .lineLimit(1)
                .truncationMode(.tail)
                .accessibilityAddTraits(.isHeader)
                .frame(maxWidth: .infinity, alignment: .leading)
            trailing
        }
        .frame(width: scale(AgentMetrics.width), height: scale(TextStyle.title1.spec.lineHeight))
    }

    /// The title and the line under it, on the sheet under its `line`.
    private func titles(line: CGFloat) -> some View {
        let p = BandPageMetrics.self
        return ZStack(alignment: .topLeading) {
            titleRow.place(SectionMetrics.margin, line + p.labelBelow, scale)
            if let under {
                under.place(
                    SectionMetrics.margin,
                    line + p.labelBelow + TextStyle.title1.spec.lineHeight + MorrowMetrics.underGap,
                    scale)
            }
        }
    }

    /// The page fades out over 24 from 36 above the field, so the words go under it: the ground is
    /// drawn over the page there, from the field down.
    @ViewBuilder private var overWriting: some View {
        if let writeTop {
            let m = MorrowMetrics.self
            let top = max(0, writeTop - scale(m.groundAbove))
            PaperGround(.surface)
                .mask {
                    VStack(spacing: 0) {
                        LinearGradient(colors: [.clear, .black], startPoint: .top, endPoint: .bottom)
                            .frame(height: scale(m.groundFade))
                        Color.black
                    }
                }
                .frame(width: scale(DesignScale.designWidth), height: max(0, scale.screenHeight - top))
                .offset(y: top)
                .allowsHitTesting(false)
                .accessibilityHidden(true)
        }
    }

    /// Back, on the band at the top left.
    private var back: some View {
        let m = NotePageMetrics.self
        let inset = (m.tapSize - m.icon) / 2
        return Button(action: onBack) {
            Icon(name: .back, size: m.icon)
                .foregroundStyle(daylight.color(.text))
                .frame(width: scale(m.tapSize), height: scale(m.tapSize))
                .contentShape(Rectangle())
        }
        .buttonStyle(.ink)
        .accessibilityLabel("Back")
        .place(m.backX - inset, m.rowY - inset, scale)
    }

    private func toEnd(_ proxy: ScrollViewProxy) {
        withAnimation(.easeOut(duration: 0.3)) { proxy.scrollTo(Self.end, anchor: .bottom) }
    }
}
