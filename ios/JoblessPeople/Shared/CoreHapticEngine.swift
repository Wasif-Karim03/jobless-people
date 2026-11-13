import CoreHaptics

/// `HapticEngine` on a `CHHapticEngine`: no audio, shuts itself down when idle.
final class CoreHapticEngine: HapticEngine {
    var onReset: (() -> Void)?
    private let engine: CHHapticEngine

    init() throws {
        engine = try CHHapticEngine()
        engine.playsHapticsOnly = true
        engine.isAutoShutdownEnabled = true
        engine.resetHandler = { [weak self] in Task { @MainActor in self?.onReset?() } }
        engine.stoppedHandler = { [weak self] _ in Task { @MainActor in self?.onReset?() } }
    }

    func start() throws { try engine.start() }

    func stop() { engine.stop() }

    func play(_ haptic: BrushHaptic) throws {
        let player = try engine.makePlayer(with: try Self.pattern(for: haptic))
        try player.start(atTime: CHHapticTimeImmediate)
    }

    static func pattern(for haptic: BrushHaptic) throws -> CHHapticPattern {
        var events: [CHHapticEvent] = []
        var curves: [CHHapticParameterCurve] = []
        for event in haptic.events {
            // A continuous event's intensity is its strongest point; a curve scales it along the way.
            let top = max(event.intensity, event.endIntensity ?? event.intensity)
            let parameters = [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: Float(top)),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: Float(event.sharpness)),
            ]
            switch event.kind {
            case .transient:
                events.append(
                    CHHapticEvent(eventType: .hapticTransient, parameters: parameters, relativeTime: event.time))
            case .continuous:
                events.append(
                    CHHapticEvent(
                        eventType: .hapticContinuous, parameters: parameters, relativeTime: event.time,
                        duration: event.duration))
                if let end = event.endIntensity, top > 0 {
                    curves.append(
                        CHHapticParameterCurve(
                            parameterID: .hapticIntensityControl,
                            controlPoints: [
                                .init(relativeTime: event.time, value: Float(event.intensity / top)),
                                .init(relativeTime: event.end, value: Float(end / top)),
                            ],
                            relativeTime: 0))
                }
            }
        }
        return try CHHapticPattern(events: events, parameterCurves: curves)
    }
}
