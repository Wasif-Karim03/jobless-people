import Foundation

/// The system's own feedback, for hardware with no Core Haptics and for the moments that are the
/// system's (a selection, a success).
protocol HapticFallback: AnyObject {
    /// A tap of `intensity`, 0 to 1.
    func impact(intensity: Double)
    func selection()
    func success()
}
