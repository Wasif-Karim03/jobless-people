import Foundation
import os

/// Every job as the computer last sent it (protocol v9, `jobs`): each with where it stands. Read
/// leniently: a field missing or of the wrong kind is left out, a job that can't be read is passed over,
/// never the whole list.
nonisolated struct JobsList: Codable, Equatable, Sendable {
    /// One job. Paths are relative to job-search on the computer.
    struct Job: Codable, Equatable, Sendable, Identifiable {
        var num: Int
        var company: String = ""
        var role: String = ""
        var state: JobState = .new
        var score: Double?
        /// The agent's reasons it fits, as bullets.
        var why: [String] = []
        var location: String?
        var workMode: String?
        var comp: String?
        /// `YYYY-MM-DD`.
        var posted: String?
        var closes: String?
        var url: String?
        /// The site its application is on, in the name he knows ("Workday"), else the host.
        var site: String?
        var report: String?
        var resume: String?
        /// Which resume it is ("Full stack").
        var resumeName: String?
        var coverLetter: String?
        var jd: String?
        /// What stands before the form: "none", "account", "unknown" or "linkedin".
        var wall: String = "unknown"
        /// The hash of its sheet, once it has one.
        var sheet: String?
        /// How many steps What it did lists.
        var steps = 0
        /// When it came to where it stands.
        var since: Date?
        /// New: the same company and role applied to before (`YYYY-MM-DD`).
        var applied: String?
        /// Closed: how the check judged it ("Page gone").
        var closedWhy: String?
        /// Needs you: what it waits on him for.
        var ask: Ask?
        /// Working: the last live line, and its place in line.
        var live: String?
        var line: Int?
        /// To check: back from a note, and how many of its answers are the agent's guesses.
        var fixed = false
        var unsure = 0
        /// Applied: the day it was sent.
        var sentAt: String?

        var id: Int { num }
    }

    /// What a Needs you job waits on him for.
    struct Ask: Codable, Equatable, Sendable {
        var id: String
        /// The step or the reason in plain words: "Sign in with Google on Workday".
        var words: String
        /// The site it waits on ("Workday").
        var site: String?
        /// Remember this is offered: a sign-in with one of his own accounts.
        var remember = false
        /// An `answer` ask's questions, what only he can answer, in the form's order (fixes-plan B2).
        var questions: [Question] = []
        /// A Stuck send whose outcome wasn't read: I sent it is offered (fixes-plan B4).
        var unconfirmed = false
        /// A robot check's tab in the Mac's live view, over the home Wi‑Fi: Do it on my phone opens it.
        var view: URL?

        struct Question: Codable, Equatable, Sendable {
            var label: String
            /// As a sheet question's, plus `date`.
            var kind = "text"
            var options: [String] = []
            var required = true
            /// What he reads it by: the question it follows and its answer, or its section.
            var context: String?
            /// The agent's answer, his until he changes it: one of the options, a day, or words.
            var proposed: String?
            /// Why the agent asks, in its words: opens under the answer. Older computers send none.
            var why: String?

            var isDate: Bool { kind == "date" }
        }
    }

    /// The newest rule and the ready jobs it applies to.
    struct Rule: Codable, Equatable, Sendable {
        var words: String = ""
        var nums: [Int] = []
    }

    var at: Date?
    /// The store's numbering (protocol v9): numbers start over when it changes. None from a v8 computer.
    var epoch: Int?
    var jobs: [Job] = []
    var rule: Rule?
    /// Why the computer couldn't read the jobs this time: the jobs kept still show.
    var error: String?

    /// Shown for a company the tracker marks "?".
    static let unnamed = "Company not named"

    private enum Keys: String, CodingKey { case at, epoch, jobs, rule, error }

    init(at: Date? = nil, epoch: Int? = nil, jobs: [Job] = [], rule: Rule? = nil, error: String? = nil) {
        self.at = at
        self.epoch = epoch
        self.jobs = jobs
        self.rule = rule
        self.error = error
    }

    private static let log = Logger(subsystem: "com.bamyani.appidea2", category: "jobs")

    /// A list needs its `jobs`: a v7 deck kept from before reads as none.
    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        guard c.contains(.jobs) || c.contains(.error) else {
            throw DecodingError.keyNotFound(Keys.jobs, .init(codingPath: c.codingPath, debugDescription: "No jobs."))
        }
        at = c.text(.at).flatMap { RelayMessage.date($0) }
        epoch = (try? c.decodeIfPresent(Int.self, forKey: .epoch)) ?? nil
        let items = ((try? c.decodeIfPresent([Lenient<Job>].self, forKey: .jobs)) ?? nil) ?? []
        jobs = items.compactMap(\.value)
        // A job passed over leaves a line, so it never vanishes unseen.
        for why in items.compactMap(\.problem) { Self.log.error("A job was passed over: \(why, privacy: .public)") }
        rule = (try? c.decodeIfPresent(Rule.self, forKey: .rule)) ?? nil
        error = c.text(.error)
    }

    func encode(to encoder: any Encoder) throws {
        var c = encoder.container(keyedBy: Keys.self)
        try c.encodeIfPresent(at.map(Self.string), forKey: .at)
        try c.encodeIfPresent(epoch, forKey: .epoch)
        try c.encode(jobs, forKey: .jobs)
        try c.encodeIfPresent(rule, forKey: .rule)
        try c.encodeIfPresent(error, forKey: .error)
    }

    /// A date with its milliseconds, as the computer writes it, so a list reads back the same.
    static func string(_ date: Date) -> String { RelayMessage.string(date, milliseconds: true) }

    /// The job with this number.
    func job(_ num: Int) -> Job? { jobs.first { $0.num == num } }
}

