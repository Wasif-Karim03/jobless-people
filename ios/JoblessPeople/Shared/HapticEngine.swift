import Foundation

/// The Core Haptics engine, as `HapticPlayer` needs it, so tests can stand in a fake.
protocol HapticEngine: AnyObject {
    /// Called when the system resets or stops the engine; the player starts it again on the next play.
    var onReset: (() -> Void)? { get set }
    func start() throws
    func stop()
    func play(_ haptic: BrushHaptic) throws
}
