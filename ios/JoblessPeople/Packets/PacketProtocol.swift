import Foundation

nonisolated enum PacketTab: String, CaseIterable, Hashable, Sendable, JobsPageTab {
    case jobs, applied, rejection, interview, acceptance, withdrawn
    var title: String { switch self { case .jobs: "Jobs"; case .applied: "Applied"; case .rejection: "Rejection"; case .interview: "Interview"; case .acceptance: "Acceptance"; case .withdrawn: "Withdrawn" } }
    var brush: Int { switch self { case .jobs: 1; case .applied: 4; case .withdrawn: 3; default: 2 } }
    var attentionTab: Bool { false }
}
/// Packet preparation has its own protocol. It never sends legacy application/form acts.
nonisolated struct PacketRequest: Codable, Equatable, Sendable, Identifiable {
    var type = "packet"
    var v = 1
    var id = UUID().uuidString
    var op: String
    var sentAt: String?
    var expiresAt: String?
    var epoch: String?
    var runId: String?
    var packetId: String?
    var assetId: String?
    var historical: Bool?
    var expectedRevision: Int?
    var revision: String?
    var status: String?
    var note: String?
    var config: Config?
    struct Config: Codable, Equatable, Sendable { var maxCandidates = 15; var maxPackets = 5 }
    var object: [String: Any] { (try? JSONSerialization.jsonObject(with: JSONEncoder().encode(self))) as? [String: Any] ?? [:] }
    var mutates: Bool { !["sync", "file"].contains(op) }
}

