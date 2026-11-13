import SwiftUI
import SwiftData

@main struct JoblessPeopleApp: App {
    @State private var computer: ComputerLink
    @State private var jobs: JobsModel
    @State private var packets: PacketModel
    private let container: ModelContainer
    init() {
        do {
            let store = try AppStore.container()
            let link = ComputerLink()
            let model = JobsModel(context: store.mainContext, computer: link, memory: .standard)
            link.pending = { [weak model] in model?.outbox ?? [] }
            container = store; _computer = State(initialValue: link); _jobs = State(initialValue: model); _packets = State(initialValue: PacketModel(computer: link))
        } catch { fatalError("The application store could not open: \(error)") }
    }
    var body: some Scene { WindowGroup { JobsRoot(computer: computer, jobs: jobs, packets: packets).modelContainer(container) } }
}

enum AppStore {
    static func container(inMemory: Bool = false) throws -> ModelContainer {
        try ModelContainer(for: JobsRecord.self, JobSheet.self, configurations: ModelConfiguration(isStoredInMemoryOnly: inMemory))
    }
}
struct JobsRoot: View {
    let computer: ComputerLink
    let jobs: JobsModel
    let packets: PacketModel
    @State private var tab = PacketTab.jobs
    @State private var pages: [Page] = []
    @State private var settings = false
    @State private var pairingInvitation: PairingInvitation?
    @State private var look = LookClock(schedule: { date in
        let calendar = Calendar.autoupdatingCurrent
        guard let place = ZoneTable.shipped.place(of: calendar.timeZone.identifier) else { return .placeholder }
        return LookSchedule.of(date, at: place, calendar: calendar)
    })
    @Environment(\.scenePhase) private var phase
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    enum Page: Hashable { case packet(String), run(String), file(String, String, Bool) }
    var body: some View {
        ScreenFrame(daylight: look.daylight) {
            ZStack {
                PacketScreen(model: packets, tab: $tab, onPacket: { open(.packet($0)) }, onRun: { open(.run($0)) }, onPair: { settings = true })
                ForEach(Array(pages.enumerated()), id: \.offset) { place, page in
                    Group {
                        switch page {
                        case .packet(let id): PacketDetailPage(id: id, model: packets, onFile: { packet, asset, historical in open(.file(packet, asset, historical)) }, onBack: close)
                        case .run(let id): PacketRunPage(id: id, model: packets, onBack: close)
                        case .file(let packet, let asset, let historical): PacketFilePage(packetId: packet, assetId: asset, historical: historical, model: packets, onBack: close)
                        }
                    }
                    .transition(MotionToken.transition(.move(edge: .trailing), reduceMotion: reduceMotion))
                    .zIndex(Double(place + 1))
                }
                if settings { PairingPage(computer: computer, onBack: { settings = false; pairingInvitation = nil }, onAnswers: {}, onPaired: { packets.resetForPairing(); pairingInvitation = nil }, showsAnswers: false, invitation: pairingInvitation) }
            }
            .environment(\.applicationSettings, { settings = true })
        }
        .task { await look.run() }
        .task {
            while !Task.isCancelled {
                if phase == .active { packets.expireRequests(); packets.refresh() }
                do { try await Task.sleep(for: .seconds(4)) } catch { return }
            }
        }
        .onChange(of: phase, initial: true) { _, phase in computer.activate(phase == .active); if phase == .active { look.refresh(); packets.refresh() } }
        .onChange(of: computer.online) { _, online in if online { packets.refresh() } }
        .onOpenURL { url in
            guard let invitation = PairingInvitation(url: url) else { packets.notice = "That pairing link is not valid. Open Settings to pair manually."; return }
            pairingInvitation = invitation; settings = true
        }
    }
    private func open(_ value: Page) { withAnimation(MotionToken.push.animation(reduceMotion: reduceMotion)) { pages.append(value) } }
    private func close() { withAnimation(MotionToken.leave.animation(reduceMotion: reduceMotion)) { _ = pages.popLast() } }
}

struct PairingPage: View {
    let computer: ComputerLink
    var onBack: () -> Void
    var onAnswers: () -> Void
    var onPaired: () -> Void
    var showsAnswers = true
    var invitation: PairingInvitation?
    @State private var address = ""
    @State private var code = ""
    @State private var problem: String?
    @FocusState private var addressFocused: Bool
    @Environment(\.designScale) private var scale
    @Environment(\.daylight) private var daylight
    var body: some View {
        JobPageFrame(title: "Your computer", onBack: onBack) {
            VStack(alignment: .leading, spacing: scale(24)) {
                Text(computer.paired ? (computer.online ? "Computer on" : "Computer off") : "Pair your computer").textStyle(.title2)
                BrushField(label: "Relay address", hint: "https://…", text: $address, line: 1, isFocused: $addressFocused)
                    .textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.URL)
                VStack(alignment: .leading) {
                    Text("Pairing code").textStyle(.label).foregroundStyle(daylight.color(.textMuted))
                    SecureField("Code from your Mac", text: $code).textStyle(.body).textInputAutocapitalization(.never).autocorrectionDisabled()
                    ArtImage(art: .fieldLine(2))
                }
                if invitation != nil {
                    Text("Pairing details received. Check the relay address, then tap Pair.").textStyle(.callout).foregroundStyle(daylight.color(.textMuted))
                }
                MainButton(title: "Pair") {
                    do { try computer.configure(address: address, code: code); onPaired(); code = ""; onBack() }
                    catch { problem = "Check the relay address and pairing code." }
                }
                if let problem { Text(problem).textStyle(.body).foregroundStyle(daylight.color(.error)) }
                if showsAnswers { QuietButton(title: "Your answers", action: onAnswers) }
            }
            .foregroundStyle(daylight.color(.text))
            .padding(.horizontal, scale(JobsMetrics.margin))
        }.onAppear { prefill() }
            .onChange(of: invitation) { _, _ in prefill() }
    }
    private func prefill() { address = invitation?.relay ?? computer.relayAddress; code = invitation?.code ?? ""; problem = nil }
}
