import Foundation

/// A haptic as data: a few taps and swells, timed from zero, played by `HapticPlayer` through
/// Core Haptics. Haptic events only, no audio.
struct BrushHaptic: Equatable, Sendable {
    struct Event: Equatable, Sendable {
        enum Kind: Equatable, Sendable {
            /// A single tap.
            case transient
            /// A buzz that lasts `duration` and moves from `intensity` to `endIntensity`.
            case continuous
        }

        var kind: Kind
        /// Seconds after the haptic starts.
        var time: TimeInterval
        /// Seconds; zero for a transient.
        var duration: TimeInterval = 0
        /// 0 to 1. A continuous event's start.
        var intensity: Double
        /// 0 to 1. A continuous event's end; `nil` holds `intensity`.
        var endIntensity: Double?
        /// 0 to 1: soft to crisp.
        var sharpness: Double

        static func tap(at time: TimeInterval, intensity: Double, sharpness: Double) -> Event {
            Event(kind: .transient, time: time, intensity: intensity, sharpness: sharpness)
        }

        static func buzz(
            at time: TimeInterval = 0, for duration: TimeInterval, from: Double, to: Double, sharpness: Double
        ) -> Event {
            Event(
                kind: .continuous, time: time, duration: duration, intensity: from, endIntensity: to,
                sharpness: sharpness)
        }

        var end: TimeInterval { time + duration }
    }

    var events: [Event]

    /// Seconds until the last event ends.
    var duration: TimeInterval { events.map(\.end).max() ?? 0 }

    /// The strongest intensity in it; the fallback taps with this.
    var peak: Double {
        events.map { max($0.intensity, $0.endIntensity ?? 0) }.max() ?? 0
    }

    /// A round dab of wet ink: a soft tap with a short tail.
    static let dab = BrushHaptic(events: [
        .tap(at: 0, intensity: 0.6, sharpness: 0.3),
        .buzz(for: 0.06, from: 0.4, to: 0, sharpness: 0.3),
    ])

    /// The brush running dry at the end of a stroke.
    static let dryEnd = BrushHaptic(events: [
        .tap(at: 0, intensity: 0.5, sharpness: 0.5),
        .tap(at: 0.04, intensity: 0.3, sharpness: 0.5),
        .tap(at: 0.08, intensity: 0.15, sharpness: 0.5),
    ])

    /// A wash of colour: a soft fading buzz.
    static let wash = BrushHaptic(events: [.buzz(for: 0.25, from: 0.5, to: 0, sharpness: 0.15)])

    /// Two knocks.
    static let knock = BrushHaptic(events: [
        .tap(at: 0, intensity: 0.7, sharpness: 0.4),
        .tap(at: 0.12, intensity: 0.7, sharpness: 0.4),
    ])

    /// One light press.
    static let press = BrushHaptic(events: [.tap(at: 0, intensity: 0.35, sharpness: 0.25)])

    /// A buzz that grows or fades from `from` to `to` over `duration` seconds.
    static func swell(duration: TimeInterval, from: Double, to: Double, sharpness: Double) -> BrushHaptic {
        BrushHaptic(events: [.buzz(for: duration, from: from, to: to, sharpness: sharpness)])
    }

    /// A stroke `length` seconds long: a dab as the brush lands, and the brush running dry as the
    /// stroke ends (critique 11).
    static func stroke(length: TimeInterval) -> BrushHaptic {
        BrushHaptic(
            events: dab.events
                + dryEnd.events.map {
                    var event = $0
                    event.time += length
                    return event
                })
    }

    /// `parts` one after another, each starting when the one before it ends.
    static func joined(_ parts: [BrushHaptic]) -> BrushHaptic {
        var events: [Event] = []
        var offset: TimeInterval = 0
        for part in parts {
            events += part.events.map {
                var event = $0
                event.time += offset
                return event
            }
            offset += part.duration
        }
        return BrushHaptic(events: events)
    }
}
