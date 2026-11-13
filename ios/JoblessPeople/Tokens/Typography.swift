import SwiftUI
import UIKit
import os

/// A text style at one scale: its font, and how the text sits in its line box.
struct LineMetrics {
    let font: UIFont
    let lineHeight: CGFloat
    /// Half the gap between the line height and the font's own height. Negative when the
    /// font is taller; then the text overflows its line box evenly, as in the browser.
    let halfLeading: CGFloat
    /// From the top of the line box to the baseline.
    var baseline: CGFloat { halfLeading + font.ascender }
}

extension TypeSpec {
    private static let log = Logger(subsystem: "com.bamyani.appidea2", category: "fonts")

    private struct FontKey: Hashable {
        let family: FontFamily
        let size: CGFloat
        let weight: CGFloat
    }

    /// Every font made so far: a Mona Sans weight is a descriptor lookup, too slow for every body.
    private static var fonts: [FontKey: UIFont] = [:]

    /// The font at `factor`, optionally at another weight (Mona Sans only).
    func metrics(factor: CGFloat, weight override: CGFloat? = nil) -> LineMetrics {
        let font = Self.font(family, size: size * factor, weight: override ?? weight)
        let lineHeight = self.lineHeight * factor
        return LineMetrics(font: font, lineHeight: lineHeight, halfLeading: (lineHeight - font.lineHeight) / 2)
    }

    /// Makes the app's fonts at `factor` ahead of the screens that use them: every style, and the
    /// heavier weights the screens ask for.
    static func warmFonts(factor: CGFloat) {
        for style in TextStyle.allCases {
            for weight in [nil, 500, 600] as [CGFloat?] {
                _ = style.spec.metrics(factor: factor, weight: weight)
            }
        }
    }

    private static func font(_ family: FontFamily, size: CGFloat, weight: CGFloat) -> UIFont {
        let key = FontKey(family: family, size: size, weight: family == .display ? 0 : weight)
        if let font = fonts[key] { return font }
        let font: UIFont
        switch family {
        case .display:
            if let marcellus = UIFont(name: "Marcellus-Regular", size: size) {
                font = marcellus
            } else {
                log.error("Marcellus is not registered")
                font = .systemFont(ofSize: size)
            }
        case .sans:
            let wght = NSNumber(value: 0x7767_6874)  // the 'wght' axis tag
            let descriptor = UIFontDescriptor(fontAttributes: [
                .name: "MonaSansExtraLight-Regular",
                UIFontDescriptor.AttributeName(rawValue: kCTFontVariationAttribute as String): [wght: weight],
            ])
            font = UIFont(descriptor: descriptor, size: size)
        }
        fonts[key] = font
        return font
    }
}

/// Font, letter spacing and line height of a token text style, at the screen's scale.
/// Fixed size: `Font(UIFont)` doesn't follow Dynamic Type.
private struct TextStyleModifier: ViewModifier {
    @Environment(\.designScale) private var scale
    let spec: TypeSpec
    let weight: CGFloat?

    func body(content: Content) -> some View {
        let m = spec.metrics(factor: scale.factor, weight: weight)
        content
            .font(Font(m.font))
            .tracking(scale(spec.size * spec.trackingEm))
            .textCase(spec.uppercase ? .uppercase : nil)
            .lineSpacing(max(0, m.halfLeading * 2))
            .padding(.vertical, m.halfLeading)
    }
}

extension View {
    func textStyle(_ style: TextStyle, weight: CGFloat? = nil) -> some View {
        textStyle(style.spec, weight: weight)
    }

    /// A size outside the type scale. Only the time wheel has these (Controls README).
    func textStyle(_ spec: TypeSpec, weight: CGFloat? = nil) -> some View {
        modifier(TextStyleModifier(spec: spec, weight: weight))
    }
}
