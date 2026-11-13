import CryptoKit
import Foundation
import Observation

@MainActor @Observable final class PacketModel {
    enum FileState: Equatable { case asking, ready(URL), failed(String) }
    private(set) var snapshot: PacketSnapshot?
    private(set) var pending: [PacketRequest] = []
    private(set) var files: [String: FileState] = [:]
    private(set) var lastUpdated: Date?
    private(set) var now = Date.now
    var notice: String?
    var query = ""
    var drafts: [String: String] = [:]
    private(set) var draftBases: [String: Int] = [:]
    private let computer: ComputerLink?
    private let memory: UserDefaults
    private let folder: URL
    private let sender: ((PacketRequest) throws -> Void)?
    private var asking: [String: (asset: MobilePacket.Asset, request: String, historical: Bool)] = [:]
    private var deadlines: [String: Date] = [:]
    private var syncRequests = Set<String>()
    private var bootstrapOnly = false
    private let key = "personal-packet-model-v1"
    private struct Saved: Codable { var snapshot: PacketSnapshot?; var pending: [PacketRequest]; var drafts: [String: String]; var draftBases: [String: Int]?; var bootstrapOnly: Bool?; var lastUpdated: Date? }

    init(computer: ComputerLink? = nil, memory: UserDefaults = .standard, folder: URL? = nil, sender: ((PacketRequest) throws -> Void)? = nil, bootstrap: URL? = nil) {
        self.computer = computer; self.memory = memory; self.sender = sender
        self.folder = folder ?? FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appending(path: "ReviewedPackets", directoryHint: .isDirectory)
        if let data = memory.data(forKey: key), let saved = try? JSONDecoder().decode(Saved.self, from: data) {
            snapshot = saved.snapshot; pending = saved.pending; drafts = saved.drafts; draftBases = saved.draftBases ?? saved.drafts.mapValues { _ in -1 }; lastUpdated = saved.lastUpdated; bootstrapOnly = saved.bootstrapOnly ?? false
        }
        if snapshot == nil, let bootstrap = bootstrap ?? (computer == nil ? nil : Bundle.main.url(forResource: "PacketBootstrap", withExtension: nil)) { seedBootstrap(at: bootstrap) }
        computer?.packetMode = true
        computer?.onPacket = { [weak self] reply in self?.take(reply) ?? false }
        computer?.packetPending = { [weak self] in self?.pending ?? [] }
        computer?.onPacketSync = { [weak self] id in self?.registerSync(id) }
    }
    var paired: Bool { computer?.paired ?? (sender != nil) }
    var online: Bool { computer?.online ?? (sender != nil) }
    var packets: [MobilePacket] { (snapshot?.packets ?? []).filter { $0.status != "hold" || $0.isApplied } }
    var startPending: Bool { pending.contains { $0.op == "start" } }
    var startTitle: String { activeRun != nil ? "Search in progress · View run" : startPending ? "Starting search…" : "Run today's search" }
    struct DayGroup: Identifiable { var id: String; var title: String; var packets: [MobilePacket] }
    func dayGroups(_ tab: PacketTab, calendar: Calendar = .autoupdatingCurrent) -> [DayGroup] {
        let jobs = matching(tab)
        let dated = Dictionary(grouping: jobs) { p in eventDate(p, tab: tab).map { calendar.startOfDay(for: $0) } }
        return dated.keys.sorted { ($0 ?? .distantPast) > ($1 ?? .distantPast) }.map { day in
            let title = day.map { date in
                let label = date.formatted(date: .complete, time: .omitted)
                return calendar.isDateInToday(date) ? "Today · " + label : calendar.isDateInYesterday(date) ? "Yesterday · " + label : label
            } ?? "Date not recorded"
            return DayGroup(id: day.map { RelayMessage.string($0) } ?? "unknown", title: title, packets: (dated[day] ?? []).sorted { (eventDate($0, tab: tab) ?? .distantPast) == (eventDate($1, tab: tab) ?? .distantPast) ? $0.number > $1.number : (eventDate($0, tab: tab) ?? .distantPast) > (eventDate($1, tab: tab) ?? .distantPast) })
        }
    }
    func eventDate(_ packet: MobilePacket, tab: PacketTab) -> Date? {
        let stamp = tab == .jobs ? packet.finalizedAt ?? packet.listedAt : tab == .applied ? packet.tracking.appliedAt ?? packet.tracking.statusChangedAt : packet.tracking.statusChangedAt
        return stamp.flatMap(RelayMessage.date)
    }
    func rowWords(_ packet: MobilePacket, tab: PacketTab) -> String {
        let words = tab == .jobs ? "Both documents reviewed" : packet.stateWords
        return eventDate(packet, tab: tab).map { words + " · " + $0.formatted(date: .omitted, time: .shortened) } ?? words
    }
    var activeRun: PacketRun? { snapshot?.runs.first(where: \.isActive) }
    var runs: [PacketRun] { snapshot?.runs ?? [] }
    var epoch: String? { snapshot?.epoch }
    var connectionWords: String {
        if !paired { return "Pair your computer" }
        if !online { return lastUpdated.map { "Computer offline · Updated \($0.formatted(date: .abbreviated, time: .shortened))" } ?? "Computer offline" }
        if snapshot == nil || computer?.packetSynchronized == false { return "Syncing current packets…" }
        return snapshot?.health?.ready == false ? (snapshot?.health?.reason ?? "Computer connected · Not ready yet") : "Computer connected"
    }
    func stateWords(_ packet: MobilePacket) -> String { !packet.isApplied && packet.isReviewed && !usable(packet, at: now) ? "Needs a fresh check" : packet.stateWords }
    func packet(_ id: String) -> MobilePacket? { packets.first { $0.id == id } }
    func matching(_ tab: PacketTab) -> [MobilePacket] {
        packets.filter { p in
            let matches = query.isEmpty || [p.company, p.role, p.track, p.notes, p.tracking.note].contains { $0.localizedStandardContains(query) }
            guard matches, p.isApplied || usable(p, at: now) else { return false }
            switch tab {
            case .jobs: return !p.isApplied
            case .applied: return p.tracking.status == "applied_by_owner"
            case .rejection: return p.tracking.status == "rejected"
            case .interview: return p.tracking.status == "interview"
            case .acceptance: return p.tracking.status == "offer"
            case .withdrawn: return p.tracking.status == "withdrawn"
            }
        }
    }
    func refresh() {
        guard online, syncRequests.isEmpty else { return }
        var request = PacketRequest(op: "sync"); request.epoch = epoch
        registerSync(request.id); send(request)
    }
    func start() {
        guard online else { notice = "Your computer is offline. Reconnect before starting today's search."; return }
        guard snapshot != nil else { notice = "Waiting for the current packet list."; refresh(); return }
        guard activeRun == nil, !pending.contains(where: { $0.op == "start" }) else { notice = "A search is already queued or in progress."; return }
        queue(PacketRequest(op: "start", sentAt: RelayMessage.string(.now), expiresAt: RelayMessage.string(.now.addingTimeInterval(600)), config: .init()))
    }
    func control(_ op: String, run: PacketRun) { queue(PacketRequest(op: op, runId: run.id)) }
    func note(_ packet: MobilePacket) -> String { drafts[packet.id] ?? packet.tracking.note }
    func setDraft(_ value: String, packet: MobilePacket) {
        if drafts[packet.id] == nil { draftBases[packet.id] = packet.tracking.revision }
        drafts[packet.id] = String(value.prefix(10_000)); keep()
    }
    func draftConflicts(_ packet: MobilePacket) -> Bool { drafts[packet.id] != nil && draftBases[packet.id] != packet.tracking.revision }
    func useComputerNote(_ packet: MobilePacket) { drafts.removeValue(forKey: packet.id); draftBases.removeValue(forKey: packet.id); keep() }
    func rebaseDraft(_ packet: MobilePacket) { guard drafts[packet.id] != nil else { return }; draftBases[packet.id] = packet.tracking.revision; keep() }
    func track(_ packet: MobilePacket, status: String? = nil) {
        guard !draftConflicts(packet) else { notice = "This note changed on the computer while you were editing. Choose which version to keep before saving."; return }
        queue(PacketRequest(op: "track", packetId: packet.id, expectedRevision: draftBases[packet.id] ?? packet.tracking.revision, status: status ?? packet.tracking.status, note: note(packet)))
    }
    func approve(_ packet: MobilePacket) {
        guard usable(packet) else { notice = "This packet needs current independent review before you can approve it."; return }
        queue(PacketRequest(op: "approve", packetId: packet.id, revision: packet.revision))
    }
    func usable(_ packet: MobilePacket, at now: Date = .now) -> Bool {
        guard packet.isReviewed, packet.posting?.state == "open", let stamp = packet.posting?.verifiedAt.flatMap(RelayMessage.date) else { return false }
        let age = now.timeIntervalSince(stamp); return age >= -300 && age <= 7 * 86_400
    }
    private func queue(_ input: PacketRequest) {
        guard !bootstrapOnly else { notice = "Pair and sync with your computer before changing this imported packet list. Your local PDFs remain available."; return }
        guard let epoch, paired else { notice = "Pair and sync with your computer before changing this job. Your local documents remain available."; return }
        var request = input; request.epoch = epoch
        pending.append(request)
        guard keep() else { pending.removeLast(); return }
        if online { send(request) } else { notice = "Saved on this phone. It will sync after reconnecting." }
    }
    private func send(_ request: PacketRequest) {
        deadlines[request.id] = .now.addingTimeInterval(request.op == "file" ? 30 : 20)
        do { if let sender { try sender(request) } else { try computer?.postPacket(request) } }
        catch { notice = "The connection was interrupted. Saved changes remain on this phone." }
    }
    func expireRequests(at now: Date = .now) {
        self.now = now
        for (id, date) in deadlines where date <= now {
            deadlines.removeValue(forKey: id)
            syncRequests.remove(id)
            if let item = asking.first(where: { $0.value.request == id }) { files[item.key] = .failed("The download timed out. Try again when your computer is connected."); asking.removeValue(forKey: item.key) }
        }
    }
    private func registerSync(_ id: String) { syncRequests.insert(id); deadlines[id] = .now.addingTimeInterval(20) }
    @discardableResult func take(_ reply: PacketReply) -> Bool {
        guard reply.type == "packet-back", reply.v == 1 else { return false }
        deadlines.removeValue(forKey: reply.id)
        let wasSync = syncRequests.remove(reply.id) != nil
        var snapshotAccepted = false
        if let incoming = reply.snapshot {
            guard Self.valid(incoming) else { notice = "The computer sent an invalid packet list. Refresh before making changes."; return false }
            if let old = snapshot, old.epoch != incoming.epoch {
                // Only a response to our fresh sync may replace the current store generation.
                guard wasSync else { return false }
                pending.removeAll(); asking.removeAll(); files.removeAll(); draftBases = drafts.mapValues { _ in -1 }
                notice = "The computer's packet store changed. Old queued actions were cleared; your note drafts are kept."
            }
            if snapshot == nil || snapshot?.epoch != incoming.epoch || incoming.revision >= (snapshot?.revision ?? 0) {
                let previous = Dictionary((snapshot?.packets ?? []).flatMap { $0.assets + ($0.appliedAssets ?? []) }.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
                let current = Dictionary(uniqueKeysWithValues: incoming.packets.flatMap { $0.assets + ($0.appliedAssets ?? []) }.map { ($0.id, $0) })
                for id in Array(files.keys) where previous[id] != current[id] { files.removeValue(forKey: id) }
                snapshot = incoming; lastUpdated = .now; snapshotAccepted = true
                if wasSync { bootstrapOnly = false }
                for (id, ask) in asking where !incoming.packets.contains(where: { ask.historical ? ($0.appliedAssets ?? []).contains(ask.asset) : $0.assets.contains(ask.asset) }) { files[id] = .failed("This document changed. Open the current version from the job."); asking.removeValue(forKey: id) }
                keep()
            }
        }
        if let index = pending.firstIndex(where: { $0.id == reply.id }) {
            let request = pending.remove(at: index)
            if !reply.ok { notice = reply.error ?? "The computer could not apply that change. Your draft note is kept." }
            else if request.op == "track", let id = request.packetId, drafts[id] == request.note { drafts.removeValue(forKey: id); draftBases.removeValue(forKey: id) }
            keep()
        } else if !reply.ok { notice = reply.error ?? "The computer could not complete that request." }
        if let item = asking.first(where: { $0.value.request == reply.id }) {
            asking.removeValue(forKey: item.key)
            guard reply.ok, let download = reply.file else { files[item.key] = .failed(reply.error ?? "The document could not be downloaded."); return false }
            do { files[item.key] = .ready(try verifiedDownload(download, expected: item.value.asset, historical: item.value.historical)) }
            catch { files[item.key] = .failed("This file failed its size, type or integrity check. Refresh and download the current document.") }
        }
        return wasSync ? snapshotAccepted : true
    }
    private static func valid(_ snapshot: PacketSnapshot) -> Bool {
        guard !snapshot.epoch.isEmpty, snapshot.epoch.count <= 128, snapshot.revision >= 0, snapshot.packets.count <= 10_000,
              Set(snapshot.packets.map(\.id)).count == snapshot.packets.count,
              Set(snapshot.packets.map(\.number)).count == snapshot.packets.count else { return false }
        let allAssets = snapshot.packets.flatMap { $0.assets + ($0.appliedAssets ?? []) }
        guard Set(allAssets.map(\.id)).count == allAssets.count else { return false }
        return snapshot.packets.allSatisfy { packet in
            !packet.id.isEmpty && packet.id.count <= 128 && packet.number > 0 && packet.assets.count <= 2 && (packet.appliedAssets ?? []).count <= 2 &&
            (packet.appliedAssets ?? []).allSatisfy { $0.historical == true && $0.revision != nil && $0.revision == packet.tracking.appliedRevision } &&
            (packet.assets + (packet.appliedAssets ?? [])).allSatisfy { asset in
                !asset.id.isEmpty && asset.id.count <= 128 && asset.mime == "application/pdf" && asset.bytes > 0 && asset.bytes <= 560_000 &&
                asset.sha256.count == 64 && asset.sha256.allSatisfy { "0123456789abcdef".contains($0) } && ["resume", "letter"].contains(asset.kind)
            }
        }
    }
    func open(_ asset: MobilePacket.Asset, packet: MobilePacket, historical: Bool = false) {
        let allowed = historical ? (packet.tracking.appliedRevision != nil && (packet.appliedAssets ?? []).contains(asset)) : (usable(packet) && packet.assets.contains(asset))
        guard allowed else { files[asset.id] = .failed("This packet needs a fresh review. Historical files are not current application documents."); return }
        let path = cacheURL(asset)
        if let data = try? Data(contentsOf: path), verify(data, asset: asset) { files[asset.id] = .ready(path); return }
        guard online else { files[asset.id] = .failed("This PDF has not been saved on your phone. Connect to your computer to download it."); return }
        if asking[asset.id] != nil { return }
        let request = PacketRequest(op: "file", epoch: epoch, packetId: packet.id, assetId: asset.id, historical: historical ? true : nil, revision: historical ? (asset.revision ?? packet.tracking.appliedRevision) : packet.revision)
        asking[asset.id] = (asset, request.id, historical); files[asset.id] = .asking; send(request)
    }
    /// Optional owner-only build resource. Missing resources are normal in a generic checkout.
    private func seedBootstrap(at directory: URL) {
        guard let data = try? Data(contentsOf: directory.appending(path: "snapshot.json")), let seeded = try? JSONDecoder().decode(PacketSnapshot.self, from: data), Self.valid(seeded) else { return }
        snapshot = seeded; bootstrapOnly = true
        lastUpdated = seeded.health?.lastSeenAt.flatMap(RelayMessage.date)
        // Only exact descriptors are read, using hashes rather than paths/names from a resource manifest.
        for packet in seeded.packets {
            for asset in packet.assets + (packet.appliedAssets ?? []) {
                let source = directory.appending(path: "assets", directoryHint: .isDirectory).appending(path: asset.sha256 + ".pdf")
                guard let bytes = try? Data(contentsOf: source), verify(bytes, asset: asset) else { continue }
                do {
                    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
                    try bytes.write(to: cacheURL(asset), options: [.atomic, .completeFileProtectionUnlessOpen])
                } catch { notice = "Some bundled PDFs could not be saved. Connect to your computer to fetch them." }
            }
        }
        keep()
    }
    private func cacheURL(_ asset: MobilePacket.Asset) -> URL { folder.appending(path: asset.sha256 + ".pdf") }
    func file(_ asset: MobilePacket.Asset) -> FileState? { files[asset.id] }
    func shareURL(_ asset: MobilePacket.Asset, packet: MobilePacket) throws -> URL {
        guard usable(packet), packet.assets.contains(asset), case .ready(let cache) = files[asset.id], let data = try? Data(contentsOf: cache), verify(data, asset: asset) else { throw CocoaError(.fileReadCorruptFile) }
        let dir = folder.appending(path: "Share", directoryHint: .isDirectory).appending(path: asset.sha256, directoryHint: .isDirectory)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let name = asset.name.replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "\\", with: "_")
        guard !name.isEmpty, name.lowercased().hasSuffix(".pdf"), name.count <= 180 else { throw CocoaError(.fileReadInvalidFileName) }
        let output = dir.appending(path: name); try data.write(to: output, options: [.atomic, .completeFileProtectionUnlessOpen]); return output
    }
    private func verify(_ data: Data, asset: MobilePacket.Asset) -> Bool {
        asset.mime == "application/pdf" && asset.bytes > 0 && asset.bytes <= 560_000 && data.count == asset.bytes && data.starts(with: Data("%PDF-".utf8)) && Self.hash(data) == asset.sha256
    }
    func verifiedDownload(_ download: PacketDownload, expected: MobilePacket.Asset, historical: Bool = false) throws -> URL {
        if historical { guard download.historical == true, download.revision == expected.revision else { throw CocoaError(.fileReadCorruptFile) } }
        else if download.historical == true { throw CocoaError(.fileReadCorruptFile) }
        guard download.assetId == expected.id, download.sha256 == expected.sha256, download.bytes == expected.bytes, download.mime == expected.mime, download.name == expected.name, verify(download.data, asset: expected) else { throw CocoaError(.fileReadCorruptFile) }
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let url = cacheURL(expected); try download.data.write(to: url, options: [.atomic, .completeFileProtectionUnlessOpen]); return url
    }
    nonisolated static func hash(_ data: Data) -> String { SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined() }
    @discardableResult private func keep() -> Bool {
        do { let data = try JSONEncoder().encode(Saved(snapshot: snapshot, pending: pending, drafts: drafts, draftBases: draftBases, bootstrapOnly: bootstrapOnly, lastUpdated: lastUpdated)); memory.set(data, forKey: key); return true }
        catch { notice = "The phone could not save this change. Keep the app open and try again."; return false }
    }
    func resetForPairing() { snapshot = nil; pending.removeAll(); files.removeAll(); asking.removeAll(); syncRequests.removeAll(); drafts.removeAll(); draftBases.removeAll(); lastUpdated = nil; keep() }
}
