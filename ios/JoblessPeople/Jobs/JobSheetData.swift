import Foundation

/// A job's sheet as the computer sends it (protocol v9, `sheet`): every question its form asked, with the
/// answer and where it came from; what the agent did; the people at the company; and once it went, when.
/// Read leniently, as the list is.
nonisolated struct JobSheetData: Codable, Equatable, Sendable {
    /// One question of the form. `source` is `profile`, `learned`, `kept`, `drafted`, `you`, `rewritten`,
    /// `form`, `consent` or `unsure`.
    struct Question: Codable, Equatable, Sendable {
        var label: String
        var kind: String = "text"
        var required = false
        var options: [String] = []
        var value: String?
        var source: String = "form"
        /// The agent's guess: to confirm, or to send back.
        var unsure = false
        /// Written for this job (why us, the cover letter), not a standard answer.
        var written = false
        /// A standard answer the weekly tidy changed this week: shown with the written ones.
        var tidied = false
        /// A note changed it: the answer before, and his note.
        var fixed: Fixed?
        /// It went as the form held it, not as he sent it: what he sent, and the agent's reason.
        var went: Went?
    }

    /// What a note changed.
    struct Fixed: Codable, Equatable, Sendable {
        var was: String?
        var note: String?
    }

    /// How an answer went where the form could not hold it as he sent it.
    struct Went: Codable, Equatable, Sendable {
        var sent: String?
        var why: String?
    }

    /// One thing the agent did, in plain words, with the command behind it.
    struct Step: Codable, Equatable, Sendable {
        enum State: String, Codable, Sendable { case done, now, waiting }
        var words: String
        var command: String?
        var at: Date?
        var state: State = .done
    }

    /// One person at the company (decisions §11), in the page's order: the phone only shows them.
    struct Person: Codable, Equatable, Sendable, Identifiable {
        /// The same across sheets.
        var id: String
        var name: String
        var title: String?
        /// `hiring-manager`, `recruiter`, `hr`, `peer` or `employee`.
        var kind: String = "employee"
        /// `1st`, `2nd`, `3rd`, or not known.
        var degree: String?
        /// The school they share with him.
        var school: String?
        var linkedin: String?
        var email: String?
        /// The agent's note on them.
        var note: String?
    }

    /// Find people: running, or it found no one.
    enum Finding: String, Codable, Sendable {
        case looking
        case noOne = "none"
    }

    /// The application went: when.
    struct Sent: Codable, Equatable, Sendable {
        var at: Date?
    }

    var num: Int
    var at: Date?
    var questions: [Question] = []
    /// The hash of this sheet: Confirm and Send send it back.
    var hash: String
    /// The tailored resume's path on the computer, or none.
    var resume: String?
    var steps: [Step] = []
    var sent: Sent?
    var people: [Person] = []
    var finding: Finding?

    private enum Keys: String, CodingKey {
        case num, at, questions, hash, resume, steps, sent, people, finding
    }

    init(
        num: Int, at: Date? = nil, questions: [Question] = [], hash: String, resume: String? = nil,
        steps: [Step] = [], sent: Sent? = nil, people: [Person] = [], finding: Finding? = nil
    ) {
        self.num = num
        self.at = at
        self.questions = questions
        self.hash = hash
        self.resume = resume
        self.steps = steps
        self.sent = sent
        self.people = people
        self.finding = finding
    }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        num = try c.decode(Int.self, forKey: .num)
        at = c.text(.at).flatMap { RelayMessage.date($0) }
        questions = c.lenient([Question].self, .questions)
        hash = c.text(.hash) ?? ""
        resume = c.text(.resume)
        steps = c.lenient([Step].self, .steps)
        sent = (try? c.decodeIfPresent(Sent.self, forKey: .sent)) ?? nil
        // One person listed twice keeps the first: the page keys its rows by id.
        var ids = Set<String>()
        people = c.lenient([Person].self, .people).filter { ids.insert($0.id).inserted }
        finding = c.text(.finding).flatMap(Finding.init(rawValue:))
    }

    func encode(to encoder: any Encoder) throws {
        var c = encoder.container(keyedBy: Keys.self)
        try c.encode(num, forKey: .num)
        try c.encodeIfPresent(at.map(JobsList.string), forKey: .at)
        try c.encode(questions, forKey: .questions)
        try c.encode(hash, forKey: .hash)
        try c.encodeIfPresent(resume, forKey: .resume)
        try c.encode(steps, forKey: .steps)
        try c.encodeIfPresent(sent, forKey: .sent)
        try c.encode(people, forKey: .people)
        try c.encodeIfPresent(finding, forKey: .finding)
    }
}

