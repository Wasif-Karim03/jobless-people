import SwiftUI

/// Plays a `Feel` when `trigger` changes, if `when` allows it (old value, new value).
struct FeelModifier<Trigger: Equatable>: ViewModifier {
    let feel: Feel
    let trigger: Trigger
    let when: (Trigger, Trigger) -> Bool
    @Environment(\.haptics) private var haptics

    func body(content: Content) -> some View {
        content.onChange(of: trigger) { old, new in
            if when(old, new) { haptics.play(feel) }
        }
    }
}

extension View {
    func feel<Trigger: Equatable>(
        _ feel: Feel, trigger: Trigger, when: @escaping (Trigger, Trigger) -> Bool = { _, _ in true }
    ) -> some View {
        modifier(FeelModifier(feel: feel, trigger: trigger, when: when))
    }
}
