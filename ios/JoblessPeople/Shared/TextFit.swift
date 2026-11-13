import UIKit

/// How many lines a text takes in a token style at the design size, measured with the app's
/// own fonts. A little narrower than the column, because iOS keeps a last word company.
enum TextFit {
    static let slack: CGFloat = 8

    static func lines(_ text: String, style: TextStyle, width: CGFloat, weight: CGFloat? = nil) -> Int {
        let spec = style.spec
        let metrics = spec.metrics(factor: 1, weight: weight)
        let attributed = NSAttributedString(
            string: spec.uppercase ? text.uppercased() : text,
            attributes: [.font: metrics.font, .kern: spec.size * spec.trackingEm])
        let box = attributed.boundingRect(
            with: CGSize(width: width - slack, height: .greatestFiniteMagnitude),
            options: [.usesLineFragmentOrigin], context: nil)
        return Int((box.height / metrics.font.lineHeight).rounded())
    }

    /// The width of one line of `text`.
    static func width(_ text: String, style: TextStyle, weight: CGFloat? = nil) -> CGFloat {
        let spec = style.spec
        let metrics = spec.metrics(factor: 1, weight: weight)
        return NSAttributedString(
            string: spec.uppercase ? text.uppercased() : text,
            attributes: [.font: metrics.font, .kern: spec.size * spec.trackingEm]
        ).size().width
    }
}
