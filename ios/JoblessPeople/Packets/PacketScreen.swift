import SwiftUI
import UIKit

/// Finalized packets and manual application outcomes on the original painted Jobs surface.
struct PacketScreen: View {
    let model: PacketModel
    @Binding var tab: PacketTab
    var onPacket: (String) -> Void
    var onRun: (String) -> Void
    var onPair: () -> Void
    @State private var leaving: PacketTab?
    @State private var swipe = JobsPagerSwipe()
    @GestureState private var swipeHeld = false
    @FocusState private var searching: Bool
    @Environment(\.designScale) private var scale
    @Environment(\.daylight) private var daylight
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.applicationSettings) private var settings
    private var listTop: CGFloat { JobsMetrics.tabsBottom + 22 }
    private func height(_ tab: PacketTab) -> CGFloat { listTop + 175 + CGFloat(model.dayGroups(tab).count) * 75 + CGFloat(model.matching(tab).count) * JobsMetrics.tallRowHeight + JobsScreen.pinnedRoom }
    var body: some View {
        if !model.paired && model.snapshot == nil {
            EmptySection(label: "Not paired yet", title: "Jobs", headline: "Jobs run on your computer", how: "Pair it in Settings.", button: "Pair your computer", active: .jobs, action: onPair)
        } else {
            SectionFrame(label: nil, title: "Jobs", active: .jobs, band: .jobs, height: PacketTab.allCases.map(height).max() ?? height(tab)) {
                ZStack(alignment: .topLeading) {
                    SearchLine(query: Bindable(model).query, focused: $searching, prompt: "Search jobs")
                        .place(JobsMetrics.margin, JobsMetrics.searchY - (NotesMetrics.tapHeight - TextStyle.body.spec.lineHeight) / 2, scale)
                    ArtImage(art: .divider(3)).place(JobsMetrics.margin, JobsMetrics.searchDividerY, scale)
                    JobsPager(tab: $tab, leaving: $leaving, needsYou: false, top: SceneBand.jobs.height - SectionMetrics.labelY, height: height, swipe: swipe) { selected, _ in
                        pane(selected).place(JobsMetrics.margin, listTop, scale)
                    }
                }
            }
            .overlay(alignment: .topLeading) { pinned }
            .simultaneousGesture(DragGesture(minimumDistance: scale(PageMotionMetrics.minimumDistance), coordinateSpace: .global)
                .updating($swipeHeld) { _, held, _ in held = true }
                .onChanged { swipe.follow($0) }.onEnded { swipe.end($0) })
            .onChange(of: swipeHeld) { _, held in if !held { swipe.cancel() } }
        }
    }
    private func pane(_ selected: PacketTab) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(model.connectionWords).textStyle(.callout).foregroundStyle(daylight.color(.textMuted)).lineLimit(2)
            if let run = model.activeRun {
                QuietButton(title: run.line ?? run.stage?.capitalized ?? "Search in progress") { onRun(run.id) }
                    .padding(.top, scale(6))
            } else if let run = model.runs.first {
                QuietButton(title: "Last run · \(run.words)") { onRun(run.id) }.padding(.top, scale(6))
            } else {
                Text("Your reviewed jobs and application history.").textStyle(.callout).foregroundStyle(daylight.color(.textMuted)).padding(.top, scale(6))
            }
            if let notice = model.notice { Text(notice).textStyle(.callout).foregroundStyle(daylight.color(.error)).fixedSize(horizontal: false, vertical: true).padding(.top, scale(6)) }
            Text(listExplanation(selected)).textStyle(.callout).foregroundStyle(daylight.color(.textMuted)).fixedSize(horizontal: false, vertical: true).padding(.top, scale(12))
            Text("\(model.matching(selected).count) \(model.matching(selected).count == 1 ? "job" : "jobs")").textStyle(.headline).padding(.top, scale(22)).padding(.bottom, scale(8))
            ForEach(model.dayGroups(selected)) { group in
                Text(group.title).textStyle(.callout).foregroundStyle(daylight.color(.textMuted)).padding(.top, scale(18)).padding(.bottom, scale(10))
                ForEach(Array(group.packets.enumerated()), id: \.element.id) { place, packet in
                    JobRow(company: packet.company, role: packet.role, third: model.rowWords(packet, tab: selected), right: .none, divider: place % 3 + 1, onOpen: { onPacket(packet.id) })
                }
            }
            if model.matching(selected).isEmpty {
                Text(model.query.isEmpty ? emptyMessage(selected) : "No jobs match this search.").textStyle(.body).foregroundStyle(daylight.color(.textMuted)).padding(.top, scale(16))
            }
        }
        .frame(width: scale(JobsMetrics.width), alignment: .leading)
        .foregroundStyle(daylight.color(.text))
    }
    private func emptyMessage(_ tab: PacketTab) -> String {
        switch tab {
        case .jobs: "No finalized jobs yet. Search and preparation progress appear in the current run."
        case .applied: "No submitted applications recorded yet."
        case .rejection: "No rejections recorded."
        case .interview: "No interviews recorded yet."
        case .acceptance: "No offers or acceptances recorded yet."
        case .withdrawn: "No withdrawn applications."
        }
    }
    private func listExplanation(_ tab: PacketTab) -> String {
        switch tab {
        case .jobs: "Finalized résumé and cover letter pairs. Read both and check eligibility, then apply yourself."
        case .applied: "Applications you recorded as submitted. Move them when you receive an outcome."
        case .rejection: "Applications you marked as rejected."
        case .interview: "Applications with an interview you recorded."
        case .acceptance: "Offers or acceptances you recorded."
        case .withdrawn: "Applications you withdrew yourself. Kept for your records."
        }
    }
    private var pinned: some View {
        ZStack(alignment: .topLeading) {
            PaperGround(.surface).mask { LinearGradient(colors: [.clear, .black], startPoint: .top, endPoint: .bottom) }
                .frame(width: scale(DesignScale.designWidth), height: scale(JobsMetrics.pinnedFade))
                .offset(y: scale.fromBottom(JobsMetrics.pinnedTop - JobsMetrics.pinnedFade))
            PaperGround(.surface).frame(width: scale(DesignScale.designWidth), height: scale(DesignScale.designHeight - JobsMetrics.pinnedTop)).offset(y: scale.fromBottom(JobsMetrics.pinnedTop)).allowsHitTesting(false)
            MainButton(title: model.startTitle) {
                if let run = model.activeRun { onRun(run.id) } else if !model.startPending { model.start() }
            }
            .offset(x: scale(JobsMetrics.margin), y: scale.fromBottom(JobsMetrics.pinnedTop))
            HStack { Spacer(); QuietButton(title: "Settings", action: settings) }
                .padding(.horizontal, scale(24))
                .frame(width: scale(DesignScale.designWidth), height: scale.screenHeight, alignment: .bottom)
        }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading).ignoresSafeArea()
    }
}

