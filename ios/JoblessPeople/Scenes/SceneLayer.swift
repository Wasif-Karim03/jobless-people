import SwiftUI

/// One layer of a painting's cut (`PaintingCut`), cut by `design/tools/scenes/layered.py`: stacked at
/// rest, the layers are the approved painting.
struct SceneLayer: Equatable, Sendable {
    /// What moves it, besides tilt and scroll (step 6 plan, "Motion").
    enum Motion: String, Sendable {
        case still, drift, birds, glint, twinkle, glow, flicker
    }

    var asset: String
    /// 0 for the sky to about 0.8 for the meadow, which stays put.
    var depth: Double
    var motion: Motion
    /// Twinkles come in sets that take turns.
    var set: Int
    var sets: Int
    /// In points of its painting's cut (`PaintingCut`).
    var frame: CGRect
    /// Flames grow from here.
    var anchor: UnitPoint = .center

    /// The painting it belongs to, from its name ("midday-02-sun").
    var painting: Painting? { Painting.allCases.first { asset.hasPrefix("\($0.rawValue)-") } }

    /// The sun's disc, which the hour moves (critique 12); its halo is painted into the sky.
    var isSun: Bool { asset.hasSuffix("-sun") }
}
