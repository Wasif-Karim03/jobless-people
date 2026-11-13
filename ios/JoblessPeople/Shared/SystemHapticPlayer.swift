import CoreHaptics
import UIKit
import os

/// `HapticPlayer` on one lazily started Core Haptics engine, stopped when the app goes to the
/// background. With no haptics in the hardware, or a failing engine, the system's feedback taps
/// instead. System Haptics off is the engine's to honour.
final class SystemHapticPlayer: HapticPlayer {
    static let shared = SystemHapticPlayer()

    private static let log = Logger(subsystem: "com.bamyani.appidea2", category: "haptics")

    private let supportsHaptics: Bool
    private let makeEngine: () throws -> any HapticEngine
    private let fallback: any HapticFallback
    private var engine: (any HapticEngine)?
    private var isRunning = false

    init(
        supportsHaptics: Bool = CHHapticEngine.capabilitiesForHardware().supportsHaptics,
        makeEngine: @escaping () throws -> any HapticEngine = { try CoreHapticEngine() },
        fallback: any HapticFallback = UIKitHapticFallback(),
        center: NotificationCenter = .default
    ) {
        self.supportsHaptics = supportsHaptics
        self.makeEngine = makeEngine
        self.fallback = fallback
        // No queue: it runs on the thread that posts, and the system posts this one on main.
        center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: nil) {
            [weak self] _ in
            MainActor.assumeIsolated { self?.stopEngine() }
        }
    }

    func play(_ feel: Feel) {
        switch feel.output {
        case .brush(let parts): play(.joined(parts))
        case .selection: fallback.selection()
        case .success: fallback.success()
        }
    }

    func play(_ haptic: BrushHaptic) {
        if supportsHaptics, playOnEngine(haptic) { return }
        fallback.impact(intensity: haptic.peak)
    }

    private func playOnEngine(_ haptic: BrushHaptic) -> Bool {
        do {
            if engine == nil {
                let made = try makeEngine()
                made.onReset = { [weak self] in self?.isRunning = false }
                engine = made
            }
            guard let engine else { return false }
            if !isRunning {
                try engine.start()
                isRunning = true
            }
            try engine.play(haptic)
            return true
        } catch {
            Self.log.error("haptic failed: \(error.localizedDescription, privacy: .public)")
            isRunning = false
            return false
        }
    }

    private func stopEngine() {
        guard isRunning else { return }
        engine?.stop()
        isRunning = false
    }
}