struct PacketDetailPage: View {
    let id: String
    let model: PacketModel
    var onFile: (String, String, Bool) -> Void
    var onBack: () -> Void
    @State private var remember = false
    @State private var pendingStatus: String?
    @State private var sharing: [URL] = []
    @State private var waitingToShare = false
    @Environment(\.designScale) private var scale
    @Environment(\.daylight) private var daylight
    @Environment(\.openURL) private var openURL
    var body: some View {
        if let packet = model.packet(id) {
            JobPageFrame(title: packet.company, under: packet.role, state: packet.isApplied ? "Applied" : nil, bottomRoom: 60, onBack: onBack) {
                VStack(alignment: .leading, spacing: scale(18)) {
                    Text(model.stateWords(packet)).textStyle(.title2)
                    Text(packet.listedAt.flatMap(RelayMessage.date).map { "Listed " + $0.formatted(date: .complete, time: .shortened) } ?? "Listing date not recorded").textStyle(.callout).foregroundStyle(daylight.color(.textMuted))
                    if let finalized = packet.finalizedAt.flatMap(RelayMessage.date) { Text("Documents finalized " + finalized.formatted(date: .complete, time: .shortened)).textStyle(.callout).foregroundStyle(daylight.color(.textMuted)) }
                    if let location = packet.location { Text(location).textStyle(.callout).foregroundStyle(daylight.color(.textMuted)) }
                    Text(packet.notes.isEmpty ? "No additional review notes." : packet.notes).textStyle(.body).fixedSize(horizontal: false, vertical: true)
                    if let verified = packet.posting?.verifiedAt.flatMap(RelayMessage.date) {
                        Text("Posting checked \(verified.formatted(date: .abbreviated, time: .shortened))").textStyle(.callout).foregroundStyle(daylight.color(.textMuted))
                    }
                    if packet.isReviewed && !model.usable(packet) { Text("This posting check has expired. Recheck it before using these documents.").textStyle(.body).foregroundStyle(daylight.color(.warning)) }
                    BrushDivider(index: 1)
                    Text("Your documents").textStyle(.headline)
                    ForEach(packet.assets) { asset in
                        QuietButton(title: asset.kind == "resume" ? "View résumé" : "View cover letter") { model.open(asset, packet: packet); onFile(packet.id, asset.id, false) }
                    }
                    if packet.assets.isEmpty { Text(packet.isApplied ? "Current documents are unavailable. Any saved application copies appear below." : "Documents are not ready for this job.").textStyle(.body).foregroundStyle(daylight.color(.textMuted)) }
                    if model.usable(packet) {
                        QuietButton(title: "Save or share both PDFs") {
                            waitingToShare = true
                            for asset in packet.assets { model.open(asset, packet: packet) }
                            shareBoth(packet)
                        }
                        if waitingToShare { Text("Downloading the reviewed PDFs…").textStyle(.callout).foregroundStyle(daylight.color(.textMuted)) }
                    }
                    if let applied = packet.appliedAssets, !applied.isEmpty {
                        Text("Documents used when applied").textStyle(.headline)
                        Text("Historical copies tied to your recorded application. These are not current approval for a new application.").textStyle(.callout).foregroundStyle(daylight.color(.textMuted))
                        ForEach(applied) { asset in
                            QuietButton(title: asset.kind == "resume" ? "View submitted résumé" : "View submitted cover letter") { model.open(asset, packet: packet, historical: true); onFile(packet.id, asset.id, true) }
                        }
                    }
                    if model.usable(packet), !packet.ownerApproved {
                        SoftButton(title: "I checked both documents") { model.approve(packet) }
                        Text("Only confirm after reading both PDFs. This approves this version, not a changed future version.").textStyle(.callout).foregroundStyle(daylight.color(.textMuted))
                    }
                    QuietButton(title: "Open employer's job page") { if let url = Self.postingURL(packet.url) { openURL(url) } }
                    Text("Save the PDFs to Files, then attach them in the employer's application page (Safari, or Chrome on your laptop). You complete and submit the application yourself.").textStyle(.body).foregroundStyle(daylight.color(.textMuted))
                    BrushDivider(index: 2)
                    Text("My application").textStyle(.headline)
                    if let at = packet.tracking.appliedAt.flatMap(RelayMessage.date) { Text("Applied " + at.formatted(date: .complete, time: .shortened)).textStyle(.callout).foregroundStyle(daylight.color(.textMuted)) }
                    if let revision = packet.tracking.appliedRevision, revision != packet.revision { Text("Your applied record refers to an earlier document version.").textStyle(.callout).foregroundStyle(daylight.color(.warning)) }
                    NoteField(text: Binding(get: { model.note(packet) }, set: { model.setDraft($0, packet: packet) }), remember: $remember, id: packet.id, hint: "My notes, application date, next step…", focusesAtOnce: false, remembers: false)
                    if model.draftConflicts(packet) {
                        Text("The computer's note changed while you were editing. Both versions are kept.").textStyle(.body).foregroundStyle(daylight.color(.warning))
                        Text("Computer: " + packet.tracking.note).textStyle(.callout).foregroundStyle(daylight.color(.textMuted))
                        QuietButton(title: "Use the computer's note") { model.useComputerNote(packet) }
                        QuietButton(title: "Keep my draft for this version") { model.rebaseDraft(packet) }
                    }
                    QuietButton(title: "Save my note") { model.track(packet) }
                    ForEach(["not_applied", "applied_by_owner", "rejected", "interview", "offer", "withdrawn"], id: \.self) { status in
                        QuietButton(title: (packet.tracking.status == status ? "✓ " : "") + (status == "not_applied" ? "Jobs" : status == "offer" ? "Acceptance / offer" : MobilePacket.trackingTitle(status))) { pendingStatus = status }
                    }
                    if let status = pendingStatus {
                        Text(status == "applied_by_owner" ? "Confirm that you submitted this application yourself." : "Change your tracking status to \(MobilePacket.trackingTitle(status))?").textStyle(.body)
                        HStack { QuietButton(title: "Keep") { pendingStatus = nil }; QuietButton(title: "Confirm") { model.track(packet, status: status); pendingStatus = nil } }
                    }
                    if let notice = model.notice { Text(notice).textStyle(.callout).foregroundStyle(daylight.color(.error)) }
                }.foregroundStyle(daylight.color(.text)).padding(.horizontal, scale(JobsMetrics.margin))
            }
            .onChange(of: model.files) { _, _ in if waitingToShare { shareBoth(packet) } }
            .sheet(isPresented: Binding(get: { !sharing.isEmpty }, set: { if !$0 { sharing = [] } })) { PacketShare(items: sharing) }
        } else { JobPageFrame(title: "Job unavailable", onBack: onBack) { Text("Refresh the list to see current packets.").textStyle(.body).padding(.horizontal, scale(JobsMetrics.margin)) } }
    }
    private func shareBoth(_ packet: MobilePacket) {
        guard waitingToShare else { return }
        if packet.assets.contains(where: { if case .failed = model.file($0) { return true }; return false }) { waitingToShare = false; return }
        let urls = packet.assets.compactMap { try? model.shareURL($0, packet: packet) }
        if urls.count == 2 { waitingToShare = false; sharing = urls }
    }
    static func postingURL(_ value: String) -> URL? {
        guard let url = URL(string: value), url.scheme == "https", url.host != nil, url.user == nil, url.password == nil else { return nil }; return url
    }
}

