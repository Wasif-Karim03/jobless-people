import Foundation

/// A place on Earth in degrees: north and east are positive.
nonisolated struct Place: Codable, Equatable, Sendable {
    var latitude: Double
    var longitude: Double

    /// To a tenth of a degree, about 10 km: near enough for the sun, no nearer than it needs.
    func rounded() -> Place {
        Place(latitude: (latitude * 10).rounded() / 10, longitude: (longitude * 10).rounded() / 10)
    }
}
