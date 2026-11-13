import SwiftUI

/// Accent words in a row, 24 apart, 12 under what's over them (decisions §11): Open LinkedIn. Each is the
/// 44 of a quiet button, its word where the mock's line is.
struct JobWordButtons: View {
    struct Word: Identifiable {
        let title: String
        let action: () -> Void
        var id: String { title }
    }

    let words: [Word]
    @Environment(\.designScale) private var scale

    var body: some View {
        let m = JobPageMetrics.self
        let room = (FirstRunMetrics.backHeight - TextStyle.callout.spec.lineHeight) / 2
        // Three that don't fit on one line: the third goes under the first two.
        ViewThatFits(in: .horizontal) {
            line(words)
            VStack(alignment: .leading, spacing: 0) {
                line(Array(words.prefix(2)))
                line(Array(words.dropFirst(2)))
            }
        }
        .frame(width: scale(JobsMetrics.width), alignment: .leading)
        .padding(.top, scale(m.wordsTop - room))
        .padding(.bottom, -scale(room))
    }
}

extension JobWordButtons {
    fileprivate func line(_ words: [Word]) -> some View {
        HStack(spacing: scale(JobPageMetrics.wordsGap)) {
            ForEach(words) { word in QuietButton(title: word.title, action: word.action) }
        }
        .fixedSize()
    }
}

/// Under a person, in design points (`look/full` people): the agent's note 10 under the row; the accent
/// words 12 under, 24 apart.
extension JobPageMetrics {
    static let draftTop: CGFloat = 10
    static let wordsTop = SpaceToken.space3.points
    static let wordsGap: CGFloat = 24
}
