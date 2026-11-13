import SwiftUI

/// Settings → Your computer → Your answers (decisions §9, §10 #7 and #12; `look/full/yours`, `yoursopen`,
/// `yoursdel`, `tidy`, `untidy`): every saved answer and rule, what every application draws from, under
/// Settings' labels About you, Work and Rules. An answer's name (`headline`) at the left and its value
/// (`callout`, muted) at the right; a rule is a sentence (body); one the weekly tidy merged says "Tidied
/// from 2" (`callout`, accent) for the week. A tap opens it where it is: the value on the field line, the
/// old answers with Undo the tidy when it was tidied, Delete and Save. After Delete, "Salary deleted" with
/// Undo stands in its place until he leaves the page. Each change goes to the computer, or waits for it.
struct YourAnswersPage: View {
    let jobs: JobsModel
    var onBack: () -> Void = {}
    @State private var open: String?
    @State private var draft = ""
    /// Deleted on this visit: a line with Undo where each stood.
    @State private var gone: [Gone]
    @State private var keyboard: CGFloat = 0
    @FocusState private var typing: Bool
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    /// One deleted here, and the row it stood under in its group (`nil`: the group's first).
    struct Gone: Equatable {
        let item: YourAnswers.Item
        let after: String?
    }

    /// `open` opens with that one open, `gone` with those deleted (snapshots).
    init(jobs: JobsModel, open: String? = nil, gone: [Gone] = [], onBack: @escaping () -> Void = {}) {
        self.jobs = jobs
        self.onBack = onBack
        _open = State(initialValue: open)
        _draft = State(initialValue: jobs.answers?.items.first { $0.id == open }.map(Self.words) ?? "")
        _gone = State(initialValue: gone)
    }

    var body: some View {
        MorrowPageFrame(
            title: "Your answers", onBack: onBack, endRoom: scale(AgentMetrics.pageEndGap), keyboard: keyboard,
            focus: open, trailing: { EmptyView() }, content: { content }, foot: { EmptyView() }
        )
        .keyboardHeight($keyboard, screenHeight: scale.screenHeight)
        .task { jobs.askForAnswers() }
    }

    @ViewBuilder private var content: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let answers = jobs.answers {
                let groups = YourAnswers.Item.Group.allCases.map { ($0, rows($0, in: answers)) }.filter {
                    !$0.1.isEmpty
                }
                if groups.isEmpty { line(Self.none) }
                ForEach(Array(groups.enumerated()), id: \.element.0) { place, group in
                    SettingsLabel(group.0.title)
                        .padding(.top, place == 0 ? 0 : scale(SettingsMetrics.answersGroupGap))
                    ForEach(Array(group.1.enumerated()), id: \.element.id) { index, row in
                        self.row(row, divider: index, in: group.1).id(row.id)
                    }
                }
            } else {
                line(jobs.computerOff ? Self.askingOff : Self.asking)
            }
        }
        .frame(width: scale(TodayMetrics.rowWidth), alignment: .leading)
    }

    static let asking = "Getting your answers from your computer."
    static let askingOff = "Your answers show once your computer is on."
    static let none = "No answers saved yet."

    private func line(_ words: String) -> some View {
        Text(verbatim: words)
            .textStyle(.body)
            .foregroundStyle(daylight.color(.textMuted))
            .fixedSize(horizontal: false, vertical: true)
    }

    // MARK: Rows

    /// A row: an answer or rule, or the line one deleted here leaves.
    enum Row: Identifiable {
        case item(YourAnswers.Item)
        case gone(YourAnswers.Item)

        var id: String {
            switch self {
            case .item(let item): item.id
            case .gone(let item): "gone \(item.id)"
            }
        }
    }

    /// A group's answers, with the lines of those deleted here where they stood.
    private func rows(_ group: YourAnswers.Item.Group, in answers: YourAnswers) -> [Row] {
        var rows = answers.items(in: group).map(Row.item)
        for deleted in gone where deleted.item.group == group {
            if let after = deleted.after, let at = rows.firstIndex(where: { $0.id == after }) {
                rows.insert(.gone(deleted.item), at: at + 1)
            } else {
                rows.insert(.gone(deleted.item), at: deleted.after == nil ? 0 : rows.count)
            }
        }
        return rows
    }

    @ViewBuilder private func row(_ row: Row, divider: Int, in rows: [Row]) -> some View {
        switch row {
        case .item(let item) where item.id == open:
            OpenAnswer(
                item: item, tidied: item.tidiedNow(at: jobs.now), draft: $draft, typing: $typing, divider: divider,
                onDelete: { delete(item, in: rows) }, onSave: { save(item) }, onUntidy: { untidy(item) })
        case .item(let item):
            ClosedAnswer(
                item: item, tidied: item.tidiedNow(at: jobs.now), divider: divider,
                onOpen: jobs.opens(item) ? { openRow(item) } : nil)
        case .gone(let item):
            GoneAnswer(item: item, divider: divider) { undo(item) }
        }
    }

    // MARK: Changing one

    /// What its field holds: an answer's value, or a rule's sentence.
    private static func words(_ item: YourAnswers.Item) -> String { item.rule ? item.name : item.value }

    private func openRow(_ item: YourAnswers.Item) {
        withAnimation(.easeOut(duration: 0.2)) {
            open = item.id
            draft = Self.words(item)
        }
        typing = true
    }

    private func close() {
        typing = false
        withAnimation(.easeOut(duration: 0.2)) { open = nil }
    }

    /// The new words, when there are some and they changed.
    private func save(_ item: YourAnswers.Item) {
        let words = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !words.isEmpty else { return }
        if words != Self.words(item) { jobs.change(item.id, .set, value: words) }
        close()
    }

    private func delete(_ item: YourAnswers.Item, in rows: [Row]) {
        let at = rows.firstIndex { $0.id == item.id } ?? 0
        gone.append(Gone(item: item, after: at > 0 ? rows[at - 1].id : nil))
        jobs.change(item.id, .delete)
        close()
        AccessibilityNotification.Announcement(GoneAnswer.words(item)).post()
    }

    private func undo(_ item: YourAnswers.Item) {
        jobs.change(item.id, .restore)
        withAnimation(.easeOut(duration: 0.2)) { gone.removeAll { $0.item.id == item.id } }
    }

    private func untidy(_ item: YourAnswers.Item) {
        jobs.change(item.id, .untidy)
        close()
        AccessibilityNotification.Announcement("The old answers are back").post()
    }
}

