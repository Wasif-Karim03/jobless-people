import Foundation

/// What a job's row says, by its section (decisions §4, §9, §10 #17): the paper mark's word, the plain
/// words at the right, and the third line.
enum JobsRowWords {
    static func right(_ job: JobsList.Job, in kind: JobsSection.Kind, today: Date, calendar: Calendar) -> JobRow.Right {
        switch kind {
        case .noAccount, .needsAccount:
            if job.applied != nil { return .mark("Applied") }
            return score(job.score).map(JobRow.Right.plain) ?? .none
        case .needsYou:
            return job.state.word.map(JobRow.Right.mark) ?? .none
        case .working:
            return job.state.word.map(JobRow.Right.plain) ?? .none
        case .toCheck:
            if job.fixed { return .mark("Fixed") }
            if job.unsure > 0 { return .mark("\(job.unsure) unsure") }
            return score(job.score).map(JobRow.Right.plain) ?? .none
        case .readyToSend:
            if let left = JobsSection.daysLeft(job, today: today, calendar: calendar), left <= JobsSection.closingWithin
            {
                return .mark(closes(job, left: left, calendar: calendar))
            }
            if let age = JobsSection.age(job, today: today, calendar: calendar), age >= JobsSection.oldAfter {
                return .mark("\(age) days")
            }
            return score(job.score).map(JobRow.Right.plain) ?? .none
        case .sent:
            return day(job.sentAt, calendar: calendar).map(JobRow.Right.plain) ?? .none
        }
    }

    /// The third line, in accent: a working job's live line.
    static func third(_ job: JobsList.Job, in kind: JobsSection.Kind, live: String?) -> String? {
        kind == .working ? live : nil
    }

    /// "4.3".
    static func score(_ score: Double?) -> String? {
        score.map { String(format: "%.1f", $0) }
    }

    /// "Oct 24", from the computer's `YYYY-MM-DD`.
    static func day(_ text: String?, calendar: Calendar) -> String? {
        guard let text, let date = JobsSection.day(text, calendar: calendar) else { return nil }
        return format(date, "MMM d", calendar: calendar)
    }

    /// "Oct 26", from a time.
    static func day(_ date: Date, calendar: Calendar) -> String {
        format(date, "MMM d", calendar: calendar)
    }

    /// "Closes Fri", or "Closes today".
    static func closes(_ job: JobsList.Job, left: Int, calendar: Calendar) -> String {
        guard left > 0, let closes = job.closes, let date = JobsSection.day(closes, calendar: calendar) else {
            return "Closes today"
        }
        return "Closes " + format(date, "EEE", calendar: calendar)
    }

    /// "2:14 PM", with a plain space (the template's own is a narrow one).
    static func time(_ date: Date, calendar: Calendar) -> String {
        format(date, "h:mm a", fixed: true, calendar: calendar)
    }

    /// "10:02", a step's time: the day is the page's (`look/full/did`).
    static func clock(_ date: Date, calendar: Calendar) -> String {
        format(date, "h:mm", fixed: true, calendar: calendar)
    }

    /// `pattern` is a template, or with `fixed` the format itself.
    private static func format(_ date: Date, _ pattern: String, fixed: Bool = false, calendar: Calendar) -> String {
        let key = Key(pattern: pattern, fixed: fixed, calendar: calendar)
        if let formatter = formatters[key] { return formatter.string(from: date) }
        let formatter = DateFormatter()
        formatter.calendar = calendar
        formatter.timeZone = calendar.timeZone
        formatter.locale = Locale(identifier: "en_US")
        if fixed { formatter.dateFormat = pattern } else { formatter.setLocalizedDateFormatFromTemplate(pattern) }
        formatters[key] = formatter
        return formatter.string(from: date)
    }

    /// Made once per pattern and calendar: one made per row took 207 ms of the Jobs tabs' frames on his
    /// iPhone (October 30).
    private static var formatters: [Key: DateFormatter] = [:]

    private struct Key: Hashable {
        let pattern: String
        let fixed: Bool
        let calendar: Calendar
    }
}
