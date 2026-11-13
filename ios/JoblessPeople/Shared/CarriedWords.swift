// The page title and line carried up from the row they opened from.
import SwiftUI

extension View {
    /// A page's title, `words` in `style`, carried up from the name of the row it opened from (M4): it
    /// starts on the row's name in the row's `face` and glides into place with the page, growing to its
    /// size and handing over to its own face midway; Back and the swipe carry it back down. `margin` is
    /// where it starts with the page in place, in design points. With Reduce Motion it stays put (M11).
    func carriesName(_ words: String, face: TextStyle, style: TextStyle, margin: CGFloat) -> some View {
        modifier(CarriedName(words: words, face: face, style: style, margin: margin))
    }

    /// The line under a page's title `words`, carried up from the line under the row's name.
    func carriesLine(under words: String, margin: CGFloat) -> some View {
        modifier(CarriedLine(words: words, margin: margin))
    }
}

private struct CarriedName: ViewModifier {
    let words: String
    let face: TextStyle
    let style: TextStyle
    let margin: CGFloat
    @Environment(\.rowFrames) private var frames
    @Environment(\.designScale) private var scale
    @Environment(\.daylight) private var daylight
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        let carry = frames?.carried.flatMap {
            $0.words == words && !reduceMotion ? Carry.from($0.name, scale, margin) : nil
        }
        let grow = style.spec.lineHeight / face.spec.lineHeight
        // One effect each, side by side: an effect nested in another would read where the outer one
        // carried it, not where the page is.
        content
            .visualEffect { content, geometry in
                let q = carry?.progress(geometry) ?? 1
                return
                    content
                    .opacity(Carry.hand(q))
                    .scaleEffect(Carry.mix(1 / grow, 1, q), anchor: .leading)
                    .offset(carry?.offset(geometry, q) ?? .zero)
            }
            .overlay(alignment: Alignment(horizontal: .leading, vertical: .firstTextBaseline)) {
                if let carry {
                    Text(verbatim: words)
                        .textStyle(face)
                        .foregroundStyle(daylight.color(.text))
                        .lineLimit(1)
                        .fixedSize()
                        .visualEffect { content, geometry in
                            let q = carry.progress(geometry)
                            return
                                content
                                .opacity(1 - Carry.hand(q))
                                .scaleEffect(Carry.mix(1, grow, q), anchor: .leading)
                                .offset(carry.offset(geometry, q))
                        }
                        .allowsHitTesting(false)
                        .accessibilityHidden(true)
                }
            }
    }
}

private struct CarriedLine: ViewModifier {
    let words: String
    let margin: CGFloat
    @Environment(\.rowFrames) private var frames
    @Environment(\.designScale) private var scale
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        let carry = frames?.carried.flatMap { row in
            row.line.flatMap { row.words == words && !reduceMotion ? Carry.from($0, scale, margin) : nil }
        }
        content.visualEffect { content, geometry in
            content.offset(carry.map { $0.offset(geometry, $0.progress(geometry)) } ?? .zero)
        }
    }
}

extension Carry {
    static func from(_ frame: CGRect, _ scale: DesignScale, _ margin: CGFloat) -> Carry {
        let width = scale(DesignScale.designWidth)
        return Carry(from: frame, rest: scale(margin), width: width, drift: PageMotionMetrics.drift * width)
    }
}

/// Words carried between a row and a page: how far the page is in, read from where the words are on
/// screen, and where that puts them.
private nonisolated struct Carry: Sendable {
    /// The row's words on screen as it was tapped.
    let from: CGRect
    /// Where the page's words start with the page in place, in points.
    let rest: CGFloat
    let width: CGFloat
    /// How far the screen under drifts left with the page in, in points (M3).
    let drift: CGFloat

    /// 0 with the page out at the right, 1 with it in place.
    func progress(_ geometry: GeometryProxy) -> CGFloat {
        1 - min(1, max(0, (geometry.frame(in: .global).minX - rest) / width))
    }

    /// From where the words are to where they'd be `q` of the way from the row (drifting with the
    /// screen under) to the page, their left middles lined up.
    func offset(_ geometry: GeometryProxy, _ q: CGFloat) -> CGSize {
        let now = geometry.frame(in: .global)
        return CGSize(width: (1 - q) * (from.minX - drift * q - now.minX), height: (1 - q) * (from.midY - now.midY))
    }

    /// The row's face hands over to the page's between a quarter and 70% of the way.
    static func hand(_ q: CGFloat) -> CGFloat { min(1, max(0, (q - 0.25) / 0.45)) }

    static func mix(_ a: CGFloat, _ b: CGFloat, _ t: CGFloat) -> CGFloat { a + (b - a) * t }
}
