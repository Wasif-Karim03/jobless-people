/// Which cut of the day's painting a screen shows: the wide one (390 × 380) the strips, puzzles and
/// first screens use, or Today's tall one (390 × 480), the same valley with more foreground so it
/// reaches under the sheet at full scale. Each has its own still picture and layers.
enum PaintingCut: Sendable, CaseIterable {
    case wide, tall

    var art: Art {
        switch self {
        case .wide: .paintingWide
        case .tall: .paintingTall
        }
    }
}
