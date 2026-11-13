import PDFKit
import SwiftUI

/// The resume and cover letter that go, or went, with a job (decisions §6, `look/full/files`): Back,
/// Resume and cover letter and the company on the band; both files' first pages side by side, small, on the
/// look's paper, each named under it (`headline`), the resume with its version (`callout`, muted). A tap on
/// one opens the whole file. Before a file comes from the computer, its paper is blank.
struct JobFilesPage: View {
    let jobs: JobsModel
    let num: Int
    var onOpen: (File) -> Void = { _ in }
    var onBack: () -> Void = {}
    @Environment(\.designScale) private var scale

    /// One of the files: what it's called and where it is on the computer.
    struct File: Hashable {
        let title: String
        let path: String
        var version: String?
    }

    var body: some View {
        let job = jobs.job(num)
        let files = job.map { Self.files($0, sheet: jobs.sheet(of: num)) } ?? []
        JobPageFrame(title: "Resume and cover letter", under: job?.company, onBack: onBack) {
            HStack(alignment: .top, spacing: scale(JobPageMetrics.paperGap)) {
                ForEach(files, id: \.self) { file in
                    PaperThumb(file: file, state: jobs.file(file.path)) { onOpen(file) }
                }
            }
            .padding(.top, scale(JobPageMetrics.filesTop))
            .padding(.leading, scale(JobsMetrics.margin))
        }
        .task {
            for file in files { jobs.open(file.path) }
        }
    }

    /// The resume the form takes (else the job's) and the cover letter, those it has.
    static func files(_ job: JobsList.Job, sheet: JobSheetData?) -> [File] {
        var files: [File] = []
        if let resume = sheet?.resume ?? job.resume {
            files.append(File(title: "Resume", path: resume, version: job.resumeName))
        }
        if let letter = job.coverLetter { files.append(File(title: "Cover letter", path: letter)) }
        return files
    }
}

/// A file's first page, half the page's width less the gap, its name under it.
private struct PaperThumb: View {
    let file: JobFilesPage.File
    let state: JobsModel.FileState?
    let onOpen: () -> Void
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale
    @Environment(\.displayScale) private var displayScale

    private static let width = (JobsMetrics.width - JobPageMetrics.paperGap) / 2

    var body: some View {
        let m = JobPageMetrics.self
        Button(action: onOpen) {
            VStack(alignment: .leading, spacing: 0) {
                paper
                Text(verbatim: file.title)
                    .textStyle(.headline)
                    .foregroundStyle(daylight.color(.text))
                    .padding(.top, scale(m.paperNameTop))
                if let version = file.version {
                    Text(verbatim: version)
                        .textStyle(.callout)
                        .foregroundStyle(daylight.color(.textMuted))
                        .padding(.top, scale(m.personGap))
                }
            }
            .frame(width: scale(Self.width), alignment: .leading)
            .contentShape(Rectangle())
            .accessibilityElement(children: .combine)
        }
        .buttonStyle(.ink(.row))
        .accessibilityHint("Opens the whole file")
    }

    /// The first page drawn on the look's paper, or the blank paper while it comes.
    private var paper: some View {
        let m = JobPageMetrics.self
        let width = scale(Self.width)
        let page = Self.firstPage(state, pixels: width * displayScale, paper: daylight.hex(.paper))
        let tall = page.map { $0.size.height / $0.size.width } ?? m.letterTall
        return ZStack {
            if let page {
                Image(uiImage: page).resizable()
            } else {
                daylight.color(.paper)
            }
        }
        .frame(width: width, height: width * tall)
        .shadow(color: daylight.color(.scrim).opacity(m.paperShadow), radius: scale(m.paperBlur) / 2, y: scale(m.paperDown))
        .accessibilityHidden(true)
    }

    /// A PDF's first page that came, `pixels` wide, drawn once until the file changes.
    private static func firstPage(_ state: JobsModel.FileState?, pixels: CGFloat, paper: UInt32) -> UIImage? {
        guard case .ready(let url) = state, url.pathExtension.lowercased() == "pdf" else { return nil }
        let changed = try? url.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate
        let key = "\(url.path()) \(pixels) \(paper) \(changed?.timeIntervalSince1970 ?? 0)" as NSString
        if let kept = drawn.object(forKey: key) { return kept }
        guard let page = PDFDocument(url: url)?.page(at: 0) else { return nil }
        let image = Paper.image(page, pixels: pixels, paper: UIColor(Color(hex: paper)))
        drawn.setObject(image, forKey: key)
        return image
    }

    private static let drawn = NSCache<NSString, UIImage>()
}

/// The Resume and cover letter page, in design points (`look/full/files`): the pages 20 under the page's
/// start and 16 apart, each name 10 under its page; a page's shadow `scrim` at 14%, 1 down, 3 of blur. A
/// letter page until the file says its size.
extension JobPageMetrics {
    static let filesTop: CGFloat = 20
    static let paperGap = SpaceToken.space4.points
    static let paperNameTop: CGFloat = 10
    static let paperShadow = 0.14
    static let paperDown: CGFloat = 1
    static let paperBlur: CGFloat = 3
    static let letterTall: CGFloat = 11 / 8.5
}

#if DEBUG
    #Preview("Fernledger, Light") {
        ScreenFrame(daylight: .morning) { JobsPagePreview { JobFilesPage(jobs: $0, num: 701) } }
    }

    #Preview("Fernledger, Evening") {
        ScreenFrame(daylight: .evening) { JobsPagePreview { JobFilesPage(jobs: $0, num: 701) } }
    }
#endif