nonisolated struct PacketReply: Codable, Equatable, Sendable {
    var type: String
    var v: Int
    var id: String
    var ok: Bool
    var error: String?
    var snapshot: PacketSnapshot?
    var file: PacketDownload?
}
nonisolated struct PacketDownload: Codable, Equatable, Sendable {
    var assetId: String
    var name: String
    var mime: String
    var sha256: String
    var bytes: Int
    var data: Data
    var historical: Bool?
    var revision: String?
}
nonisolated struct PacketSnapshot: Codable, Equatable, Sendable {
    var epoch: String
    var revision: Int
    var packets: [MobilePacket]
    var runs: [PacketRun]
    var health: Health?
    struct Health: Codable, Equatable, Sendable {
        var ready: Bool?
        var state: String?
        var lastSeenAt: String?
        var reason: String?
    }
}
nonisolated struct MobilePacket: Codable, Equatable, Identifiable, Sendable {
    var id: String
    var number: Int
    var company: String
    var role: String
    var track: String
    var url: String
    var location: String?
    var status: String
    var notes: String
    var revision: String
    var posting: Posting?
    var tracking: Tracking
    var assets: [Asset]
    var appliedAssets: [Asset]?
    var listedAt: String?
    var finalizedAt: String?
    struct Posting: Codable, Equatable, Sendable { var state: String?; var verifiedAt: String?; var reason: String? }
    struct Tracking: Codable, Equatable, Sendable {
        var status: String
        var note: String
        var revision: Int
        var appliedAt: String?
        var statusChangedAt: String?
        var appliedRevision: String?
        var ownerApprovedRevision: String?
    }
    struct Asset: Codable, Equatable, Identifiable, Sendable {
        var id: String
        var kind: String
        var name: String
        var sha256: String
        var bytes: Int
        var mime: String
        var historical: Bool?
        var revision: String?
    }
    var isApplied: Bool { ["applied_by_owner", "interview", "rejected", "offer", "withdrawn"].contains(tracking.status) }
    var isReviewed: Bool { status == "reviewed_owner_checks_pending" && assets.count == 2 && Set(assets.map(\.kind)) == Set(["resume", "letter"]) }
    var ownerApproved: Bool { isReviewed && tracking.ownerApprovedRevision == revision }
    var stateWords: String {
        if isApplied { return Self.trackingTitle(tracking.status) }
        if tracking.status == "in_progress" { return "Applying yourself" }
        if status == "hold" { return "On hold" }
        if ownerApproved { return "Checked by you" }
        return isReviewed ? "Needs your check" : "Needs review"
    }
    static func trackingTitle(_ status: String) -> String {
        switch status {
        case "applied_by_owner": "Applied by me"
        case "in_progress": "Applying myself"
        case "interview": "Interview"
        case "rejected": "Rejected"
        case "offer": "Offer"
        case "withdrawn": "Withdrawn"
        default: "Not applied"
        }
    }
    private enum CodingKeys: String, CodingKey { case id, number, company, role, track, url, location, status, notes, revision, posting, tracking, assets, appliedAssets, listedAt, finalizedAt }
    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id); number = try c.decode(Int.self, forKey: .number)
        company = try c.decode(String.self, forKey: .company); role = try c.decode(String.self, forKey: .role)
        track = try c.decode(String.self, forKey: .track); url = try c.decode(String.self, forKey: .url)
        location = try c.decodeIfPresent(String.self, forKey: .location); status = try c.decode(String.self, forKey: .status)
        notes = (try? c.decode(String.self, forKey: .notes)) ?? ((try? c.decode([String].self, forKey: .notes)) ?? []).joined(separator: "\n")
        revision = try c.decode(String.self, forKey: .revision); posting = try c.decodeIfPresent(Posting.self, forKey: .posting)
        tracking = try c.decode(Tracking.self, forKey: .tracking); assets = try c.decode([Asset].self, forKey: .assets); appliedAssets = try c.decodeIfPresent([Asset].self, forKey: .appliedAssets)
        // Dates drive Jobs grouping and the detail page; without them every card reads "Date not recorded".
        listedAt = try c.decodeIfPresent(String.self, forKey: .listedAt); finalizedAt = try c.decodeIfPresent(String.self, forKey: .finalizedAt)
    }
    init(id: String, number: Int, company: String, role: String, track: String, url: String, location: String? = nil, status: String, notes: String = "", revision: String, posting: Posting? = nil, tracking: Tracking = .init(status: "not_applied", note: "", revision: 0), assets: [Asset] = []) {
        self.id = id; self.number = number; self.company = company; self.role = role; self.track = track; self.url = url; self.location = location; self.status = status; self.notes = notes; self.revision = revision; self.posting = posting; self.tracking = tracking; self.assets = assets; self.appliedAssets = nil
    }
}
nonisolated struct PacketRun: Codable, Equatable, Identifiable, Sendable {
    var id: String
    var status: String
    var stage: String?
    var line: String?
    var startedAt: String?
    var updatedAt: String?
    var events: [Event]?
    var config: PacketRequest.Config?
    struct Event: Codable, Equatable, Identifiable, Sendable {
        var seq: Int
        var at: String?
        var stage: String?
        var state: String?
        var worker: String?
        var line: String
        var id: Int { seq }
        var workerLabel: String? {
            guard let worker else { return nil }
            let role: String = switch stage {
            case "discovery": "Researcher"
            case "evaluation": "Fit reviewer"
            case "tailoring": "Document writer"
            case "validation": "Document checker"
            case "review": "Independent reviewer"
            case "export": "Packet publisher"
            default: "Coordinator"
            }
            let identity = UUID(uuidString: worker) != nil ? String(worker.prefix(8)) : String(worker.prefix(44))
            return role + " · " + identity
        }
    }
    /// Matches the Mac store: an interrupted run is not active and never blocks a new search (it can still be retried or cancelled).
    var isActive: Bool { ["queued", "running", "pausing", "paused", "needs_owner", "recovering"].contains(status) }
    var words: String { status.replacingOccurrences(of: "_", with: " ").capitalized }
}

/// One correlated synchronization at a time. A timer tick cannot replace a slow outstanding request.
nonisolated struct PacketHandshake: Equatable, Sendable {
    private(set) var requestID: String?
    private(set) var deadline: Date?
    private(set) var epoch: String?
    private(set) var ready = false
    mutating func begin(id: String, at now: Date = .now) -> Bool {
        if requestID != nil, let deadline, deadline > now { return false }
        requestID = id; deadline = now.addingTimeInterval(20); if epoch == nil { ready = false }; return true
    }
    func isFresh(_ reply: PacketReply, at now: Date = .now) -> Bool {
        reply.id == requestID && reply.ok && reply.snapshot != nil && deadline.map { $0 >= now } == true
    }
    mutating func finish(_ reply: PacketReply, accepted: Bool, at now: Date = .now) -> Bool {
        guard reply.id == requestID else { return false }
        let usable = isFresh(reply, at: now) && accepted
        requestID = nil; deadline = nil; ready = usable
        if usable { epoch = reply.snapshot?.epoch }
        return usable
    }
    mutating func reset() { requestID = nil; deadline = nil; epoch = nil; ready = false }
}
