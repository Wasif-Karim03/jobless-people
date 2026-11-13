import SwiftUI

/// A Ready job's application (decisions §5, §7, §9, §10; `look/full/app`): the company and role on the band,
/// then every answer at once, changes first (Fixed), then the agent's guesses (Unsure), then what was written
/// for the job with the answers the tidy changed (Tidied), then the rest as the form has them (Bamyani,
/// October 30: nothing folded); a Fixed or Unsure one opens on its own page, and Next there walks the rest
/// (`QuestionPage`). Open Your answers ends the list (decisions §10 #12). Then the rows: Why it fits
/// (opening in place), Resume and cover letter, The posting, What it did, and last Not for me (muted, fixes-plan
/// B3), which drops it and opens the next job as Apply does. Pinned at the foot: Send back
/// (soft) over Confirm (To check) or Apply (Ready to send); once a note is written, only Send back N notes.
/// Send back with no notes opens a note on the whole application over the buttons. Confirm stays here,
/// with Apply in its place a second later. Apply or Send back opens the next job in Ready at once; after an
/// Apply that page's buttons wait a second, and a line over them says "Sending to Lendora" with Undo, or once
/// Undo came too late, when it went.
struct ApplicationPage: View {
    let jobs: JobsModel
    let num: Int
    /// The job sent just before this page opened: its Undo line.
    var sent: Int?
    /// The answer (its row id) or the whole application (`JobsModel.whole`) open to write on.
    @State var open: String?
    @State var fitsOpen = false
    var onOpen: (JobsPage) -> Void = { _ in }
    /// The next job in Ready, or `nil` for the list; with the job just sent.
    var onNext: (Int?, _ sent: Int?) -> Void = { _, _ in }
    var onBack: () -> Void = {}
    /// Open Your answers: Settings, on Your answers.
    var onYourAnswers: () -> Void = {}
    @State private var guarded: Bool
    @State private var pinHeight: CGFloat = 0
    /// Opens with the computer-off ask showing (snapshots).
    private let asksFirst: Bool
    @Environment(\.designScale) private var scale
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    init(
        jobs: JobsModel, num: Int, sent: Int? = nil, open: String? = nil, fitsOpen: Bool = false,
        guarded: Bool? = nil, asksFirst: Bool = false, onOpen: @escaping (JobsPage) -> Void = { _ in },
        onNext: @escaping (Int?, Int?) -> Void = { _, _ in }, onBack: @escaping () -> Void = {},
        onYourAnswers: @escaping () -> Void = {}
    ) {
        self.asksFirst = asksFirst
        self.jobs = jobs
        self.num = num
        self.sent = sent
        _open = State(initialValue: open)
        _fitsOpen = State(initialValue: fitsOpen)
        self.onOpen = onOpen
        self.onNext = onNext
        self.onBack = onBack
        self.onYourAnswers = onYourAnswers
        _guarded = State(initialValue: guarded ?? (sent != nil))
    }

    var body: some View {
        let job = jobs.job(num)
        let sheet = jobs.sheet(of: num)
        ZStack(alignment: .topLeading) {
            JobPageFrame(
                title: job?.company ?? "", under: job?.role, bottomRoom: pinHeight,
                focus: open == JobsModel.whole ? nil : open, onBack: onBack
            ) {
                VStack(alignment: .leading, spacing: 0) {
                    if let sheet {
                        answers(sheet)
                    } else {
                        JobPageLine(words: jobs.online ? Self.asking : Self.askingOff)
                    }
                    if let job {
                        rows(job, sheet: sheet, after: sheet?.shown.count ?? 0)
                        if Self.buttons(state: job.state, notes: 0).main != nil {
                            NotForMeRow(action: drop)
                        }
                    }
                }
                .padding(.leading, scale(JobsMetrics.margin))
            }
            if let job { pin(job) }
        }
        .task(id: guarded) {
            guard guarded else { return }
            try? await Task.sleep(for: JobPageMetrics.guardFor)
            guarded = false
        }
    }

    static let asking = "Getting the answers from your computer."
    static let askingOff = "The answers show once your computer is on."

