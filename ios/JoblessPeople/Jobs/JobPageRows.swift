import SwiftUI

/// A job page's rows, one set in one order (critique #8; `look/full/app`): Why it fits (the score, opening
/// in place), Resume and cover letter, The posting, What it did (the step count), People (how many, once
/// known); what doesn't exist yet is left out.
struct JobPageRows: View {
    let job: JobsList.Job
    var files = true
    /// The steps What it did lists; none on a page that shows them.
    var did = 0
    /// The people known at the company; `nil` leaves the row out (an applied job's page has it on top).
    var people: Int?
    @Binding var fitsOpen: Bool
    /// Why it fits stays open, as on a New job's page.
    var fitsStays = false
    /// The first row's line.
    var divider = 0
    var onOpen: (JobsPage) -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let num = job.num
        // The rows keep the lines they had when Standard answers came first (October 30), so no page redraws.
        WhyItFits(
            score: JobsRowWords.score(job.score), reasons: job.why, isOpen: fitsOpen, divider: divider + 1,
            stays: fitsStays,
            onToggle: {
                withAnimation(FoldMotion.animation(opening: !fitsOpen, reduceMotion: reduceMotion)) {
                    fitsOpen.toggle()
                }
            })
        if files {
            FoldRow(title: "Resume and cover letter", divider: divider + 2) { onOpen(.files(num)) }
        }
        FoldRow(title: "The posting", divider: divider + 3) { onOpen(.posting(num)) }
        if did > 0 {
            FoldRow(title: "What it did", right: "\(did)", divider: divider + 4) { onOpen(.did(num)) }
        }

    }

    /// The People row's count; none when no one is known yet.
    static func count(_ people: Int) -> String? { people > 0 ? "\(people)" : nil }

    /// The job's files exist: the resume or the cover letter the agent made.
    static func hasFiles(_ job: JobsList.Job, sheet: JobSheetData?) -> Bool {
        job.resume != nil || job.coverLetter != nil || sheet?.resume != nil
    }
}
