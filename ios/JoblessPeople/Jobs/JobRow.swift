import SwiftUI

/// A job on a list (decisions §9): the company over the role, one thing at the right, a brush divider
/// at its foot; on the page itself, no fill. A third line in accent says what's happening (a live line,
/// their reply). In New a tick at the left picks it. The row opens the job.
struct JobRow: View {
    /// What sits at the right: the score or a date, muted; or a word on the paper mark.
    enum Right: Equatable {
        case none
        case plain(String)
        case mark(String)
    }

    let company: String
    let role: String
    var third: String?
    /// The third line in `textMuted`, as Closed's reason ("Page gone").
    var thirdMuted = false
    var right: Right = .none
    /// `nil`: no tick; else whether it's ticked.
    var tick: Bool?
    let divider: Int
    var onOpen: () -> Void = {}
    var onTick: () -> Void = {}
    /// Where its words are kept on screen, for its page to carry them up (M4).
    var frameKey: String { "job-\(company)-\(role)" }
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    static func height(third: Bool) -> CGFloat { third ? JobsMetrics.tallRowHeight : JobsMetrics.rowHeight }

    var body: some View {
        ZStack(alignment: .topLeading) {
            Button(action: onOpen) { content }
                .buttonStyle(.ink(.row))
            if let tick { tickButton(on: tick) }
        }
        .frame(width: scale(JobsMetrics.width), height: scale(Self.height(third: third != nil)), alignment: .topLeading)
    }

    private var content: some View {
        let m = JobsMetrics.self
        return HStack(alignment: .top, spacing: scale(m.rightGap)) {
            VStack(alignment: .leading, spacing: 0) {
                Text(verbatim: company)
                    .textStyle(.headline)
                    .foregroundStyle(daylight.color(.text))
                    .reportsFrame(frameKey, of: company)
                Text(verbatim: role)
                    .textStyle(.callout)
                    .foregroundStyle(daylight.color(.textMuted))
                    .reportsFrame(RowFrames.line(frameKey), of: company)
                if let third {
                    Text(verbatim: third)
                        .textStyle(.callout)
                        .foregroundStyle(daylight.color(thirdMuted ? .textMuted : .accent))
                        .padding(.top, scale(SpaceToken.space1.points / 2))
                }
            }
            .lineLimit(1)
            .frame(maxWidth: .infinity, alignment: .leading)
            rightView
        }
        .padding(.leading, scale(tick == nil ? 0 : m.tickColumn))
        .padding(.top, scale(m.rowTop))
        .frame(width: scale(m.width), height: scale(Self.height(third: third != nil)), alignment: .topLeading)
        .overlay(alignment: .bottomLeading) {
            BrushDivider(index: divider).accessibilityHidden(true)
        }
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private var rightView: some View {
        let m = JobsMetrics.self
        switch right {
        case .none:
            EmptyView()
        case .plain(let words):
            Text(verbatim: words)
                .textStyle(.callout)
                .foregroundStyle(daylight.color(.textMuted))
                .lineLimit(1)
                .fixedSize()
                .padding(.top, scale(m.plainDown))
        case .mark(let words):
            JobMark(words: words)
                .offset(y: -scale(m.markUp))
        }
    }

    /// The painted ring, or the done check once ticked; the whole 44 square around it taps.
    private func tickButton(on: Bool) -> some View {
        let m = JobsMetrics.self
        return Button(action: onTick) {
            // Ticked, the check paints in from the left as the ring fades; unticked, it fades and the
            // ring comes back (M8).
            ZStack {
                if on {
                    CheckMark(width: m.tickMark).foregroundStyle(daylight.color(.accent))
                        .transition(
                            .asymmetric(
                                insertion: .modifier(active: PaintIn(painted: 0), identity: PaintIn(painted: 1)),
                                removal: .opacity))
                } else {
                    ArtImage(art: .ringOpen(Art.variant(for: "job-\(company)-\(role)")))
                        .transition(.opacity)
                }
            }
            .animation(reduceMotion ? nil : .easeOut(duration: m.tickPaint), value: on)
            .frame(width: scale(m.tickTap), height: scale(m.tickTap))
            .contentShape(Rectangle())
        }
        .buttonStyle(.ink)
        .feel(on ? .markOn : .markOff, trigger: on)
        .offset(x: scale(m.tickMiddle - m.tickTap / 2), y: scale(m.tickMiddleY - m.tickTap / 2))
        .accessibilityLabel("\(company), \(on ? "ticked" : "not ticked")")
        .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
    }
}

/// A word on the paper mark at a row's right (Fixed, 2 unsure, Allow?): the paper tile of the Talk to tabs
/// at one width, the word in text at 600. Never tappable.
struct JobMark: View {
    let words: String
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let size = JobsMetrics.markSize
        ZStack {
            ArtImage(art: .tabOff(1), size: size)
            Text(verbatim: words)
                .textStyle(.callout, weight: 600)
                .foregroundStyle(daylight.color(.text))
                .lineLimit(1)
                .fixedSize()
        }
        .frame(width: scale(size.width), height: scale(size.height))
    }
}
