import CoreGraphics

/// Where everything on a Jobs list sits, in design points from the top of the screen (the Jobs snapshot baselines,
/// `app/AppIdea2Tests/__Snapshots__/JobsSnapshotTests/`): the lines under the tabs, each section's heading and rows
/// (New's folded until opened), the folds, or a tab's empty line; with a search, every tab's matches under its name.
/// Pure: the same pieces give the same places.
struct JobsListLayout: Equatable {
    /// A line under the tabs.
    enum Line: Equatable, Sendable {
        /// In progress while the computer is off: "Your computer is off. These go once it's on."
        case off
        /// Ready: "Your new rule applies to 3 ready ones", with Fix them.
        case rule(Int)
        /// A tap the phone refused.
        case notice(String)
    }

    enum Piece: Equatable, Sendable {
        case line(Line)
        /// A section's heading, or a tab's name over its matches; in New, with Select all (Clear once every
        /// job in it is ticked).
        case heading(title: String, count: Int, selectAll: JobsSection.Kind?, allTicked: Bool)
        /// A New section while it's folded: its name, count and what it means, in place of its heading and rows.
        case folded(JobsSection.Kind, count: Int, place: Int)
        /// A job, as its section shows it: its third line, its tick in New (`nil` elsewhere), and its place,
        /// which varies the divider.
        case row(JobsList.Job, kind: JobsSection.Kind, third: String?, tick: Bool?, place: Int)
        case fold(JobsSection.Fold, count: Int, place: Int)
        case empty(String)

        /// A row's job number.
        var job: Int? {
            if case .row(let job, _, _, _, _) = self { job.num } else { nil }
        }

        /// A row's tick, in New.
        var tick: Bool? {
            if case .row(_, _, _, let tick, _) = self { tick } else { nil }
        }
    }

    struct Placed: Equatable, Identifiable {
        let id: String
        let piece: Piece
        let y: CGFloat
    }

    var pieces: [Placed] = []
    /// The foot of the last piece.
    var bottom: CGFloat

    /// A tab: its lines, its sections, then its folds; with no section, its empty line. A section that folds
    /// shows only its folded row until it's in `opened`.
    static func tab(
        _ tab: JobsTab, sections: [JobsSection], folds: [(fold: JobsSection.Fold, count: Int)], lines: [Line],
        opened: Set<JobsSection.Kind> = [], ticked: Set<Int> = [], third: (JobsList.Job, JobsSection.Kind) -> String?
    ) -> JobsListLayout {
        let m = JobsMetrics.self
        var layout = JobsListLayout(bottom: m.tabsBottom)
        for line in lines { layout.add(.line(line), id: "line-\(line.id)", gap: m.lineGap, height: line.height) }
        if sections.isEmpty {
            layout.add(.empty(tab.empty), id: "empty", gap: m.emptyGap, height: TextStyle.body.spec.lineHeight)
        }
        var underFolded = false
        for (at, section) in sections.enumerated() {
            let underRule = if case .rule = lines.last { true } else { false }
            let gap = at > 0 ? m.headingGap : underRule ? m.afterRuleGap : m.firstHeadingGap
            if section.kind.folds && !opened.contains(section.kind) {
                // Its name where a heading's would be; a second folded one right under the first's divider.
                layout.add(
                    .folded(section.kind, count: section.jobs.count, place: at), id: "folded-\(section.kind.rawValue)",
                    gap: underFolded ? 0 : max(0, gap - m.sectionFoldTop), height: m.sectionFoldHeight)
                underFolded = true
                continue
            }
            underFolded = false
            let select = section.kind.ticks ? section.kind : nil
            layout.add(
                .heading(
                    title: section.kind.title, count: section.jobs.count, selectAll: select,
                    allTicked: section.jobs.allSatisfy { ticked.contains($0.num) }),
                id: "heading-\(section.kind.rawValue)", gap: gap, height: m.headingHeight)
            layout.add(rows: section.jobs, kind: { _ in section.kind }, ticked: ticked, third: third)
        }
        for (place, fold) in folds.enumerated() where fold.count > 0 {
            layout.add(
                .fold(fold.fold, count: fold.count, place: place), id: "fold-\(fold.fold.rawValue)",
                gap: place == 0 ? m.foldGap : 0, height: m.foldHeight)
        }
        return layout
    }

    /// A search: under each tab's name, its matches in its sections' order; else a line that none match.
    static func search(
        _ query: String, results: [(tab: JobsTab, jobs: [JobsList.Job])], ticked: Set<Int> = [],
        third: (JobsList.Job, JobsSection.Kind) -> String?
    ) -> JobsListLayout {
        let m = JobsMetrics.self
        var layout = JobsListLayout(bottom: m.searchDividerY + m.dividerHeight)
        if results.isEmpty {
            layout.add(
                .empty(noMatch(query)), id: "empty", gap: m.firstHeadingGap, height: TextStyle.body.spec.lineHeight)
        }
        for (at, result) in results.enumerated() {
            layout.add(
                .heading(title: result.tab.title, count: result.jobs.count, selectAll: nil, allTicked: false),
                id: "heading-\(result.tab.rawValue)", gap: at == 0 ? m.firstHeadingGap : m.headingGap,
                height: m.headingHeight)
            layout.add(rows: result.jobs, kind: { $0.state.section ?? .sent }, ticked: ticked, third: third)
        }
        return layout
    }

    /// "No jobs with “Lyft”."
    static func noMatch(_ query: String) -> String { "No jobs with “\(query)”." }

    private mutating func add(_ piece: Piece, id: String, gap: CGFloat, height: CGFloat) {
        pieces.append(Placed(id: id, piece: piece, y: bottom + gap))
        bottom += gap + height
    }

    private mutating func add(
        rows jobs: [JobsList.Job], kind: (JobsList.Job) -> JobsSection.Kind, ticked: Set<Int>,
        third: (JobsList.Job, JobsSection.Kind) -> String?
    ) {
        for (place, job) in jobs.enumerated() {
            let kind = kind(job)
            let words = third(job, kind)
            add(
                .row(job, kind: kind, third: words, tick: kind.ticks ? ticked.contains(job.num) : nil, place: place),
                id: "row-\(job.num)", gap: 0,
                height: words == nil ? JobsMetrics.rowHeight : JobsMetrics.tallRowHeight)
        }
    }
}

extension JobsListLayout.Line {
    var id: String {
        switch self {
        case .off: "off"
        case .rule: "rule"
        case .notice: "notice"
        }
    }

    /// One line of body; the rule's two, beside Fix them; a notice's two of callout, or as many as its
    /// words take, so a long reason is never cut.
    var height: CGFloat {
        switch self {
        case .off: TextStyle.body.spec.lineHeight
        case .rule: 2 * TextStyle.body.spec.lineHeight
        case .notice(let words):
            CGFloat(max(2, TextFit.lines(words, style: .callout, width: JobsMetrics.width)))
                * TextStyle.callout.spec.lineHeight
        }
    }

    var words: String {
        switch self {
        case .off: "Your computer is off. These go once it's on."
        case .rule(let count): "Your new rule applies to \(count) ready \(count == 1 ? "one" : "ones")"
        case .notice(let words): words
        }
    }
}