/// An answer's name and value, or a rule's sentence, with "Tidied from 2" for the tidy's week.
private struct ClosedAnswer: View {
    let item: YourAnswers.Item
    let tidied: Bool
    let divider: Int
    /// `nil` for an old answer a tidy undone brought back, until the computer sends it.
    let onOpen: (() -> Void)?
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let m = SettingsMetrics.self
        Button {
            onOpen?()
        } label: {
            VStack(alignment: .leading, spacing: 0) {
                if item.rule {
                    Text(verbatim: item.name)
                        .textStyle(.body)
                        .foregroundStyle(daylight.color(.text))
                        .fixedSize(horizontal: false, vertical: true)
                } else {
                    HStack(alignment: .firstTextBaseline, spacing: scale(SpaceToken.space4.points)) {
                        Text(verbatim: item.name)
                            .textStyle(.headline)
                            .foregroundStyle(daylight.color(.text))
                            .fixedSize(horizontal: false, vertical: true)
                        Text(verbatim: item.value)
                            .textStyle(.callout)
                            .foregroundStyle(daylight.color(.textMuted))
                            .multilineTextAlignment(.trailing)
                            .fixedSize(horizontal: false, vertical: true)
                            .frame(maxWidth: .infinity, alignment: .trailing)
                    }
                }
                if tidied, let from = item.tidied?.from {
                    Text(verbatim: "Tidied from \(from.count)")
                        .textStyle(.callout)
                        .foregroundStyle(daylight.color(.accent))
                        .padding(.top, scale(m.answerTidiedGap))
                }
            }
            .padding(.top, scale(m.answerTop))
            .padding(.bottom, scale(m.answerBottom))
            .frame(width: scale(TodayMetrics.rowWidth), alignment: .leading)
            .overlay(alignment: .bottomLeading) { BrushDivider(index: divider).accessibilityHidden(true) }
            .contentShape(Rectangle())
        }
        .buttonStyle(.ink(.row))
        .disabled(onOpen == nil)
        .accessibilityElement(children: .combine)
        .accessibilityHint(onOpen == nil ? "" : "Opens it to change it")
    }
}

