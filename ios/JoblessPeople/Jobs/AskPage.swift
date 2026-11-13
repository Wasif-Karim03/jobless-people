import SwiftUI

/// A Needs you job's page (decisions §4, §9, §10 #15, #16; `look/full/ask`, `deny`, `robot`, `stuck`,
/// `refused`): the ask first, then the rows: Why it fits, Resume and cover letter, The posting, What it
/// did. Pinned: Deny (soft) over Allow; once Do this instead has words, Deny alone as the main. I'm at my
/// computer on a robot check (October 31: the agent opens the puzzle once he's there), as the soft one over Do
/// it on my phone when the Mac is on the home Wi‑Fi (November 1: says so, then opens the check's tab in
/// Safari). Not for me (soft) over
/// Try again on a Stuck job; on a send that wasn't confirmed, I sent it (soft) over Try again, and Not for me
/// the last row, muted (fixes-plan B4). Each goes back to the list.
struct AskPage: View {
    let jobs: JobsModel
    let num: Int
    var onOpen: (JobsPage) -> Void = { _ in }
    var onDone: () -> Void = {}
    var onBack: () -> Void = {}
    @State private var instead = ""
    @State private var remember = false
    @State private var fitsOpen = false
    @State private var pinHeight: CGFloat = 0
    @Environment(\.designScale) private var scale
    @Environment(\.openURL) private var openURL

    init(
        jobs: JobsModel, num: Int, instead: String = "", onOpen: @escaping (JobsPage) -> Void = { _ in },
        onDone: @escaping () -> Void = {}, onBack: @escaping () -> Void = {}
    ) {
        self.jobs = jobs
        self.num = num
        _instead = State(initialValue: instead)
        self.onOpen = onOpen
        self.onDone = onDone
        self.onBack = onBack
    }

    var body: some View {
        let job = jobs.job(num)
        let sheet = jobs.sheet(of: num)
        ZStack(alignment: .topLeading) {
            JobPageFrame(title: job?.company ?? "", under: job?.role, bottomRoom: pinHeight, onBack: onBack) {
                if let job {
                    VStack(alignment: .leading, spacing: 0) {
                        if let word = job.state.word {
                            JobAskBlock(
                                word: word, words: job.ask?.words ?? "",
                                instead: job.state == .allow ? $instead : nil,
                                remember: job.state == .allow && job.ask?.remember == true ? $remember : nil,
                                id: "\(num)", divider: 0)
                        }
                        JobPageRows(
                            job: job, files: JobPageRows.hasFiles(job, sheet: sheet),
                            did: sheet?.steps.count ?? job.steps, people: jobs.people(num).count,
                            fitsOpen: $fitsOpen, divider: 1, onOpen: onOpen)
                        if Self.sentItShown(job) {
                            NotForMeRow { run(.notForMe) }
                        }
                    }
                    .padding(.leading, scale(JobsMetrics.margin))
                }
            }
            if let job {
                let buttons = Self.buttons(
                    state: job.state, instead: instead, unconfirmed: Self.sentItShown(job),
                    phone: job.ask?.view != nil && !jobs.computerOff)
                JobPagePin(
                    soft: buttons.soft.map(action), main: buttons.main.map(action), computerOff: jobs.computerOff,
                    onHeight: { pinHeight = $0 })
            }
        }
    }

    private func action(_ choice: Choice) -> JobPageAction {
        JobPageAction(title: choice.title, whenOff: choice.whenOff, confirms: choice.confirms) { run(choice) }
    }

    enum Choice: Equatable {
        case deny, allow, did, phone, notForMe, retry, sentIt

        /// Not for me asks once more (#750).
        var confirms: Bool { self == .notForMe }

        /// While the computer is off, each but Not for me asks first (Claude's words).
        var whenOff: JobPageAction.WhenOff? {
            let answer = "Your answer goes once your computer is on."
            return switch self {
            case .deny: .init(title: "Deny when it's on", line: answer)
            case .allow: .init(title: "Allow when it's on", line: answer)
            case .did, .phone, .sentIt: .init(title: "Say so when it's on", line: answer)
            case .retry: .init(title: "Try again when it's on", line: "It tries again once your computer is on.")
            case .notForMe: nil
            }
        }

        var title: String {
            switch self {
            case .deny: "Deny"
            case .allow: "Allow"
            case .did: "I'm at my computer"
            case .phone: "Do it on my phone"
            case .notForMe: "Not for me"
            case .retry: "Try again"
            case .sentIt: "I sent it"
            }
        }
    }

    /// The ask's buttons; words in Do this instead leave only Deny, which sends them (critique #15).
    static func buttons(state: JobState, instead: String, unconfirmed: Bool = false, phone: Bool = false) -> (
        soft: Choice?, main: Choice?
    ) {
        switch state {
        case .allow:
            instead.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? (.deny, .allow) : (nil, .deny)
        case .robot: phone ? (.did, .phone) : (nil, .did)
        case .stuck: (unconfirmed ? .sentIt : .notForMe, .retry)
        default: (nil, nil)
        }
    }

    /// A Stuck send that wasn't confirmed.
    static func sentItShown(_ job: JobsList.Job) -> Bool {
        job.state == .stuck && job.ask?.unconfirmed == true
    }

    private func run(_ choice: Choice) {
        switch choice {
        case .deny: jobs.deny(num, instead: instead)
        case .allow: jobs.allow(num, remember: remember)
        case .did: jobs.did(num)
        case .phone:
            let view = jobs.job(num)?.ask?.view
            jobs.did(num)
            if let view { openURL(view) }
        case .notForMe: jobs.drop(num)
        case .retry: jobs.retry(num)
        case .sentIt: jobs.sentByHand(num)
        }
        onDone()
    }
}

#if DEBUG
    #Preview("Allow?, Light") {
        ScreenFrame(daylight: .morning) { JobsPagePreview { AskPage(jobs: $0, num: 821) } }
    }

    #Preview("Stuck, Evening") {
        ScreenFrame(daylight: .evening) { JobsPagePreview { AskPage(jobs: $0, num: 823) } }
    }
#endif
