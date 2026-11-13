import Foundation
import Observation

@MainActor @Observable final class ComputerLink {
    enum Problem: Error { case notPaired, offline, unsupported }
    private(set) var paired = false
    private(set) var online = false
    var error: String?
    var relayAddress = UserDefaults.standard.string(forKey: "relayAddress") ?? ""
    var onJobs: ((RelayMessage) -> Void)?
    var onConnect: (() -> [RelayMessage])?
    var pending: (() -> [JobAct])?
    var packetMode = false
    var onPacket: ((PacketReply) -> Bool)?
    var packetPending: (() -> [PacketRequest])?
    var onPacketSync: ((String) -> Void)?
    var packetSynchronized: Bool { packetHandshake.ready }
    private var packetHandshake = PacketHandshake()
    private let secrets = KeyStore()
    private var code: String?
    private var active = false
    private var running: Task<Void, Never>?
    private var socket: URLSessionWebSocketTask?
    private var ready = false
    private var epoch: Int?
    private let session = URLSession(configuration: .ephemeral)
    init() { code = secrets.read(); paired = code.flatMap(PairingCode.pairing(from:)) != nil }
    func configure(address: String, code: String) throws {
        guard let url = URL(string: address), url.scheme == "https", url.host != nil, url.user == nil, url.password == nil, PairingCode.pairing(from: code) != nil else { throw Problem.notPaired }
        try secrets.save(code); stop(); self.code = code; paired = true; relayAddress = address
        UserDefaults.standard.set(address, forKey: "relayAddress")
        if active { start() }
    }
    func activate(_ value: Bool) { active = value; if value { start() } else { stop() } }
    private func stop() { running?.cancel(); running = nil; socket?.cancel(with: .goingAway, reason: nil); socket = nil; online = false; ready = false; packetHandshake.reset() }
    private func start() { guard running == nil, paired else { return }; running = Task { await loop() } }
    func post(_ message: RelayMessage) throws {
        if packetMode, case .act = message { throw Problem.unsupported }
        guard paired else { throw Problem.notPaired }
        guard let socket, online else { throw Problem.offline }
        if case .act(let act) = message { guard ready, act.epoch == epoch, act.kind != .findPeople else { throw Problem.offline } }
        Task { do { try await send(message.object, on: socket, id: message.object["id"] as? String ?? UUID().uuidString) } catch { self.error = "The connection was interrupted. Your application actions remain saved." } }
    }
    func postPacket(_ request: PacketRequest) throws {
        guard paired else { throw Problem.notPaired }
        guard let socket, online else { throw Problem.offline }
        if request.op == "sync" {
            guard packetHandshake.begin(id: request.id) else { return }
            onPacketSync?(request.id)
        } else if request.mutates { guard packetHandshake.ready, request.epoch == packetHandshake.epoch else { throw Problem.offline } }
        Task { do { try await send(request.object, on: socket, id: "packet-" + request.id) }
            catch { self.error = "The connection was interrupted. Packet changes remain saved on this phone." } }
    }
    private func syncPackets(on socket: URLSessionWebSocketTask) async throws {
        let request = PacketRequest(op: "sync")
        guard packetHandshake.begin(id: request.id) else { return }
        onPacketSync?(request.id)
        try await send(request.object, on: socket, id: "packet-" + request.id)
    }
    private func send(_ object: [String: Any], on socket: URLSessionWebSocketTask, id: String) async throws {
        guard let pairing = code.flatMap(PairingCode.pairing(from:)) else { throw Problem.notPaired }
        let data = try JSONSerialization.data(withJSONObject: object)
        try await frame(["t": "send", "id": id, "data": RelayKeys(secret: pairing.secret).seal(data, from: .phone).base64EncodedString()], on: socket)
    }
    private func frame(_ object: [String: Any], on socket: URLSessionWebSocketTask) async throws {
        try await socket.send(.string(String(decoding: JSONSerialization.data(withJSONObject: object), as: UTF8.self)))
    }
    private func loop() async {
        var delay = 1
        while !Task.isCancelled {
            guard let pairing = code.flatMap(PairingCode.pairing(from:)), var url = URLComponents(string: relayAddress) else { return }
            let keys = RelayKeys(secret: pairing.secret)
            url.scheme = "wss"; url.path = "/v1/rooms/\(keys.room)"; url.queryItems = [.init(name: "role", value: "phone")]
            guard let address = url.url else { return }
            var request = URLRequest(url: address)
            request.setValue("JoblessPeople/1.0 (iOS)", forHTTPHeaderField: "User-Agent")
            if let door = pairing.door { request.setValue(door.id, forHTTPHeaderField: "CF-Access-Client-Id"); request.setValue(door.secret, forHTTPHeaderField: "CF-Access-Client-Secret") }
            let task = session.webSocketTask(with: request); socket = task; ready = false; packetHandshake.reset(); task.resume()
            let ping = Task {
                while !Task.isCancelled {
                    do { try await Task.sleep(for: .seconds(25)); try Task.checkCancellation(); try await self.frame(["t": "ping"], on: task) } catch { return }
                }
            }
            do {
                if packetMode { try await syncPackets(on: task) }
                else {
                    try await send(["type": "jobs-ask"], on: task, id: "jobs-ask")
                    try await send(["type": "answers-ask", "id": UUID().uuidString], on: task, id: "answers-ask")
                }
                while !Task.isCancelled {
                    let wire = try await task.receive(); try Task.checkCancellation()
                    let data: Data
                    switch wire { case .string(let s): data = Data(s.utf8); case .data(let d): data = d; @unknown default: continue }
                    guard let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { continue }
                    if obj["t"] as? String == "peer" {
                        online = obj["online"] as? Bool ?? false
                        if online {
                            if packetMode { try await syncPackets(on: task) }
                            else { try await send(["type": "jobs-ask"], on: task, id: "jobs-ask") }
                        } else { packetHandshake.reset() }
                    }
                    if obj["t"] as? String == "msg", let encoded = obj["data"] as? String, let sealed = Data(base64Encoded: encoded) {
                        // A malformed payload is consumed without replaying it forever; it cannot make the link ready.
                        if let plain = try? keys.open(sealed, from: .computer) {
                            if packetMode {
                                if let reply = try? JSONDecoder().decode(PacketReply.self, from: plain), reply.type == "packet-back", reply.v == 1 {
                                    let correlated = reply.id == packetHandshake.requestID
                                    let fresh = packetHandshake.isFresh(reply)
                                    let accepted = (fresh || packetHandshake.ready || correlated) ? (onPacket?(reply) ?? false) : false
                                    if correlated, packetHandshake.finish(reply, accepted: accepted) {
                                        for request in packetPending?() ?? [] where request.epoch == packetHandshake.epoch {
                                            try await send(request.object, on: task, id: "packet-" + request.id)
                                        }
                                    }
                                }
                            } else if let message = try? RelayMessage(data: plain) {
                                if case .jobs(let list) = message, list.error == nil, let epoch = list.epoch { self.epoch = epoch; ready = true }
                                onJobs?(message)
                                if case .jobs = message, ready {
                                    for message in onConnect?() ?? [] { try await send(message.object, on: task, id: UUID().uuidString) }
                                    for act in pending?() ?? [] where act.epoch == epoch { try await send(act.message, on: task, id: "act-\(act.id)") }
                                }
                            }
                        }
                        if let id = obj["id"] as? String { try await frame(["t": "ack", "id": id], on: task) }
                    }
                    delay = 1
                }
            } catch { }
            ping.cancel(); task.cancel(with: .goingAway, reason: nil)
            guard !Task.isCancelled else { return }
            online = false; ready = false; packetHandshake.reset()
            do { try await Task.sleep(for: .seconds(delay)) } catch { return }; delay = min(30, delay * 2)
        }
    }
    #if DEBUG
    static func sample(context: Any? = nil) -> ComputerLink { let link = ComputerLink(); link.paired = true; return link }
    #endif
}
