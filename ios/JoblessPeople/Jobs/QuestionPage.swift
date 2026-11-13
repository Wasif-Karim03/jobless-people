import SwiftUI

/// A question that needs him, on its own page (fixes-plan decisions 7–11; `look/full/question`,
/// `questionnote`): the question in `title1` on the band, the company under it, and its mark (Unsure in
/// warning, Fixed in accent) at the band's right on Back's row. A list question lists every option, the
/// answer checked: a tap picks one and, half a second later, the next question that needs him opens (on a
/// list that takes several, a tap adds or takes off one, and Next moves on). A
/// written one shows Answer and Your note on the field line, with Remember this; a Fixed one his note,
/// Was and Now. Next, pinned under a written one, moves on; after the last, the application.
struct QuestionPage: View {
    let jobs: JobsModel
    let num: Int
    let row: String
    /// The rows that need him, in the order Next takes them.
    let walk: [String]
    var onNext: (String?) -> Void = { _ in }
    var onBack: () -> Void = {}
    @State private var rememberChoice: Bool?
    @State private var moving = false
    @State private var pinHeight: CGFloat = 0
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    private var sheetRow: JobSheetData.Row? { jobs.sheet(of: num)?.shown.first { $0.id == row } }
    private var question: JobSheetData.Question? { sheetRow?.question ?? jobs.sheet(of: num)?.question(row) }
    private var note: JobsModel.Draft? { jobs.note(num, row) }
    private var chosen: String? { jobs.chosen(num, row) }
    private var choices: [String] { question?.choices ?? [] }
    /// Next moves on: a written answer, or a list that takes several.
    private var hasNext: Bool { choices.isEmpty || question?.takesSeveral == true }

    private var next: String? { Self.next(after: row, in: walk) }

    /// The row after this one in the walk; `nil` after the last, or for a row not in it.
    static func next(after row: String, in walk: [String]) -> String? {
        guard let at = walk.firstIndex(of: row), at + 1 < walk.count else { return nil }
        return walk[at + 1]
    }

    var body: some View {
        content
            .onAppear { moving = false }
            .onChange(of: row) { moving = false }
    }

    @ViewBuilder private var content: some View {
        let mark = chosen == nil ? sheetRow?.mark ?? .none : .fixed
        ZStack(alignment: .topLeading) {
            JobPageFrame(
                title: question?.label ?? JobsModel.label(of: row), under: jobs.job(num)?.company,
                titleStyle: .title1, mark: AnswerRow.word(mark).map { ($0, AnswerRow.color(mark)) },
                bottomRoom: hasNext ? pinHeight : NotePageMetrics.bottomRoom, focus: Self.field,
                onBack: onBack
            ) {
                Group {
                    if let question {
                        if !choices.isEmpty {
                            let answer = chosen ?? question.answer
                            OptionList(options: choices, chosen: question.picks(answer), id: "\(num)-\(row)") {
                                if question.takesSeveral {
                                    jobs.choose(num, row, option: question.toggling($0, in: answer))
                                } else {
                                    pick($0, in: question)
                                }
                            }
                        } else if mark == .fixed {
                            fixedWords(question)
                        } else {
                            writtenWords(question)
                        }
                    }
                }
                .padding(.leading, scale(JobsMetrics.margin))
            }
            if hasNext {
                JobPagePin(main: JobPageAction(title: "Next") { onNext(next) }, onHeight: { pinHeight = $0 })
            }
        }
    }

    /// A tap on an option: it's the answer, and the next question opens half a second later.
    private func pick(_ option: String, in question: JobSheetData.Question) {
        guard !moving else { return }
        moving = true
        if !question.picks(chosen ?? question.answer).contains(option) {
            jobs.choose(num, row, option: question.wire(option))
        } else if chosen == nil, question.unsure {
            // His tap on the agent's own guess settles it.
            jobs.choose(num, row, option: question.wire(option), settling: true)
        }
        Task {
            try? await Task.sleep(for: Self.beat)
            onNext(next)
        }
    }

