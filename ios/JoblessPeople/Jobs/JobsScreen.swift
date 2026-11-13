import SwiftData
import SwiftUI

/// Jobs (decisions §1–§10): Search jobs on top, the four tabs a job moves through left to right, and the
/// open tab's sections; with a search, every tab's matches instead. The computer does the work; the phone
/// shows where each job stands and sends the taps. New's two sections start folded and open in place. In
/// New, Prepare N stays pinned above the tabs while jobs are ticked. Not paired, the empty screen.
struct JobsScreen: View {
    let jobs: JobsModel
    @Binding var tab: JobsTab
    /// A job's page.
    var onOpen: (Int) -> Void = { _ in }
    /// Dropped or Closed.
    var onFold: (JobsSection.Fold) -> Void = { _ in }
    var onPair: () -> Void = {}
    @FocusState private var searching: Bool
    /// The section a tap is opening or folding, while it moves.
    @State private var turning: JobsSection.Kind?
    /// How the rows of a tab go (M9).
    @State private var going = RowGoing()
    /// The tab being left while the lists slide (M6): the page keeps room for both.
    @State private var sliding: JobsTab?
    @State private var swipe = JobsPagerSwipe()
    @GestureState private var swipeHeld = false
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.rowFrames) private var rowFrames

    var body: some View {
        if jobs.paired {
            let prepare = prepareCount
            let room = prepare > 0 ? Self.pinnedRoom : SectionMetrics.bottomRoom
            let layouts =
                jobs.search.isEmpty
                ? Dictionary(uniqueKeysWithValues: JobsTab.allCases.map { ($0, layout(of: $0)) }) : [:]
            let layout = jobs.search.isEmpty ? layouts[tab] ?? layout(of: tab) : searchLayout
            let bottom = max(layout.bottom, sliding.flatMap { layouts[$0]?.bottom } ?? 0)
            SectionFrame(label: nil, title: "Jobs", active: .jobs, band: .jobs, height: bottom + room) {
                page(layout, tabs: layouts, room: room)
            }
            .overlay(alignment: .topLeading) { prepareRises(prepare) }
            .simultaneousGesture(
                DragGesture(minimumDistance: scale(PageMotionMetrics.minimumDistance), coordinateSpace: .global)
                    .updating($swipeHeld) { _, held, _ in held = true }
                    .onChanged { if jobs.search.isEmpty { swipe.follow($0) } }
                    .onEnded { swipe.end($0) },
                isEnabled: jobs.search.isEmpty)
            .onChange(of: swipeHeld) { _, held in if !held { swipe.cancel() } }
        } else {
            EmptySection(
                label: "Not paired yet", title: "Jobs", headline: "Jobs run on your computer",
                how: "Pair it in Settings.", button: "Pair your computer", active: .jobs, action: onPair)
        }
    }

    /// Room under the list for Prepare N and its fade.
    static let pinnedRoom = DesignScale.designHeight - JobsMetrics.pinnedTop + JobsMetrics.pinnedFade

    private func third(_ job: JobsList.Job, _ kind: JobsSection.Kind) -> String? {
        JobsRowWords.third(job, in: kind, live: jobs.live(job))
    }

    private var searchLayout: JobsListLayout {
        .search(jobs.search, results: jobs.results, ticked: jobs.ticked, third: third)
    }

    private func layout(of tab: JobsTab) -> JobsListLayout {
        .tab(
            tab, sections: jobs.sections(of: tab), folds: jobs.folds(of: tab), lines: lines(of: tab),
            opened: jobs.opened, ticked: jobs.ticked, third: third)
    }

    /// The lines under a tab: a refused tap, the computer off (In progress), the new rule (Ready).
    private func lines(of tab: JobsTab) -> [JobsListLayout.Line] {
        var lines: [JobsListLayout.Line] = []
        if let notice = jobs.notice { lines.append(.notice(notice)) }
        if tab == .inProgress && jobs.computerOff { lines.append(.off) }
        if tab == .ready && jobs.ruleCount > 0 { lines.append(.rule(jobs.ruleCount)) }
        return lines
    }

    /// Prepare N shows in New, and over a search, while jobs are ticked.
    private var prepareCount: Int {
        guard tab == .new || !jobs.search.isEmpty else { return 0 }
        return jobs.tickedToPrepare.count
    }

    /// Search jobs on top; under it the tabs and their lists side by side, or a search's matches.
    private func page(_ layout: JobsListLayout, tabs: [JobsTab: JobsListLayout], room: CGFloat) -> some View {
        let m = JobsMetrics.self
        let searchAbove = (NotesMetrics.tapHeight - TextStyle.body.spec.lineHeight) / 2
        return ZStack(alignment: .topLeading) {
            SearchLine(query: Bindable(jobs).query, focused: $searching, prompt: "Search jobs")
                .place(m.margin, m.searchY - searchAbove, scale)
            ArtImage(art: .divider(3)).place(m.margin, m.searchDividerY, scale)
            if jobs.search.isEmpty {
                JobsPager(
                    tab: $tab, leaving: $sliding, needsYou: jobs.needsYou,
                    top: SceneBand.jobs.height - SectionMetrics.labelY,
                    height: { (tabs[$0]?.bottom ?? 0) + room }, swipe: swipe
                ) { tab, range in
                    let placed = tabs[tab]?.pieces ?? []
                    let ids = placed.compactMap(\.piece.job)
                    pieces(placed, in: range, of: tab).listMoves(ids, reduceMotion: reduceMotion)
                        .onChange(of: ids, initial: true) { _, ids in going.shown[tab] = Set(ids) }
                }
            } else {
                pieces(layout.pieces, in: nil)
            }
        }
    }

    /// A list's pieces, only those starting inside `range` when there's one (S5): a tab's list when
    /// there's a range, a search's matches when not.
    private func pieces(_ pieces: [JobsListLayout.Placed], in range: ClosedRange<CGFloat>?, of tab: JobsTab? = nil)
        -> some View
    {
        ZStack(alignment: .topLeading) {
            ForEach(pieces.filter { range?.contains($0.y) ?? true }) { placed in
                piece(placed.piece).place(JobsMetrics.margin, placed.y, scale)
                    .glides(placed.y, how: going, reduceMotion: reduceMotion)
                    .transition(transition(placed.piece, in: tab))
            }
        }
    }

    @ViewBuilder private func piece(_ piece: JobsListLayout.Piece) -> some View {
        switch piece {
        case .line(let line):
            lineView(line)
        case .heading(let title, let count, let kind, let allTicked):
            JobsHeading(
                title: title, count: count, allTicked: kind == nil ? nil : allTicked,
                onSelectAll: { if let kind { jobs.selectAll(kind) } },
                onFold: kind.flatMap { kind in kind.folds ? { toggle(kind) } : nil }, turning: kind == turning)
        case .folded(let kind, let count, let place):
            FoldedSection(kind: kind, count: count, divider: place, turning: kind == turning) { toggle(kind) }
        case .row(let job, let kind, let third, let tick, let place):
            JobRow(
                company: job.company, role: job.role, third: third,
                right: JobsRowWords.right(job, in: kind, today: jobs.now, calendar: jobs.calendar), tick: tick,
                divider: place, onOpen: { open(job) }, onTick: { jobs.toggleTick(job.num) })
        case .fold(let fold, let count, let place):
            FoldRow(title: fold.title, right: "\(count)", divider: place) { onFold(fold) }
        case .empty(let words):
            Text(verbatim: words)
                .textStyle(.body)
                .foregroundStyle(daylight.color(.textMuted))
                .frame(width: scale(JobsMetrics.width), alignment: .leading)
        }
    }

    @ViewBuilder private func lineView(_ line: JobsListLayout.Line) -> some View {
        let width = scale(JobsMetrics.width)
        switch line {
        case .off:
            Text(verbatim: line.words)
                .textStyle(.body)
                .foregroundStyle(daylight.color(.textMuted))
                .lineLimit(1)
                .minimumScaleFactor(0.9)
                .frame(width: width, alignment: .leading)
        case .rule:
            HStack(alignment: .top, spacing: scale(SpaceToken.space4.points)) {
                Text(verbatim: line.words)
                    .textStyle(.body)
                    .foregroundStyle(daylight.color(.textMuted))
                    .lineLimit(2)
                    .frame(maxWidth: .infinity, alignment: .leading)
                QuietButton(title: "Fix them", action: jobs.fixThem)
                    .frame(height: scale(TextStyle.body.spec.lineHeight))
                    .accessibilityHint("Sends the ready ones back to be fixed by the new rule")
            }
            .frame(width: width, height: scale(line.height), alignment: .topLeading)
        case .notice:
            Text(verbatim: line.words)
                .textStyle(.callout)
                .foregroundStyle(daylight.color(.error))
                .frame(width: width, height: scale(line.height), alignment: .topLeading)
        }
    }

    /// Prepare N rises from behind the tabs on Settle with the first tick and sinks behind them on Leave
    /// after the last, or after Prepare (M8); with Reduce Motion it fades.
    private func prepareRises(_ count: Int) -> some View {
        let m = JobsMetrics.self
        let shown = count > 0
        return ZStack(alignment: .topLeading) {
            if shown {
                pinned(count)
                    .transition(
                        reduceMotion ? .opacity : .offset(y: scale(DockMetrics.top - m.pinnedTop + m.pinnedFade)))
            }
        }
        .frame(maxWidth: .infinity, maxHeight: scale.fromBottom(DockMetrics.top), alignment: .topLeading)
        .clipped()
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .ignoresSafeArea()
        .animation((shown ? MotionToken.settle : .leave).animation(reduceMotion: reduceMotion), value: shown)
    }

    /// Prepare N over a fade of the page, 12 above the tabs.
    private func pinned(_ count: Int) -> some View {
        let m = JobsMetrics.self
        let width = scale(DesignScale.designWidth)
        return ZStack(alignment: .topLeading) {
            PaperGround(.surface)
                .mask { LinearGradient(colors: [.clear, .black], startPoint: .top, endPoint: .bottom) }
                .frame(width: width, height: scale(m.pinnedFade))
                .offset(y: scale.fromBottom(m.pinnedTop - m.pinnedFade))
                .allowsHitTesting(false)
            PaperGround(.surface)
                .frame(width: width, height: scale(DockMetrics.top - m.pinnedTop))
                .offset(y: scale.fromBottom(m.pinnedTop))
            MainButton(title: "Prepare \(count)", action: prepare)
                .rolls(count)
                .offset(x: scale(m.margin), y: scale.fromBottom(m.pinnedTop))
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .ignoresSafeArea()
    }

    /// A section's rows rise in one by one as it opens and fade as it folds; its heading and folded row
    /// crossfade (M5). In a tab, a row whose job moves on slides off to the right, or back in (M9).
    private func transition(_ piece: JobsListLayout.Piece, in tab: JobsTab?) -> AnyTransition {
        guard case .row(let job, let kind, _, _, let place) = piece else { return .opacity }
        guard let tab else { return FoldMotion.row(place, scale: scale, reduceMotion: reduceMotion) }
        // A row coming into the drawn part of the list as it scrolls just shows.
        let comes =
            kind == turning
            ? FoldMotion.rises(place, scale: scale, reduceMotion: reduceMotion)
            : going.comes(job.num, to: tab)
                ? ListMotion.slidesIn(width: scale(DesignScale.designWidth), reduceMotion: reduceMotion) : .identity
        return .asymmetric(insertion: comes, removal: ListMotion.goes(job.num, how: going))
    }

    private func toggle(_ kind: JobsSection.Kind) {
        let opening = !jobs.opened.contains(kind)
        turning = kind
        going.folding = true
        withAnimation(
            FoldMotion.animation(opening: opening, reduceMotion: reduceMotion), completionCriteria: .logicallyComplete
        ) {
            jobs.toggleOpen(kind)
        } completion: {
            if turning == kind {
                turning = nil
                going.folding = false
            }
        }
    }

    /// Prepare N: the ticked jobs slide off one after another from the top (M9).
    private func prepare() {
        going.prepared = layout(of: .new).pieces.compactMap { $0.piece.tick == true ? $0.piece.job : nil }
        jobs.prepareTicked()
    }

    /// Opening a job puts the keyboard away.
    private func open(_ job: JobsList.Job) {
        searching = false
        rowFrames?.tap("job-\(job.company)-\(job.role)", words: job.company)
        onOpen(job.num)
    }
}

#if DEBUG
    private struct JobsPreview: View {
        let tab: JobsTab
        @State private var container = try? AppStore.container(inMemory: true)

        var body: some View {
            if let context = container?.mainContext {
                JobsScreen(
                    jobs: .sample(context: context, computer: .sample(context: context), ticked: SampleJobs.ticked),
                    tab: .constant(tab))
            }
        }
    }

    #Preview("New, Light") {
        ScreenFrame(daylight: .morning) { JobsPreview(tab: .new) }
    }

    #Preview("In progress, Evening") {
        ScreenFrame(daylight: .evening) { JobsPreview(tab: .inProgress) }
    }

    #Preview("Ready, Light") {
        ScreenFrame(daylight: .morning) { JobsPreview(tab: .ready) }
    }

    #Preview("Applied, Evening") {
        ScreenFrame(daylight: .evening) { JobsPreview(tab: .applied) }
    }
#endif
