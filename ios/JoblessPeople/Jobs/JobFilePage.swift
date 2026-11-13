import SwiftUI

/// One of a job's files, fetched from the computer (decisions §6, `look/full/file`): Back, the file's name
/// (Resume, Cover letter) and the company on the band; a PDF's pages one under the other, each the page's
/// width on the look's paper, scrolling, read only, with pinch to zoom. A report or a saved posting is drawn
/// from its Markdown (my design). While it comes, a line says so; if it can't come, why, with Try again.
struct JobFilePage: View {
    /// "Report", "Resume"…
    let title: String
    let company: String
    /// `nil` before it was asked for.
    let state: JobsModel.FileState?
    var onRetry: () -> Void = {}
    var onBack: () -> Void = {}
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        JobPageFrame(title: title, under: company, scrolls: pdf == nil, onBack: onBack) {
            if let pdf {
                PaperPages(url: pdf, paper: daylight.hex(.paper), scrim: daylight.hex(.scrim))
            } else {
                content.padding(.leading, scale(JobsMetrics.margin))
            }
        }
    }

    /// The file is a PDF that came: its pages scroll on their own.
    private var pdf: URL? {
        guard case .ready(let url) = state, url.pathExtension.lowercased() == "pdf" else { return nil }
        return url
    }

    @ViewBuilder private var content: some View {
        switch state {
        case .ready(let url):
            if let text = try? String(contentsOf: url, encoding: .utf8) {
                ReportView(text: ReportText(text))
            } else {
                problem("This file couldn't be read on the phone.")
            }
        case .failed(let why):
            problem(why)
        case .asking, nil:
            Text("Asking your computer for it…")
                .textStyle(.body)
                .foregroundStyle(daylight.color(.textMuted))
        }
    }

    private func problem(_ why: String) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(why)
                .textStyle(.body)
                .foregroundStyle(daylight.color(.error))
                .fixedSize(horizontal: false, vertical: true)
            QuietButton(title: "Try again", action: onRetry)
        }
        .frame(width: scale(JobsMetrics.width), alignment: .leading)
    }
}

/// A file opened, in design points (`look/full/file`): the first page 20 under the page's start, 16 between
/// pages.
extension JobPageMetrics {
    static let fileTop: CGFloat = 20
    static let fileGap = SpaceToken.space4.points
}

#if DEBUG
    #Preview("Asking, Light") {
        ScreenFrame(daylight: .morning) {
            JobFilePage(title: "Report", company: "Larkspur Health", state: .asking)
        }
    }

    #Preview("Failed, Evening") {
        ScreenFrame(daylight: .evening) {
            JobFilePage(title: "Resume", company: "Larkspur Health", state: .failed("Your computer is offline."))
        }
    }
#endif
