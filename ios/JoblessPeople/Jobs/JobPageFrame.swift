import SwiftUI

/// A page opened from Jobs (decisions §9, `look/page-top.html` D): Back, the page's name in `title2`, a word
/// at its right (a working job's state) and a line or two under it (the role, the company; "Applied Oct 3")
/// on a `surface-muted` band; the page starts under the sheet's
/// brushed edge, on `surface`, and scrolls under it (or, for a PDF, scrolls itself). Scrolled, the band
/// rides up to Back's row and its words fade. No tabs. While the keyboard is up the page ends above it,
/// and the note being written (`focus`, a view's id) scrolls to sit just over it; a scroll puts it away.
struct JobPageFrame<Page: View>: View {
    let title: String
    /// The role, or the company.
    var under: String?
    /// A second line: when a job was applied to before.
    var also: String?
    /// The word at the name's right (`callout`, muted): Preparing, Sending.
    var state: String?
    /// The name's style: `title2`, or `title1` for a question on its own page, which wraps.
    var titleStyle = TextStyle.title2
    /// A word at the band's right on Back's row (`callout` 600): a question's Unsure or Fixed.
    var mark: (words: String, color: ColorToken)?
    /// The page scrolls in the frame; `false` for a PDF, which scrolls on its own.
    var scrolls = true
    /// Room under the page, in design points: the pinned buttons'.
    var bottomRoom = NotePageMetrics.bottomRoom
    /// The id of the view being typed in.
    var focus: String?
    var onBack: () -> Void = {}
    @ViewBuilder let page: Page
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale
    @State private var keyboard: CGFloat = 0
    /// A wrapping name's height, in design points.
    @State private var titleHeight: CGFloat?
    /// Scrolled over halfway up, the band's words are gone for VoiceOver too.
    @State private var wordsGone = false

    var body: some View {
        let m = JobPageMetrics.self
        let lines = [under, also].compactMap { $0 }
        let title = titleHeight ?? titleStyle.spec.lineHeight
        let rest = m.line(under: lines.count, title: title)
        let sheet = ScrollRide(travel: max(0, rest - m.pinnedLine))
        ZStack(alignment: .topLeading) {
            PaperGround(.surfaceMuted)
            if scrolls {
                ScrollViewReader { proxy in
                    ScrollView {
                        page
                            .padding(.top, scale(rest + m.edgeRoom + (lines.isEmpty ? 0 : m.underRoom)))
                            .padding(.bottom, scale(keyboard > 0 ? m.edgeRoom : bottomRoom))
                            .frame(width: scale(DesignScale.designWidth), alignment: .topLeading)
                            .sheetOverPage(
                                line: rest, clearBelow: m.edgeRoom - NotePageMetrics.pageFade,
                                fade: NotePageMetrics.pageFade, sheet: sheet
                            ) {
                                PaperGround(.surfaceMuted).frame(height: scale.screenHeight)
                            }
                            .overlay(alignment: .topLeading) { band(rest: rest, riding: sheet) }
                            .reportsScroll(scale: scale) { scrolled in
                                let gone = sheet.gone(scrolled: scrolled) > 0.5
                                if gone != wordsGone { wordsGone = gone }
                            }
                    }
                    .scrollIndicators(.hidden)
                    // The title carried up from its row draws past the page's edge as it slides in (M4).
                    .scrollClipDisabled()
                    .plainScrollEdges()
                    .scrollDismissesKeyboard(.immediately)
                    .onChange(of: "\(keyboard > 0) \(focus ?? "")") {
                        guard keyboard > 0, let focus else { return }
                        withAnimation(.easeOut(duration: 0.25)) { proxy.scrollTo(focus, anchor: .bottom) }
                    }
                }
                .frame(height: max(0, scale.screenHeight - keyboard), alignment: .top)
                .ignoresSafeArea()
            } else {
                TodaySheetGround(top: rest)
                // It scrolls itself, from just under the edge, fading in there as a scrolled page does.
                let fades = rest + m.edgeRoom - NotePageMetrics.pageFade
                page
                    .padding(.top, scale(fades))
                    .frame(width: scale(DesignScale.designWidth), height: scale.screenHeight, alignment: .topLeading)
                    .overlay(alignment: .topLeading) {
                        ZStack(alignment: .topLeading) {
                            PaperGround(.surfaceMuted)
                            TodaySheetGround(top: rest)
                        }
                        .mask { SheetCover(clear: fades, fade: NotePageMetrics.pageFade) }
                        .allowsHitTesting(false)
                    }
                band(rest: rest, riding: nil)
            }
            back
        }
        .frame(width: scale(DesignScale.designWidth), height: scale.screenHeight, alignment: .topLeading)
        .swipesBack(onBack)
        .keyboardHeight($keyboard, screenHeight: scale.screenHeight)
        .accessibilityAddTraits(.isModal)
    }

