import SwiftUI
import UIKit

/// A tap anywhere but the line being typed on puts the keyboard away, on every screen and sheet
/// (Bamyani, October 13: on Morrow the keyboard covered the tabs and nothing took it down). The
/// line is the field and the band beside it, so its own Send, Stop and Clear leave the keyboard up;
/// a tap on another field moves to it. Scrolls and drags pass by.
struct KeyboardAway: UIViewRepresentable {
    /// Design points above and below a field's words that are still its line: a brush field's
    /// label and line, the write line's well and Send (my call).
    static let reach: CGFloat = 20

    func makeCoordinator() -> Catcher { Catcher() }

    func makeUIView(context: Context) -> Anchor { Anchor(catcher: context.coordinator) }

    func updateUIView(_ anchor: Anchor, context: Context) {
        context.coordinator.reach = context.environment.designScale(Self.reach)
    }

    /// Puts the catcher on the window's root view once it's in a window.
    final class Anchor: UIView {
        let catcher: Catcher

        init(catcher: Catcher) {
            self.catcher = catcher
            super.init(frame: .zero)
            isUserInteractionEnabled = false
        }

        @available(*, unavailable)
        required init?(coder: NSCoder) { nil }

        override func didMoveToWindow() {
            super.didMoveToWindow()
            if let root = window?.rootViewController?.view { catcher.attach(to: root) }
        }
    }

    /// The tap, beside every other: it takes nothing from the views it lands on.
    final class Catcher: NSObject, UIGestureRecognizerDelegate {
        var reach: CGFloat = 0
        private weak var tap: UITapGestureRecognizer?
        /// The field being typed in, from its own notices.
        private weak var editing: UIView?

        override init() {
            super.init()
            let center = NotificationCenter.default
            center.addObserver(
                self, selector: #selector(began), name: UITextField.textDidBeginEditingNotification, object: nil)
            center.addObserver(
                self, selector: #selector(began), name: UITextView.textDidBeginEditingNotification, object: nil)
        }

        func attach(to root: UIView) {
            guard tap?.view !== root else { return }
            if let tap { tap.view?.removeGestureRecognizer(tap) }
            let tap = UITapGestureRecognizer(target: self, action: #selector(tapped))
            tap.cancelsTouchesInView = false
            tap.delegate = self
            root.addGestureRecognizer(tap)
            self.tap = tap
        }

        @objc private func began(_ note: Notification) {
            editing = note.object as? UIView
        }

        @objc private func tapped(_ tap: UITapGestureRecognizer) {
            tap.view?.endEditing(true)
        }

        func gestureRecognizer(_ recognizer: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
            guard let root = recognizer.view, let editing, editing.isFirstResponder, editing.window === root.window
            else { return false }
            var view = touch.view
            while let next = view {
                if next is UITextField || next is UITextView { return false }
                view = next.superview
            }
            let line = editing.convert(editing.bounds, to: root).insetBy(dx: 0, dy: -reach)
            let y = touch.location(in: root).y
            return y < line.minY || y > line.maxY
        }

        func gestureRecognizer(
            _ recognizer: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer
        ) -> Bool { true }
    }
}
