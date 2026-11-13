import SwiftUI

/// What the agent did, oldest first (decisions §9, `look/full/did`, `working`): each step in plain words
/// (`body`), a check at its left once done, an open ring on the step it is on (accent) or the one waiting
/// on him (warning), the time at the right (`callout` muted). No lines between steps. A tap shows the
/// command under the step (`callout` muted); another hides it.
struct JobSteps: View {
    let steps: [JobSheetData.Step]
    /// Picks the rings' shapes.
    let id: String
    let calendar: Calendar
    @State private var shown: Set<Int> = []
    @Environment(\.designScale) private var scale

    var body: some View {
        let m = JobPageMetrics.self
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(steps.enumerated()), id: \.offset) { place, step in
                JobStepRow(
                    step: step, ring: Art.variant(for: "\(id)-\(place)"), calendar: calendar,
                    showsCommand: shown.contains(place),
                    onTap: {
                        withAnimation(.easeOut(duration: 0.2)) {
                            if shown.remove(place) == nil { shown.insert(place) }
                        }
                    })
            }
        }
        .padding(.top, scale(m.stepsTop))
        .padding(.bottom, scale(m.stepsBottom))
    }
}

/// One step: its mark, its words and, tapped, its command; the time at the right.
struct JobStepRow: View {
    let step: JobSheetData.Step
    let ring: Int
    let calendar: Calendar
    let showsCommand: Bool
    let onTap: () -> Void
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        let m = JobPageMetrics.self
        let color = daylight.color(tone)
        Button(action: onTap) {
            HStack(alignment: .top, spacing: scale(m.stepGap)) {
                mark
                    .frame(width: scale(m.stepMark), height: scale(m.stepMark))
                    .padding(.top, scale(m.stepMarkDown))
                VStack(alignment: .leading, spacing: scale(m.commandTop)) {
                    Text(verbatim: step.words)
                        .textStyle(.body)
                        .foregroundStyle(step.state == .done ? daylight.color(.text) : color)
                        .fixedSize(horizontal: false, vertical: true)
                    if showsCommand, let command = step.command {
                        Text(verbatim: command)
                            .textStyle(.callout)
                            .foregroundStyle(daylight.color(.textMuted))
                            .fixedSize(horizontal: false, vertical: true)
                            .textSelection(.enabled)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if let at = step.at {
                    Text(verbatim: JobsRowWords.clock(at, calendar: calendar))
                        .textStyle(.callout)
                        .foregroundStyle(step.state == .done ? daylight.color(.textMuted) : color)
                        .fixedSize()
                }
            }
            .padding(.vertical, scale(m.stepPad))
            .frame(width: scale(JobsMetrics.width), alignment: .leading)
            .contentShape(Rectangle())
            .accessibilityElement(children: .combine)
        }
        .buttonStyle(.ink(.row))
        .disabled(step.command == nil)
        .accessibilityHint(step.command == nil ? "" : showsCommand ? "Hides the command" : "Shows the command")
    }

    /// Done in accent; the step it is on in accent, the one waiting on him in warning.
    private var tone: ColorToken { step.state == .waiting ? .warning : .accent }

    @ViewBuilder private var mark: some View {
        switch step.state {
        case .done:
            CheckMark(width: JobsMetrics.tickMark).foregroundStyle(daylight.color(.accent))
        case .now, .waiting:
            daylight.color(tone)
                .frame(width: scale(JobsMetrics.tickMark), height: scale(JobsMetrics.tickMark))
                .mask { ArtImage(art: .ringOpen(ring)) }
        }
    }
}

/// The steps, in design points (`look/full/did`): 12 above the first and 8 under the last, 7 above and
/// under each; the mark in a 22 box 1 down, the words 12 to its right; a command 4 under its step.
extension JobPageMetrics {
    static let stepsTop = SpaceToken.space3.points
    static let stepsBottom = SpaceToken.space2.points
    static let stepPad: CGFloat = 7
    static let stepMark: CGFloat = 22
    static let stepMarkDown: CGFloat = 1
    static let stepGap = SpaceToken.space3.points
    static let commandTop = SpaceToken.space1.points
}
