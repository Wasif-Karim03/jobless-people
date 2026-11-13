import Foundation

/// A day on the date wheel (fixes-plan decision 14), and the words it goes to the computer as:
/// "November 24, 2026".
nonisolated struct WheelDate: Equatable, Sendable {
    static let months = [
        "January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
        "November", "December",
    ]

    var year: Int
    /// 1 to 12.
    var month: Int
    var day: Int

    init(year: Int, month: Int, day: Int) {
        self.year = year
        self.month = min(max(month, 1), 12)
        self.day = day
        self.day = min(max(day, 1), days)
    }

    /// The day `weeks` weeks after `date`.
    init(weeks: Int, after date: Date, calendar: Calendar) {
        let later = calendar.date(byAdding: .day, value: weeks * 7, to: date) ?? date
        let parts = calendar.dateComponents([.year, .month, .day], from: later)
        self.init(year: parts.year ?? 2026, month: parts.month ?? 1, day: parts.day ?? 1)
    }

    /// From its words; `nil` when they aren't a day.
    init?(text: String) {
        let parts = text.replacingOccurrences(of: ",", with: "").split(separator: " ")
        guard parts.count == 3, let month = Self.months.firstIndex(of: String(parts[0])),
            let day = Int(parts[1]), let year = Int(parts[2]), (1...31).contains(day)
        else { return nil }
        self.init(year: year, month: month + 1, day: day)
    }

    var text: String { "\(Self.months[month - 1]) \(day), \(year)" }

    /// Days in its month.
    var days: Int {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .gmt
        let first = calendar.date(from: DateComponents(year: year, month: month, day: 1)) ?? .distantPast
        return calendar.range(of: .day, in: .month, for: first)?.count ?? 31
    }
}