    // MARK: The answers and the rows

    /// Every answer, then Open Your answers, what every application draws from.
    @ViewBuilder private func answers(_ sheet: JobSheetData) -> some View {
        ForEach(Array(sheet.shown.enumerated()), id: \.element.id) { place, row in
            AnswerRow(
                jobs: jobs, num: num, row: row, divider: place, isOpen: open == row.id,
                onToggle: { toggle(row.id) },
                onPage: row.needsHim ? { onOpen(.question(num, row: row.id, walk: sheet.marked)) } : nil
            )
            .id(row.id)
        }
        QuietButton(title: "Open Your answers", action: onYourAnswers)
            .padding(.top, scale(SpaceToken.space2.points))
    }

    private func rows(_ job: JobsList.Job, sheet: JobSheetData?, after: Int) -> some View {
        JobPageRows(
            job: job, did: sheet?.steps.count ?? job.steps, people: jobs.people(num).count, fitsOpen: $fitsOpen,
            divider: after, onOpen: onOpen)
    }

    private func toggle(_ row: String) {
        withAnimation(FoldMotion.animation(opening: open != row, reduceMotion: reduceMotion)) {
            open = open == row ? nil : row
        }
    }

    // MARK: The foot

    @ViewBuilder private func pin(_ job: JobsList.Job) -> some View {
        let notes = jobs.noteCount(num)
        let whole = open == JobsModel.whole || jobs.note(num, JobsModel.whole) != nil
        let buttons = Self.buttons(state: job.state, notes: notes, answers: jobs.sheet(of: num) != nil)
        JobPagePin(
            soft: buttons.soft.map { choice in action(choice, job) },
            main: buttons.main.map { choice in action(choice, job) },
            guarded: guarded, deep: whole, computerOff: jobs.computerOff, asksFirst: asksFirst,
            onHeight: { pinHeight = $0 }
        ) {
            if whole {
                wholeNote
            } else if let sent {
                SentLineView(jobs: jobs, num: sent)
            }
        }
    }

    /// A note on the whole application, over the buttons.
    private var wholeNote: some View {
        let note = jobs.note(num, JobsModel.whole)
        return NoteField(
            text: Binding(
                get: { note?.text ?? "" },
                set: { jobs.write(num, JobsModel.whole, text: $0, remember: note?.remember ?? false) }),
            remember: Binding(
                get: { note?.remember ?? false },
                set: { jobs.write(num, JobsModel.whole, text: note?.text ?? "", remember: $0) }),
            id: "\(num)-whole", hint: "What should change?",
            focusesAtOnce: open == JobsModel.whole && note == nil,
            onDone: { if open == JobsModel.whole { open = nil } }
        )
        .padding(.leading, scale(JobsMetrics.margin))
        .padding(.bottom, scale(JobPageMetrics.buttonGap))
        .frame(width: scale(DesignScale.designWidth), alignment: .leading)
    }

    private func action(_ choice: Choice, _ job: JobsList.Job) -> JobPageAction {
        JobPageAction(title: choice.title, whenOff: choice.whenOff(company: job.company)) { run(choice) }
    }

    /// What the buttons do.
    enum Choice: Equatable {
        case sendBack(notes: Int)
        case confirm
        case send

        /// While the computer is off (Claude's words, but Apply's); none for Send back with no notes, which
        /// opens a note here.
        func whenOff(company: String) -> JobPageAction.WhenOff? {
            switch self {
            case .sendBack(let notes):
                notes == 0
                    ? nil : .init(title: "Send back when it's on", line: "Your notes go once your computer is on.")
            case .confirm: .init(title: "Confirm when it's on", line: "Your OK goes once your computer is on.")
            case .send: .init(title: "Apply when it's on", line: "It goes to \(company) once your computer is on.")
            }
        }

        var title: String {
            switch self {
            case .sendBack(let notes):
                notes == 0 ? "Send back" : notes == 1 ? "Send back 1 note" : "Send back \(notes) notes"
            case .confirm: "Confirm"
            case .send: "Apply"
            }
        }
    }

