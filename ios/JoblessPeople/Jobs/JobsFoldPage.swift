import SwiftUI

/// Dropped or Closed, opened from its row (decisions §4, §9; `look/dropped.html` A): Back and the name on
/// the band, the jobs newest first. Put back at each row's right sends the job back to New; Closed says how
/// the check judged it closed. A tap on a row opens the job.
struct JobsFoldPage: View {
    let fold: JobsSection.Fold
    let jobs: [JobsList.Job]
    let calendar: Calendar
    var onOpen: (Int) -> Void = { _ in }
    var onPutBack: (Int) -> Void = { _ in }
    var onBack: () -> Void = {}
    @Environment(\.designScale) private var scale

    var body: some View {
        JobPageFrame(title: fold.title, onBack: onBack) {
            VStack(alignment: .leading, spacing: 0) {
                ForEach(Array(jobs.enumerated()), id: \.element.num) { place, job in
                    row(job, place: place)
                }
            }
            .padding(.leading, scale(JobsMetrics.margin))
            .padding(.top, scale(JobsMetrics.foldListTop))
        }
    }

    private func row(_ job: JobsList.Job, place: Int) -> some View {
        JobRow(
            company: job.company, role: job.role, third: fold == .closed ? job.closedWhy : nil, thirdMuted: true,
            right: .none, divider: place, onOpen: { onOpen(job.num) }
        )
        .overlay(alignment: .topTrailing) {
            QuietButton(title: "Put back") { onPutBack(job.num) }
                .accessibilityLabel("Put back \(job.company)")
        }
    }
}

#if DEBUG
    #Preview("Closed, Light") {
        ScreenFrame(daylight: .morning) {
            JobsFoldPage(
                fold: .closed, jobs: SampleJobs.list.jobs.filter { $0.state == .closed }, calendar: SampleJobs.calendar)
        }
    }

    #Preview("Dropped, Evening") {
        ScreenFrame(daylight: .evening) {
            JobsFoldPage(
                fold: .dropped, jobs: SampleJobs.list.jobs.filter { $0.state == .dropped },
                calendar: SampleJobs.calendar)
        }
    }
#endif
