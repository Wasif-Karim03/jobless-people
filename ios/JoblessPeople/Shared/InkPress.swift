import SwiftUI

/// How every control answers the finger: while it's held the label shrinks a little and its ink
/// darkens; let go, it springs back. No system look. It plays no haptic: the controls that have
/// one play it from `Feel`. Under Reduce Motion nothing moves; only the ink darkens.
struct InkPress: ButtonStyle {
    enum Kind {
        /// An icon, a mark, a tab: the label shrinks to 0.965.
        case plain
        /// A brush-image button (the main button): as plain, with the label laid over itself at
        /// 18% multiply, so the ink looks wetter.
        case brush
        /// Quiet words: as plain, with a done dab at 12% blooming in behind, 1.3× their width.
        case word
        /// A row that is one big target: shrinks to 0.985, no dab.
        case row
        /// A tap area with nothing of its own drawn (a scrim, around a field): shows nothing.
        case blank
    }

    static let labelScale = 0.965
    static let rowScale = 0.985
    /// The multiply on a brush button, and how much darker the ink gets under Reduce Motion.
    static let wet = 0.18
    static let dabOpacity = 0.12
    /// The dab's width over the words'.
    static let dabWidth = 1.3
    /// The dab's scale as it starts to bloom.
    static let dabBloom = 0.8
    static let press = MotionToken.inkIn.animation()
    static let release = MotionToken.inkOut.animation()
    static let fade = Animation.easeOut(duration: 0.25)

    var kind: Kind = .plain

    func makeBody(configuration: Configuration) -> some View {
        InkLabel(kind: kind, label: configuration.label, isPressed: configuration.isPressed)
    }

    private struct InkLabel: View {
        let kind: Kind
        let label: ButtonStyleConfiguration.Label
        let isPressed: Bool
        @Environment(\.inkHeld) private var held
        @Environment(\.accessibilityReduceMotion) private var reduceMotion
        @Environment(\.daylight) private var daylight

        private var pressed: Bool { isPressed || held }

        private var shrink: CGFloat {
            guard pressed, !reduceMotion else { return 1 }
            return switch kind {
            case .plain, .brush, .word: InkPress.labelScale
            case .row: InkPress.rowScale
            case .blank: 1
            }
        }

        private var ink: Animation { pressed ? InkPress.press : InkPress.fade }

        var body: some View {
            inked.animation(pressed ? InkPress.press : InkPress.release) { $0.scaleEffect(shrink) }
        }

        /// Plain and row labels have no ink of their own to add, so under Reduce Motion the whole
        /// label darkens. Only then: elsewhere the label draws exactly as it is.
        @ViewBuilder private var inked: some View {
            let drawn =
                label
                .background {
                    if kind == .word { dab }
                }
                .overlay {
                    if kind == .brush { wet }
                }
            if reduceMotion && (kind == .plain || kind == .row) {
                drawn.animation(ink) { $0.colorMultiply(pressed ? Color(white: 1 - InkPress.wet) : .white) }
            } else {
                drawn
            }
        }

        /// The same label at 18% multiply over itself.
        private var wet: some View {
            label
                .animation(ink) { $0.opacity(pressed ? InkPress.wet : 0) }
                .blendMode(.multiply)
                .allowsHitTesting(false)
                .accessibilityHidden(true)
        }

        /// The done dab behind the words: as tall as their tap row, 1.3× their width.
        private var dab: some View {
            let bloom = pressed || reduceMotion ? 1 : InkPress.dabBloom
            return Image(Art.dayDone(1).assetName(for: daylight))
                .resizable()
                .interpolation(.high)
                .animation(ink) {
                    $0.scaleEffect(x: InkPress.dabWidth * bloom, y: bloom)
                        .opacity(pressed ? InkPress.dabOpacity : 0)
                }
                .allowsHitTesting(false)
                .accessibilityHidden(true)
        }
    }
}

extension ButtonStyle where Self == InkPress {
    static var ink: InkPress { InkPress() }
    static func ink(_ kind: InkPress.Kind) -> InkPress { InkPress(kind: kind) }
}

extension EnvironmentValues {
    /// Draws every `InkPress` as held down. For snapshot tests only.
    @Entry var inkHeld = false
}
