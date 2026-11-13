import CryptoKit
import Foundation
import os

/// The files Jobs asked the computer for (reports, resumes, cover letters, saved postings), kept in
/// Caches by their path on the computer, so a file opened once opens offline too.
nonisolated struct JobFiles: Sendable {
    var folder: URL =
        (FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first
        ?? FileManager.default.temporaryDirectory).appending(path: "Jobs", directoryHint: .isDirectory)
    private static let log = Logger(subsystem: "com.bamyani.appidea2", category: "jobs")

    /// Where the file at `path` is kept: a name made from the whole path, with its own extension
    /// ("md" for a text file), so two companies' `Resume.pdf` stay apart.
    func url(for path: String) -> URL {
        let digest = SHA256.hash(data: Data(path.utf8)).prefix(12).map { String(format: "%02x", $0) }.joined()
        return folder.appending(path: "\(digest).\(Self.kind(of: path))")
    }

    /// "pdf" for a PDF, else "md" (a report, a saved posting).
    static func kind(of path: String) -> String {
        path.lowercased().hasSuffix(".pdf") ? "pdf" : "md"
    }

    /// The copy kept of `path`, if there is one.
    func cached(_ path: String) -> URL? {
        let url = url(for: path)
        return FileManager.default.fileExists(atPath: url.path(percentEncoded: false)) ? url : nil
    }

    /// The largest file kept, in bytes (my call: a resume or a saved posting is far smaller).
    static let largest = 20_000_000

    struct TooBig: Error {}

    /// Keeps the file's bytes; where they are. A file past `largest` is not kept.
    func keep(_ data: Data, for path: String) throws -> URL {
        guard data.count <= Self.largest else { throw TooBig() }
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let url = url(for: path)
        try data.write(to: url, options: .atomic)
        return url
    }

    /// A changed review invalidates a path even when its filename stays the same.
    func remove(_ path: String) {
        let target = url(for: path)
        do {
            if FileManager.default.fileExists(atPath: target.path(percentEncoded: false)) {
                try FileManager.default.removeItem(at: target)
            }
        } catch {
            Self.log.error("A changed job file could not be removed: \(error.localizedDescription)")
        }
    }

    /// Every file kept goes ("Delete all data").
    func clear() {
        do {
            if FileManager.default.fileExists(atPath: folder.path(percentEncoded: false)) {
                try FileManager.default.removeItem(at: folder)
            }
        } catch {
            Self.log.error("The jobs' files weren't removed: \(error.localizedDescription)")
        }
    }
}
