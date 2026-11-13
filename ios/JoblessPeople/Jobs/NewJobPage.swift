import SwiftUI

/// A New job's page (decisions §9, §10 #8, #17; `look/full/newjob`, `newrepeat`): the company and role on
/// the band, "Applied Oct 3" under them when he applied to it before; Why it fits open for good, then The
/// posting. Not for me (soft) over Prepare (main). A Dropped or Closed job has Put back alone. Each goes
/// back to the list.
struct NewJobPage: View {
    let jobs: JobsModel
    let num: Int
    var onOpen: (JobsPage) -> Void = { _ in }
    /// The job left New's sections, or came back to them.
    var onDone: () -> Void = {}
    var onBack: () -> Void = {}
    /// Opens with Not for me's Keep showing (snapshots).
    var notForMeAsked = false
    @State private var pinHeight: CGFloat = 0
    @Environment(\.designScale) private var scale

    var body: some View {
        let job = jobs.job(num)
        let sheet = jobs.sheet(of: num)
        ZStack(alignment: .topLeading) {
            JobPageFrame(
                title: job?.company ?? "", under: job?.role,
                also: job?.applied.flatMap { JobsRowWords.day($0, calendar: jobs.calendar) }.map { "Applied \($0)" },
                bottomRoom: pinHeight, onBack: onBack
            ) {
                if let job {
                    VStack(alignment: .leading, spacing: 0) {
                        JobPageRows(
                            job: job, files: JobPageRows.hasFiles(job, sheet: sheet),
                            did: sheet?.steps.count ?? job.steps, people: jobs.people(num).count,
                            fitsOpen: .constant(true), fitsStays: true, onOpen: onOpen)
                    }
                    .padding(.leading, scale(JobsMetrics.margin))
                }
            }
            if let job {
                let buttons = Self.buttons(state: job.state)
                JobPagePin(
                    soft: buttons.soft.map(action), main: buttons.main.map(action), guarded: false,
                    computerOff: jobs.computerOff, confirmsFirst: notForMeAsked, onHeight: { pinHeight = $0 })
            }
        }
    }

    private func action(_ choice: Choice) -> JobPageAction {
        JobPageAction(title: choice.title, whenOff: choice.whenOff, confirms: choice.confirms) { run(choice) }
    }

    /// What the buttons do.
    enum Choice: Equatable {
        case notForMe, prepare, putBack

        /// While the computer is off, Prepare asks first (Claude's words); Not for me and Put back don't.
        var whenOff: JobPageAction.WhenOff? {
            self == .prepare ? .init(title: "Prepare when it's on", line: "It's prepared once your computer is on.") : nil
        }

        /// Not for me asks once more (#750).
        var confirms: Bool { self == .notForMe }

        var title: String {
            switch self {
            case .notForMe: "Not for me"
            case .prepare: "Prepare"
            case .putBack: "Put back"
            }
        }
    }

    /// Not for me over Prepare in New's sections; Put back alone on a Dropped or Closed job.
    static func buttons(state: JobState) -> (soft: Choice?, main: Choice?) {
        switch state {
        case .new, .account: (.notForMe, .prepare)
        case .dropped, .closed: (nil, .putBack)
        default: (nil, nil)
        }
    }

    private func run(_ choice: Choice) {
        switch choice {
        case .notForMe: jobs.drop(num)
        case .prepare: jobs.prepare([num])
        case .putBack: jobs.putBack(num)
        }
        onDone()
    }
}

#if DEBUG
    #Preview("Askwell, Light") {
        ScreenFrame(daylight: .morning) { JobsPagePreview { NewJobPage(jobs: $0, num: 901) } }
    }

    #Preview("Tally, applied before, Evening") {
        ScreenFrame(daylight: .evening) { JobsPagePreview { NewJobPage(jobs: $0, num: 904) } }
    }
#endif
