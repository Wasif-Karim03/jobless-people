import Foundation

/// The moments of the app that feel like something, and what each one is. Only these; a haptic
/// everywhere is noise.
enum Feel: CaseIterable, Sendable {
    case stepDone
    case skip
    case sheetSettles
    case doseReached
    case mainButton
    case markOn
    case markOff
    case tabChange
    case switchLands
    case lastStep
    /// A wheel turning to the next time.
    case wheelTick
    /// A tap on a puzzle's board.
    case puzzleTap
    /// Pairs: two cards that match, once the second is face up.
    case pairMatch
    /// Pairs: two that don't, as they shake.
    case pairMiss
    /// A step's run reached a milestone (critique 26).
    case milestone

    /// What plays for it.
    enum Output: Equatable, Sendable {
        /// These patterns, one after another.
        case brush([BrushHaptic])
        /// The system's selection tick.
        case selection
        /// The system's success.
        case success
    }

    var output: Output {
        switch self {
        // The dab as Done is tapped, the brush running dry as the check's stroke ends.
        case .stepDone: .brush([.stroke(length: PaintOnTiming.check.duration)])
        case .skip, .sheetSettles, .pairMiss: .brush([.wash])
        case .doseReached: .brush([.knock])
        case .mainButton, .markOff, .switchLands, .puzzleTap: .brush([.press])
        case .markOn, .pairMatch: .brush([.dab])
        case .tabChange, .wheelTick: .selection
        case .lastStep, .milestone: .success
        }
    }
}
