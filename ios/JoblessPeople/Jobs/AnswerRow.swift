import SwiftUI

/// One question of an application (decisions §5, §9, §10 #7; `look/full/app`, `notes2`, `choice`): the
/// question in `headline` with its mark at the right (Unsure in warning, Fixed or Tidied in accent), the
/// answer 6 under it in `body`, a line at its foot. A question that needs him (Unsure, Fixed) opens its own
/// page (`QuestionPage`). Any other opens in place: a list question its options, where a tap picks one,
/// closes it and marks it Fixed (on a list that takes several, adds or takes off one); a written one a note, shown once written as Your note in accent, and a
/// tap opens it again with Remove. A consent box is ticked by the computer and never takes a note.
struct AnswerRow: View {
    let jobs: JobsModel
    let num: Int
    let row: JobSheetData.Row
    let divider: Int
    let isOpen: Bool
    var onToggle: () -> Void = {}
    /// Opens the question's own page: given for a row that needs him.
    var onPage: (() -> Void)?
    /// As it went, on an applied job: read only, no mark.
    var sent = false
    @State private var rememberChoice: Bool?
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var question: JobSheetData.Question { row.question }
    private var note: JobsModel.Draft? { jobs.note(num, row.id) }
    private var chosen: String? { sent ? nil : jobs.chosen(num, row.id) }
    private var answer: String? { chosen ?? question.answer }
    private var mark: JobSheetData.Row.Mark { chosen == nil ? row.mark : .fixed }

    var body: some View {
        let m = JobPageMetrics.self
        VStack(alignment: .leading, spacing: 0) {
            if isOpen && !question.choices.isEmpty {
                head(answer: false)
                OptionList(options: question.choices, chosen: question.picks(answer), id: "\(num)-\(row.id)") {
                    option in
                    if question.takesSeveral {
                        jobs.choose(num, row.id, option: question.toggling(option, in: answer))
                    } else {
                        jobs.choose(num, row.id, option: option)
                        onToggle()
                    }
                }
                .transition(FoldMotion.row(0, scale: scale, reduceMotion: reduceMotion))
            } else if isOpen {
                head(answer: true)
                NoteField(
                    text: noteText, remember: noteRemember, id: "\(num)-\(row.id)",
                    onRemove: note == nil ? nil : { jobs.removeNote(num, row.id) }, onDone: onToggle
                )
                .padding(.top, scale(m.noteTop))
                .transition(FoldMotion.row(0, scale: scale, reduceMotion: reduceMotion))
            } else if sent {
                VStack(alignment: .leading, spacing: 0) {
                    headWords(answer: true)
                    if let went = question.went { WentAs(went: went).padding(.top, scale(m.yourNoteTop)) }
                }
                .frame(width: scale(JobsMetrics.width), alignment: .leading)
                .accessibilityElement(children: .combine)
            } else {
                Button(action: onPage ?? onToggle) {
                    VStack(alignment: .leading, spacing: 0) {
                        headWords(answer: true)
                        if let note { YourNote(text: note.text).padding(.top, scale(m.yourNoteTop)) }
                    }
                    .frame(width: scale(JobsMetrics.width), alignment: .leading)
                    .contentShape(Rectangle())
                    .accessibilityElement(children: .combine)
                }
                .buttonStyle(.ink(.row))
                .disabled(question.isConsent)
            }
        }
        .padding(.top, scale(m.answerTop))
        .padding(.bottom, scale(m.answerBottom))
        .frame(width: scale(JobsMetrics.width), alignment: .leading)
        .overlay(alignment: .bottomLeading) { BrushDivider(index: divider).accessibilityHidden(true) }
    }

    /// The question and answer while the row is open: a tap closes it.
    private func head(answer: Bool) -> some View {
        Button(action: onToggle) {
            headWords(answer: answer)
                .frame(width: scale(JobsMetrics.width), alignment: .leading)
                .contentShape(Rectangle())
                .accessibilityElement(children: .combine)
        }
        .buttonStyle(.ink(.row))
    }

    private func headWords(answer showsAnswer: Bool) -> some View {
        let m = JobPageMetrics.self
        return VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top, spacing: scale(m.markGap)) {
                Text(verbatim: question.label)
                    .textStyle(.headline)
                    .foregroundStyle(daylight.color(mark == .unsure && !sent ? .warning : .text))
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if !sent, let word = Self.word(mark) {
                    Text(verbatim: word)
                        .textStyle(.callout, weight: 600)
                        .foregroundStyle(daylight.color(Self.color(mark)))
                        .fixedSize()
                        .padding(.top, scale(m.markDown))
                }
            }
            if showsAnswer {
                Text(verbatim: answer ?? "No answer")
                    .textStyle(.body)
                    .foregroundStyle(daylight.color(answer == nil ? .textFaint : .text))
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.top, scale(m.answerGap))
            }
        }
    }

    static func word(_ mark: JobSheetData.Row.Mark) -> String? {
        switch mark {
        case .none: nil
        case .unsure: "Unsure"
        case .fixed: "Fixed"
        case .tidied: "Tidied"
        }
    }

    static func color(_ mark: JobSheetData.Row.Mark) -> ColorToken { mark == .unsure ? .warning : .accent }

    // MARK: What the note writes

    private var remember: Bool { note?.remember ?? rememberChoice ?? question.remembersByDefault }

    private var noteText: Binding<String> {
        Binding(
            get: { note?.text ?? "" },
            set: { jobs.write(num, row.id, text: $0, remember: remember) })
    }

    private var noteRemember: Binding<Bool> {
        Binding(
            get: { remember },
            set: { on in
                rememberChoice = on
                if let note { jobs.write(num, row.id, text: note.text, remember: on) }
            })
    }
}

/// His note under an answer (`look/full/notes2`): Your note in `callout` 600, his words in `body`, both
/// in accent.
struct YourNote: View {
    let text: String
    @Environment(\.daylight) private var daylight

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Your note")
                .textStyle(.callout, weight: 600)
                .foregroundStyle(daylight.color(.accent))
            Text(verbatim: text)
                .textStyle(.body)
                .foregroundStyle(daylight.color(.accent))
                .fixedSize(horizontal: false, vertical: true)
        }
    }
}

/// An answer that went as the form held it, on an applied job (D6, October 28): You sent and his answer in
/// accent, set like Your note, and the agent's reason under them in text.
struct WentAs: View {
    let went: JobSheetData.Went
    @Environment(\.daylight) private var daylight

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("You sent")
                .textStyle(.callout, weight: 600)
                .foregroundStyle(daylight.color(.accent))
            Text(verbatim: went.sent ?? "No answer")
                .textStyle(.body)
                .foregroundStyle(daylight.color(.accent))
                .fixedSize(horizontal: false, vertical: true)
            if let why = went.why, !why.isEmpty {
                Text(verbatim: why)
                    .textStyle(.body)
                    .foregroundStyle(daylight.color(.text))
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

/// A question, in design points (`look/full/app`): 14 above it and 16 under its last line, the mark 12
/// from its words and level with their first line, the answer 6 under it; Your note, Was and Now each 12
/// under what's over them, Now's field 4 under its label.
extension JobPageMetrics {
    static let answerTop: CGFloat = 14
    static let answerBottom: CGFloat = 16
    static let markGap = SpaceToken.space3.points
    static let markDown = (TextStyle.headline.spec.lineHeight - TextStyle.callout.spec.lineHeight) / 2
    static let answerGap: CGFloat = 6
    static let yourNoteTop = SpaceToken.space3.points
    static let wasNowTop = SpaceToken.space3.points
    static let nowTop = SpaceToken.space1.points
}
