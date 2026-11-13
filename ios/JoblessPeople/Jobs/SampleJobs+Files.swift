#if DEBUG
    import UIKit

    extension SampleJobs {
        static let askwellPosting = "jds/901-2026-10-21_askwell_full-stack-software-engineer-new-grad.md"

        /// Fernledger's resume and cover letter and Askwell's saved posting, kept as the phone keeps a job's
        /// files once they came.
        static let files: JobFiles = {
            let files = JobFiles(
                folder: URL.temporaryDirectory.appending(path: "SampleJobFiles", directoryHint: .isDirectory))
            _ = try? files.keep(paper(resume, pages: 2), for: "output/cv-fernledger.pdf")
            _ = try? files.keep(paper(letter, pages: 1), for: "output/cover-fernledger.pdf")
            _ = try? files.keep(Data(posting.utf8), for: askwellPosting)
            return files
        }()

        /// The mock's placeholder text, saved with a header as job-search saves a posting.
        static let posting = """
            # Askwell — Full Stack Software Engineer, New Grad

            Source: https://job-boards.greenhouse.io/askwell

            TITLE: Full Stack Software Engineer, New Grad
            LOCATION: Remote, Canada
            PAY: 120,000–150,000 USD
            POSTED: 2026-10-21
            ---
            ## About the role

            A new grad role on the team that builds Askwell and Ponder: the web app, the API and the tools behind them.

            ## What you'll do

            - Build features end to end, from the database to the page.
            - Work in Python and TypeScript with a small team.
            - Ship to millions of readers each week.

            ## What we look for

            - A degree in computer science or a related field, finished by 2026.
            - Some experience building full-stack apps.

            ## Pay

            120,000–150,000 USD a year, plus equity.
            """

        // MARK: The papers, drawn as the mock draws them (`look/files.html`): the name, then grey lines.

        /// One piece of a page, top down: a line of words, or a grey line `width` of the measure wide.
        private enum Mark {
            case name(String)
            case heading(String)
            case words(String)
            case line(CGFloat, dark: Bool = false)
            case gap(CGFloat)
        }

        private static let name = "Alex Moreno"

        private static var resume: [Mark] {
            var marks: [Mark] = [.name(name), .line(0.62)]
            let blocks: [(String, [(CGFloat, [CGFloat])])] = [
                ("Experience", [(0.44, [0.96, 0.90, 0.93]), (0.38, [0.94, 0.88])]),
                ("Projects", [(0.40, [0.97, 0.86]), (0.35, [0.92, 0.80])]),
                ("Education", [(0.52, [0.70])]),
                ("Skills", [(0, [0.95, 0.74])]),
            ]
            for (heading, items) in blocks {
                marks.append(.heading(heading))
                for (title, lines) in items {
                    if title > 0 { marks.append(.line(title, dark: true)) }
                    marks += lines.map { .line($0) }
                }
            }
            return marks
        }

        private static var letter: [Mark] {
            var marks: [Mark] = [.name(name), .line(0.62), .words("Dear Fernledger team,")]
            for lines: [CGFloat] in [
                [0.97, 0.94, 0.96, 0.90, 0.62], [0.95, 0.97, 0.92, 0.96, 0.88, 0.40], [0.96, 0.93, 0.95, 0.70],
            ] {
                marks.append(.gap(12))
                marks += lines.map { .line($0) }
            }
            return marks + [.words(name)]
        }

        /// A letter-size PDF of these marks, on as many pages.
        private static func paper(_ marks: [Mark], pages: Int) -> Data {
            let page = CGRect(x: 0, y: 0, width: 612, height: 792)
            // The mock's ink and grey, as a PDF made elsewhere has its own.
            let ink = UIColor(red: 0x2a / 255, green: 0x28 / 255, blue: 0x24 / 255, alpha: 1)
            let grey = UIColor(red: 0xd6 / 255, green: 0xd1 / 255, blue: 0xc6 / 255, alpha: 1)
            let left: CGFloat = 56
            let measure = page.width - left * 2
            func font(_ size: CGFloat, _ weight: CGFloat) -> UIFont {
                TextStyle.body.spec.metrics(factor: 1, weight: weight).font.withSize(size)
            }
            return UIGraphicsPDFRenderer(bounds: page).pdfData { context in
                for _ in 0..<pages {
                    context.beginPage()
                    var y: CGFloat = 54
                    func words(_ text: String, _ font: UIFont, line: CGFloat) {
                        let at = CGPoint(x: left, y: y + (line - font.lineHeight) / 2)
                        (text as NSString).draw(at: at, withAttributes: [.font: font, .foregroundColor: ink])
                        y += line
                    }
                    for mark in marks {
                        switch mark {
                        case .name(let text):
                            words(text, font(26, 700), line: 32)
                        case .heading(let text):
                            y += 26
                            words(text, font(14, 700), line: 18)
                            y += 6
                            grey.setFill()
                            UIRectFill(CGRect(x: left, y: y, width: measure, height: 1.5))
                            y += 1.5
                        case .words(let text):
                            y += 30
                            words(text, font(15, 400), line: 20)
                        case .line(let width, let dark):
                            y += dark ? 14 : 9
                            (dark ? ink.withAlphaComponent(0.55) : grey).setFill()
                            UIBezierPath(
                                roundedRect: CGRect(x: left, y: y, width: measure * width, height: 8), cornerRadius: 2
                            ).fill()
                            y += 8
                        case .gap(let height):
                            y += height
                        }
                    }
                }
            }
        }
    }
#endif
