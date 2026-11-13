import UIKit

/// `HapticFallback` on UIKit's feedback generators.
final class UIKitHapticFallback: HapticFallback {
    private let impactGenerator = UIImpactFeedbackGenerator(style: .soft)
    private let selectionGenerator = UISelectionFeedbackGenerator()
    private let notificationGenerator = UINotificationFeedbackGenerator()

    func impact(intensity: Double) { impactGenerator.impactOccurred(intensity: min(max(intensity, 0), 1)) }

    func selection() { selectionGenerator.selectionChanged() }

    func success() { notificationGenerator.notificationOccurred(.success) }
}
