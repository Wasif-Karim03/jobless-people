import Foundation
import Security
import os

/// The computer pairing secret in the Keychain only.
/// On this device, readable after the first unlock, never synced or backed up elsewhere. Nothing
/// here logs or prints it.
struct KeyStore: Sendable {
    let service: String
    private let account: String
    private static let log = Logger(subsystem: "com.joblesspeople", category: "key")

    init(service: String = "com.joblesspeople.pairing", account: String = "pairing-secret") {
        self.service = service
        self.account = account
    }

    func read() -> String? {
        var query = base
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        guard status == errSecSuccess, let data = item as? Data else {
            if status != errSecItemNotFound { Self.log.error("Reading the key failed: \(status)") }
            return nil
        }
        return String(data: data, encoding: .utf8)
    }

    /// Stores the key, trimmed, in place of any older one.
    func save(_ key: String) throws {
        let data = Data(key.trimmingCharacters(in: .whitespacesAndNewlines).utf8)
        let update = SecItemUpdate(base as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        if update == errSecSuccess { return }
        guard update == errSecItemNotFound else { throw KeyStoreError(status: update) }
        var add = base
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        let status = SecItemAdd(add as CFDictionary, nil)
        guard status == errSecSuccess else { throw KeyStoreError(status: status) }
    }

    func delete() {
        let status = SecItemDelete(base as CFDictionary)
        if status != errSecSuccess && status != errSecItemNotFound {
            Self.log.error("Removing the key failed: \(status)")
        }
    }

    private var base: [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecAttrSynchronizable as String: false,
        ]
    }
}

/// The Keychain refused a change; the status says why, never the key.
struct KeyStoreError: Error, Equatable {
    let status: OSStatus
}
