import Foundation
import SwiftData
import Testing
import UIKit
@testable import JoblessPeople

@MainActor struct ApplicationTests {
    private func make() throws -> (ModelContainer, JobsModel, UserDefaults) {
        let container = try AppStore.container(inMemory: true)
        let defaults = try #require(UserDefaults(suiteName: UUID().uuidString))
        let model = JobsModel(context: container.mainContext, computer: .sample(), memory: defaults)
        model.take(.jobs(JobsList(at: .now, epoch: 42, jobs: [JobsList.Job(num: 1, company: "Acme", role: "Analyst")])))
        return (container, model, defaults)
    }
    @Test func originalTabsAndStates() {
        #expect(JobsTab.allCases.map(\.title) == ["New", "In progress", "Ready", "Applied"])
        #expect(JobState.check.tab == .ready)
        #expect(JobState.robot.tab == .inProgress)
    }
    @Test func actionIDsAndEpochAreDurable() throws {
        let (container, model, defaults) = try make()
        for _ in 0..<200 { model.drop(1) }
        #expect(Set(model.outbox.map(\.id)).count == 200)
        #expect(model.outbox.allSatisfy { $0.epoch == 42 && $0.message["epoch"] as? Int == 42 })
        let restored = JobsModel(context: container.mainContext, computer: .sample(), memory: defaults)
        #expect(restored.outbox == model.outbox)
    }
    @Test func epochResetClearsOldActionsAndSheets() throws {
        let (container, model, _) = try make()
        defer { withExtendedLifetime(container) {} }
        model.drop(1)
        model.take(.sheet(JobSheetData(num: 1, hash: "old")))
        model.take(.jobs(JobsList(at: .now, epoch: 43, jobs: [])))
        #expect(model.outbox.isEmpty)
        #expect(model.sheets.isEmpty)
    }
    @Test func nonApplicationMessagesAreIgnored() throws {
        #expect(try RelayMessage(data: Data(#"{"type":"request","words":"anything"}"#.utf8)) == nil)
        #expect(try RelayMessage(data: Data(#"{"type":"copy","zip":"anything"}"#.utf8)) == nil)
    }
    @Test func pairingStillMatchesMac() {
        let secret = Data(0..<15)
        #expect(PairingCode.secret(from: PairingCode.text(of: secret)) == secret)
        #expect(RelayKeys(secret: secret).room == "024a1643928d682762cb4a6f091cf0446e14c84ae8c9dfb2d83cc844d9ef240c")
    }
    @Test func originalFontsAndBrushAssetsAreBundled() throws {
        TypeSpec.warmFonts(factor: 1)
        #expect(UIFont(name: "Marcellus-Regular", size: 20) != nil)
        #expect(UIImage(named: Art.jobsTab(1).assetName(for: .morning)) != nil)
        #expect(UIImage(named: Art.paintingWide.assetName(for: .evening)) != nil)
    }
    private var resumePath: String { "data/jobs/1/resume.pdf" }

    private func documentList(_ hash: String) -> JobsList {
        JobsList(at: .now, epoch: 42, jobs: [JobsList.Job(num: 1, company: "Acme", role: "Analyst", resume: resumePath, sheet: hash)])
    }

    @Test func unchangedReviewKeepsOfflineDocumentCache() throws {
        let container = try AppStore.container(inMemory: true)
        let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: folder) }
        let cache = JobFiles(folder: folder)
        let model = JobsModel(context: container.mainContext, computer: nil, cache: cache)
        model.take(.jobs(documentList("a")))
        let old = try cache.keep(Data("unchanged".utf8), for: resumePath)
        model.open(resumePath)
        model.take(.jobs(documentList("a")))
        #expect(model.file(resumePath) == .ready(old))
        #expect(try Data(contentsOf: old) == Data("unchanged".utf8))
    }

    @Test func changedListDropsOldInFlightResponseAndRefreshesOpenDocument() throws {
        let container = try AppStore.container(inMemory: true)
        let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: folder) }
        let cache = JobFiles(folder: folder)
        var requests: [RelayMessage] = []
        let model = JobsModel(context: container.mainContext, computer: nil, cache: cache, fileSender: { requests.append($0) })
        model.take(.jobs(documentList("a")))
        _ = try cache.keep(Data("old cache".utf8), for: resumePath)
        model.open(resumePath)
        let oldID = try #require(requests.last?.object["id"] as? String)
        model.take(.jobs(documentList("b")))
        let newID = try #require(requests.last?.object["id"] as? String)
        #expect(oldID != newID)
        #expect(model.file(resumePath) == .asking)
        #expect(cache.cached(resumePath) == nil)
        model.take(.fileBack(.init(id: oldID, path: resumePath, name: nil, kind: nil, data: Data("old response".utf8), error: nil)))
        #expect(model.file(resumePath) == .asking)
        #expect(cache.cached(resumePath) == nil)
        model.take(.fileBack(.init(id: newID, path: resumePath, name: nil, kind: nil, data: Data("new response".utf8), error: nil)))
        let url = try #require(cache.cached(resumePath))
        #expect(model.file(resumePath) == .ready(url))
        #expect(try Data(contentsOf: url) == Data("new response".utf8))
    }

    @Test func changedSheetClearsFreshMarkerAndFetchesSamePathAgain() throws {
        let container = try AppStore.container(inMemory: true)
        let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: folder) }
        let cache = JobFiles(folder: folder)
        var requests: [RelayMessage] = []
        let model = JobsModel(context: container.mainContext, computer: nil, cache: cache, fileSender: { requests.append($0) })
        model.take(.jobs(documentList("a")))
        model.take(.sheet(JobSheetData(num: 1, hash: "a", resume: resumePath)))
        model.open(resumePath)
        let firstID = try #require(requests.last?.object["id"] as? String)
        model.take(.fileBack(.init(id: firstID, path: resumePath, name: nil, kind: nil, data: Data("first".utf8), error: nil)))
        model.open(resumePath)
        #expect(requests.count == 1)
        model.take(.sheet(JobSheetData(num: 1, hash: "b", resume: resumePath)))
        #expect(requests.count == 2)
        #expect(cache.cached(resumePath) == nil)
        #expect(model.file(resumePath) == .asking)
        model.take(.fileBack(.init(id: firstID, path: resumePath, name: nil, kind: nil, data: Data("stale duplicate".utf8), error: nil)))
        #expect(model.file(resumePath) == .asking)
    }

}