nonisolated extension JobsList.Job {
    private enum Keys: String, CodingKey {
        case num, company, role, state, score, why, location, workMode, comp, posted, closes, url, site, report
        case resume, resumeName, coverLetter, jd, wall, sheet, steps, since, applied, closedWhy, ask, live, line, fixed
        case unsure, sentAt
    }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        num = try c.decode(Int.self, forKey: .num)
        // A state this phone doesn't know can't be placed: the job is passed over.
        state = try c.decode(JobState.self, forKey: .state)
        company = c.company(.company)
        role = c.text(.role) ?? ""
        score = (try? c.decodeIfPresent(Double.self, forKey: .score)) ?? nil
        why = c.lenient([String].self, .why)
        location = c.text(.location)
        workMode = c.text(.workMode)
        comp = c.text(.comp)
        posted = c.text(.posted)
        closes = c.text(.closes)
        url = c.text(.url)
        site = c.text(.site)
        report = c.text(.report)
        resume = c.text(.resume)
        resumeName = c.text(.resumeName)
        coverLetter = c.text(.coverLetter)
        jd = c.text(.jd)
        wall = c.text(.wall) ?? "unknown"
        sheet = c.text(.sheet)
        steps = (try? c.decodeIfPresent(Int.self, forKey: .steps)) ?? 0
        since = c.text(.since).flatMap { RelayMessage.date($0) }
        applied = c.text(.applied)
        closedWhy = c.text(.closedWhy)
        ask = (try? c.decodeIfPresent(JobsList.Ask.self, forKey: .ask)) ?? nil
        live = c.text(.live)
        line = (try? c.decodeIfPresent(Int.self, forKey: .line)) ?? nil
        fixed = (try? c.decodeIfPresent(Bool.self, forKey: .fixed)) ?? false
        unsure = (try? c.decodeIfPresent(Int.self, forKey: .unsure)) ?? 0
        sentAt = c.text(.sentAt)
    }

    func encode(to encoder: any Encoder) throws {
        var c = encoder.container(keyedBy: Keys.self)
        try c.encode(num, forKey: .num)
        try c.encode(company, forKey: .company)
        try c.encode(role, forKey: .role)
        try c.encode(state, forKey: .state)
        try c.encodeIfPresent(score, forKey: .score)
        try c.encode(why, forKey: .why)
        try c.encodeIfPresent(location, forKey: .location)
        try c.encodeIfPresent(workMode, forKey: .workMode)
        try c.encodeIfPresent(comp, forKey: .comp)
        try c.encodeIfPresent(posted, forKey: .posted)
        try c.encodeIfPresent(closes, forKey: .closes)
        try c.encodeIfPresent(url, forKey: .url)
        try c.encodeIfPresent(site, forKey: .site)
        try c.encodeIfPresent(report, forKey: .report)
        try c.encodeIfPresent(resume, forKey: .resume)
        try c.encodeIfPresent(resumeName, forKey: .resumeName)
        try c.encodeIfPresent(coverLetter, forKey: .coverLetter)
        try c.encodeIfPresent(jd, forKey: .jd)
        try c.encode(wall, forKey: .wall)
        try c.encodeIfPresent(sheet, forKey: .sheet)
        try c.encode(steps, forKey: .steps)
        try c.encodeIfPresent(since.map(JobsList.string), forKey: .since)
        try c.encodeIfPresent(applied, forKey: .applied)
        try c.encodeIfPresent(closedWhy, forKey: .closedWhy)
        try c.encodeIfPresent(ask, forKey: .ask)
        try c.encodeIfPresent(live, forKey: .live)
        try c.encodeIfPresent(line, forKey: .line)
        try c.encode(fixed, forKey: .fixed)
        try c.encode(unsure, forKey: .unsure)
        try c.encodeIfPresent(sentAt, forKey: .sentAt)
    }
}

