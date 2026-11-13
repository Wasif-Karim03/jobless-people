import SwiftUI

extension View {
    /// No iOS 26 scroll edge effect: a sheet's top and its painting ride inside the scroll view, and
    /// the effect would soften them under the status bar. On the scroll view.
    @ViewBuilder func plainScrollEdges() -> some View {
        if #available(iOS 26, *) {
            scrollEdgeEffectHidden(true, for: .all)
        } else {
            self
        }
    }
}
