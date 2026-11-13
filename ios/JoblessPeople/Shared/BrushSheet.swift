import SwiftUI

/// A short task over the dimmed screen (Controls README): `scrim` at 42% over everything, the
/// brushed edge, flat `surface` to the bottom, the title and a quiet "Cancel" (or its own word). `content` is laid
/// out from the sheet's top line. While the keyboard is up the sheet rises so the main button
/// stays above it. It comes up from below the screen as its dim fades in, and a drag down closes
/// it (M2): shown in a `SheetSlot`.
struct BrushSheet<Content: View>: View {
    let title: String
    let onCancel: () -> Void
    /// The quiet button that closes it.
    var cancelTitle = "Cancel"
    /// The sheet's top line on the 844 screen; it keeps its distance from the bottom.
    var topLine: CGFloat = SheetMetrics.top
    /// The top line measured from the screen's top instead, in design points, where the screen
    /// under it has its own (More's sheet); it overrides `topLine`.
    var lineFromTop: CGFloat?
    /// How far below the top line the keyboard must stay; the main button's bottom by default.
    var keepAbove: CGFloat?
    /// A second quiet button, left of "Cancel".
    var also: SectionAction?
    /// A tap on the dimmed screen. `nil` keeps the sheet open, as the forms do, so nothing typed is
    /// lost to a stray tap; More's sheet closes.
    var onOutside: (() -> Void)?
    /// A drag down gives a little and springs back instead of closing: words typed, or a delete
    /// being confirmed, go only by their own buttons.
    var holds = false
    @ViewBuilder let content: Content
    @State private var keyboard: CGFloat = 0
    /// How far the finger has the sheet below its place, in points.
    @State private var dragged: CGFloat = 0
    /// A drag is on that hasn't been let go: one the system cancels (Control Center, a call) ends
    /// without `letGo`.
    @State private var pulling = false
    @GestureState private var held = false
    @Environment(\.sheetAway) private var away
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale
    @Environment(\.haptics) private var haptics

    /// The top line on the screen before the keyboard lifts it.
    private var restTop: CGFloat { lineFromTop.map { scale($0) } ?? scale.fromBottom(topLine) }

    private var lift: CGFloat {
        let m = SheetMetrics.self
        let kept = restTop + scale(keepAbove ?? (m.buttonBelow + FirstRunMetrics.buttonBox.height))
        return max(0, kept + scale(m.keyboardGap) - (scale.screenHeight - keyboard))
    }

    var body: some View {
        let m = SheetMetrics.self
        let top = restTop - lift
        let width = scale(DesignScale.designWidth)
        // From here the edge is just below the screen.
        let travel = scale.screenHeight - top + scale(m.edgeAbove)
        // With Reduce Motion it fades in place (M11); a drag still follows the finger.
        let below = reduceMotion ? 0 : away * travel
        ZStack(alignment: .topLeading) {
            // Takes every tap behind the sheet. A color, not a faded layer: a layer shades the
            // screen under it a level off from one draw to the next.
            let scrim = daylight.color(.scrim).opacity(m.scrim * (1 - away) * max(0, 1 - max(0, dragged) / travel))
            Group {
                if let onOutside {
                    // Cancel says the same to VoiceOver.
                    Button(action: onOutside) { scrim }
                        .buttonStyle(.ink(.blank))
                        .accessibilityHidden(true)
                } else {
                    scrim
                }
            }
            .animation(
                (away < 1 ? MotionToken.scrimIn : .scrimOut).animation(reduceMotion: reduceMotion), value: away)
            ZStack(alignment: .topLeading) {
                ArtImage(art: .sheetEdge)
                    .paperGrained()
                    .offset(x: scale(m.edgeX), y: top - scale(m.edgeAbove))
                // It runs on below the screen, so a settle or a pull up shows no gap under it.
                PaperGround(.surface)
                    .frame(
                        width: width,
                        height: max(0, scale.screenHeight - top - scale(m.surfaceBelow) + lift + scale(m.runOn))
                    )
                    .offset(y: top + scale(m.surfaceBelow))
                Text(title)
                    .textStyle(.title2)
                    .foregroundStyle(daylight.color(.text))
                    .accessibilityAddTraits(.isHeader)
                    .offset(x: scale(SectionMetrics.margin), y: top + scale(m.titleBelow))
                HStack(spacing: scale(SheetMetrics.linkGap)) {
                    if let also { QuietButton(title: also.title, action: also.run) }
                    QuietButton(title: cancelTitle, action: onCancel)
                }
                .frame(width: scale(DesignScale.designWidth - 2 * SectionMetrics.margin), alignment: .trailing)
                .offset(x: scale(SectionMetrics.margin), y: top + scale(m.cancelBelow))
                content.offset(y: top)
            }
            .offset(y: below + dragged)
            .opacity(reduceMotion ? 1 - away : 1)
            // Global, so the sheet moving with the finger doesn't move the drag.
            .gesture(
                DragGesture(minimumDistance: scale(PageMotionMetrics.minimumDistance), coordinateSpace: .global)
                    .updating($held) { _, held, _ in held = true }
                    .onChanged { value in
                        pulling = true
                        let pulled = value.translation.height / scale.factor
                        dragged = scale(SheetDrag.offset(for: pulled, holds: holds))
                    }
                    .onEnded { letGo($0, travel: travel) }
            )
            .onChange(of: away) { old, new in
                // Opened again as it went down from a drag: it comes back up with the sheet.
                guard new < old, dragged != 0, !pulling else { return }
                withAnimation(MotionToken.settle.animation(reduceMotion: reduceMotion)) { dragged = 0 }
            }
            .onChange(of: held) { _, held in
                // A drag let go has cleared `pulling`; a cancelled one hasn't, and springs back.
                guard !held, pulling else { return }
                pulling = false
                withAnimation(MotionToken.settle.animation(reduceMotion: reduceMotion)) { dragged = 0 }
            }
        }
        // The edge image is 502 wide; the sheet itself is the screen's width.
        .frame(width: width, height: scale.screenHeight, alignment: .topLeading)
        .accessibilityAddTraits(.isModal)
        .keyboardHeight($keyboard, screenHeight: scale.screenHeight)
        .onAppear { haptics.play(.sheetSettles) }
    }

    /// Let go: a flick or a long pull sends it down carrying the finger's speed, then it closes as
    /// Cancel does; less springs it back.
    private func letGo(_ value: DragGesture.Value, travel: CGFloat) {
        pulling = false
        let speed = value.velocity.height
        if !holds, SheetDrag.closes(offset: dragged / scale.factor, velocity: speed / scale.factor) {
            let left = travel - dragged
            let leave = MotionToken.leave.animation(
                reduceMotion: reduceMotion, velocity: left > 0 ? max(0, speed) / left : nil)
            withAnimation(leave, completionCriteria: .logicallyComplete) {
                dragged = travel
            } completion: {
                onCancel()
            }
        } else {
            let settle = MotionToken.settle.animation(
                reduceMotion: reduceMotion, velocity: dragged != 0 ? -speed / dragged : nil)
            withAnimation(settle) { dragged = 0 }
        }
    }
}