/// One open to change: its name, the words on the field line, what the tidy merged with Undo the tidy,
/// then Delete and Save.
private struct OpenAnswer: View {
    let item: YourAnswers.Item
    let tidied: Bool
    @Binding var draft: String
    var typing: FocusState<Bool>.Binding
    let divider: Int
    let onDelete: () -> Void
    let onSave: () -> Void
    let onUntidy: () -> Void
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let m = SettingsMetrics.self
        let word = scale(TextStyle.callout.spec.lineHeight)
        VStack(alignment: .leading, spacing: 0) {
            if !item.rule {
                Text(verbatim: item.name)
                    .textStyle(.headline)
                    .foregroundStyle(daylight.color(.text))
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.bottom, scale(m.answerFieldTop))
            }
            field
            if tidied, let from = item.tidied?.from {
                Text("Tidied from")
                    .textStyle(.callout, weight: 600)
                    .foregroundStyle(daylight.color(.textMuted))
                    .padding(.top, scale(m.answerFromTop))
                ForEach(Array(from.enumerated()), id: \.offset) { n, words in
                    Text(verbatim: words)
                        .textStyle(.callout)
                        .foregroundStyle(daylight.color(.textMuted))
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.top, scale(n == 0 ? m.answerFromFirst : m.answerFromGap))
                }
                QuietButton(title: "Undo the tidy", action: onUntidy)
                    .frame(height: word)
                    .padding(.top, scale(m.answerUntidyTop))
                    .accessibilityHint("Brings the old answers back, and the tidy leaves them apart")
            }
            HStack(spacing: 0) {
                QuietButton(title: "Delete", action: onDelete, color: .error)
                Spacer(minLength: 0)
                QuietButton(title: "Save", action: onSave)
            }
            .frame(height: word)
            .padding(.top, scale(m.answerActsTop))
        }
        .padding(.top, scale(m.answerTop))
        .padding(.bottom, scale(m.answerOpenBottom))
        .frame(width: scale(TodayMetrics.rowWidth), alignment: .leading)
        .overlay(alignment: .bottomLeading) { BrushDivider(index: divider).accessibilityHidden(true) }
    }

    /// The words on the field line, ready to type; Return saves.
    private var field: some View {
        VStack(alignment: .leading, spacing: 0) {
            TextField("", text: $draft, axis: .vertical)
                .textStyle(.body)
                .foregroundStyle(daylight.color(.text))
                .tint(daylight.color(.accent))
                .textFieldStyle(.plain)
                .submitLabel(.done)
                .focused(typing)
                .accessibilityLabel(item.rule ? "Rule" : item.name)
                .onChange(of: draft) {
                    guard draft.contains("\n") else { return }
                    draft = draft.replacing("\n", with: "")
                    onSave()
                }
                .padding(.bottom, scale(JobPageMetrics.fieldBelow))
            ArtImage(art: .fieldLine(Art.variant(for: item.id) % 2 + 1))
                .accessibilityHidden(true)
        }
    }
}

/// Where one deleted here stood: "Salary deleted" (body, muted) with Undo at the right, as after Send.
private struct GoneAnswer: View {
    let item: YourAnswers.Item
    let divider: Int
    let onUndo: () -> Void
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    static func words(_ item: YourAnswers.Item) -> String { item.rule ? "Rule deleted" : "\(item.name) deleted" }

    var body: some View {
        let m = SettingsMetrics.self
        HStack(alignment: .firstTextBaseline, spacing: scale(SpaceToken.space4.points)) {
            Text(verbatim: Self.words(item))
                .textStyle(.body)
                .foregroundStyle(daylight.color(.textMuted))
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
            QuietButton(title: "Undo", action: onUndo)
                .frame(height: scale(TextStyle.body.spec.lineHeight))
                .accessibilityHint("Brings it back")
        }
        .padding(.top, scale(m.answerTop))
        .padding(.bottom, scale(m.answerBottom))
        .frame(width: scale(TodayMetrics.rowWidth), alignment: .leading)
        .overlay(alignment: .bottomLeading) { BrushDivider(index: divider).accessibilityHidden(true) }
    }
}

/// Your answers, in design points (`look/full/yours`, `yoursopen`, `untidy`): 28 between the groups; a
/// row's words 15 under the line above and 16 over its own, "Tidied from 2" 2 under the name; open, the
/// field 10 under the name, the old answers 12 under the field line (the first 6 under "Tidied from", the
/// rest 4), Undo the tidy 12 under them, Delete and Save 14 under what's above, and 18 over the line.
extension SettingsMetrics {
    static let answersGroupGap: CGFloat = 28
    static let answerTop: CGFloat = 15
    static let answerBottom = SpaceToken.space4.points
    static let answerTidiedGap: CGFloat = 2
    static let answerFieldTop: CGFloat = 10
    static let answerFromTop: CGFloat = 12
    static let answerFromFirst: CGFloat = 6
    static let answerFromGap: CGFloat = 4
    static let answerUntidyTop: CGFloat = 12
    static let answerActsTop: CGFloat = 14
    static let answerOpenBottom: CGFloat = 18
}

#if DEBUG
    #Preview("Your answers, Light") {
        ScreenFrame(daylight: .morning) { JobsPagePreview(answers: SampleJobs.answers) { YourAnswersPage(jobs: $0) } }
    }

    #Preview("Your answers, tidied, Evening") {
        ScreenFrame(daylight: .evening) {
            JobsPagePreview(answers: SampleJobs.tidiedAnswers) { YourAnswersPage(jobs: $0, open: "start") }
        }
    }
#endif
