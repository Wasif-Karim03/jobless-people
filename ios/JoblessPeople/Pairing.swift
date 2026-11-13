import Foundation

/// What pairing gives the phone: the computer's secret, and the relay's door key once the relay is
/// locked. The long code carries both (`PairingCode.pairing(from:)`).
nonisolated struct Pairing: Equatable, Sendable {
    /// The Cloudflare Access service token that lets the phone through to the relay, sent as two
    /// headers on each connection. A secret, like the code: Keychain only.
    struct Door: Equatable, Sendable {
        let id: String
        let secret: String
    }

    let secret: Data
    let door: Door?
}
