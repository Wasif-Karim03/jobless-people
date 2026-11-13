import SwiftUI

/// A question only he can answer, on its own page (fixes-plan B2, decisions 12–15; `look/full/answer`,
/// `answeryesno`, `answerdate`): the question in `title1` on the band, the company under it; on the page,
/// what it follows in `callout`, and the agent's answer already in place for him to keep or change. A written
/// answer on the field line with Remember this; a list's options, where a tap picks one and, half a second
/// later, the next question opens; a date on the wheel with Remember this. Pinned: Not for me (soft) over
/// Next, or Send answer on the last. Send answer with a required question still empty opens that one.
struct AnswerAskPage: View {
    let jobs: JobsModel
    let num: Int
    /// The question's place in the ask.
    let at: Int
    var onMove: (Int) -> Void = { _ in }
    var onDone: () -> Void = {}
    var onBack: () -> Void = {}
    @State private var rememberChoice: [String: Bool] = [:]
    @State private var moving = false
    @State private var whyOpen: Bool
    @State private var pinHeight: CGFloat = 0
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    init(
        jobs: JobsModel, num: Int, at: Int, whyOpen: Bool = false, onMove: @escaping (Int) -> Void = { _ in },
        onDone: @escaping () -> Void = {}, onBack: @escaping () -> Void = {}
    ) {
        self.jobs = jobs
        self.num = num
        self.at = at
        _whyOpen = State(initialValue: whyOpen)
        self.onMove = onMove
        self.onDone = onDone
        self.onBack = onBack
    }

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var questions: [JobsList.Ask.Question] { jobs.job(num)?.ask?.questions ?? [] }
    private var isLast: Bool { at + 1 >= questions.count }

    var body: some View {
        let question = questions.indices.contains(at) ? questions[at] : nil
        ZStack(alignment: .topLeading) {
            JobPageFrame(
                title: question?.label ?? "", under: jobs.job(num)?.company, titleStyle: .title1,
                bottomRoom: pinHeight, focus: Self.field, onBack: onBack
            ) {
                Group {
                    if let question { answerView(question) }
                }
                .padding(.leading, scale(JobsMetrics.margin))
            }
            JobPagePin(
                soft: JobPageAction(title: "Not for me", confirms: true) {
                    jobs.drop(num)
                    onDone()
                },
                main: isLast
                    ? JobPageAction(title: "Send answer", whenOff: Self.sendWhenOff) { send() }
                    : JobPageAction(title: "Next") { onMove(at + 1) },
                computerOff: jobs.computerOff, onHeight: { pinHeight = $0 })
        }
    }

    /// What the question follows, or its section, over the answer.
    private func answerView(_ question: JobsList.Ask.Question) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            if let context = question.context {
                Text(verbatim: context)
                    .textStyle(.callout)
                    .foregroundStyle(daylight.color(.textMuted))
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(width: scale(JobsMetrics.width), alignment: .leading)
                    .padding(.bottom, scale(JobPageMetrics.contextBelow))
            }
            answerField(question)
            if let why = question.why {
                WhyItFits(
                    title: "Why", score: nil, reasons: [why], isOpen: whyOpen, divider: 1,
                    onToggle: {
                        withAnimation(FoldMotion.animation(opening: !whyOpen, reduceMotion: reduceMotion)) {
                            whyOpen.toggle()
                        }
                    }
                )
                .padding(.top, scale(JobPageMetrics.contextBelow))
            }
        }
    }

    @ViewBuilder private func answerField(_ question: JobsList.Ask.Question) -> some View {
        let id = "\(num)-\(question.label)"
        if question.isDate {
            VStack(alignment: .leading, spacing: 0) {
                DateWheel(date: date(question), firstYear: jobs.calendar.component(.year, from: jobs.now))
                    .background(alignment: .topLeading) {
                        ArtImage(art: .wheelBand)
                            .offset(
                                x: scale(PlanSheetMetrics.bandX - JobsMetrics.margin),
                                y: scale(PlanSheetMetrics.bandBelowWheel)
                            )
                            .accessibilityHidden(true)
                    }
                    .padding(.top, scale(JobPageMetrics.wheelTop))
                RememberTick(on: remember(question), id: id)
                    .padding(.top, scale(JobPageMetrics.tickTop))
            }
        } else if !question.options.isEmpty {
            OptionList(
                options: question.options, chosen: jobs.answer(num, question.label).map { [$0.text] } ?? [], id: id
            ) {
                pick($0, question)
            }
        } else {
            NoteField(text: text(question), remember: remember(question), id: id, focusesAtOnce: false)
                .padding(.top, scale(JobPageMetrics.nowTop))
                .id(Self.field)
        }
    }

    /// A tap on an option: his answer, and the next question half a second later (none after the last).
    private func pick(_ option: String, _ question: JobsList.Ask.Question) {
        guard !moving else { return }
        jobs.answer(num, question.label, value: option, remember: false)
        guard !isLast else { return }
        moving = true
        Task {
            try? await Task.sleep(for: QuestionPage.beat)
            onMove(at + 1)
        }
    }

    private func send() {
        if let empty = jobs.sendAnswers(num) { onMove(empty) } else { onDone() }
    }

    static let field = "answer-field"
    static let sendWhenOff = JobPageAction.WhenOff(
        title: "Send answer when it's on", line: "Your answer goes once your computer is on.")

    // MARK: What the fields write

    private func text(_ question: JobsList.Ask.Question) -> Binding<String> {
        Binding(
            get: { jobs.answer(num, question.label)?.text ?? "" },
            set: { jobs.answer(num, question.label, value: $0, remember: remember(question).wrappedValue) })
    }

    private func remember(_ question: JobsList.Ask.Question) -> Binding<Bool> {
        Binding(
            get: { jobs.answer(num, question.label)?.remember ?? rememberChoice[question.label] ?? false },
            set: { on in
                rememberChoice[question.label] = on
                if let draft = jobs.answer(num, question.label) {
                    jobs.answer(num, question.label, value: draft.text, remember: on)
                }
            })
    }

    private func date(_ question: JobsList.Ask.Question) -> Binding<WheelDate> {
        let start = WheelDate(weeks: 4, after: jobs.now, calendar: jobs.calendar)
        return Binding(
            get: { jobs.answer(num, question.label).flatMap { WheelDate(text: $0.text) } ?? start },
            set: { jobs.answer(num, question.label, value: $0.text, remember: remember(question).wrappedValue) })
    }
}

/// An answer ask's page, in design points (`look/full/answerdate`): the wheel 6 under the band's edge; what
/// the question follows sits over the answer as Was over Now.
extension JobPageMetrics {
    static let wheelTop: CGFloat = 6
    static let contextBelow = wasNowTop
}

#if DEBUG
    #Preview("Larchmont, a written answer, Light") {
        ScreenFrame(daylight: .morning) {
            JobsPagePreview(list: SampleJobs.answerList) { AnswerAskPage(jobs: $0, num: 850, at: 0) }
        }
    }

    #Preview("Larchmont, a date, Evening") {
        ScreenFrame(daylight: .evening) {
            JobsPagePreview(list: SampleJobs.answerList) { AnswerAskPage(jobs: $0, num: 850, at: 2) }
        }
    }
#endif