    /// The band's words and mark; on a scrolling page they ride up with the sheet, fading as it goes.
    private func band(rest: CGFloat, riding sheet: ScrollRide?) -> some View {
        let m = JobPageMetrics.self
        return ZStack(alignment: .topLeading) {
            rides(head.accessibilityHidden(wordsGone), sheet)
            if let mark {
                rides(
                    Text(verbatim: mark.words)
                        .textStyle(.callout, weight: 600)
                        .foregroundStyle(daylight.color(mark.color))
                        .frame(
                            width: scale(JobsMetrics.width), height: scale(NotePageMetrics.tapSize),
                            alignment: .trailing
                        )
                        .place(JobsMetrics.margin, m.backY, scale),
                    sheet)
            }
        }
    }

    @ViewBuilder private func rides(_ view: some View, _ sheet: ScrollRide?) -> some View {
        if let sheet { view.rides(sheet, scale: scale, fading: true) } else { view }
    }

    private var head: some View {
        let m = JobPageMetrics.self
        return VStack(alignment: .leading, spacing: scale(m.underGap)) {
            HStack(alignment: .firstTextBaseline, spacing: scale(SpaceToken.space3.points)) {
                Text(verbatim: title)
                    .textStyle(titleStyle)
                    .foregroundStyle(daylight.color(.text))
                    .accessibilityAddTraits(.isHeader)
                    .lineLimit(wraps ? nil : 1)
                    .fixedSize(horizontal: false, vertical: wraps)
                    .onGeometryChange(for: CGFloat.self, of: \.size.height) { height in
                        if wraps { titleHeight = scale.points(of: height) }
                    }
                    .carriesName(title, face: .headline, style: titleStyle, margin: JobsMetrics.margin)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if let state {
                    Text(verbatim: state)
                        .textStyle(.callout)
                        .foregroundStyle(daylight.color(.textMuted))
                        .lineLimit(1)
                        .fixedSize()
                }
            }
            ForEach(Array([under, also].compactMap { $0 }.enumerated()), id: \.offset) { place, line in
                Text(verbatim: line)
                    .textStyle(.callout)
                    .foregroundStyle(daylight.color(.textMuted))
                    .lineLimit(1)
                    .carriesLine(under: place == 0 ? title : "", margin: JobsMetrics.margin)
            }
        }
        .frame(width: scale(JobsMetrics.width), alignment: .leading)
        .place(JobsMetrics.margin, m.titleY, scale)
    }

    /// A name in `title1` wraps over as many lines as it takes.
    private var wraps: Bool { titleStyle != .title2 }

    private var back: some View {
        let m = JobPageMetrics.self
        let n = NotePageMetrics.self
        return Button(action: onBack) {
            Icon(name: .back, size: n.icon)
                .foregroundStyle(daylight.color(.text))
                .frame(width: scale(n.tapSize), height: scale(n.tapSize))
                .contentShape(Rectangle())
        }
        .buttonStyle(.ink)
        .accessibilityLabel("Back")
        .place(JobsMetrics.margin - (n.tapSize - n.icon) / 2, m.backY, scale)
    }
}

/// A Jobs page's top, in design points (`look/page-top.html` D): Back's row 52 to 96, the name 6 under
/// it, each line under the name 4 lower, the band 22 under the last; the page 14 under the band's edge.
enum JobPageMetrics {
    static let personGap: CGFloat = 2
    static let backY: CGFloat = 52
    static let backBottom = backY + NotePageMetrics.tapSize
    static let titleY = backBottom + 6
    static let underGap = SpaceToken.space1.points
    static let bandBelow: CGFloat = 22
    static let edgeRoom: CGFloat = 14
    /// Under a line under the name the page starts 4.5 lower (measured on `look/full/app` and `std`).
    static let underRoom: CGFloat = 4.5
    /// Scrolled, the band stops 8 under Back's row.
    static let pinnedLine = backBottom + SpaceToken.space2.points

    /// The band's edge at rest: under the name (one `title2` line unless measured), or under the lines
    /// under it.
    static func line(under lines: Int, title: CGFloat = TextStyle.title2.spec.lineHeight) -> CGFloat {
        let below = CGFloat(lines) * (underGap + TextStyle.callout.spec.lineHeight)
        return titleY + title + below + bandBelow
    }
}
