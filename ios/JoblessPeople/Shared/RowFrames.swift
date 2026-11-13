import SwiftUI

/// Where the words of the rows that open pages are on screen, so a page's title can be carried up from
/// the row tapped (M4). Rows write their frames as they move, and nothing redraws for it; only the
/// row carried is watched.
@Observable
final class RowFrames {
    @ObservationIgnored private var frames: [String: CGRect] = [:]
    @ObservationIgnored private var tapped: CarriedRow?
    /// The row the open page came from: its words are carried up into the page.
    var carried: CarriedRow?

    func set(_ frame: CGRect, for key: String) { frames[key] = frame }

    /// A row was tapped: the page it opens carries its name, `words`, and the line under it.
    func tap(_ key: String, words: String) {
        tapped = frames[key].map { CarriedRow(key: key, words: words, name: $0, line: frames[Self.line(key)]) }
    }

    /// The row the page opening now was tapped in, once.
    func take() -> CarriedRow? {
        defer { tapped = nil }
        return tapped
    }

    /// The key of the line under a row's name.
    static func line(_ key: String) -> String { key + ".line" }
}

/// The row a page opened from (M4): its name and the line under it as they stood on screen when it was
/// tapped.
struct CarriedRow: Equatable {
    let key: String
    let words: String
    let name: CGRect
    let line: CGRect?
}

extension EnvironmentValues {
    @Entry var rowFrames: RowFrames? = nil
}

extension View {
    /// Keeps these words' frame on screen in `rowFrames`, under `key` (a row's name, or
    /// `RowFrames.line` of it for the line under); while its page is open with the row's `name` as
    /// it was tapped, they're carried up into it.
    func reportsFrame(_ key: String, of name: String) -> some View { modifier(FrameReport(key: key, name: name)) }
}

private struct FrameReport: ViewModifier {
    let key: String
    let name: String
    @Environment(\.rowFrames) private var frames
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        let gone =
            !reduceMotion
            && frames?.carried.map { ($0.key == key || RowFrames.line($0.key) == key) && $0.words == name } == true
        content
            .opacity(gone ? 0 : 1)
            .onGeometryChange(for: CGRect.self, of: { $0.frame(in: .global) }) { frames?.set($0, for: key) }
    }
}
