import SwiftUI

/// A Brush icon, square, `size` design points, in the current foreground style.
struct Icon: View {
    let name: IconName
    let size: CGFloat
    @Environment(\.designScale) private var scale
    @Environment(\.displayScale) private var displayScale

    var body: some View {
        let points = scale(size)
        (IconImages.image(name, points: points, scale: displayScale).map(Image.init(uiImage:)) ?? Image(name.rawValue))
            .renderingMode(.template)
            .resizable()
            .frame(width: points, height: points)
            .accessibilityHidden(true)
    }
}
