import SwiftUI

/// What a Needs you job waits on him for, under the band (decisions §9, §10 #15, #16; `look/full/ask`,
/// `deny`, `robot`, `stuck`): its word (Allow?, Robot check, Stuck) in warning, `callout` 600, then the
/// step or the reason in plain words (`headline`). An Allow? has "Do this instead" under it on a faint
/// field line, always there, and Remember this on a sign-in with one of his own accounts. A line under it.
struct JobAskBlock: View {
    let word: String
    let words: String
    /// Allow?'s field: what to do instead.
    var instead: Binding<String>?
    /// Allow?'s Remember this, when the ask offers it.
    var remember: Binding<Bool>?
    let id: String
    let divider: Int
    @FocusState private var typing: Bool
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let m = JobPageMetrics.self
        VStack(alignment: .leading, spacing: 0) {
            Text(verbatim: word)
                .textStyle(.callout, weight: 600)
                .foregroundStyle(daylight.color(.warning))
            Text(verbatim: Self.sentence(words))
                .textStyle(.headline)
                .foregroundStyle(daylight.color(.text))
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, scale(m.askGap))
            if let instead { field(instead).padding(.top, scale(m.noteTop)) }
            if let remember {
                RememberTick(on: remember, id: id).padding(.top, scale(m.askTickTop))
            }
        }
        .padding(.top, scale(m.askTop))
        .padding(.bottom, scale(m.askBottom))
        .frame(width: scale(JobsMetrics.width), alignment: .leading)
        .overlay(alignment: .bottomLeading) { BrushDivider(index: divider).accessibilityHidden(true) }
    }

    /// "Do this instead", a size down and faint, on the field line at the least that reads 3:1 (#15).
    private func field(_ text: Binding<String>) -> some View {
        ZStack(alignment: .topLeading) {
            if text.wrappedValue.isEmpty {
                Text("Do this instead")
                    .textStyle(.callout)
                    .foregroundStyle(daylight.color(.textFaint))
                    .accessibilityHidden(true)
            }
            TextField("", text: text, axis: .vertical)
                .textStyle(.callout)
                .foregroundStyle(daylight.color(.text))
                .tint(daylight.color(.accent))
                .focused($typing)
                .accessibilityLabel("Do this instead")
        }
        .padding(.bottom, scale(JobPageMetrics.insteadBelow))
        .frame(width: scale(JobsMetrics.width), alignment: .leading)
        .overlay(alignment: .bottomLeading) {
            ArtImage(art: .fieldLine(Art.variant(for: id) % 2 + 1))
                .opacity(daylight.look == .evening ? m.insteadLineEvening : m.insteadLine)
        }
    }

    private var m: JobPageMetrics.Type { JobPageMetrics.self }

    /// The agent's words end as a sentence.
    static func sentence(_ words: String) -> String {
        let words = words.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let last = words.last, !".?!".contains(last) else { return words }
        return words + "."
    }

    /// Words to follow a name or a colon: the first word lowered, unless it's a name or capitals ("I",
    /// "PDF", "LinkedIn", "GitHub").
    static func lowered(_ words: String) -> String {
        let first = words.prefix { $0.isLetter }
        let keep = first.isEmpty || first == "I" || first.dropFirst().contains(where: \.isUppercase)
        return keep ? words : words.prefix(1).lowercased() + words.dropFirst()
    }
}

/// The ask, in design points (`look/full/ask`): 20.5 under the page's start (the mock's 18, and its word on
/// a taller line) and 20 above its line; the words 4 under the word; Do this instead 14 under them, its line 4 under its words at 80% (95% in Evening);
/// Remember this 12 under the line.
extension JobPageMetrics {
    static let askTop: CGFloat = 20.5
    static let askBottom = SpaceToken.space5.points
    static let askGap = SpaceToken.space1.points
    static let insteadBelow = SpaceToken.space1.points
    static let insteadLine = 0.8
    static let insteadLineEvening = 0.95
    static let askTickTop = SpaceToken.space3.points
}
