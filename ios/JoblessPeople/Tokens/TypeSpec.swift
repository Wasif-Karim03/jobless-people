import CoreGraphics

enum FontFamily: Sendable {
    /// Marcellus, one weight, titles only.
    case display
    /// Mona Sans, a variable font: weight comes from its `wght` axis.
    case sans
}

/// One text style from the design tokens, in design points.
struct TypeSpec: Equatable, Sendable {
    let family: FontFamily
    let size: CGFloat
    let lineHeight: CGFloat
    let weight: CGFloat
    /// Letter spacing as a share of the size (0.08 for labels).
    let trackingEm: CGFloat
    let uppercase: Bool
}
