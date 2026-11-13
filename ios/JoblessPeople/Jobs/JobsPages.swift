import SwiftUI

/// A page opened over Jobs.
enum JobsPage: Hashable {
    /// Dropped or Closed.
    case fold(JobsSection.Fold)
    /// A job's page, as its state has it; `sent` is the job sent just before it opened, for the Undo line.
    case job(Int, sent: Int? = nil)
    case files(Int)
    /// One of a job's files opened: its path on the computer, and what it's called.
    case file(Int, path: String, title: String)
    case posting(Int)
    case did(Int)
    /// The people at a job's company.
    /// A question that needs him, on its own page, with the rows Next walks (fixes-plan decisions 7, 8).
    case question(Int, row: String, walk: [String])
    /// A question only he can answer, by its place in the job's ask (fixes-plan decisions 12–15).
    case answer(Int, at: Int)
}

/// The pages opened over Jobs, each over the one it came from, sliding in from the right and back out
/// the way Back goes. Confirm, Send or Send back puts the next job in the page's place.
struct JobsPages: View {
    /// One page in the stack: its place stays while what it shows changes.
    struct Entry: Identifiable, Equatable {
        let id: Int
        var page: JobsPage
    }

    let jobs: JobsModel
    @Binding var stack: [Entry]
    /// How the pages over an entry, by its id, cover it (M3).
    var cover: (Int) -> PageCover = { _ in .none }
    /// An application's Open Your answers: Settings, on Your answers.
    var onYourAnswers: () -> Void = {}
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            ForEach(stack) { entry in
                // The next job slides in over the one just sent; Back slides the whole page out.
                ZStack {
                    page(entry)
                        .id(entry.page)
                        .transition(
                            .asymmetric(
                                insertion: MotionToken.transition(.move(edge: .trailing), reduceMotion: reduceMotion),
                                removal: .opacity))
                }
                .coveredByPage(cover(entry.id))
                .transition(MotionToken.transition(.move(edge: .trailing), reduceMotion: reduceMotion))
                .zIndex(Double(entry.id))
            }
        }
    }

    @ViewBuilder private func page(_ entry: Entry) -> some View {
        switch entry.page {
        case .fold(let fold):
            JobsFoldPage(
                fold: fold, jobs: jobs.fold(fold), calendar: jobs.calendar, onOpen: { push(.job($0)) },
                onPutBack: { num in
                    jobs.putBack(num)
                    // The last one put back: the list is gone, and New shows it back.
                    if jobs.fold(fold).isEmpty { pop() }
                }, onBack: pop)
        case .job(let num, let sent):
            jobPage(num, sent: sent)
        case .files(let num):
            JobFilesPage(
                jobs: jobs, num: num, onOpen: { push(.file(num, path: $0.path, title: $0.title)) }, onBack: pop)
        case .file(let num, let path, let title):
            JobFilePage(
                title: title, company: jobs.job(num)?.company ?? "", state: jobs.file(path),
                onRetry: { jobs.open(path) }, onBack: pop
            )
            .task { jobs.open(path) }
        case .posting(let num):
            JobPostingPage(jobs: jobs, num: num, onBack: pop)
        case .did(let num):
            WhatItDidPage(jobs: jobs, num: num, onBack: pop)
        case .question(let num, let row, let walk):
            QuestionPage(
                jobs: jobs, num: num, row: row, walk: walk,
                onNext: { next in
                    if let next { replace(.question(num, row: next, walk: walk)) } else { pop() }
                }, onBack: pop)
        case .answer(let num, let at):
            answerPage(num, at: at)
        }
    }

    /// Next and an empty required question put another of the ask's questions in the page's place; Back
    /// goes to the list.
    private func answerPage(_ num: Int, at: Int) -> some View {
        AnswerAskPage(
            jobs: jobs, num: num, at: at, onMove: { replace(.answer(num, at: $0)) }, onDone: pop, onBack: pop)
    }

    @ViewBuilder private func jobPage(_ num: Int, sent: Int?) -> some View {
        let job = jobs.job(num)
        // A job's page follows its state; a tap that moves it off its section goes back to the list, except
        // in Ready, where the next job opens.
        switch job?.state {
        case .some(let state) where state.tab == .ready:
            ApplicationPage(
                jobs: jobs, num: num, sent: sent, onOpen: push,
                onNext: { next, sent in
                    if let next { replace(.job(next, sent: sent)) } else { pop() }
                }, onBack: pop, onYourAnswers: onYourAnswers)
        case .some(let state) where state.tab == .new:
            NewJobPage(jobs: jobs, num: num, onOpen: push, onDone: pop, onBack: pop)
        case .some(.answer):
            answerPage(num, at: 0)
        case .some(let state) where state.needsYou:
            AskPage(jobs: jobs, num: num, onOpen: push, onDone: pop, onBack: pop)
        case .some(let state) where state.working:
            WorkingPage(jobs: jobs, num: num, onOpen: push, onDone: pop, onBack: pop)
        default:
            AppliedPage(jobs: jobs, num: num, onOpen: push, onBack: pop)
        }
    }

    // MARK: Moving

    static func pushed(_ page: JobsPage, on stack: [Entry]) -> [Entry] {
        stack + [Entry(id: (stack.last?.id ?? 0) + 1, page: page)]
    }

    private func push(_ page: JobsPage) {
        withAnimation(MotionToken.push.animation(reduceMotion: reduceMotion)) { stack = Self.pushed(page, on: stack) }
    }

    private func pop() {
        withAnimation(MotionToken.leave.animation(reduceMotion: reduceMotion)) { _ = stack.popLast() }
    }

    private func replace(_ page: JobsPage) {
        guard !stack.isEmpty else { return }
        withAnimation(MotionToken.push.animation(reduceMotion: reduceMotion)) { stack[stack.count - 1].page = page }
    }
}
