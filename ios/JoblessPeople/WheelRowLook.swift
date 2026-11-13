/// How a row looks `distance` rows from the middle (Controls README, "Time wheel"): the middle
/// row in `numeral`, the rows next to it at 20 points 44 away, the outer rows at 17 points in
/// 22-point slots, 77 away. Between rows the two styles blend.
struct WheelRowLook: Equatable, Sendable {
    static let rowHeight = 44.0
    static let outerStep = 33.0
    static let sideSize = 20.0
    static let outerSize = 17.0
    static let chosenSize = 26.0

    /// From the middle of the wheel to the middle of the row, design points.
    let offset: Double
    let chosenOpacity: Double
    let sideOpacity: Double
    /// The side style's size against 20 points.
    let sideScale: Double
    /// The middle style's size against 26 points.
    let chosenScale: Double

    init(distance: Double) {
        let d = abs(distance)
        let sign: Double = distance < 0 ? -1 : 1
        let travel = d <= 1 ? Self.rowHeight * d : Self.rowHeight + Self.outerStep * (d - 1)
        offset = sign * travel
        chosenOpacity = max(0, 1 - d)
        sideOpacity = d <= 1 ? d : max(0, min(1, 3 - d))
        let outward = min(max(d - 1, 0), 1)
        sideScale = (Self.sideSize - (Self.sideSize - Self.outerSize) * outward) / Self.sideSize
        chosenScale = (Self.chosenSize - (Self.chosenSize - Self.sideSize) * min(d, 1)) / Self.chosenSize
    }
}
