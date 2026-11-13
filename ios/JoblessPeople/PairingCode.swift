import Foundation

/// The code that pairs the phone with the computer: the computer's 15-byte secret in Crockford
/// base32, 24 letters and digits shown in groups of four (`companion.py pair` prints it). Read
/// loosely, as it may be typed: any case, dashes and spaces, i or l for 1, o for 0. Once the relay
/// is locked, the code is followed by the relay's door key (`pairing(from:)`).
nonisolated enum PairingCode {
    static let bytes = 15
    private static let alphabet = Array("0123456789abcdefghjkmnpqrstvwxyz")

    /// The secret in a code, or nil when it isn't one.
    static func secret(from text: String) -> Data? {
        var bits: UInt64 = 0
        var count = 0
        var secret = Data()
        for character in text.lowercased() where !"- \n\t".contains(character) {
            let symbol: Character =
                switch character {
                case "i", "l": "1"
                case "o": "0"
                default: character
                }
            guard let value = alphabet.firstIndex(of: symbol) else { return nil }
            bits = bits << 5 | UInt64(value)
            count += 5
            if count >= 8 {
                count -= 8
                secret.append(UInt8(truncatingIfNeeded: bits >> UInt64(count)))
            }
            guard secret.count <= Self.bytes else { return nil }
        }
        return secret.count == Self.bytes && count == 0 ? secret : nil
    }

    /// A pairing in what was pasted: the short code alone, or the long one `companion.py pair` copies
    /// once the relay is locked, `<code>~<id>~<secret>`. Nil when it isn't one.
    static func pairing(from text: String) -> Pairing? {
        let parts = text.trimmingCharacters(in: .whitespacesAndNewlines)
            .split(separator: "~", omittingEmptySubsequences: false).map(String.init)
        guard let first = parts.first, let secret = secret(from: first) else { return nil }
        switch parts.count {
        case 1: return Pairing(secret: secret, door: nil)
        case 3 where isDoorWord(parts[1]) && isDoorWord(parts[2]):
            return Pairing(secret: secret, door: Pairing.Door(id: parts[1], secret: parts[2]))
        default: return nil
        }
    }

    /// The code for a pairing, as the Keychain keeps it.
    static func text(of pairing: Pairing) -> String {
        let code = text(of: pairing.secret)
        guard let door = pairing.door else { return code }
        return [code, door.id, door.secret].joined(separator: "~")
    }

    /// 8 to 200 ASCII letters, digits, dots, dashes or underscores, as Cloudflare's ids and secrets are.
    private static func isDoorWord(_ word: String) -> Bool {
        (8...200).contains(word.count)
            && word.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber || "._-".contains($0)) }
    }

    /// The code for a secret: "k7f2-9qxm-…", six groups of four.
    static func text(of secret: Data) -> String {
        var bits: UInt64 = 0
        var count = 0
        var symbols: [Character] = []
        for byte in secret {
            bits = bits << 8 | UInt64(byte)
            count += 8
            while count >= 5 {
                count -= 5
                symbols.append(alphabet[Int(bits >> UInt64(count) & 31)])
            }
        }
        if count > 0 { symbols.append(alphabet[Int(bits << UInt64(5 - count) & 31)]) }
        return stride(from: 0, to: symbols.count, by: 4)
            .map { String(symbols[$0..<min($0 + 4, symbols.count)]) }
            .joined(separator: "-")
    }
}
