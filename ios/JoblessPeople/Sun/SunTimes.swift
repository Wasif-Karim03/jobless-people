import Foundation

/// Sunrise, the sun's highest point and sunset for one day at one place: NOAA's solar calculator,
/// good to about a minute, with the sun's upper edge on a horizon bent by the air (90.833°).
nonisolated enum SunTimes {
    enum Day: Equatable {
        case rises(sunrise: Date, noon: Date, sunset: Date)
        /// The sun doesn't set (midnight sun).
        case alwaysUp(noon: Date)
        /// The sun doesn't rise (polar night).
        case alwaysDown(noon: Date)
    }

    /// The day `date` falls on, in `calendar`'s time zone. The times are moments, so the days the
    /// clocks change come out right.
    static func day(of date: Date, at place: Place, calendar: Calendar) -> Day {
        let start = calendar.startOfDay(for: date)
        let localNoon =
            calendar.date(bySettingHour: 12, minute: 0, second: 0, of: start) ?? start.addingTimeInterval(12 * 3600)
        let sun = Sun(at: localNoon)
        let noon = solarNoon(near: localNoon, longitude: place.longitude, equationOfTime: sun.equationOfTime)
        let latitude = radians(place.latitude)
        let declination = radians(sun.declination)
        let cosHour =
            cos(radians(90.833)) / (cos(latitude) * cos(declination)) - tan(latitude) * tan(declination)
        if cosHour < -1 { return .alwaysUp(noon: noon) }
        if cosHour > 1 { return .alwaysDown(noon: noon) }
        let half = degrees(acos(cosHour)) * 4 * 60
        return .rises(sunrise: noon.addingTimeInterval(-half), noon: noon, sunset: noon.addingTimeInterval(half))
    }

    /// When the sun is highest at `longitude`, on the day of `localNoon`.
    private static func solarNoon(near localNoon: Date, longitude: Double, equationOfTime: Double) -> Date {
        var utc = Calendar(identifier: .gregorian)
        utc.timeZone = TimeZone(secondsFromGMT: 0) ?? .gmt
        let midnight = utc.startOfDay(for: localNoon)
        var noon = midnight.addingTimeInterval((720 - 4 * longitude - equationOfTime) * 60)
        // Far east or west of its time zone's day, the UTC date is a day off.
        while noon.timeIntervalSince(localNoon) > 12 * 3600 { noon.addTimeInterval(-86_400) }
        while noon.timeIntervalSince(localNoon) < -12 * 3600 { noon.addTimeInterval(86_400) }
        return noon
    }

    /// Where the sun is at one moment: its declination in degrees and the equation of time in
    /// minutes.
    private struct Sun {
        let declination: Double
        let equationOfTime: Double

        init(at date: Date) {
            let julian = date.timeIntervalSince1970 / 86_400 + 2_440_587.5
            let t = (julian - 2_451_545) / 36_525
            let meanLongitude = (280.46646 + t * (36_000.76983 + t * 0.000_3032)).truncatingRemainder(dividingBy: 360)
            let meanAnomaly = 357.52911 + t * (35_999.05029 - 0.000_1537 * t)
            let eccentricity = 0.016_708_634 - t * (0.000_042_037 + 0.000_000_1267 * t)
            let m = radians(meanAnomaly)
            let center =
                sin(m) * (1.914_602 - t * (0.004_817 + 0.000_014 * t)) + sin(2 * m) * (0.019_993 - 0.000_101 * t)
                + sin(3 * m) * 0.000_289
            let omega = radians(125.04 - 1934.136 * t)
            let apparent = meanLongitude + center - 0.005_69 - 0.004_78 * sin(omega)
            let meanObliquity = 23 + (26 + (21.448 - t * (46.815 + t * (0.000_59 - t * 0.001_813))) / 60) / 60
            let obliquity = radians(meanObliquity + 0.002_56 * cos(omega))
            declination = degrees(asin(sin(obliquity) * sin(radians(apparent))))
            let y = pow(tan(obliquity / 2), 2)
            let l0 = radians(meanLongitude)
            equationOfTime =
                4
                * degrees(
                    y * sin(2 * l0) - 2 * eccentricity * sin(m) + 4 * eccentricity * y * sin(m) * cos(2 * l0)
                        - 0.5 * y * y * sin(4 * l0) - 1.25 * eccentricity * eccentricity * sin(2 * m))
        }
    }

    private static func radians(_ degrees: Double) -> Double { degrees * .pi / 180 }
    private static func degrees(_ radians: Double) -> Double { radians * 180 / .pi }
}
