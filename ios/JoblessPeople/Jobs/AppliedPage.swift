import SwiftUI

/// An applied job's page (decisions §4 Applied, §9, §11; `look/full/stand`, `people`): "Sent Oct 22" under
/// the role; People first; then the whole application as it went, to read only; then the rows. Nothing
/// pinned.
struct AppliedPage: View {
    let jobs: JobsModel
    let num: Int
    var onOpen: (JobsPage) -> Void = { _ in }
    var onBack: () -> Void = {}
    @State private var fitsOpen = false
    @Environment(\.designScale) private var scale

    init(
        jobs: JobsModel, num: Int, onOpen: @escaping (JobsPage) -> Void = { _ in },
        onBack: @escaping () -> Void = {}
    ) {
        self.jobs = jobs
        self.num = num
        self.onOpen = onOpen
        self.onBack = onBack
    }

    var body: some View {
        let job = jobs.job(num)
        let sheet = jobs.sheet(of: num)
        JobPageFrame(
            title: job?.company ?? "", under: job?.role, also: job.flatMap { sentLine($0, sheet: sheet) },
            onBack: onBack
        ) {
            if let job {
                VStack(alignment: .leading, spacing: 0) {
                    let shown = sheet?.asSent ?? []
                    if let sheet {
                        ForEach(Array(shown.enumerated()), id: \.element.id) { place, row in
                            AnswerRow(
                                jobs: jobs, num: num, row: row, divider: 1 + place, isOpen: false,
                                sent: true)
                        }
                        JobPageRows(
                            job: job, files: JobPageRows.hasFiles(job, sheet: sheet), did: sheet.steps.count,
                            fitsOpen: $fitsOpen, divider: 1 + shown.count, onOpen: onOpen)
                    } else {
                        JobPageLine(words: jobs.online ? ApplicationPage.asking : ApplicationPage.askingOff)
                        JobPageRows(
                            job: job, files: JobPageRows.hasFiles(job, sheet: nil), did: job.steps,
                            fitsOpen: $fitsOpen, divider: 1, onOpen: onOpen)
                    }
                }
                .padding(.leading, scale(JobsMetrics.margin))
            }
        }
        .task { jobs.askForSheet(num) }
    }

    /// "Sent Oct 22".
    private func sentLine(_ job: JobsList.Job, sheet: JobSheetData?) -> String? {
        let day =
            JobsRowWords.day(job.sentAt, calendar: jobs.calendar)
            ?? sheet?.sent?.at.map { JobsRowWords.day($0, calendar: jobs.calendar) }
        return day.map { "Sent \($0)" }
    }
}

#if DEBUG
    #Preview("Fernledger, Light") {
        ScreenFrame(daylight: .morning) { JobsPagePreview { AppliedPage(jobs: $0, num: 701) } }
    }

    #Preview("Fernledger, Evening") {
        ScreenFrame(daylight: .evening) { JobsPagePreview { AppliedPage(jobs: $0, num: 701) } }
    }
#endif
