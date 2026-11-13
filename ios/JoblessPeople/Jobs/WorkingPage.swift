import SwiftUI

/// A working job's page (decisions §9, §10 #4, #8; `look/full/working`, `sending`): the company with its
/// state word muted at the right, and the role; the steps so far open at the top, the current one in
/// accent with an open ring; then Why it fits, Resume and cover letter and The posting as rows. A soft
/// Not for me pinned at the bottom stops it; a Sending job has a soft Undo there instead. Either goes back
/// to the list.
struct WorkingPage: View {
    let jobs: JobsModel
    let num: Int
    var onOpen: (JobsPage) -> Void = { _ in }
    var onDone: () -> Void = {}
    var onBack: () -> Void = {}
    @State private var fitsOpen = false
    @State private var pinHeight: CGFloat = 0
    @Environment(\.designScale) private var scale

    var body: some View {
        let job = jobs.job(num)
        let sheet = jobs.sheet(of: num)
        ZStack(alignment: .topLeading) {
            JobPageFrame(
                title: job?.company ?? "", under: job?.role, state: job?.state.word, bottomRoom: pinHeight,
                onBack: onBack
            ) {
                if let job {
                    VStack(alignment: .leading, spacing: 0) {
                        if let sheet, !sheet.steps.isEmpty {
                            JobSteps(steps: sheet.steps, id: "\(num)", calendar: jobs.calendar)
                        } else {
                            JobPageLine(words: jobs.online ? Self.asking : ApplicationPage.askingOff)
                        }
                        JobPageRows(
                            job: job, files: JobPageRows.hasFiles(job, sheet: sheet),
                            people: jobs.people(num).count, fitsOpen: $fitsOpen, onOpen: onOpen)
                    }
                    .padding(.leading, scale(JobsMetrics.margin))
                }
            }
            if let job, let choice = Self.button(state: job.state) {
                JobPagePin(
                    soft: JobPageAction(title: choice.title, confirms: choice.confirms) { run(choice) },
                    onHeight: { pinHeight = $0 })
            }
        }
        .task { jobs.askForSheet(num) }
    }

    static let asking = "Getting the steps from your computer."

    enum Choice: Equatable {
        case notForMe, undo

        /// Not for me asks once more (#750).
        var confirms: Bool { self == .notForMe }

        var title: String {
            switch self {
            case .notForMe: "Not for me"
            case .undo: "Undo"
            }
        }
    }

    /// Undo while Sending; Not for me while it prepares, makes the account, fixes a note or waits in line.
    static func button(state: JobState) -> Choice? {
        switch state {
        case .sending: .undo
        case .preparing, .making, .fixing, .line: .notForMe
        default: nil
        }
    }

    private func run(_ choice: Choice) {
        switch choice {
        case .notForMe: jobs.drop(num)
        case .undo: jobs.undo(num)
        }
        onDone()
    }
}

#if DEBUG
    #Preview("Tessel preparing, Light") {
        ScreenFrame(daylight: .morning) { JobsPagePreview { WorkingPage(jobs: $0, num: 831) } }
    }

    #Preview("Tessel preparing, Evening") {
        ScreenFrame(daylight: .evening) { JobsPagePreview { WorkingPage(jobs: $0, num: 831) } }
    }
#endif