nonisolated extension JobSheetData.Question {
    private enum Keys: String, CodingKey {
        case label, kind, required, options, value, source, unsure, written, tidied, fixed, went
    }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        label = try c.decode(String.self, forKey: .label)
        kind = c.text(.kind) ?? "text"
        required = (try? c.decodeIfPresent(Bool.self, forKey: .required)) ?? false
        options = c.lenient([String].self, .options)
        value = (try? c.decodeIfPresent(String.self, forKey: .value)) ?? nil
        source = c.text(.source) ?? "form"
        unsure = (try? c.decodeIfPresent(Bool.self, forKey: .unsure)) ?? false
        written = (try? c.decodeIfPresent(Bool.self, forKey: .written)) ?? false
        tidied = (try? c.decodeIfPresent(Bool.self, forKey: .tidied)) ?? false
        fixed = (try? c.decodeIfPresent(JobSheetData.Fixed.self, forKey: .fixed)) ?? nil
        went = (try? c.decodeIfPresent(JobSheetData.Went.self, forKey: .went)) ?? nil
    }

    func encode(to encoder: any Encoder) throws {
        var c = encoder.container(keyedBy: Keys.self)
        try c.encode(label, forKey: .label)
        try c.encode(kind, forKey: .kind)
        try c.encode(required, forKey: .required)
        try c.encode(options, forKey: .options)
        try c.encode(value, forKey: .value)
        try c.encode(source, forKey: .source)
        try c.encode(unsure, forKey: .unsure)
        try c.encode(written, forKey: .written)
        try c.encode(tidied, forKey: .tidied)
        try c.encodeIfPresent(fixed, forKey: .fixed)
        try c.encodeIfPresent(went, forKey: .went)
    }
}

nonisolated extension JobSheetData.Fixed {
    private enum Keys: String, CodingKey { case was, note }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        was = c.text(.was)
        note = c.text(.note)
    }
}

nonisolated extension JobSheetData.Went {
    private enum Keys: String, CodingKey { case sent, why }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        sent = c.text(.sent)
        why = c.text(.why)
    }
}

nonisolated extension JobSheetData.Step {
    private enum Keys: String, CodingKey { case words, command, at, state }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        words = try c.decode(String.self, forKey: .words)
        command = c.text(.command)
        at = c.text(.at).flatMap { RelayMessage.date($0) }
        state = c.text(.state).flatMap(State.init(rawValue:)) ?? .done
    }

    func encode(to encoder: any Encoder) throws {
        var c = encoder.container(keyedBy: Keys.self)
        try c.encode(words, forKey: .words)
        try c.encodeIfPresent(command, forKey: .command)
        try c.encodeIfPresent(at.map(JobsList.string), forKey: .at)
        try c.encode(state, forKey: .state)
    }
}

nonisolated extension JobSheetData.Person {
    private enum Keys: String, CodingKey {
        case id, name, title, kind, degree, school, linkedin, email, note
    }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decode(String.self, forKey: .name)
        title = c.text(.title)
        kind = c.text(.kind) ?? "employee"
        degree = c.text(.degree)
        school = c.text(.school)
        linkedin = c.text(.linkedin)
        email = c.text(.email)
        note = c.text(.note)
    }

    func encode(to encoder: any Encoder) throws {
        var c = encoder.container(keyedBy: Keys.self)
        try c.encode(id, forKey: .id)
        try c.encode(name, forKey: .name)
        try c.encodeIfPresent(title, forKey: .title)
        try c.encode(kind, forKey: .kind)
        try c.encodeIfPresent(degree, forKey: .degree)
        try c.encodeIfPresent(school, forKey: .school)
        try c.encodeIfPresent(linkedin, forKey: .linkedin)
        try c.encodeIfPresent(email, forKey: .email)
        try c.encodeIfPresent(note, forKey: .note)
    }
}

nonisolated extension JobSheetData.Sent {
    private enum Keys: String, CodingKey { case at }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        at = c.text(.at).flatMap { RelayMessage.date($0) }
    }

    func encode(to encoder: any Encoder) throws {
        var c = encoder.container(keyedBy: Keys.self)
        try c.encodeIfPresent(at.map(JobsList.string), forKey: .at)
    }
}