struct PacketRunPage: View {
    let id: String
    let model: PacketModel
    var onBack: () -> Void
    @Environment(\.designScale) private var scale
    @Environment(\.daylight) private var daylight
    var body: some View {
        JobPageFrame(title: "Today's search", under: model.runs.first(where: { $0.id == id })?.words ?? "Waiting for your computer", bottomRoom: 60, onBack: onBack) {
            VStack(alignment: .leading, spacing: scale(18)) {
                if let run = model.runs.first(where: { $0.id == id }) {
                    Text(run.line ?? run.stage?.capitalized ?? run.words).textStyle(.title2)
                    Text(model.connectionWords).textStyle(.callout).foregroundStyle(daylight.color(.textMuted))
                    JobSteps(steps: (run.events ?? []).map { event in
                        JobSheetData.Step(words: [event.workerLabel ?? event.stage?.capitalized, event.line].compactMap { $0 }.joined(separator: " · "), command: nil, at: event.at.flatMap(RelayMessage.date), state: event.state == "completed" ? .done : (event.state == "running" ? .now : .waiting))
                    }, id: run.id, calendar: .autoupdatingCurrent)
                    if ["running", "queued", "recovering"].contains(run.status) { QuietButton(title: "Pause after this step") { model.control("pause", run: run) } }
                    if run.status == "paused" { QuietButton(title: "Resume search") { model.control("resume", run: run) } }
                    if ["failed", "interrupted", "needs_owner"].contains(run.status) { QuietButton(title: "Retry unfinished work") { model.control("retry", run: run) } }
                    if run.isActive || run.status == "interrupted" { SoftButton(title: "Cancel this run") { model.control("cancel", run: run) } }
                    Text("Work continues on your Mac when you close the phone. Updates here show recorded work, not an estimate of hiring success.").textStyle(.callout).foregroundStyle(daylight.color(.textMuted))
                    if let notice = model.notice { Text(notice).textStyle(.callout).foregroundStyle(daylight.color(.error)) }
                } else { Text("Syncing the current run…").textStyle(.body) }
            }.foregroundStyle(daylight.color(.text)).padding(.horizontal, scale(JobsMetrics.margin))
        }
    }
}

