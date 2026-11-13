import Foundation
import os

/// Where each time zone's main city is, from IANA's time-zone table: `zone.tab` for the cities and
/// `tzdata.zi`'s links for the old names a phone may still report (Asia/Calcutta). Both are public
/// domain and shipped unchanged in `Sun/TimeZones`, in the app and in MorrowWidgets.
nonisolated struct ZoneTable: Sendable {
    private let places: [String: Place]
    private let links: [String: String]
    private static let log = Logger(subsystem: "com.bamyani.appidea2", category: "sun")

    /// The tables in this bundle; empty if they're missing (sunrise and sunset keep the old times).
    static let shipped: ZoneTable = {
        func text(_ name: String, _ type: String) -> String {
            guard let url = Bundle.main.url(forResource: name, withExtension: type),
                let text = try? String(contentsOf: url, encoding: .utf8)
            else {
                log.error("The time zone table \(name).\(type) is missing.")
                return ""
            }
            return text
        }
        return ZoneTable(table: text("zone", "tab"), links: text("tzdata", "zi"))
    }()

    /// `table` as `zone.tab` writes it (country, coordinates, zone, comment, tab-separated);
    /// `links` as `tzdata.zi` does ("L target alias").
    init(table: String, links: String) {
        var places: [String: Place] = [:]
        for line in table.split(separator: "\n") where !line.hasPrefix("#") {
            let fields = line.split(separator: "\t")
            guard fields.count >= 3, let place = Self.place(fields[1]) else { continue }
            places[String(fields[2])] = place
        }
        var aliases: [String: String] = [:]
        for line in links.split(separator: "\n") where line.hasPrefix("L ") {
            let fields = line.split(separator: " ")
            guard fields.count == 3 else { continue }
            aliases[String(fields[2])] = String(fields[1])
        }
        self.places = places
        self.links = aliases
    }

    func place(of zone: String) -> Place? {
        places[zone] ?? links[zone].flatMap { places[$0] }
    }

    /// ISO 6709 as `zone.tab` writes it: ±DDMM±DDDMM or ±DDMMSS±DDDMMSS.
    private static func place(_ text: Substring) -> Place? {
        guard let split = text.dropFirst().firstIndex(where: { $0 == "+" || $0 == "-" }),
            let latitude = angle(text[..<split], degreeDigits: 2),
            let longitude = angle(text[split...], degreeDigits: 3)
        else { return nil }
        return Place(latitude: latitude, longitude: longitude)
    }

    private static func angle(_ text: Substring, degreeDigits: Int) -> Double? {
        guard let sign = text.first, sign == "+" || sign == "-" else { return nil }
        let digits = Array(text.dropFirst())
        guard digits.count == degreeDigits + 2 || digits.count == degreeDigits + 4,
            digits.allSatisfy({ $0.isASCII && $0.isNumber })
        else { return nil }
        func number(_ range: Range<Int>) -> Double { Double(String(digits[range])) ?? 0 }
        let degrees = number(0..<degreeDigits)
        let minutes = number(degreeDigits..<degreeDigits + 2)
        let seconds = digits.count > degreeDigits + 2 ? number(degreeDigits + 2..<digits.count) : 0
        let value = degrees + minutes / 60 + seconds / 3600
        return sign == "-" ? -value : value
    }
}
