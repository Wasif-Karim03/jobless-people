import SwiftUI

/// Hour, minutes and AM or PM in three columns you drag (Controls README, "Time wheel"). The
/// chosen row sits on a pale pass of the brush; the top and bottom thirds fade out.
struct TimeWheel: View {
    @Binding var time: WakeTime
    @Environment(\.designScale) private var scale

    var body: some View {
        HStack(spacing: scale(FirstRunMetrics.wheelColumnGap)) {
            ForEach(WheelColumn.Kind.allCases, id: \.self) { kind in
                WheelColumn(kind: kind, time: $time)
            }
        }
        .wheelFrame(scale)
    }
}

extension View {
    /// A wheel's size, its top and bottom thirds fading out.
    func wheelFrame(_ scale: DesignScale) -> some View {
        frame(width: scale(FirstRunMetrics.wheelSize.width), height: scale(FirstRunMetrics.wheelSize.height))
            .mask {
                LinearGradient(
                    stops: [
                        .init(color: .clear, location: 0),
                        .init(color: .black, location: FirstRunMetrics.wheelFade),
                        .init(color: .black, location: 1 - FirstRunMetrics.wheelFade),
                        .init(color: .clear, location: 1),
                    ], startPoint: .top, endPoint: .bottom)
            }
    }
}
