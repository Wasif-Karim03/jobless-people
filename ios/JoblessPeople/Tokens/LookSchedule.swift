import Foundation

/// When the look and the painting change, in seconds after local midnight (on the days the clocks
/// change, real seconds, not clock time). Each day's come from the sun (`of`); `placeholder` is
/// for a place that isn't known.
struct LookSchedule: Equatable, Sendable {
    var sunrise: TimeInterval
    var middayStart: TimeInterval
    var sunset: TimeInterval
    /// Seconds after midnight until which the day before's Light runs on: its sunset fell after
    /// midnight (far north in late spring). 0 when it didn't.
    var carried: TimeInterval = 0

    static let placeholder = LookSchedule(sunrise: 6.5 * 3600, middayStart: 11 * 3600, sunset: 19 * 3600)

    /// How long before the sun is highest Midday starts (my call).
    static let middayLead: TimeInterval = 90 * 60

    /// The day of `date` at `place`: Light from sunrise to sunset, Midday from `middayLead` before
    /// the sun is highest but not before halfway from sunrise. The midnight sun has no Evening; the
    /// polar night is Evening all day.
    static func of(_ date: Date, at place: Place, calendar: Calendar) -> LookSchedule {
        let midnight = calendar.startOfDay(for: date)
        func since(_ moment: Date) -> TimeInterval { moment.timeIntervalSince(midnight) }
        var carried: TimeInterval = 0
        if let before = calendar.date(byAdding: .day, value: -1, to: midnight),
            case .rises(_, _, let lateSunset) = SunTimes.day(of: before, at: place, calendar: calendar)
        {
            carried = max(0, since(lateSunset))
        }
        var schedule: LookSchedule
        switch SunTimes.day(of: date, at: place, calendar: calendar) {
        case .rises(let sunrise, let noon, let sunset):
            let halfway = sunrise.addingTimeInterval(noon.timeIntervalSince(sunrise) / 2)
            let midday = max(noon.addingTimeInterval(-middayLead), halfway)
            schedule = LookSchedule(sunrise: since(sunrise), middayStart: since(midday), sunset: since(sunset))
        case .alwaysUp(let noon):
            let tomorrow =
                calendar.date(byAdding: .day, value: 1, to: midnight) ?? midnight.addingTimeInterval(86_400)
            schedule = LookSchedule(
                sunrise: 0, middayStart: since(noon.addingTimeInterval(-middayLead)), sunset: since(tomorrow))
        case .alwaysDown:
            schedule = LookSchedule(sunrise: 0, middayStart: 0, sunset: 0)
        }
        schedule.carried = carried
        return schedule
    }

    func daylight(at date: Date, calendar: Calendar) -> Daylight {
        let seconds = date.timeIntervalSince(calendar.startOfDay(for: date))
        if seconds < carried { return .morning }
        if seconds < sunrise || seconds >= sunset { return .evening }
        return seconds < middayStart ? .morning : .midday
    }

    /// The look's last turn: the look showing, when it began and the painting before it.
    struct Turn: Equatable, Sendable {
        var look: Look
        var at: Date
        var from: Painting
    }

    /// The turn into the look showing at `date`, by each day's times: that day's sunrise or sunset,
    /// or in the small hours the day before's sunset. Nil when the look didn't turn (the polar night,
    /// the midnight sun).
    static func lastTurn(at date: Date, schedule: (Date) -> LookSchedule, calendar: Calendar) -> Turn? {
        let midnight = calendar.startOfDay(for: date)
        let today = schedule(date)
        let look = today.daylight(at: date, calendar: calendar).look
        let seconds = date.timeIntervalSince(midnight)
        var began = midnight.addingTimeInterval(look == .light ? today.sunrise : today.sunset)
        if look == .light, seconds < today.sunrise {
            // Still the day before's Light, past midnight.
            guard let before = calendar.date(byAdding: .day, value: -1, to: midnight) else { return nil }
            let eve = calendar.startOfDay(for: before)
            began = eve.addingTimeInterval(schedule(eve).sunrise)
        }
        if look == .evening, date.timeIntervalSince(midnight) < today.sunset {
            guard let before = calendar.date(byAdding: .day, value: -1, to: midnight) else { return nil }
            let eve = calendar.startOfDay(for: before)
            began = eve.addingTimeInterval(schedule(eve).sunset)
        }
        let justBefore = began.addingTimeInterval(-1)
        let was = schedule(justBefore).daylight(at: justBefore, calendar: calendar)
        guard was.look != look else { return nil }
        return Turn(look: look, at: began, from: was.painting)
    }

    func nextChange(after date: Date, calendar: Calendar) -> Date {
        let midnight = calendar.startOfDay(for: date)
        let seconds = date.timeIntervalSince(midnight)
        if let next = [carried, sunrise, middayStart, sunset].sorted().first(where: { $0 > seconds }) {
            return midnight.addingTimeInterval(next)
        }
        let tomorrow = calendar.date(byAdding: .day, value: 1, to: midnight) ?? midnight.addingTimeInterval(86_400)
        // A sunrise before midnight (far west in its time zone) would be a change already past.
        return tomorrow.addingTimeInterval(max(0, sunrise))
    }
}
