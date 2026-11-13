import SwiftUI

/// A job's posting (decisions §6, §10 #17; `look/full/posting`): Back, The posting and the company on the
/// band; Where, Pay, Applying, Posted and Closes as rows, as in Settings, those the job has: the name
/// (`headline`) left, the value (`callout`, muted) right. Under them the posting's own text, from the copy
/// his computer saved; then Open the page, the posting in Safari. The same page from every job's page.
struct JobPostingPage: View {
    let jobs: JobsModel
    let num: Int
    var onBack: () -> Void = {}
    @Environment(\.designScale) private var scale
    @Environment(\.openURL) private var openURL

    var body: some View {
        let job = jobs.job(num)
        JobPageFrame(title: "The posting", under: job?.company, onBack: onBack) {
            if let job {
                VStack(alignment: .leading, spacing: 0) {
                    VStack(alignment: .leading, spacing: 0) {
                        let facts = Self.facts(job, calendar: jobs.calendar)
                        ForEach(Array(facts.enumerated()), id: \.offset) { place, fact in
                            JobFactRow(name: fact.name, value: fact.value, divider: place)
                        }
                    }
                    .padding(.top, scale(JobPageMetrics.factsTop))
                    text(job)
                    if let page = Self.page(job) {
                        QuietButton(title: "Open the page") { openURL(page) }
                            .padding(.top, scale(JobPageMetrics.openTop))
                    }
                }
                .padding(.leading, scale(JobsMetrics.margin))
            }
        }
        .task {
            if let jd = job?.jd { jobs.open(jd) }
        }
    }

    /// The posting's own text once it came; while it comes, or can't, a line saying so.
    @ViewBuilder private func text(_ job: JobsList.Job) -> some View {
        if let jd = job.jd {
            switch jobs.file(jd) {
            case .ready(let url):
                if let text = try? String(contentsOf: url, encoding: .utf8) { PostingText(text) }
            case .failed(let why):
                if jobs.computerOff {
                    JobPageLine(words: Self.askingOff)
                } else {
                    JobPageLine(words: why)
                    QuietButton(title: "Try again") { jobs.open(jd) }
                }
            case .asking, nil:
                JobPageLine(words: Self.asking)
            }
        }
    }

    static let asking = "Getting the posting from your computer."
    static let askingOff = "The posting shows once your computer is on."

    /// The rows a job has: where, the pay, where and how he applies, the day it was posted and the day it
    /// closes.
    static func facts(_ job: JobsList.Job, calendar: Calendar) -> [(name: String, value: String)] {
        let facts: [(String, String?)] = [
            ("Where", place(job)),
            ("Pay", job.comp),
            ("Applying", applying(job)),
            ("Posted", JobsRowWords.day(job.posted, calendar: calendar)),
            ("Closes", JobsRowWords.day(job.closes, calendar: calendar)),
        ]
        return facts.compactMap { name, value in value.map { (name, $0) } }
    }

    /// "Remote in Canada", "Hybrid in Toronto, ON"; either alone when that's all it says.
    static func place(_ job: JobsList.Job) -> String? {
        switch (job.workMode, job.location) {
        case (let mode?, let place?) where !place.localizedCaseInsensitiveContains(mode): "\(mode) in \(place)"
        case (_, let place?): place
        case (let mode?, nil): mode
        case (nil, nil): nil
        }
    }

    /// "Greenhouse, with an account": the site the form is on (else the page's host), and the account it
    /// needs.
    static func applying(_ job: JobsList.Job) -> String? {
        let host = page(job)?.host()?.replacing(/^www\./, with: "")
        guard let site = job.site ?? host else { return nil }
        return job.wall == "account" ? "\(site), with an account" : site
    }

    /// The posting on the web, when it's a web page.
    static func page(_ job: JobsList.Job) -> URL? {
        guard let page = job.url.flatMap(URL.init(string:)), ["https", "http"].contains(page.scheme) else {
            return nil
        }
        return page
    }
}

/// One fact about a posting, as a row in Settings: its name (`headline`) left, its value (`callout`, muted)
/// right, a line under it.
struct JobFactRow: View {
    let name: String
    let value: String
    let divider: Int
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let m = JobPageMetrics.self
        HStack(alignment: .firstTextBaseline, spacing: scale(SpaceToken.space4.points)) {
            Text(verbatim: name)
                .textStyle(.headline)
                .foregroundStyle(daylight.color(.text))
                .fixedSize()
            Text(verbatim: value)
                .textStyle(.callout)
                .foregroundStyle(daylight.color(.textMuted))
                .multilineTextAlignment(.trailing)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .trailing)
        }
        .padding(.top, scale(m.factTop))
        .padding(.bottom, scale(m.factBottom))
        .frame(width: scale(JobsMetrics.width), alignment: .leading)
        .overlay(alignment: .bottomLeading) { BrushDivider(index: divider).accessibilityHidden(true) }
        .accessibilityElement(children: .combine)
    }
}

/// The posting page, in design points (`look/full/posting`): the rows 6 under the page's start, their words
/// 15 under the line above and 16 over their own; Open the page's words 22 under the text (the word's
/// button is 44 tall).
extension JobPageMetrics {
    static let factsTop: CGFloat = 6
    static let factTop: CGFloat = 15
    static let factBottom = SpaceToken.space4.points
    static let openTop: CGFloat = 10
}

#if DEBUG
    #Preview("Askwell, Light") {
        ScreenFrame(daylight: .morning) { JobsPagePreview { JobPostingPage(jobs: $0, num: 901) } }
    }

    #Preview("Askwell, Evening") {
        ScreenFrame(daylight: .evening) { JobsPagePreview { JobPostingPage(jobs: $0, num: 901) } }
    }
#endif
