import SwiftUI

/// done.svg drawn the way the pictures draw it: cropped to the check (20 × 18 of its 24 points)
/// and that check `width` design points wide.
struct CheckMark: View {
    let width: CGFloat

    /// The full icon's size: the crop is centered, so the whole icon is drawn larger.
    static func iconSize(forWidth width: CGFloat) -> CGFloat {
        24 * min(width / 20, (width * 0.9).rounded() / 18)
    }

    var body: some View {
        Icon(name: .done, size: Self.iconSize(forWidth: width))
    }
}
