import SwiftUI

/// Keeps the look in step with the clock, by each day's times. A change while the app is open
/// crossfades over about two seconds; coming back to the app jumps to the right look.
@Observable
final class LookClock {
    private(set) var daylight: Daylight
    /// The times for the day of a moment.
    private let schedule: (Date) -> LookSchedule
    /// The look it is pinned to, or `nil` when it follows the clock.
    private(set) var fixed: Daylight?
    private var isFixed: Bool { fixed != nil }
    private let calendar: Calendar

    init(
        schedule: @escaping (Date) -> LookSchedule, fixed: Daylight? = nil, now: Date = .now,
        calendar: Calendar = .autoupdatingCurrent
    ) {
        self.schedule = schedule
        self.calendar = calendar
        self.fixed = fixed
        daylight = fixed ?? schedule(now).daylight(at: now, calendar: calendar)
    }

    /// Pins the look (Always Light, Always Evening), or lets it follow the clock again (`nil`).
    func fix(_ look: Daylight?, now: Date = .now) {
        fixed = look
        daylight = look ?? schedule(now).daylight(at: now, calendar: calendar)
    }

    func refresh(now: Date = .now) {
        guard !isFixed else { return }
        daylight = schedule(now).daylight(at: now, calendar: calendar)
    }

    /// A wake-up more than a second late means the app was away: jump, don't fade.
    static func crossfades(due: Date, now: Date) -> Bool {
        now.timeIntervalSince(due) <= 1
    }

    /// Runs until cancelled, crossfading at each change.
    func run() async {
        guard !isFixed else { return }
        while !Task.isCancelled {
            // Half a second past the change, so the new look is already due. After the day's last
            // change the next is tomorrow's, so it is asked for again then.
            let now = Date.now
            let due = schedule(now).nextChange(after: now, calendar: calendar).addingTimeInterval(0.5)
            try? await Task.sleep(for: .seconds(max(0, due.timeIntervalSinceNow)))
            if Task.isCancelled { return }
            if Self.crossfades(due: due, now: .now) {
                withAnimation(.easeInOut(duration: 2)) { refresh() }
            } else {
                refresh()
            }
        }
    }
}