    /// Answer, then Your note on the field line with Remember this (`look/full/questionnote` A).
    private func writtenWords(_ question: JobSheetData.Question) -> some View {
        let m = JobPageMetrics.self
        return VStack(alignment: .leading, spacing: 0) {
            label("Answer", .textMuted)
            Text(verbatim: question.answer ?? "No answer")
                .textStyle(.body)
                .foregroundStyle(daylight.color(question.answer == nil ? .textFaint : .text))
                .fixedSize(horizontal: false, vertical: true)
            label("Your note", .accent)
                .padding(.top, scale(m.noteLabelTop))
            NoteField(
                text: noteText, remember: noteRemember, id: "\(num)-\(row)", focusesAtOnce: false, tone: .accent,
                onRemove: note == nil ? nil : { jobs.removeNote(num, row) }
            )
            .padding(.top, scale(m.nowTop))
            .id(Self.field)
        }
        .frame(width: scale(JobsMetrics.width), alignment: .leading)
    }

    /// His note, Was, and Now on the field line (`look/full/fixedopen`).
    private func fixedWords(_ question: JobSheetData.Question) -> some View {
        let m = JobPageMetrics.self
        return VStack(alignment: .leading, spacing: 0) {
            if let words = question.fixed?.note { YourNote(text: words).padding(.bottom, scale(m.wasNowTop)) }
            VStack(alignment: .leading, spacing: 0) {
                label("Was", .textMuted)
                Text(verbatim: question.fixed?.was ?? "No answer")
                    .textStyle(.callout)
                    .foregroundStyle(daylight.color(.textMuted))
                    .fixedSize(horizontal: false, vertical: true)
            }
            label("Now", .accent)
                .padding(.top, scale(m.wasNowTop))
            NoteField(
                text: nowText(question), remember: nowRemember(question), id: "\(num)-\(row)-now", focusesAtOnce: false
            )
            .padding(.top, scale(m.nowTop))
            .id(Self.field)
        }
        .frame(width: scale(JobsMetrics.width), alignment: .leading)
    }

    private func label(_ words: LocalizedStringKey, _ color: ColorToken) -> some View {
        Text(words)
            .textStyle(.callout, weight: 600)
            .foregroundStyle(daylight.color(color))
    }

    static let field = "question-field"
    /// How long the check shows before the next question opens (decision 9).
    static let beat = Duration.milliseconds(500)

    // MARK: What the fields write

    private var remember: Bool { note?.remember ?? rememberChoice ?? question?.remembersByDefault ?? false }

    private var noteText: Binding<String> {
        Binding(
            get: { note?.text ?? "" },
            set: { jobs.write(num, row, text: $0, remember: remember) })
    }

    private var noteRemember: Binding<Bool> {
        Binding(
            get: { remember },
            set: { on in
                rememberChoice = on
                if let note { jobs.write(num, row, text: note.text, remember: on) }
            })
    }

    private func nowText(_ question: JobSheetData.Question) -> Binding<String> {
        let typed = jobs.typedValue(num, row)
        return Binding(
            get: { typed?.text ?? question.answer ?? "" },
            set: { jobs.type(num, row, value: $0, remember: typed?.remember ?? false) })
    }

    private func nowRemember(_ question: JobSheetData.Question) -> Binding<Bool> {
        let typed = jobs.typedValue(num, row)
        return Binding(
            get: { typed?.remember ?? false },
            set: { jobs.type(num, row, value: typed?.text ?? question.answer ?? "", remember: $0) })
    }
}

/// A question's own page, in design points (`look/full/questionnote`): Your note 20 under the answer.
extension JobPageMetrics {
    static let noteLabelTop = SpaceToken.space5.points
}

#if DEBUG
    #Preview("Paxa, a list question, Light") {
        ScreenFrame(daylight: .morning) {
            JobsPagePreview {
                QuestionPage(jobs: $0, num: 842, row: "Field of Study#0", walk: SampleJobs.paxaSheet.marked)
            }
        }
    }

    #Preview("Paxa, a written question, Evening") {
        ScreenFrame(daylight: .evening) {
            JobsPagePreview {
                QuestionPage(
                    jobs: $0, num: 842, row: "\(SampleJobs.paxaHybrid)#0", walk: SampleJobs.paxaSheet.marked)
            }
        }
    }
#endif
