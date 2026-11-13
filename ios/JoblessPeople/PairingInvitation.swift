import Foundation

/// A QR/deep link only fills the original pairing page. It never configures a connection or saves a key.
nonisolated struct PairingInvitation: Equatable, Sendable, Identifiable {
    let id = UUID()
    let relay: String
    let code: String
    init?(url: URL) {
        guard url.absoluteString.utf8.count <= 4096,
              let parts = URLComponents(url: url, resolvingAgainstBaseURL: false),
              parts.scheme?.lowercased() == "joblesspeople", parts.host?.lowercased() == "pair",
              parts.user == nil, parts.password == nil, parts.port == nil, parts.fragment == nil,
              parts.path.isEmpty || parts.path == "/",
              let items = parts.queryItems, items.count == 2,
              Set(items.map(\.name)) == Set(["relay", "code"]),
              let relay = items.first(where: { $0.name == "relay" })?.value,
              let code = items.first(where: { $0.name == "code" })?.value,
              !relay.isEmpty, relay.utf8.count <= 2048, !code.isEmpty, code.utf8.count <= 512,
              !relay.unicodeScalars.contains(where: CharacterSet.controlCharacters.contains),
              !code.unicodeScalars.contains(where: CharacterSet.controlCharacters.contains),
              let endpoint = URLComponents(string: relay), endpoint.scheme == "https",
              let host = endpoint.host, !host.isEmpty,
              !host.unicodeScalars.contains(where: CharacterSet.whitespacesAndNewlines.contains),
              endpoint.user == nil, endpoint.password == nil, endpoint.fragment == nil, endpoint.query == nil,
              endpoint.path.isEmpty || endpoint.path == "/",
              endpoint.url != nil, PairingCode.pairing(from: code) != nil else { return nil }
        self.relay = relay; self.code = code
    }
}
