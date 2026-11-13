import SwiftUI

/// The two looks: Light from sunrise to sunset, Evening from sunset to sunrise.
enum Look: String, CaseIterable, Sendable {
    case light, evening
}

/// The painting at the top of Today, which follows the daylight.
enum Painting: String, CaseIterable, Codable, Sendable {
    case morning, midday, evening
}

/// The look and the painting together, as the clock decides them.
struct Daylight: Equatable, Sendable {
    var look: Look
    var painting: Painting
    /// Dim the lights is done (critique 27): in Evening the words and the accent take their
    /// lamplight, a step darker. The grounds and the painting stay as they are.
    var lamplight = false

    static let morning = Daylight(look: .light, painting: .morning)
    static let midday = Daylight(look: .light, painting: .midday)
    static let evening = Daylight(look: .evening, painting: .evening)

    func color(_ token: ColorToken) -> Color {
        Color(hex: hex(token))
    }

    /// The token's 0xRRGGBB in this look.
    func hex(_ token: ColorToken) -> UInt32 {
        switch look {
        case .light: token.hex.light
        case .evening: lamplight ? token.lamplight ?? token.hex.evening : token.hex.evening
        }
    }

    /// This daylight with lamplight on or off.
    func lit(_ on: Bool) -> Daylight {
        var lit = self
        lit.lamplight = on
        return lit
    }
}

extension EnvironmentValues {
    @Entry var daylight = Daylight.morning
}
