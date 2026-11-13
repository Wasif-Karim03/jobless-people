import SwiftUI

/// Month, day and year in three columns you drag, the time wheel's look (fixes-plan decision 14): three
/// years from `firstYear`; a day past a shorter month's end moves back to its last day.
struct DateWheel: View {
    @Binding var date: WheelDate
    let firstYear: Int
    @Environment(\.designScale) private var scale

    var body: some View {
        let m = FirstRunMetrics.self
        HStack(spacing: scale(m.wheelColumnGap)) {
            WheelColumn(
                dial: WheelDial(name: "Month", labels: WheelDate.months, wraps: true, width: m.dateMonthWidth),
                index: column(\.month, from: 1, count: 12))
            WheelColumn(
                dial: WheelDial(name: "Day", labels: (1...date.days).map(String.init), wraps: true, width: m.dateDayWidth),
                index: column(\.day, from: 1, count: date.days))
            WheelColumn(
                dial: WheelDial(
                    name: "Year", labels: (0..<m.dateYears).map { String(firstYear + $0) }, wraps: false,
                    width: m.dateYearWidth),
                index: column(\.year, from: firstYear, count: m.dateYears))
        }
        .wheelFrame(scale)
    }

    private func column(_ part: WritableKeyPath<WheelDate, Int>, from first: Int, count: Int) -> Binding<Int> {
        Binding(
            get: { min(max(date[keyPath: part] - first, 0), count - 1) },
            set: { row in
                var parts = date
                parts[keyPath: part] = row + first
                date = WheelDate(year: parts.year, month: parts.month, day: parts.day)
            })
    }
}

/// The date wheel's columns, in design points: the month wide enough for September in `numeral`.
extension FirstRunMetrics {
    static let dateMonthWidth: CGFloat = 140
    static let dateDayWidth: CGFloat = 48
    static let dateYearWidth: CGFloat = 76
    static let dateYears = 3
}
