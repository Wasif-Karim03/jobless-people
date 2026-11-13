import SwiftUI

/// A line in a Marcellus style with its numbers in Mona Sans, a little smaller so they sit with
/// the letters (as the mocks set them, at 0.88 of the size).
struct DisplayLine: View {
    let line: String
    let style: TextStyle
    @Environment(\.designScale) private var scale

    static let numberSize: CGFloat = 0.88

    init(_ line: String, style: TextStyle) {
        self.line = line
        self.style = style
    }

    var body: some View {
        let spec = style.spec
        let number = TypeSpec(
            family: .sans, size: spec.size * Self.numberSize, lineHeight: spec.lineHeight, weight: 400,
            trackingEm: 0, uppercase: false)
        let numberFont = Font(number.metrics(factor: scale.factor).font)
        let text = DisplayRuns.split(line).reduce(Text("")) { text, run in
            text + (run.isNumber ? Text(run.text).font(numberFont) : Text(run.text))
        }
        text.textStyle(style)
    }
}
