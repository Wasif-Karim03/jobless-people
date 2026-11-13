#if DEBUG
    import Foundation

    extension SampleJobs {
        /// Your answers as the mock has them (`look/full/yours`): plain names and values, and three rules.
        static let answers = YourAnswers(at: now, items: about + work + rules)

        /// The same after a weekly tidy merged Start and Relocation (`look/full/tidy`, `untidy`); the old
        /// answers are placeholders.
        static var tidiedAnswers: YourAnswers {
            var tidied = answers
            let until = date(2026, 11, 2, 9, 0)
            for (id, from) in [
                ("start", ["Notice: Two weeks after an offer", "Full-time start: May 2027, after I graduate"]),
                ("relocation", ["Relocation: Open to relocating in Canada", "Willing to relocate: Yes (Canada only)"]),
            ] {
                if let at = tidied.items.firstIndex(where: { $0.id == id }) {
                    tidied.items[at].tidied = .init(from: from, until: until)
                }
            }
            return tidied
        }

        private static let about: [YourAnswers.Item] = [
            .init(id: "name", group: .about, name: "Name", value: "Alex Moreno"),
            .init(id: "email", group: .about, name: "Email", value: "alex@example.com"),
            .init(id: "phone", group: .about, name: "Phone", value: "(416) 555-0134"),
            .init(id: "city", group: .about, name: "City", value: "Toronto, Ontario"),
        ]

        private static let work: [YourAnswers.Item] = [
            .init(id: "canada", name: "Work in Canada", value: "Yes"),
            .init(id: "sponsorship", name: "Sponsorship", value: "No"),
            .init(id: "start", name: "Start", value: "Two weeks after an offer"),
            .init(id: "salary", name: "Salary", value: "95,000–110,000 CAD"),
            .init(id: "relocation", name: "Relocation", value: "Yes, within Canada"),
        ]

        private static let rules: [YourAnswers.Item] = [
            .init(id: "voluntary", group: .rules, name: "Decline the voluntary questions (gender, race, veteran).", rule: true),
            .init(id: "letters", group: .rules, name: "Keep cover letters under 250 words.", rule: true),
            .init(id: "google", group: .rules, name: "Sign in with Google on Workday.", rule: true),
        ]
    }
#endif
