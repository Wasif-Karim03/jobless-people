/// When the owner usually wakes up, as the time wheel shows it: hour 1–12, minutes in steps of 5,
/// AM or PM. The day is timed from it.
struct WakeTime: Equatable, Sendable {
    static let minuteStep = 5
    private static let day = 24 * 60

    var hour: Int
    var minute: Int
    var isPM: Bool

    /// 6:30 AM, where first run starts (a placeholder time, open.md section 4).
    init(hour: Int = 6, minute: Int = 30, isPM: Bool = false) {
        self.hour = hour
        self.minute = minute
        self.isPM = isPM
    }

    /// Any minute count: wrapped into one day and moved back onto the wheel's 5-minute steps.
    init(minutesAfterMidnight: Int) {
        let minutes = (minutesAfterMidnight % Self.day + Self.day) % Self.day
        let hour24 = minutes / 60
        hour = hour24 % 12 == 0 ? 12 : hour24 % 12
        minute = minutes % 60 / Self.minuteStep * Self.minuteStep
        isPM = hour24 >= 12
    }

    var minutesAfterMidnight: Int { (hour % 12 + (isPM ? 12 : 0)) * 60 + minute }

    /// The line under the wheel: sunlight within 30 to 60 minutes of waking.
    var sunlightLine: String {
        "Morning sunlight between \(Self.clock(minutesAfterMidnight + 30)) and "
            + "\(Self.clock(minutesAfterMidnight + 60))."
    }

    /// "6:30 AM".
    var withMeridiem: String { "\(Self.clock(minutesAfterMidnight)) \(isPM ? "PM" : "AM")" }

    /// "7:00": 12-hour, no AM or PM, as the pictures write times. To the minute: the agent can set
    /// a time that isn't on the wheel.
    static func clock(_ minutes: Int) -> String {
        let minutes = (minutes % day + day) % day
        let hour = minutes / 60 % 12
        let minute = minutes % 60
        return "\(hour == 0 ? 12 : hour):\(minute < 10 ? "0" : "")\(minute)"
    }
}