    /// The buttons for a job in Ready: Send back over Confirm or Apply; once a note is written, only Send
    /// back N notes (critique #2). None once the job has left Ready. Confirm and Apply wait for the
    /// `answers`: the computer takes them only with the answers he read.
    static func buttons(state: JobState, notes: Int, answers: Bool = true) -> (soft: Choice?, main: Choice?) {
        guard state == .check || state == .ready else { return (nil, nil) }
        if notes > 0 { return (nil, .sendBack(notes: notes)) }
        return (.sendBack(notes: 0), answers ? (state == .check ? .confirm : .send) : nil)
    }

    /// Not for me: to Dropped, where Put back returns it, and the next job opens.
    private func drop() {
        let next = jobs.next(after: num)
        jobs.drop(num)
        onNext(next, nil)
    }

    private func run(_ button: Choice) {
        switch button {
        case .sendBack(let notes) where notes == 0:
            withAnimation(.easeOut(duration: 0.2)) { open = JobsModel.whole }
        case .sendBack:
            let next = jobs.next(after: num)
            jobs.sendBack(num)
            onNext(next, nil)
        case .confirm:
            // Apply takes its place, waiting a second so a double tap can't send it.
            jobs.confirm(num)
            guarded = true
        case .send:
            let next = jobs.next(after: num)
            jobs.send(num)
            onNext(next, num)
        }
    }
}

/// "Sending to Lendora" with Undo, a few seconds after a Send, or "Already sent to Lendora, at 2:14 PM"
/// (`look/full/undo`, `undolate`): over the pinned buttons, 16 above them. It goes when its seconds are up.
struct SentLineView: View {
    let jobs: JobsModel
    /// The job sent.
    let num: Int
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let ends = jobs.sentLineEnds(after: num).map { [$0] } ?? []
        TimelineView(.explicit(ends)) { _ in
            if let line = jobs.sentLine(after: num) {
                HStack(spacing: scale(SpaceToken.space3.points)) {
                    switch line {
                    case .sending(let company):
                        Text(verbatim: "Sending to \(company)")
                            .textStyle(.body)
                            .foregroundStyle(daylight.color(.text))
                            .frame(maxWidth: .infinity, alignment: .leading)
                        Button {
                            jobs.undo(num)
                        } label: {
                            Text("Undo")
                                .textStyle(.body, weight: 600)
                                .foregroundStyle(daylight.color(.accent))
                                .frame(height: scale(NotePageMetrics.tapSize))
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.ink(.word))
                        .accessibilityLabel("Undo sending to \(company)")
                    case .sent(let company, let at):
                        Text(
                            verbatim: "Already sent to \(company), at \(JobsRowWords.time(at, calendar: jobs.calendar))"
                        )
                        .textStyle(.body)
                        .foregroundStyle(daylight.color(.textMuted))
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
                .lineLimit(1)
                .frame(width: scale(JobsMetrics.width), height: scale(TextStyle.body.spec.lineHeight))
                .padding(.bottom, scale(JobPageMetrics.lineAbove))
                .frame(width: scale(DesignScale.designWidth))
            }
        }
    }
}

/// One plain line on a job's page, where its answers or steps would be (`body`, muted).
struct JobPageLine: View {
    let words: String
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        Text(verbatim: words)
            .textStyle(.body)
            .foregroundStyle(daylight.color(.textMuted))
            .fixedSize(horizontal: false, vertical: true)
            .frame(width: scale(JobsMetrics.width), alignment: .leading)
            .padding(.top, scale(JobPageMetrics.answerTop))
            .padding(.bottom, scale(JobPageMetrics.answerBottom))
    }
}

#if DEBUG
    #Preview("Wave Lending, Light") {
        ScreenFrame(daylight: .morning) { JobsPagePreview { ApplicationPage(jobs: $0, num: 852) } }
    }

    #Preview("Paxa, Evening") {
        ScreenFrame(daylight: .evening) { JobsPagePreview { ApplicationPage(jobs: $0, num: 842) } }
    }
#endif
