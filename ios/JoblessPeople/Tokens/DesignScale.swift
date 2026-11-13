import SwiftUI

/// The design is drawn 390 × 844 points. Every size is multiplied by `factor`
/// (screen width ÷ 390), so other iPhones show the same layout, zoomed.
struct DesignScale: Equatable, Sendable {
    static let designWidth: CGFloat = 390
    static let designHeight: CGFloat = 844
    static let design = DesignScale(screen: CGSize(width: designWidth, height: designHeight))

    let factor: CGFloat
    let screenHeight: CGFloat

    init(screen: CGSize) {
        factor = screen.width > 0 ? screen.width / Self.designWidth : 1
        screenHeight = screen.height > 0 ? screen.height : Self.designHeight
    }

    func callAsFunction(_ points: CGFloat) -> CGFloat { points * factor }

    /// A length on the screen in design points.
    func points(of screen: CGFloat) -> CGFloat { screen / factor }

    /// A y measured on the 844-point design, kept at the same scaled distance from the bottom edge.
    func fromBottom(_ designY: CGFloat) -> CGFloat {
        screenHeight - (Self.designHeight - designY) * factor
    }
}

extension EnvironmentValues {
    @Entry var designScale = DesignScale.design
}

extension View {
    /// Moves a view to (x, y) in design points. Use inside a top-leading ZStack.
    func place(_ x: CGFloat, _ y: CGFloat, _ scale: DesignScale) -> some View {
        offset(x: scale(x), y: scale(y))
    }
}
