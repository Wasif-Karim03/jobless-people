import SwiftUI

/// Not for me as a page's last row, in muted ink (fixes-plan B3). A tap asks once more, Keep or Not for me in
/// the row's place (Bamyani, October 28, #750: one tap dropped the job).
struct NotForMeRow: View {
    let action: () -> Void
    /// Opens with Keep showing (snapshots).
    @State var asking = false
    @Environment(\.designScale) private var scale

    var body: some View {
        if asking {
            KeepOrRemove(
                remove: "Not for me", hint: "Moves it to Dropped", onKeep: { asking = false }, onRemove: action
            )
            .frame(width: scale(JobsMetrics.width), height: scale(JobsMetrics.foldHeight), alignment: .leading)
        } else {
            FoldRow(title: "Not for me", ink: .textMuted, divider: nil) {
                asking = true
                AccessibilityNotification.Announcement("Keep, or Not for me once more").post()
            }
            .accessibilityHint("Asks once more")
        }
    }
}

#if DEBUG
    #Preview("Not for me, Light") {
        ScreenFrame(daylight: .morning) { NotForMeRow {} }
    }

    #Preview("Not for me asking, Evening") {
        ScreenFrame(daylight: .evening) { NotForMeRow(action: {}, asking: true) }
    }
#endif
