import Combine
import SwiftUI
import UIKit

/// How much of the screen the keyboard covers, from its notifications. The app's screens ignore
/// the safe area, so a view that must stay above the keyboard reads its height here.
private struct KeyboardHeightReader: ViewModifier {
    @Binding var height: CGFloat
    let screenHeight: CGFloat

    func body(content: Content) -> some View {
        content
            .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillChangeFrameNotification)) {
                moved($0)
            }
            .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in
                withAnimation(.easeOut(duration: 0.25)) { height = 0 }
            }
    }

    private func moved(_ note: Notification) {
        guard let frame = note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect else { return }
        let duration = note.userInfo?[UIResponder.keyboardAnimationDurationUserInfoKey] as? Double ?? 0.25
        withAnimation(.easeOut(duration: duration)) { height = max(0, screenHeight - frame.minY) }
    }
}

extension View {
    func keyboardHeight(_ height: Binding<CGFloat>, screenHeight: CGFloat) -> some View {
        modifier(KeyboardHeightReader(height: height, screenHeight: screenHeight))
    }
}
