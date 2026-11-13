import SwiftUI

/// Plays Morrow's haptics. Views reach it through `\.haptics`; tests stand in a fake.
protocol HapticPlayer: AnyObject {
    /// The haptic for one app moment.
    func play(_ feel: Feel)
    /// A pattern of its own.
    func play(_ haptic: BrushHaptic)
}

extension EnvironmentValues {
    @Entry var haptics: any HapticPlayer = SystemHapticPlayer.shared
}
