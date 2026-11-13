import CryptoKit
import Foundation

/// What the pairing secret gives both sides (relay protocol v1): the key every message is sealed
/// with (ChaCha20-Poly1305) and the room they meet in on the relay. The relay sees the room and
/// sealed bytes only. Each message is bound to its sender, so one can't be sent back to it.
nonisolated struct RelayKeys: Sendable {
    enum Role: String, Sendable {
        case phone
        case computer
    }

    let room: String
    private let key: SymmetricKey

    init(secret: Data) {
        let material = SymmetricKey(data: secret)
        key = HKDF<SHA256>.deriveKey(
            inputKeyMaterial: material, info: Data("morrow relay key v1".utf8), outputByteCount: 32)
        room = HKDF<SHA256>.deriveKey(
            inputKeyMaterial: material, info: Data("morrow relay room v1".utf8), outputByteCount: 32
        )
        .withUnsafeBytes { $0.map { String(format: "%02x", $0) }.joined() }
    }

    /// The nonce, the sealed words and the tag, as one.
    func seal(_ plain: Data, from role: Role, nonce: ChaChaPoly.Nonce = ChaChaPoly.Nonce()) throws -> Data {
        try ChaChaPoly.seal(plain, using: key, nonce: nonce, authenticating: Data(role.rawValue.utf8)).combined
    }

    func open(_ sealed: Data, from role: Role) throws -> Data {
        try ChaChaPoly.open(
            ChaChaPoly.SealedBox(combined: sealed), using: key, authenticating: Data(role.rawValue.utf8))
    }
}
