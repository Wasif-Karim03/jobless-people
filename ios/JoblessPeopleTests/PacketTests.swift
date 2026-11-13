import Foundation
import Testing
import SwiftUI
import UIKit
@testable import JoblessPeople

@MainActor struct PacketTests {
    private func defaults() throws -> UserDefaults { try #require(UserDefaults(suiteName: UUID().uuidString)) }
    private func packet(_ id: String = "acme-1", status: String = "reviewed_owner_checks_pending", revision: String = String(repeating: "a", count: 64), assets: [MobilePacket.Asset] = []) -> MobilePacket {
        MobilePacket(id: id, number: 17, company: "Acme", role: "Software Engineer", track: "Robotics", url: "https://example.com/jobs/1", status: status, revision: revision, posting: .init(state: "open", verifiedAt: RelayMessage.string(.now), reason: nil), assets: assets)
    }
    private func snapshot(_ packets: [MobilePacket], epoch: String = "store-a", revision: Int = 1) -> PacketSnapshot {
        .init(epoch: epoch, revision: revision, packets: packets, runs: [], health: .init(ready: true, state: "ready", lastSeenAt: nil, reason: nil))
    }
    private func take(_ model: PacketModel, _ snapshot: PacketSnapshot, id: String = "snapshot") {
        model.take(.init(type: "packet-back", v: 1, id: id, ok: true, snapshot: snapshot))
    }
    @Test func pendingSearchChangesButtonImmediatelyAndPreventsRepeat() throws {
        var sent: [PacketRequest] = []
        let model = PacketModel(memory: try defaults(), sender: { sent.append($0) })
        take(model, snapshot([])); model.start()
        #expect(model.startPending && model.startTitle == "Starting search…")
        model.start(); #expect(sent.filter { $0.op == "start" }.count == 1)
    }
    @Test func listGroupsByFirstListingDayAndHidesHolds() throws {
        let model = PacketModel(memory: try defaults(), sender: { _ in })
        var first = packet("first"); first.listedAt = "2026-11-10T12:00:00Z"
        var second = packet("second"); second.number = 2; second.listedAt = "2026-11-11T12:00:00Z"
        var held = packet("held", status: "hold"); held.number = 3
        var unknown = packet("unknown"); unknown.number = 4
        for key in 0..<3 {
            let pair = ["resume", "letter"].map { kind in MobilePacket.Asset(id: "\(key)-\(kind)", kind: kind, name: kind + ".pdf", sha256: String(repeating: "a", count: 64), bytes: 20, mime: "application/pdf") }
            if key == 0 { first.assets = pair } else if key == 1 { second.assets = pair } else { unknown.assets = pair }
        }
        take(model, snapshot([first, second, held, unknown]))
        let groups = model.dayGroups(.jobs)
        #expect(model.packets.count == 3 && groups.count == 3)
        #expect(groups.first?.packets.first?.id == "second")
        #expect(groups.last?.title == "Date not recorded")
    }
    @Test func sixTabsAreExclusiveAndOnlyJobsRequireFinishedDocuments() throws {
        let model = PacketModel(memory: try defaults(), sender: { _ in })
        let pair = ["resume", "letter"].map { MobilePacket.Asset(id: $0, kind: $0, name: $0 + ".pdf", sha256: String(repeating: "a", count: 64), bytes: 20, mime: "application/pdf") }
        var job = packet(assets: pair)
        var draft = packet("draft", status: "needs_review"); draft.number = 18
        take(model, snapshot([job, draft])); #expect(model.matching(.jobs).count == 1)
        job.tracking.status = "in_progress"; take(model, snapshot([job, draft], revision: 2))
        #expect(model.matching(.jobs).count == 1 && model.matching(.applied).isEmpty)
        for (index, entry) in [("applied_by_owner", PacketTab.applied), ("rejected", .rejection), ("interview", .interview), ("offer", .acceptance), ("withdrawn", .withdrawn)].enumerated() {
            job.tracking.status = entry.0; job.status = "needs_review"; job.assets = []
            take(model, snapshot([job, draft], revision: index + 3))
            for tab in PacketTab.allCases { #expect(model.matching(tab).count == (tab == entry.1 ? 1 : 0)) }
        }
        #expect(PacketTab.allCases.map(\.title) == ["Jobs", "Applied", "Rejection", "Interview", "Acceptance", "Withdrawn"])
    }
    @Test func packetDatesUseFinalizationAndStatusEventsRatherThanNoteEdits() throws {
        let model = PacketModel(memory: try defaults(), sender: { _ in })
        var job = packet(); job.listedAt = "2026-11-10T12:00:00Z"; job.finalizedAt = "2026-11-11T14:15:00Z"
        job.tracking.appliedAt = "2026-11-12T13:00:00Z"; job.tracking.statusChangedAt = "2026-11-13T16:00:00Z"
        #expect(model.eventDate(job, tab: .jobs) == RelayMessage.date(job.finalizedAt!))
        #expect(model.eventDate(job, tab: .applied) == RelayMessage.date(job.tracking.appliedAt!))
        #expect(model.eventDate(job, tab: .interview) == RelayMessage.date(job.tracking.statusChangedAt!))
    }
    @Test func serverPacketDatesSurviveDecodingAndTheOfflineCache() throws {
        let json = #"{"id":"job-1","number":1,"company":"Fictional","role":"Engineer","track":"robotics","url":"https://example.com/j","status":"reviewed_owner_checks_pending","notes":[],"revision":"r1","tracking":{"status":"not_applied","note":"","revision":0},"assets":[],"listedAt":"2026-11-10T12:00:00Z","finalizedAt":"2026-11-11T14:15:00Z"}"#
        let decoded = try JSONDecoder().decode(MobilePacket.self, from: Data(json.utf8))
        #expect(decoded.listedAt == "2026-11-10T12:00:00Z" && decoded.finalizedAt == "2026-11-11T14:15:00Z")
        let cached = try JSONDecoder().decode(MobilePacket.self, from: JSONEncoder().encode(decoded))
        #expect(cached.finalizedAt == decoded.finalizedAt, "the phone's saved snapshot keeps the dates")
    }
    @Test func interruptedRunDoesNotBlockANewSearch() throws {
        let run = try JSONDecoder().decode(PacketRun.self, from: Data(#"{"id":"r1","status":"interrupted"}"#.utf8))
        #expect(!run.isActive)
        let paused = try JSONDecoder().decode(PacketRun.self, from: Data(#"{"id":"r2","status":"paused"}"#.utf8))
        #expect(paused.isActive)
    }
    @Test func completedSourceWarningsAreTerminalAndDoNotRestartWork() throws {
        let data = Data(#"{"id":"finished","status":"completed_with_warnings","stage":"export","line":"Prepared two reviewed packets; one source unavailable.","result":{"prepared":2,"documentFailures":0,"sourceWarnings":1}}"#.utf8)
        let run = try JSONDecoder().decode(PacketRun.self, from: data)
        #expect(!run.isActive && run.words == "Completed With Warnings")
    }
    @Test func packetCommandsAreSeparateAndDurable() throws {
        let memory = try defaults(); var requests: [PacketRequest] = []
        let model = PacketModel(memory: memory, sender: { requests.append($0) })
        let job = packet(); take(model, snapshot([job])); model.setDraft("Submitted in Safari", packet: job); model.track(job, status: "applied_by_owner")
        #expect(model.packets.first?.tracking.status == "not_applied")
        #expect(requests.last?.type == "packet" && requests.last?.op == "track")
        #expect(requests.last?.expectedRevision == 0 && requests.last?.epoch == "store-a")
        #expect(requests.last?.note == "Submitted in Safari")
        let restored = PacketModel(memory: memory, sender: { _ in })
        #expect(restored.pending == model.pending)
        #expect(restored.note(job) == "Submitted in Safari")
        #expect(!["prepare", "confirm", "send"].contains(requests.last?.op ?? ""))
    }
    @Test func oldSnapshotsCannotReplaceNewerTracking() throws {
        let model = PacketModel(memory: try defaults(), sender: { _ in })
        let job = packet(); take(model, snapshot([job], revision: 4)); take(model, snapshot([], revision: 3))
        #expect(model.packets.count == 1)
        #expect(model.snapshot?.revision == 4)
    }
    @Test func changedStoreRequiresFreshSyncAndClearsOldActionsButKeepsDrafts() throws {
        var sent: [PacketRequest] = []
        let model = PacketModel(memory: try defaults(), sender: { sent.append($0) }); let job = packet()
        take(model, snapshot([job])); model.setDraft("My private note", packet: job); model.track(job)
        take(model, snapshot([], epoch: "store-b"))
        #expect(model.epoch == "store-a" && !model.pending.isEmpty)
        model.refresh(); let sync = try #require(sent.last)
        take(model, snapshot([], epoch: "store-b"), id: sync.id)
        #expect(model.epoch == "store-b" && model.pending.isEmpty)
        #expect(model.drafts[job.id] == "My private note")
    }
    @Test func onlyCurrentReviewedPairsCanBeApproved() throws {
        var sent: [PacketRequest] = []
        let model = PacketModel(memory: try defaults(), sender: { sent.append($0) })
        let held = packet(status: "hold"); take(model, snapshot([held])); model.approve(held)
        #expect(sent.isEmpty)
        let assets = [MobilePacket.Asset(id: "r", kind: "resume", name: "Acme_Resume.pdf", sha256: String(repeating: "a", count: 64), bytes: 20, mime: "application/pdf"), .init(id: "l", kind: "letter", name: "Acme_Letter.pdf", sha256: String(repeating: "b", count: 64), bytes: 20, mime: "application/pdf")]
        var job = packet(assets: assets); take(model, snapshot([job], revision: 2)); model.approve(job)
        #expect(sent.last?.op == "approve" && sent.last?.revision == job.revision)
        job.posting?.verifiedAt = RelayMessage.string(.now.addingTimeInterval(-8 * 86_400))
        #expect(!model.usable(job))
    }
    @Test func downloadChecksIdentityBytesTypeAndHashAndSharesNamedFile() throws {
        let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: folder) }
        let data = Data("%PDF-1.7\nfixture".utf8), hash = PacketModel.hash(data)
        let asset = MobilePacket.Asset(id: "asset-1", kind: "resume", name: "the owner_Acme_Resume.pdf", sha256: hash, bytes: data.count, mime: "application/pdf")
        let model = PacketModel(memory: try defaults(), folder: folder, sender: { _ in })
        let download = PacketDownload(assetId: asset.id, name: asset.name, mime: asset.mime, sha256: hash, bytes: data.count, data: data)
        let saved = try model.verifiedDownload(download, expected: asset)
        #expect(try Data(contentsOf: saved) == data)
        var corrupt = download; corrupt.data = Data("%PDF-wrong".utf8)
        #expect(throws: (any Error).self) { try model.verifiedDownload(corrupt, expected: asset) }
        var historical = download; historical.historical = true; historical.revision = "old-version"
        #expect(throws: (any Error).self) { try model.verifiedDownload(historical, expected: asset) }
        var wrong = download; wrong.assetId = "someone-else"
        #expect(throws: (any Error).self) { try model.verifiedDownload(wrong, expected: asset) }
        let job = packet(assets: [asset, .init(id: "letter", kind: "letter", name: "Letter.pdf", sha256: hash, bytes: data.count, mime: "application/pdf")])
        take(model, snapshot([job])); model.open(asset, packet: job)
        let shared = try model.shareURL(asset, packet: job)
        #expect(shared.lastPathComponent == asset.name)
        #expect(try Data(contentsOf: shared) == data)
        #expect(model.packets.first?.tracking.status == "not_applied")
    }
    @Test func changedArtifactAndLateResponseCannotShowPreviousPDF() throws {
        var sent: [PacketRequest] = []
        let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: folder) }
        let data = Data("%PDF-first".utf8), hash = PacketModel.hash(data)
        let asset = MobilePacket.Asset(id: "same-id", kind: "resume", name: "Resume.pdf", sha256: hash, bytes: data.count, mime: "application/pdf")
        let letter = MobilePacket.Asset(id: "letter", kind: "letter", name: "Letter.pdf", sha256: hash, bytes: data.count, mime: "application/pdf")
        let model = PacketModel(memory: try defaults(), folder: folder, sender: { sent.append($0) })
        let job = packet(assets: [asset, letter]); take(model, snapshot([job])); model.open(asset, packet: job)
        let requestID = try #require(sent.last?.id)
        var changed = job; changed.assets[0].sha256 = String(repeating: "b", count: 64); changed.revision = String(repeating: "c", count: 64)
        take(model, snapshot([changed], revision: 2))
        model.take(.init(type: "packet-back", v: 1, id: requestID, ok: true, file: .init(assetId: asset.id, name: asset.name, mime: asset.mime, sha256: hash, bytes: data.count, data: data)))
        if case .ready = model.file(changed.assets[0]) { Issue.record("Late old bytes became ready") }
    }
    @Test func malformedDuplicateIdentityCannotReplaceTrustedSnapshot() throws {
        let model = PacketModel(memory: try defaults(), sender: { _ in })
        let job = packet(); take(model, snapshot([job], revision: 1))
        take(model, snapshot([job, job], revision: 2))
        #expect(model.snapshot?.revision == 1)
        #expect(model.packets.count == 1)
    }
    @Test func oldSnapshotInAnAcknowledgementDoesNotLeaveActionQueued() throws {
        var requests: [PacketRequest] = []
        let model = PacketModel(memory: try defaults(), sender: { requests.append($0) }); let job = packet()
        take(model, snapshot([job], revision: 1)); model.track(job)
        let command = try #require(requests.last)
        take(model, snapshot([job], revision: 3))
        model.take(.init(type: "packet-back", v: 1, id: command.id, ok: true, snapshot: snapshot([job], revision: 2)))
        #expect(model.pending.isEmpty)
        #expect(model.snapshot?.revision == 3)
    }
    @Test func duplicateSearchTapsQueueOneCommand() throws {
        var requests: [PacketRequest] = []
        let model = PacketModel(memory: try defaults(), sender: { requests.append($0) }); take(model, snapshot([])); model.start(); model.start()
        #expect(requests.filter { $0.op == "start" }.count == 1)
    }
    @Test func originalPacketSurfaceRendersInBothLooks() async throws {
        TypeSpec.warmFonts(factor: 1)
        let model = PacketModel(memory: try defaults(), sender: { _ in })
        let asset = MobilePacket.Asset(id: "sample-resume", kind: "resume", name: "Acme_Resume.pdf", sha256: String(repeating: "a", count: 64), bytes: 100, mime: "application/pdf")
        let letter = MobilePacket.Asset(id: "sample-letter", kind: "letter", name: "Acme_Letter.pdf", sha256: String(repeating: "b", count: 64), bytes: 100, mime: "application/pdf")
        take(model, snapshot([packet(assets: [asset, letter]), MobilePacket(id: "held", number: 18, company: "Juniper Robotics", role: "Perception Engineer", track: "Robotics", url: "https://example.com/held", status: "hold", notes: "C++ implementation evidence remains unconfirmed.", revision: "held")]))
        let directory = FileManager.default.temporaryDirectory.appending(path: "PacketVisualReview", directoryHint: .isDirectory)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        print("PACKET_VISUAL_REVIEW=" + directory.path)
        for (name, look) in [("light", Daylight.morning), ("evening", Daylight.evening)] {
            for tab in PacketTab.allCases {
            let hosting = UIHostingController(rootView: ScreenFrame(daylight: look) {
                PacketScreen(model: model, tab: .constant(tab), onPacket: { _ in }, onRun: { _ in }, onPair: {})
            })
            let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 390, height: 844)); window.rootViewController = hosting; window.makeKeyAndVisible()
            hosting.view.frame = window.bounds; hosting.view.setNeedsLayout(); hosting.view.layoutIfNeeded()
            try await Task.sleep(for: .milliseconds(250))
            let image = UIGraphicsImageRenderer(size: window.bounds.size).image { _ in hosting.view.drawHierarchy(in: window.bounds, afterScreenUpdates: true) }
            try #require(image.pngData()).write(to: directory.appending(path: "packet-\(name)-\(tab.rawValue).png"))
            #expect(image.size.width == 390 && image.size.height == 844)
            window.isHidden = true
            }
        }
    }
    @Test func draftKeepsItsBaseRevisionAcrossRemoteEditAndRelaunch() throws {
        let memory = try defaults(); var sent: [PacketRequest] = []
        let model = PacketModel(memory: memory, sender: { sent.append($0) }); let original = packet()
        take(model, snapshot([original])); model.setDraft("Phone draft", packet: original)
        var changed = original; changed.tracking.note = "Computer edit"; changed.tracking.revision = 1
        take(model, snapshot([changed], revision: 2)); model.track(changed)
        #expect(sent.isEmpty && model.draftConflicts(changed))
        let restored = PacketModel(memory: memory, sender: { sent.append($0) })
        #expect(restored.draftBases[changed.id] == 0 && restored.draftConflicts(changed))
        restored.rebaseDraft(changed); restored.track(changed)
        #expect(sent.last?.expectedRevision == 1 && sent.last?.note == "Phone draft")
        restored.useComputerNote(changed)
        #expect(restored.note(changed) == "Computer edit" && !restored.draftConflicts(changed))
    }
    @Test func correlatedHandshakeDoesNotStarveOrTrustRejectedSnapshot() throws {
        let now = Date.now; var handshake = PacketHandshake()
        let handshakeResult1 = handshake.begin(id: "first", at: now)
        #expect(handshakeResult1)
        let handshakeResult2 = handshake.begin(id: "timer-tick", at: now.addingTimeInterval(4))
        #expect(!handshakeResult2)
        #expect(handshake.requestID == "first")
        let good = PacketReply(type: "packet-back", v: 1, id: "first", ok: true, snapshot: snapshot([]))
        let handshakeResult3 = handshake.finish(good, accepted: false, at: now.addingTimeInterval(5))
        #expect(!handshakeResult3)
        #expect(!handshake.ready && handshake.epoch == nil)
        let handshakeResult4 = handshake.begin(id: "manual-sync", at: now.addingTimeInterval(6))
        #expect(handshakeResult4)
        let next = PacketReply(type: "packet-back", v: 1, id: "manual-sync", ok: true, snapshot: snapshot([], epoch: "new-store"))
        let handshakeResult5 = handshake.finish(next, accepted: true, at: now.addingTimeInterval(7))
        #expect(handshakeResult5)
        #expect(handshake.ready && handshake.epoch == "new-store")
        let handshakeResult6 = handshake.begin(id: "timed-out", at: now.addingTimeInterval(8))
        #expect(handshakeResult6)
        let handshakeResult7 = handshake.begin(id: "replacement", at: now.addingTimeInterval(29))
        #expect(handshakeResult7)
        let handshakeResult8 = handshake.finish(.init(type: "packet-back", v: 1, id: "timed-out", ok: true, snapshot: snapshot([])), accepted: true, at: now.addingTimeInterval(30))
        #expect(!handshakeResult8)
        #expect(handshake.requestID == "replacement")
    }
    @Test func refreshWaitsForResponseAndInvalidSyncCannotAuthorizeNewEpoch() throws {
        var sent: [PacketRequest] = []; let model = PacketModel(memory: try defaults(), sender: { sent.append($0) })
        take(model, snapshot([packet()])); model.refresh(); model.refresh()
        #expect(sent.count == 1)
        let id = try #require(sent.last?.id)
        let malformed = snapshot([packet(), packet()], epoch: "new-store")
        #expect(!model.take(.init(type: "packet-back", v: 1, id: id, ok: true, snapshot: malformed)))
        #expect(model.epoch == "store-a")
        model.refresh(); #expect(sent.count == 2)
        let fresh = try #require(sent.last?.id)
        #expect(model.take(.init(type: "packet-back", v: 1, id: fresh, ok: true, snapshot: snapshot([], epoch: "new-store"))))
        #expect(model.epoch == "new-store")
    }
    @Test func bootstrapHasRealVerifiedOfflineDocumentsButCannotMutateBeforeSync() throws {
        let root = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        let seed = root.appending(path: "PacketBootstrap"); try FileManager.default.createDirectory(at: seed.appending(path: "assets"), withIntermediateDirectories: true)
        let data = Data("%PDF-owner-document".utf8), hash = PacketModel.hash(data)
        let resume = MobilePacket.Asset(id: "resume", kind: "resume", name: "Owner_Acme_Resume.pdf", sha256: hash, bytes: data.count, mime: "application/pdf")
        let letter = MobilePacket.Asset(id: "letter", kind: "letter", name: "Owner_Acme_Letter.pdf", sha256: hash, bytes: data.count, mime: "application/pdf")
        let job = packet(assets: [resume, letter]); try JSONEncoder().encode(snapshot([job])).write(to: seed.appending(path: "snapshot.json"))
        try data.write(to: seed.appending(path: "assets/" + hash + ".pdf"))
        var sent: [PacketRequest] = []; let model = PacketModel(memory: try defaults(), folder: root.appending(path: "cache"), sender: { sent.append($0) }, bootstrap: seed)
        #expect(model.packets.count == 1); model.open(resume, packet: job)
        if case .ready(let url) = model.file(resume) { #expect(try Data(contentsOf: url) == data) } else { Issue.record("Verified bootstrap PDF did not open offline") }
        model.track(job); #expect(model.pending.isEmpty && sent.isEmpty)
        model.refresh(); let sync = try #require(sent.last?.id); take(model, snapshot([job]), id: sync)
        model.track(job); #expect(model.pending.count == 1)
        var old = job; old.posting?.verifiedAt = RelayMessage.string(.now.addingTimeInterval(-8 * 86_400)); take(model, snapshot([old], revision: 2))
        #expect(model.matching(.jobs).isEmpty)
        #expect(model.stateWords(old) == "Needs a fresh check")
        #expect(throws: (any Error).self) { try model.shareURL(resume, packet: old) }
        take(model, snapshot([job], revision: 3)); model.expireRequests(at: .now.addingTimeInterval(8 * 86_400))
        #expect(model.matching(.jobs).isEmpty)
        #expect(model.stateWords(job) == "Needs a fresh check")
    }
    @Test func appliedHistoryRemainsViewableWhenCurrentSourceIsStaleWithoutBecomingReady() throws {
        let root = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString); defer { try? FileManager.default.removeItem(at: root) }
        let data = Data("%PDF-previously-submitted".utf8), hash = PacketModel.hash(data)
        var old = MobilePacket.Asset(id: "historical", kind: "resume", name: "Submitted_Resume.pdf", sha256: hash, bytes: data.count, mime: "application/pdf")
        old.historical = true; old.revision = "submitted-version"
        var job = packet(status: "needs_review"); job.tracking.status = "applied_by_owner"; job.tracking.appliedRevision = old.revision; job.appliedAssets = [old]
        job.posting?.verifiedAt = RelayMessage.string(.now.addingTimeInterval(-8 * 86_400))
        var sent: [PacketRequest] = []; let model = PacketModel(memory: try defaults(), folder: root, sender: { sent.append($0) }); take(model, snapshot([job]))
        model.open(old, packet: job, historical: true); let command = try #require(sent.last)
        #expect(command.historical == true && command.revision == "submitted-version")
        model.take(.init(type: "packet-back", v: 1, id: command.id, ok: true, file: .init(assetId: old.id, name: old.name, mime: old.mime, sha256: hash, bytes: data.count, data: data, historical: true, revision: old.revision)))
        if case .ready = model.file(old) {} else { Issue.record("Bound historical PDF unavailable") }
        #expect(!model.usable(job) && model.matching(.jobs).isEmpty)
        #expect(throws: (any Error).self) { try model.shareURL(old, packet: job) }
    }
    @Test func pairingLinkValidatesAndNeverConfiguresWithoutPairTap() throws {
        let computer = ComputerLink.sample(); let before = computer.relayAddress
        var components = URLComponents(); components.scheme = "joblesspeople"; components.host = "pair"
        let code = PairingCode.text(of: Data(0..<15)) + "~service-id~service-secret"
        components.queryItems = [.init(name: "relay", value: "https://relay.example.com"), .init(name: "code", value: code)]
        let url = try #require(components.url)
        let invitation = try #require(PairingInvitation(url: url))
        #expect(invitation.relay == "https://relay.example.com" && invitation.code == code)
        #expect(computer.relayAddress == before)
    }
    @Test func pairingLinkRejectsWrongRouteDuplicateParametersAndCredentialURLs() throws {
        let code = PairingCode.text(of: Data(0..<15))
        func link(host: String = "pair", relay: String = "https://relay.example.com", extra: URLQueryItem? = nil) -> URL {
            var c = URLComponents(); c.scheme = "joblesspeople"; c.host = host
            c.queryItems = [.init(name: "relay", value: relay), .init(name: "code", value: code)] + (extra.map { [$0] } ?? []); return c.url!
        }
        #expect(PairingInvitation(url: link(host: "run")) == nil)
        #expect(PairingInvitation(url: link(extra: .init(name: "code", value: code))) == nil)
        #expect(PairingInvitation(url: link(extra: .init(name: "command", value: "start"))) == nil)
        #expect(PairingInvitation(url: link(relay: "https://secret@relay.example.com")) == nil)
        #expect(PairingInvitation(url: link(relay: "http://relay.example.com")) == nil)
        #expect(PairingInvitation(url: URL(string: link().absoluteString + "#fragment")!) == nil)
    }
    @Test func pairingLinkRejectsInvalidAndOversizedCodesWithoutLoggingThem() {
        var c = URLComponents(); c.scheme = "joblesspeople"; c.host = "pair"
        for code in ["not-a-pairing-code", String(repeating: "a", count: 513), PairingCode.text(of: Data(0..<15)) + "\n"] {
            c.queryItems = [.init(name: "relay", value: "https://relay.example.com"), .init(name: "code", value: code)]
            #expect(PairingInvitation(url: c.url!) == nil)
        }
    }
    @Test func employerLinksAreCredentialFreeHTTPS() {
        #expect(PacketDetailPage.postingURL("https://example.com/job/1") != nil)
        #expect(PacketDetailPage.postingURL("https://secret@example.com/job/1") == nil)
        #expect(PacketDetailPage.postingURL("file:///private/etc/passwd") == nil)
        #expect(PacketDetailPage.postingURL("http://example.com") == nil)
    }
}
