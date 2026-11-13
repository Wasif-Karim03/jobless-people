import CoreGraphics

/// How a painting over a sheet answers a pull past the top (M10): the sheet comes down with the
/// pull, and the painting grows from its top edge, 1 + pull ÷ 900. Where that would leave the
/// painting's bottom above the sheet's solid edge, it comes down too, as far as it has painting
/// above the screen, then grows more (my call: a short band, or Today's painting, would show its edge).
nonisolated struct PaintingPull: Sendable, Equatable {
    /// The painting's height, in design points.
    let height: CGFloat
    /// How much of it is above the top of the screen at rest.
    let above: CGFloat
    /// From the top of the screen to where the sheet is solid, at rest.
    let solid: CGFloat

    /// Pull ÷ this is how much the painting grows.
    static let growth: CGFloat = 900

    struct Pose: Equatable {
        /// About the top of the screen.
        var scale: CGFloat = 1
        /// Then down by this, in design points.
        var down: CGFloat = 0

        static let rest = Pose()
    }

    /// Pulled `pull` design points past the top.
    func pose(pull: CGFloat) -> Pose {
        guard pull > 0, height > 0 else { return .rest }
        let reach = solid + pull
        let grown = 1 + pull / Self.growth
        // Grown from its own top edge, above the screen: that edge stays where it was.
        let fromTop = above * (grown - 1)
        let short = reach - (height * grown - above)
        guard short > 0 else { return Pose(scale: grown, down: fromTop) }
        if short <= above { return Pose(scale: grown, down: fromTop + short) }
        // Its top edge at the top of the screen, it grows until it reaches.
        let scale = reach / height
        return Pose(scale: scale, down: above * scale)
    }
}