struct PacketFilePage: View {
    let packetId: String
    let assetId: String
    var historical = false
    let model: PacketModel
    var onBack: () -> Void
    @State private var sharing: URL?
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale
    var body: some View {
        if let packet = model.packet(packetId), let asset = (historical ? packet.appliedAssets ?? [] : packet.assets).first(where: { $0.id == assetId }) {
            let pdf: URL? = { if case .ready(let url) = model.file(asset) { return url }; return nil }()
            JobPageFrame(title: asset.kind == "resume" ? "Résumé" : "Cover letter", under: packet.company, scrolls: pdf == nil, onBack: onBack) {
                if let pdf {
                    VStack(spacing: 0) {
                        if historical {
                            Text("Historical application document").textStyle(.callout).foregroundStyle(daylight.color(.textMuted)).padding(.vertical, scale(10))
                        } else {
                            QuietButton(title: "Save or share PDF") { sharing = try? model.shareURL(asset, packet: packet) }
                                .padding(.vertical, scale(10))
                        }
                        PaperPages(url: pdf, paper: daylight.hex(.paper), scrim: daylight.hex(.scrim))
                    }
                } else {
                    VStack(alignment: .leading, spacing: scale(14)) {
                        if case .failed(let why) = model.file(asset) {
                            Text(why).textStyle(.body).foregroundStyle(daylight.color(.error))
                            QuietButton(title: "Try again") { model.open(asset, packet: packet, historical: historical) }
                        } else { Text("Asking your computer for it…").textStyle(.body) }
                    }.padding(.horizontal, scale(JobsMetrics.margin))
                }
            }.sheet(isPresented: Binding(get: { sharing != nil }, set: { if !$0 { sharing = nil } })) {
                if let sharing { PacketShare(items: [sharing]) }
            }
        } else { JobPageFrame(title: "Document changed", onBack: onBack) { Text("Return to the job and open its current document.").textStyle(.body).padding(.horizontal, scale(JobsMetrics.margin)) } }
    }
}
private struct PacketShare: UIViewControllerRepresentable {
    var items: [URL]
    func makeUIViewController(context: Context) -> UIActivityViewController { UIActivityViewController(activityItems: items, applicationActivities: nil) }
    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}
