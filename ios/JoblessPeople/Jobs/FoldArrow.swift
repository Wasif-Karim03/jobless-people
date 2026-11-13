import SwiftUI

/// The arrow that opens or folds a list: down while folded, up while open. Put in by a tap (`turning`),
/// it turns from where the other one was on the fold's spring (M5).
struct FoldArrow: View {
    let open: Bool
    @State private var up: Bool
    @Environment(\.daylight) private var daylight
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    init(open: Bool, turning: Bool) {
        self.open = open
        _up = State(initialValue: turning ? !open : open)
    }

    var body: some View {
        Icon(name: .back, size: JobsMetrics.foldArrow)
            .rotationEffect(.degrees(up ? 90 : -90))
            .foregroundStyle(daylight.color(.textMuted))
            .onAppear {
                guard up != open else { return }
                if reduceMotion { up = open } else { withAnimation(MotionToken.fold.animation()) { up = open } }
            }
    }
}
