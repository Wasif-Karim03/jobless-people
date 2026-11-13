import SwiftUI

/// What one wheel column turns through: its rows as they read, whether they wrap, how wide it is.
struct WheelDial: Equatable, Sendable {
    let name: String
    let labels: [String]
    let wraps: Bool
    /// Design points.
    var width = FirstRunMetrics.wheelColumnWidth
    /// The minutes' colon, at the middle row's left.
    var colon = false

    var spin: WheelSpin { WheelSpin(count: labels.count, wraps: wraps) }
}

/// One column of a wheel: drag it, or tap a row to bring it to the middle. The value changes as the
/// wheel turns.
struct WheelColumn: View {
    /// The time wheel's three columns.
    enum Kind: CaseIterable, Sendable {
        case hour, minute, period

        var spin: WheelSpin { dial.spin }

        var dial: WheelDial {
            WheelDial(
                name: name, labels: (0..<(self == .period ? 2 : 12)).map(label), wraps: self != .period,
                colon: self == .minute)
        }

        var name: String {
            switch self {
            case .hour: "Hour"
            case .minute: "Minutes"
            case .period: "AM or PM"
            }
        }

        func label(_ index: Int) -> String {
            switch self {
            case .hour: "\(index + 1)"
            case .minute: index < 2 ? "0\(index * WakeTime.minuteStep)" : "\(index * WakeTime.minuteStep)"
            case .period: index == 0 ? "AM" : "PM"
            }
        }

        func index(of time: WakeTime) -> Int {
            switch self {
            case .hour: time.hour - 1
            case .minute: time.minute / WakeTime.minuteStep
            case .period: time.isPM ? 1 : 0
            }
        }

        func setting(_ index: Int, in time: WakeTime) -> WakeTime {
            var time = time
            switch self {
            case .hour: time.hour = index + 1
            case .minute: time.minute = index * WakeTime.minuteStep
            case .period: time.isPM = index == 1
            }
            return time
        }
    }

    let dial: WheelDial
    @Binding var index: Int
    @State private var position: Double
    @State private var dragStart: Double?
    /// True while a finger is on the column; drops without `onEnded` when the system takes the
    /// drag away (a call, Control Center).
    @GestureState private var dragging = false
    @Environment(\.designScale) private var scale

    init(dial: WheelDial, index: Binding<Int>) {
        self.dial = dial
        _index = index
        _position = State(initialValue: Double(index.wrappedValue))
    }

    /// A time wheel's column.
    init(kind: Kind, time: Binding<WakeTime>) {
        self.init(
            dial: kind.dial,
            index: Binding(
                get: { kind.index(of: time.wrappedValue) },
                set: { time.wrappedValue = kind.setting($0, in: time.wrappedValue) }))
    }

    var body: some View {
        WheelRows(dial: dial, position: position)
            .contentShape(Rectangle())
            .gesture(drag)
            .holdsSwipeBack()
            .onChange(of: dragging) { _, dragging in
                // A drag that ended normally has cleared its start; a cancelled one hasn't.
                guard !dragging, dragStart != nil else { return }
                dragStart = nil
                settle(at: position)
            }
            // Changed from outside (a day past a shorter month's end): the wheel turns to it.
            .onChange(of: index) { _, index in
                guard dragStart == nil, dial.spin.index(at: position) != index else { return }
                withAnimation(.spring(response: 0.4, dampingFraction: 0.86)) { position = Double(index) }
            }
            .feel(.wheelTick, trigger: index)
            .accessibilityElement()
            .accessibilityLabel(dial.name)
            .accessibilityValue(dial.labels[min(max(index, 0), dial.labels.count - 1)])
            .accessibilityAdjustableAction { direction in
                switch direction {
                case .increment: settle(at: position + 1)
                case .decrement: settle(at: position - 1)
                @unknown default: break
                }
            }
    }

    private var drag: some Gesture {
        DragGesture(minimumDistance: 0)
            .updating($dragging) { _, dragging, _ in dragging = true }
            .onChanged { value in
                let start = dragStart ?? position
                dragStart = start
                position = dial.spin.dragged(start - value.translation.height / scale(WheelRowLook.rowHeight))
                show(dial.spin.index(at: position))
            }
            .onEnded { value in
                let start = dragStart ?? position
                dragStart = nil
                if abs(value.translation.height) < scale(FirstRunMetrics.wheelTapSlop) {
                    let middle = scale(FirstRunMetrics.wheelSize.height / 2)
                    settle(at: start + ((value.location.y - middle) / scale(WheelRowLook.rowHeight)).rounded())
                } else {
                    settle(at: start - value.predictedEndTranslation.height / scale(WheelRowLook.rowHeight))
                }
            }
    }

    /// Turns to the nearest whole row from `target` and sets the value there.
    private func settle(at target: Double) {
        let row = dial.spin.settle(target)
        withAnimation(.spring(response: 0.4, dampingFraction: 0.86)) { position = row }
        show(dial.spin.index(at: row))
    }

    private func show(_ row: Int) {
        if row != index { index = row }
    }
}
