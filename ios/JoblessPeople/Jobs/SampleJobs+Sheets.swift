#if DEBUG
    import Foundation

    /// The mock's application sheets: Wave Lending ready to send, Paxa with two guesses, and Paxa again as it
    /// comes back Fixed; Keystone Health back from a note.
    extension SampleJobs {
        typealias Question = JobSheetData.Question

        /// The eleven answers every form asks (`look/full/std`).
        static let standardAnswers: [Question] = [
            Question(label: "Email", value: "alex@example.com", source: "profile"),
            Question(label: "Phone", value: "(416) 555-0134", source: "profile"),
            Question(label: "Where are you located?", value: "Toronto, Ontario", source: "profile"),
            Question(
                label: "Are you legally eligible to work in Canada?", kind: "select", options: ["Yes", "No"],
                value: "Yes",
                source: "profile"),
            Question(
                label: "Will you now or in the future require sponsorship?", kind: "radio", options: ["Yes", "No"],
                value: "No", source: "profile"),
            Question(label: "What are your salary expectations?", value: "95,000–110,000 CAD", source: "learned"),
            Question(label: "Are you open to relocating?", value: "Yes, within Canada", source: "learned"),
            Question(label: "Can you work Eastern Time hours?", value: "Yes", source: "learned"),
            Question(label: "LinkedIn profile", value: "linkedin.com/in/example", source: "profile"),
            Question(label: "GitHub or portfolio", value: "github.com/example", source: "profile"),
            Question(label: "How did you hear about us?", value: "Company website", source: "kept"),
        ]

        /// The steps of a job prepared and ready (`look/full/did`'s words).
        static func steps(site: String, at hour: Int, _ minute: Int) -> [JobSheetData.Step] {
            let words = [
                "Checked the posting is still open", "Read the posting and scored it", "Opened the form on \(site)",
                "Filled in your name, email and phone", "Wrote 1 answer for this job",
                "Filled 11 standard answers from Your answers", "Picked the resume", "Wrote the cover letter",
                "Attached the resume and cover letter", "Checked every page matches", "Saved the form on \(site)",
                "Stopped before Submit",
            ]
            return words.enumerated().map { n, words in
                JobSheetData.Step(
                    words: words, command: n == 2 ? "node scripts/apply/form.mjs open 852" : nil,
                    at: date(2026, 10, 26, hour, minute + n))
            }
        }

        static let waveSheet = JobSheetData(
            num: 852, at: date(2026, 10, 26, 14, 30),
            questions: [
                Question(
                    label: "Why Wave Lending?",
                    value:
                        "Wave makes paying off student loans simpler and cheaper. I want to build the systems that keep that quick and fair for every borrower.",
                    source: "drafted", written: true),
                Question(
                    label: "When can you start?", value: "Two weeks after an offer", source: "learned", tidied: true),
            ] + standardAnswers,
            hash: "wave-1", resume: "output/cv-wave.pdf", steps: steps(site: "Greenhouse", at: 14, 10))

        static let paxaHybrid = "Are you willing to work hybrid in Bayview, 3 days a week?"
        /// Workday's list without either major: the agent's nearest pick.
        static let fieldsOfStudy = [
            "Accounting", "Biology", "Business Administration", "Computer and Information Sciences", "Economics",
            "Electrical Engineering", "Finance", "Information Technology", "Mathematics and Statistics", "Physics",
            "Psychology", "Sociology",
        ]
        static let paxaHybridNote = "Yes, but only 2 days a week; I can be on site Tuesday and Thursday."

        static let paxaSheet = JobSheetData(
            num: 842, at: date(2026, 10, 26, 15, 0),
            questions: [
                Question(label: paxaHybrid, kind: "select", value: "Yes", source: "unsure", unsure: true),
                Question(
                    label: "Do you have production experience with LangChain?",
                    value: "Yes, in two projects: a retrieval tool for my capstone and an internal Q&A bot.",
                    source: "unsure", unsure: true),
                Question(
                    label: "Field of Study", kind: "combobox", required: true, options: fieldsOfStudy,
                    value: "Computer and Information Sciences", source: "unsure", unsure: true),
                Question(
                    label: "Why Paxa?",
                    value:
                        "Paxa moves money for billions of people, and the AI work here touches every one of those payments. I want to build agentic systems where reliability is the whole job.",
                    source: "drafted", written: true),
            ] + standardAnswers,
            hash: "paxa-1", steps: steps(site: "Workday", at: 15, 0))

        /// Paxa back from the owner's notes (`look/full/fixed`).
        static let paxaFixedSheet = JobSheetData(
            num: 842, at: date(2026, 10, 27, 8, 40),
            questions: [
                Question(
                    label: paxaHybrid, kind: "select",
                    value: "Yes, 2 days a week: I can be on site Tuesday and Thursday.",
                    source: "you", fixed: .init(was: "Yes", note: paxaHybridNote)),
                Question(
                    label: "Why Paxa?",
                    value:
                        "I want to build agentic systems where reliability is the whole job, and at Paxa every payment depends on it.",
                    source: "rewritten", written: true,
                    fixed: .init(
                        was:
                            "Paxa moves money for billions of people, and the AI work here touches every one of those payments. I want to build agentic systems where reliability is the whole job.",
                        note: "Shorter, and lead with reliability.")),
                Question(
                    label: "Do you have production experience with LangChain?",
                    value: "Yes, in two projects: a retrieval tool for my capstone and an internal Q&A bot.",
                    source: "you"),
            ] + standardAnswers,
            hash: "paxa-2", steps: steps(site: "Workday", at: 15, 0))

        static let keystoneSheet = JobSheetData(
            num: 841, at: date(2026, 10, 27, 7, 50),
            questions: [
                Question(
                    label: "Why Keystone Health?",
                    value: "I want to build software that gets people their care faster.",
                    source: "rewritten", written: true,
                    fixed: .init(was: "I like healthcare.", note: "Say what I'd build."))
            ] + standardAnswers,
            hash: "keystone-2", steps: steps(site: "Lever", at: 7, 20))
        typealias Step = JobSheetData.Step

        /// Steps at the given times, the last one in `last`'s state.
        static func steps(_ items: [(String, Int, Int)], last: Step.State) -> [Step] {
            items.enumerated().map { n, item in
                Step(
                    words: item.0, command: n == 0 ? "node check-liveness.mjs" : nil,
                    at: date(2026, 10, 27, item.1, item.2), state: n == items.count - 1 ? last : .done)
            }
        }

        /// Tessel while it prepares (`look/full/working`).
        static let tesselSteps: [(String, Int, Int)] = [
            ("Checked the posting is still open", 9, 20), ("Read the posting and scored it 4.4", 9, 20),
            ("Wrote 3 answers for this job", 9, 22), ("Filled 16 standard answers from Your answers", 9, 23),
            ("Picked the resume", 9, 23), ("Filling the form, page 2 of 4", 9, 24),
        ]

        static let tesselSheet = JobSheetData(
            num: 831, at: date(2026, 10, 27, 9, 24), hash: "tessel-1", steps: steps(tesselSteps, last: .now))

        /// Tessel as it sends (`look/full/sending`).
        static let tesselSending = JobSheetData(
            num: 831, at: date(2026, 10, 27, 9, 40), hash: "tessel-2",
            steps: steps(
                [
                    ("Opened the Greenhouse form", 9, 38), ("Filled in your 19 approved answers", 9, 39),
                    ("Checked each one matches", 9, 40), ("Sending", 9, 40),
                ], last: .now))

        /// Plumb, waiting on a robot check (`look/full/did`).
        static let plumbSheet = JobSheetData(
            num: 822, at: date(2026, 10, 27, 8, 30), hash: "plumb-1",
            steps: steps(
                [
                    ("Checked the posting is still open", 8, 22), ("Read the posting and scored it 4.0", 8, 22),
                    ("Made an account on Workday with the apply address", 8, 23),
                    ("Read the code Workday emailed and signed in", 8, 24), ("Wrote 2 answers for this job", 8, 25),
                    ("Filled 17 standard answers from Your answers", 8, 26), ("Picked the resume", 8, 26),
                    ("Robot check on Workday, waiting at your computer", 8, 30),
                ], last: .waiting))

        typealias Person = JobSheetData.Person

        /// Fernledger, applied (`look/full/stand`, `people`, `peoplelist`): the application as it went, and
        /// nine people, three with a reason to reach them.
        static let fernledgerSheet = JobSheetData(
            num: 701, at: date(2026, 10, 27, 9, 0),
            questions: [
                Question(
                    label: "Why Fernledger?",
                    value:
                        "Fernledger gives people the tools only the rich used to have. I want to build the systems that keep that simple and safe.",
                    source: "drafted", written: true),
                Question(
                    label: "Are you legally eligible to work in Canada?", value: "Yes", source: "unsure", unsure: true),
            ]
                + standardAnswers.filter { $0.label != "Are you legally eligible to work in Canada?" } + [
                    Question(label: "Preferred name", value: "Alex", source: "profile"),
                    Question(label: "Highest level of education", value: "Bachelor's degree", source: "profile"),
                    Question(label: "School", value: "Elmridge University", source: "profile"),
                    Question(
                        label: "Field of study", value: "Computer Science", source: "profile",
                        went: .init(sent: "Computer Science; Mathematics", why: "The form takes one major")),
                    Question(label: "When did you graduate?", value: "May 2025", source: "profile"),
                    Question(label: "Have you worked at Fernledger before?", value: "No", source: "learned"),
                    Question(label: "Are you bound by a non-compete?", value: "No", source: "learned"),
                    Question(label: "When can you start?", value: "Two weeks after an offer", source: "learned"),
                    Question(label: "Gender", value: "Prefer not to say", source: "kept"),
                ],
            hash: "fernledger-1", resume: "output/cv-fernledger.pdf", steps: steps(site: "Ashby", at: 10, 0),
            sent: .init(at: date(2025, 10, 22, 10, 12)),
            people: [
                Person(
                    id: "p-okafor", name: "Daniel Okafor", title: "Software Engineer, Platform", kind: "peer",
                    degree: "2nd", school: "Elmridge", linkedin: "https://www.linkedin.com/in/example-okafor",
                    note: "On the Platform team the posting names."),
                Person(
                    id: "p-lin", name: "Sarah Lin", title: "Technical Recruiter", kind: "recruiter",
                    linkedin: "https://www.linkedin.com/in/example-lin", email: "sarah.lin@example.com"),
                Person(
                    id: "p-chen", name: "Marcus Chen", title: "Engineering Manager, Invest", kind: "hiring-manager",
                    degree: "3rd", linkedin: "https://www.linkedin.com/in/example-chen"),
                Person(
                    id: "p-raman", name: "Priya Raman", title: "Software Engineer, Trade", kind: "employee",
                    degree: "3rd", linkedin: "https://www.linkedin.com/in/example-raman"),
                Person(
                    id: "p-becker", name: "Tom Becker", title: "Senior Software Engineer", kind: "employee",
                    linkedin: "https://www.linkedin.com/in/example-becker"),
                Person(
                    id: "p-mohammed", name: "Aisha Mohammed", title: "Software Engineer, Cash", kind: "employee",
                    linkedin: "https://www.linkedin.com/in/example-mohammed"),
                Person(
                    id: "p-liu", name: "Kevin Liu", title: "Staff Engineer", kind: "employee",
                    linkedin: "https://www.linkedin.com/in/example-liu"),
                Person(
                    id: "p-novak", name: "Ana Novak", title: "Engineering Manager, Crypto", kind: "employee",
                    linkedin: "https://www.linkedin.com/in/example-novak"),
                Person(
                    id: "p-park", name: "James Park", title: "Software Developer", kind: "employee",
                    linkedin: "https://www.linkedin.com/in/example-park"),
            ])
    }
#endif
