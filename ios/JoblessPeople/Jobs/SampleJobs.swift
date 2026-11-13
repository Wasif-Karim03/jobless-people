#if DEBUG
    import Foundation

    /// The mock's one set of jobs, for previews and snapshots: Tuesday, October 27, 9:41 AM. Companies,
    /// people and numbers are made up.
    enum SampleJobs {
        static let calendar: Calendar = {
            var calendar = Calendar(identifier: .gregorian)
            calendar.timeZone = TimeZone(identifier: "America/Toronto") ?? .current
            calendar.locale = Locale(identifier: "en_US")
            return calendar
        }()

        static let now = date(2026, 10, 27, 9, 41)

        static func date(_ year: Int, _ month: Int, _ day: Int, _ hour: Int = 9, _ minute: Int = 0) -> Date {
            calendar.date(from: DateComponents(year: year, month: month, day: day, hour: hour, minute: minute)) ?? .now
        }

        /// The jobs ticked on New in the mock (Prepare 3).
        static let ticked: Set<Int> = [901, 903, 911]

        static func job(
            _ num: Int, _ company: String, _ role: String, _ state: JobState, score: Double? = nil,
            since: Date? = nil, posted: String = "2026-10-20"
        ) -> JobsList.Job {
            JobsList.Job(
                num: num, company: company, role: role, state: state, score: score, posted: posted,
                wall: state == .account ? "account" : "none", since: since ?? date(2026, 10, 25))
        }

        static var list: JobsList {
            JobsList(at: now, jobs: new + inProgress + ready + applied)
        }

        /// The list with Larchmont waiting on three questions only the owner can answer.
        static var answerList: JobsList {
            var list = list
            list.jobs.append(contentsOf: [larchmont, ridgeway])
            return list
        }

        /// The list with Tessel's send not confirmed: Submit was clicked and nothing read after it.
        static var unconfirmedList: JobsList {
            var list = list
            if let at = list.jobs.firstIndex(where: { $0.num == 831 }) {
                list.jobs[at].state = .stuck
                list.jobs[at].steps = 14
                list.jobs[at].ask = JobsList.Ask(
                    id: "stop-831", words: "The last send wasn't confirmed: check at your computer", unconfirmed: true)
            }
            return list
        }

        /// A county, a yes/no about the owner and a start date.
        static let larchmont: JobsList.Job = {
            var larchmont = job(
                850, "Larchmont Mutual", "Software Engineer I", .answer, score: 4.1, since: date(2026, 10, 27, 9, 20))
            larchmont.ask = JobsList.Ask(
                id: "ask-850",
                words: "County; Do you have any relatives working at Larchmont Mutual?; Earliest start date",
                site: "Workday",
                questions: [
                    .init(label: "County"),
                    .init(
                        label: "Do you have any relatives working at Larchmont Mutual?", kind: "radio",
                        options: ["Yes", "No"]),
                    .init(label: "What is your earliest available start date?", kind: "date"),
                ])
            larchmont.steps = 14
            return larchmont
        }()

        /// A follow-up and a question about the owner's current job, as the answer brief asks them, each with
        /// what it follows and the agent's answer.
        static let ridgeway: JobsList.Job = {
            var ridgeway = job(
                750, "Ridgeway", "Software Engineer", .answer, score: 4.0, since: date(2026, 10, 28, 9, 5))
            ridgeway.ask = JobsList.Ask(
                id: "ask-750", words: "If yes, what percent?; Notice period", site: "Workday",
                questions: [
                    .init(
                        label: "If yes, what percent?", kind: "radio",
                        options: ["Less than 25%", "25–50%", "50–75%", "More than 75%"],
                        context: "It follows “Are you willing to travel for this role?”, answered Yes.",
                        proposed: "25–50%"),
                    .init(
                        label: "Notice period", context: "In Work experience, about your current job.",
                        proposed: "Two weeks"),
                ])
            ridgeway.steps = 9
            return ridgeway
        }()

        static let new: [JobsList.Job] = {
            var askwell = job(
                901, "Askwell", "Full Stack Software Engineer, New Grad", .new, score: 4.2, posted: "2026-10-21")
            askwell.location = "Canada"
            askwell.workMode = "Remote"
            askwell.comp = "120,000–150,000 USD"
            askwell.closes = "2026-11-06"
            askwell.url = "https://job-boards.greenhouse.io/askwell"
            askwell.site = "Greenhouse"
            askwell.jd = askwellPosting
            askwell.why = [
                "Full-stack TypeScript and Python, as in your capstone.", "New grad, and remote in Canada.",
                "The pay is above your floor.",
            ]
            var tally = job(904, "Tally", "Software Engineer, Early Career", .new, score: 3.8)
            tally.applied = "2025-10-20"
            tally.why = [
                "Fintech, which you said you'd like.", "TypeScript and Python, as in your capstone.",
                "Early career, and remote in Canada.",
            ]
            let put = ["Novra", "Tradewell", "Terrix", "M3K", "Pivra", "Nexaly"].enumerated().map { n, company in
                job(940 + n, company, "Software Developer", .dropped, score: 3.5, since: date(2026, 10, 20 + n))
            }
            let closed = ["Viewlot", "EnrollPath", "ChartWellCare", "Tall Oak"].enumerated().map { n, company in
                var closed = job(
                    950 + n, company, "Software Engineer", .closed, score: 3.6, since: date(2026, 10, 21 + n))
                closed.closedWhy = "Page gone"
                return closed
            }
            return [
                askwell,
                job(902, "Vector9", "Junior Frontend Software Engineer", .new, score: 4.0),
                job(903, "Falcon Mobile", "MES Software Engineer", .new, score: 3.9),
                tally,
                job(911, "Steadfast", "Data Analyst", .account, score: 4.4),
                job(912, "Urbana", "Angular Developer", .account, score: 3.8),
                job(913, "Whitfield News", "Software Engineer", .account, score: 3.7),
            ] + put + closed
        }()

        static let inProgress: [JobsList.Job] = {
            var harbor = job(
                821, "Harbor & Stone", "Software Engineer Program", .allow, score: 4.3, since: date(2026, 10, 27, 8, 2))
            harbor.ask = JobsList.Ask(
                id: "ask-821", words: "Sign in with Google on Workday, to make the account for this job",
                site: "Workday", remember: true)
            harbor.steps = 9
            harbor.resume = "output/cv-harbor-stone.pdf"
            var plumb = job(822, "Plumb", "Software Engineer", .robot, score: 4.0, since: date(2026, 10, 27, 8, 30))
            plumb.ask = JobsList.Ask(
                id: "ask-822", words: "Robot check on Workday, waiting at your computer.", site: "Workday",
                view: URL(string: "http://192.168.1.20:9339/job/822?k=0123456789abcdef0123456789abcdef"))
            plumb.steps = 8
            plumb.resume = "output/cv-plumb.pdf"
            var copper = job(
                823, "Copperline Health", "BI Developer", .stuck, score: 3.9, since: date(2026, 10, 27, 9, 5))
            copper.ask = JobsList.Ask(id: "ask-823", words: "The form stopped loading on page 3.")
            copper.steps = 8
            copper.resume = "output/cv-copperline.pdf"
            var tessel = job(
                831, "Tessel", "Software Engineer, New Grad", .preparing, score: 4.4, since: date(2026, 10, 27, 9, 20))
            tessel.live = "Filling the form, page 2 of 4"
            tessel.resume = "output/cv-tessel.pdf"
            var cartful = job(
                832, "Cartful", "Developer, New Grad", .preparing, score: 4.2, since: date(2026, 10, 27, 9, 30))
            cartful.live = "Writing the cover letter"
            var vale = job(833, "Vale Health", "Software Engineer I", .line, score: 3.9)
            vale.line = 1
            var harrow = job(834, "Harrow-Vane", "Associate Software Engineer", .line, score: 3.8)
            harrow.line = 2
            return [harbor, plumb, copper, tessel, cartful, vale, harrow]
        }()

        static let ready: [JobsList.Job] = {
            var keystone = job(841, "Keystone Health", "Software Engineer", .check, score: 4.1)
            keystone.fixed = true
            var paxa = job(842, "Paxa", "SW Engineer (Python/Java, LangChain, RAG)", .check, score: 4.0)
            paxa.unsure = 2
            var northstack = job(843, "Northstack", "Associate Forward Deployed Engineer", .check, score: 3.9)
            northstack.unsure = 1
            var lendora = job(851, "Lendora", "Software Engineer I", .ready, score: 4.2)
            lendora.closes = "2026-10-30"
            var wave = job(852, "Wave Lending", "Software Engineer", .ready, score: 4.3)
            wave.why = [
                "Python and React, the two you know best.", "New grad, and remote in Canada.",
                "The pay is above your floor.", "A fintech, which you said you'd like.",
            ]
            wave.steps = 12
            let more = [
                "Taskly", "Koda", "Tidewater", "Ilo", "Benefold", "Driftly", "Callnest", "Nubirra", "Clearfen", "Tealmark",
                "Paybrook", "Guildly", "Wealthory", "Lendwell", "Homefully", "Larkspur", "Docnest", "Ritewell",
            ].enumerated().map { n, company in
                job(860 + n, company, "Software Engineer", .ready, score: 3.9 - Double(n) * 0.05)
            }
            return [
                keystone, paxa, northstack, lendora,
                wave,
                job(853, "Lockbank", "Quantitative Analytics Associate", .ready, score: 4.1),
                job(854, "Marketry", "Software Engineer, New Grad", .ready, score: 4.0),
            ] + more
        }()

        static let applied: [JobsList.Job] = {
            var fernledger = job(701, "Fernledger", "Software Developer, New Grad", .sent, score: 4.3)
            fernledger.sentAt = "2025-10-22"
            fernledger.why = [
                "Fernledger Invest and Trade run on the Python and TypeScript you used at Elmridge.",
                "A New Grad role in Toronto, hybrid two days a week.",
                "It hires from a coding test, not years of experience.",
            ]
            fernledger.resume = "output/cv-fernledger.pdf"
            fernledger.resumeName = "Full stack"
            fernledger.coverLetter = "output/cover-fernledger.pdf"
            fernledger.steps = 12
            let sent: [(Int, String, String, String)] = [
                (702, "Vimo", "Software Developer, New Grad", "2025-10-24"),
                (703, "Quillo", "Software Engineer, Agents", "2025-10-23"),
                (704, "Orba", "Developer, AI Platforms", "2025-10-22"),
                (705, "Tally", "Software Engineer, Early Career", "2025-10-20"),
                (706, "Brightmoor", "Software Developer", "2025-10-19"),
                (707, "Paylane", "Software Developer", "2025-10-17"),
                (708, "Coinwell", "Backend Developer", "2025-10-16"),
                (709, "Nova Ledger", "Software Engineer I", "2025-10-15"),
                (710, "Velto", "Software Developer", "2025-10-14"),
                (711, "Harlow", "Junior Developer", "2025-10-13"),
                (712, "Pell", "Software Developer", "2025-10-12"),
                (713, "Maple Trust", "Developer, New Grad", "2025-10-11"),
                (714, "Cedarbank", "Software Engineer", "2025-10-10"),
                (715, "Kestrel", "Software Engineer I", "2025-10-09"),
            ]
            return [fernledger]
                + sent.map { num, company, role, at in
                    var job = job(num, company, role, .sent, score: 4.0)
                    job.sentAt = at
                    return job
                }
        }()

        /// The sheets the pages read.
        static let sheets: [JobSheetData] = [
            waveSheet, paxaSheet, keystoneSheet, tesselSheet, plumbSheet, fernledgerSheet,
        ]

        /// A job-search report, as the computer sends it.
        static let report = """
            # Evaluation: Lendora, Software Engineer I

            **Score:** 4.2/5 · **Legitimacy:** High Confidence

            ## Why it fits

            - Python and SQL every day, as the posting asks.
            - Models that decide in seconds, on systems you have built.

            ## Gaps

            | Gap | How much it matters |
            |---|---|
            | No Kafka | A plus, not a must |

            ```yaml
            final_decision: "Apply"
            ```
            """
    }
#endif