nonisolated extension JobsList.Ask {
    private enum Keys: String, CodingKey { case id, words, site, remember, questions, unconfirmed, view }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(String.self, forKey: .id)
        words = c.text(.words) ?? ""
        site = c.text(.site)
        remember = (try? c.decodeIfPresent(Bool.self, forKey: .remember)) ?? false
        questions = c.lenient([Question].self, .questions)
        unconfirmed = (try? c.decodeIfPresent(Bool.self, forKey: .unconfirmed)) ?? false
        view = c.text(.view).flatMap(URL.init(string:)).flatMap(Self.localView)
    }

    /// The computer's own page: plain http on a home-network address (10/8, 172.16/12, 192.168/16) or a
    /// `.local` name, else nil, so an ask can't open a page elsewhere.
    static func localView(_ url: URL) -> URL? {
        guard url.scheme == "http", let host = url.host()?.lowercased() else { return nil }
        if host.hasSuffix(".local"), host.count > ".local".count { return url }
        let parts = host.split(separator: ".", omittingEmptySubsequences: false).compactMap { UInt8($0) }
        guard parts.count == 4, host.split(separator: ".").count == 4 else { return nil }
        switch (parts[0], parts[1]) {
        case (10, _), (172, 16...31), (192, 168): return url
        default: return nil
        }
    }
}

nonisolated extension JobsList.Ask.Question {
    private enum Keys: String, CodingKey { case label, kind, options, required, context, proposed, why }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        guard let label = c.text(.label) else {
            throw DecodingError.keyNotFound(Keys.label, .init(codingPath: c.codingPath, debugDescription: "No label."))
        }
        self.label = label
        kind = c.text(.kind) ?? "text"
        options = c.lenient([String].self, .options)
        required = (try? c.decodeIfPresent(Bool.self, forKey: .required)) ?? true
        context = c.text(.context)
        proposed = c.text(.proposed)
        why = c.text(.why)
    }
}

nonisolated extension JobsList.Rule {
    private enum Keys: String, CodingKey { case words, nums }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        words = c.text(.words) ?? ""
        nums = c.lenient([Int].self, .nums)
    }
}

nonisolated extension KeyedDecodingContainer {
    /// A string, or `nil` when it's missing, null, empty or not a string.
    func text(_ key: Key) -> String? {
        guard let value = (try? decodeIfPresent(String.self, forKey: key)) ?? nil else { return nil }
        let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? nil : trimmed
    }

    /// A company's name; the tracker's "?" for one it doesn't know (an agency's client) reads as words.
    func company(_ key: Key) -> String {
        guard let name = text(key) else { return "" }
        return ["?", "-", "–", "—"].contains(name) ? JobsList.unnamed : name
    }

    /// A list whose items that can't be read are left out; missing, an empty list.
    func lenient<T: Decodable>(_ type: [T].Type, _ key: Key) -> [T] {
        ((try? decodeIfPresent([Lenient<T>].self, forKey: key)) ?? nil)?.compactMap(\.value) ?? []
    }
}

/// One item of a list, or `nil` when it can't be read, with why.
nonisolated private struct Lenient<T: Decodable>: Decodable {
    let value: T?
    let problem: String?

    init(from decoder: any Decoder) throws {
        do {
            value = try T(from: decoder)
            problem = nil
        } catch {
            value = nil
            problem = String(describing: error)
        }
    }
}
