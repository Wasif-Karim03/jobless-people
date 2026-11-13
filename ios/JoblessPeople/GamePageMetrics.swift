import CoreGraphics
import Foundation

/// A game's page (my design, as the note page), in design points.
enum GamePageMetrics {
    /// "LEVEL 3" at 104, the game's name 8 below.
    static let levelY: CGFloat = 104
    static let nameGap: CGFloat = 8
    /// The board, 342 wide, and the line of words 24 under it.
    static let boardY: CGFloat = 180
    static let boardWidth: CGFloat = 342
    static let lineGap: CGFloat = 24
    /// The result's button to its week and best (my call).
    static let statsGap: CGFloat = 40
    /// What's missing?: the painting scaled whole to the board's width.
    static var paintingHeight: CGFloat { boardWidth * Art.paintingWide.size.height / Art.paintingWide.size.width }
    /// Pairs: four to a row.
    static let card: CGFloat = 78
    static let cardGap: CGFloat = 10
    static let cardsPerRow = 4
    static let cardIcon: CGFloat = 32
    /// Pairs' flip (critique 25): 0.14 s to edge on, the face swaps, 0.16 s back, perspective 0.5.
    static let flipIn = 0.14
    static let flipOut = 0.16
    static var flip: Duration { .seconds(flipIn + flipOut) }
    static let flipPerspective: CGFloat = 0.5
    /// A match swells both icons to 1.08 and back; a miss shakes the pair 3 points, twice, in 0.24 s.
    static let swell: CGFloat = 1.08
    static let shake: CGFloat = 3
    static let shakeSeconds = 0.24
    /// Repeat: four pads, two by two.
    static let pad: CGFloat = 166
    static let padGap: CGFloat = 10
    static let padIcon: CGFloat = 48
    /// A pad's wash at rest; lit, the full paint fills it from the centre over 0.2 s as it swells
    /// to 1.08.
    static let padRest: Double = 0.6
    static let padBloom = 0.2
    static let padLit: CGFloat = 1.08
    /// The lit pad's centre in Light: this share of the pad's lightness.
    static let padLitLightness = 0.85
    /// The lit pad's centre in Evening: this much white laid over it.
    static let padLitLift = 0.18
    /// Put it back: how long a thing takes to drift away.
    static let driftSeconds = 1.2
    /// Which came first?: three strips as tall as the painting together.
    static let momentGap: CGFloat = 10
    static var momentHeight: CGFloat { (paintingHeight - 2 * momentGap) / 3 }
    /// The words stroke behind a strip's "1 · Morning", at this share of its own size. Its paint
    /// sits 77 points right of the image's middle.
    static let labelStroke: CGFloat = 0.45
    static let wordsStrokeMiddle: CGFloat = 77
    /// Timing: a miss shows this long once it has shaken, then turns back.
    static let missShows: Duration = .milliseconds(700)
    /// Repeat lights each pad this long with a gap between; under VoiceOver long enough for the
    /// pad's name to be said (my call).
    static func show(voiceOver: Bool) -> (lit: Duration, gap: Duration) {
        voiceOver ? (.milliseconds(1300), .milliseconds(450)) : (.milliseconds(600), .milliseconds(250))
    }
    /// A tapped pad blooms this long.
    static let tapFlash: Duration = .milliseconds(350)
    /// After the last move, a beat before the result.
    static let endBeat: Duration = .milliseconds(900)
    /// Put it back and Which came first?, after a miss: long enough to see where it was, or which
    /// was which (my call).
    static let lessonBeat: Duration = .milliseconds(2500)
}
