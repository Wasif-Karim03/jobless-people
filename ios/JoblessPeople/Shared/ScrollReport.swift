import SwiftUI

extension View {
    /// Tells `report` how far the scroll view this content is in has scrolled, in design points, as
    /// it scrolls. For what isn't drawn (where More's sheet opens): nothing redraws for it. On the
    /// content, since `onScrollGeometryChange` (iOS 18) goes on the scroll view itself.
    func reportsScroll(scale: DesignScale, _ report: @escaping (CGFloat) -> Void) -> some View {
        let factor = scale.factor
        return background {
            GeometryReader { geo in
                let top = geo.frame(in: .scrollView).minY
                Color.clear.onChange(of: top, initial: true) { _, top in report(-top / factor) }
            }
        }
    }
}
