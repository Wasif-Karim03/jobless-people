import Foundation

/// One column of the time wheel as numbers. Its position is a count of rows: whole numbers are
/// rows at rest in the middle, anything between is the wheel on its way.
struct WheelSpin: Equatable, Sendable {
    /// How far a drag past AM or PM goes, as a share of the finger's travel.
    static let resistance = 0.3

    let count: Int
    let wraps: Bool

    /// The value in the middle at `position`.
    func index(at position: Double) -> Int {
        let row = Int(position.rounded())
        return wraps ? wrapped(row) : min(max(row, 0), count - 1)
    }

    /// The value row `row` shows; `nil` past the ends of a column that doesn't wrap.
    func value(forRow row: Int) -> Int? {
        wraps ? wrapped(row) : ((0..<count).contains(row) ? row : nil)
    }

    /// Where the wheel comes to rest when a drag would coast to `predicted`: a whole row.
    func settle(_ predicted: Double) -> Double {
        let row = predicted.rounded()
        return wraps ? row : min(max(row, 0), Double(count - 1))
    }

    /// The position under the finger. Past AM or PM it moves only a third as far.
    func dragged(_ raw: Double) -> Double {
        guard !wraps else { return raw }
        let last = Double(count - 1)
        if raw < 0 { return raw * Self.resistance }
        if raw > last { return last + (raw - last) * Self.resistance }
        return raw
    }

    private func wrapped(_ row: Int) -> Int { (row % count + count) % count }
}
