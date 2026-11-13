import Foundation

/// One section of a tab: its heading, its jobs in order (decisions §4, §10 #17). Pure: the same jobs, day
/// and calendar give the same sections.
nonisolated struct JobsSection: Equatable, Identifiable, Sendable {
    enum Kind: String, CaseIterable, Sendable {
        case noAccount, needsAccount, needsYou, working, toCheck, readyToSend, sent

        var tab: JobsTab {
            switch self {
            case .noAccount, .needsAccount: .new
            case .needsYou, .working: .inProgress
            case .toCheck, .readyToSend: .ready
            case .sent: .applied
            }
        }

        var title: String {
            switch self {
            case .noAccount: "No account needed"
            case .needsAccount: "Needs an account"
            case .needsYou: "Needs you"
            case .working: "Working"
            case .toCheck: "To check"
            case .readyToSend: "Ready to send"
            case .sent: "Sent"
            }
        }

        /// New's two sections have rings to tick and Select all.
        var ticks: Bool { tab == .new }

        /// New's two sections start folded and open in place (Bamyani, October 29).
        var folds: Bool { tab == .new }

        /// What picking from a folded section means, under its name.
        var means: String? {
            switch self {
            case .noAccount: "Goes straight to the form."
            case .needsAccount: "Morrow makes the account first."
            default: nil
            }
        }
    }

    /// A folded row at the bottom of a tab, opening its list: Dropped, Closed.
    enum Fold: String, CaseIterable, Sendable {
        case dropped, closed

        var title: String {
            switch self {
            case .dropped: "Dropped"
            case .closed: "Closed"
            }
        }

        var state: JobState {
            switch self {
            case .dropped: .dropped
            case .closed: .closed
            }
        }

        var tab: JobsTab { state.tab }
    }

    let kind: Kind
    var jobs: [JobsList.Job]

    var id: String { kind.rawValue }

    /// A job posted this long ago or more jumps to the top of Ready to send (decisions §4).
    static let oldAfter = 21
    /// A job closing within this many days does too (§10 #17).
    static let closingWithin = 3

    /// The sections of a tab, in order, each sorted; an empty one is left out.
    static func of(_ tab: JobsTab, _ jobs: [JobsList.Job], today: Date, calendar: Calendar) -> [JobsSection] {
        Kind.allCases.filter { $0.tab == tab }.compactMap { kind in
            let inIt = jobs.filter { $0.state.section == kind }
            guard !inIt.isEmpty else { return nil }
            return JobsSection(kind: kind, jobs: sorted(inIt, in: kind, today: today, calendar: calendar))
        }
    }

    /// A fold's jobs, newest first, by when they went there.
    static func fold(_ fold: Fold, _ jobs: [JobsList.Job]) -> [JobsList.Job] {
        jobs.filter { $0.state == fold.state }.sorted { newer($0, $1, \.since) }
    }

    /// The folds of a tab that have jobs, in order.
    static func folds(of tab: JobsTab, _ jobs: [JobsList.Job]) -> [(fold: Fold, count: Int)] {
        Fold.allCases.filter { $0.tab == tab }.compactMap { fold in
            let count = jobs.filter { $0.state == fold.state }.count
            return count > 0 ? (fold, count) : nil
        }
    }

    // MARK: Order

    static func sorted(
        _ jobs: [JobsList.Job], in kind: Kind, today: Date, calendar: Calendar
    ) -> [JobsList.Job] {
        switch kind {
        case .noAccount, .needsAccount:
            return jobs.sorted(by: best)
        case .needsYou:
            // Allow? first, then Robot check, then Stuck, oldest first in each.
            let rank: [JobState: Int] = [.allow: 0, .robot: 1, .stuck: 2]
            return jobs.sorted {
                (rank[$0.state] ?? 3, $0.since ?? .distantPast, $0.num)
                    < (rank[$1.state] ?? 3, $1.since ?? .distantPast, $1.num)
            }
        case .working:
            // Sending, Fixing, Preparing, Making the account, then In line in line order.
            let rank: [JobState: Int] = [.sending: 0, .fixing: 1, .preparing: 2, .making: 3, .line: 4]
            return jobs.sorted {
                (rank[$0.state] ?? 5, $0.line ?? Int.max, $0.since ?? .distantPast, $0.num)
                    < (rank[$1.state] ?? 5, $1.line ?? Int.max, $1.since ?? .distantPast, $1.num)
            }
        case .toCheck:
            // Fixed first, then unsure, each best score first.
            return jobs.sorted {
                ($0.fixed ? 0 : 1, -($0.score ?? -1), $0.num) < ($1.fixed ? 0 : 1, -($1.score ?? -1), $1.num)
            }
        case .readyToSend:
            // Closing within 3 days first (soonest first), then posted 3 weeks ago or more (oldest first),
            // then best score first.
            return jobs.sorted {
                let a = urgency($0, today: today, calendar: calendar)
                let b = urgency($1, today: today, calendar: calendar)
                if a != b { return a < b }
                return best($0, $1)
            }
        case .sent:
            return jobs.sorted { newer($0, $1, \.sentAt) }
        }
    }

    /// Best score first; a job with none last.
    static func best(_ a: JobsList.Job, _ b: JobsList.Job) -> Bool {
        (-(a.score ?? -1), a.num) < (-(b.score ?? -1), b.num)
    }

    /// Where a job sits at the top of Ready to send: (0, days left) closing soon, (1, -days old) an old
    /// posting, else (2, 0).
    static func urgency(_ job: JobsList.Job, today: Date, calendar: Calendar) -> (Int, Int) {
        if let left = daysLeft(job, today: today, calendar: calendar), left <= closingWithin { return (0, left) }
        if let age = age(job, today: today, calendar: calendar), age >= oldAfter { return (1, -age) }
        return (2, 0)
    }

    private static func newer(_ a: JobsList.Job, _ b: JobsList.Job, _ key: KeyPath<JobsList.Job, String?>) -> Bool {
        let x = a[keyPath: key] ?? ""
        let y = b[keyPath: key] ?? ""
        return x != y ? x > y : a.num > b.num
    }

    private static func newer(_ a: JobsList.Job, _ b: JobsList.Job, _ key: KeyPath<JobsList.Job, Date?>) -> Bool {
        let x = a[keyPath: key] ?? .distantPast
        let y = b[keyPath: key] ?? .distantPast
        return x != y ? x > y : a.num > b.num
    }

    // MARK: Dates

    /// Days until it closes, 0 for today; `nil` with no closing date or one gone by.
    static func daysLeft(_ job: JobsList.Job, today: Date, calendar: Calendar) -> Int? {
        guard let closes = job.closes.flatMap({ day($0, calendar: calendar) }) else { return nil }
        let left = calendar.dateComponents([.day], from: calendar.startOfDay(for: today), to: closes).day ?? 0
        return left >= 0 ? left : nil
    }

    /// Days since it was posted.
    static func age(_ job: JobsList.Job, today: Date, calendar: Calendar) -> Int? {
        guard let posted = job.posted.flatMap({ day($0, calendar: calendar) }) else { return nil }
        return calendar.dateComponents([.day], from: posted, to: calendar.startOfDay(for: today)).day
    }

    /// The start of a `YYYY-MM-DD` day in the calendar's time zone.
    static func day(_ text: String, calendar: Calendar) -> Date? {
        let parts = text.prefix(10).split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        return calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
    }
}
