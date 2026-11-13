import Foundation
import Observation
import SwiftData
import os

/// Jobs (protocol v8, `docs/relay-protocol.md` §5): every job as the computer last said, and the taps on
/// their way. The computer keeps each job's state and runs the agents; the phone shows it and sends acts.
/// An act goes at once when the computer is on, else waits here (the outbox) and goes, in the order they
/// were made, once it is back. Either way the job moves at once, as if the computer had heard.
@Observable
final class JobsModel {
    /// A file a job names, as the phone has it.
    enum FileState: Equatable, Sendable {
        case asking
        case ready(URL)
        case failed(String)
    }

    /// A note being written on a job, not sent yet: on one answer (by the row's id) or on the whole
    /// application (`whole`).
    struct Draft: Codable, Equatable, Sendable {
        var text: String
        var remember: Bool
    }

    /// The key of the note on the whole application.
    static let whole = ""
    static let notPaired = "Pair your computer in Settings first."
    /// The most a note can be.
    static let longest = 4000
    static let tooLong = "That note is too long. Keep it under 4,000 characters."
    /// What the phone keeps besides the list and the sheets.
    static let phoneKey = "jobs.phone"
    /// An act the computer never answers is given up after this long.
    static let giveUpAfter: TimeInterval = 7 * 24 * 3600
    /// The "Sending to … Undo" line stays this long after Send.
    static let undoLineFor: TimeInterval = 5

    /// The list as the computer last sent it.
    private(set) var list: JobsList? { didSet { worked = Worked() } }
    /// Each job's newest sheet.
    private(set) var sheets: [Int: JobSheetData] = [:]
    /// Your answers, as the computer last sent them, with his changes on their way.
    private(set) var answers: YourAnswers?
    /// When "6 ready to check" comes each day (Settings → Your computer).
    private(set) var readyAt = JobsModel.readyPlaceholder
    /// The live line of each job being worked on, this run.
    private(set) var lines: [Int: String] = [:]
    /// The acts not answered yet, oldest first.
    private(set) var outbox: [JobAct] = [] { didSet { worked = Worked() } }
    /// The notes being written, by job, then by the answer's row id (or `whole`).
    private(set) var drafts: [Int: [String: Draft]] = [:]
    /// Now, typed on a Fixed answer and not sent yet: by job, then by the row's id.
    private(set) var typed: [Int: [String: Draft]] = [:]
    /// His answers to an answer ask, not sent yet: by the ask's id, then by the question's label.
    private(set) var answered: [String: [String: Draft]] = [:]
    /// An Undo that came too late: the job went at this time.
    private(set) var tooLate: [Int: Date] = [:]
    /// The last Send: its job and when, for the Undo line on the next job's page.
    private(set) var lastSend: (num: Int, at: Date)?
    /// The files asked for this run, by path.
    private(set) var files: [String: FileState] = [:]
    /// The New jobs already seen, for the overview's "3 new".
    private(set) var seenNew: Set<Int>?
    /// The store's numbering the jobs kept here belong to (protocol v9); none before the first v9 list.
    private(set) var epoch: Int?
    /// The jobs ticked on New. In memory only.
    private(set) var ticked: Set<Int> = []
    /// New's sections he opened; folded at launch. In memory only.
    private(set) var opened: Set<JobsSection.Kind> = []
    /// What's typed in Search jobs. In memory only.
    var query = ""
    /// What the last act said: why the computer refused it.
    var notice: String?

    /// Acts the computer took, kept moving their job until a list newer than their answer comes: id → when.
    @ObservationIgnored private var taken: [String: (act: JobAct, at: Date)] = [:] { didSet { worked = Worked() } }
    /// What the screens ask for many times a frame, worked out once for each list, outbox and taken acts.
    @ObservationIgnored private var worked = Worked()
    @ObservationIgnored private let context: ModelContext
    @ObservationIgnored private let memory: UserDefaults?
    @ObservationIgnored private let computer: ComputerLink?
    @ObservationIgnored private let fileSender: ((RelayMessage) throws -> Void)?
    @ObservationIgnored private let cache: JobFiles
    @ObservationIgnored let calendar: Calendar
    @ObservationIgnored private let clock: () -> Date
    /// The file asks on their way: id → path.
    @ObservationIgnored private var fileAsks: [String: String] = [:]
    /// Paths fetched fresh this run.
    @ObservationIgnored private var fresh: Set<String> = []
    /// Paths whose previous bytes no longer belong to the current review. Also prevents fallback
    /// to a disk copy if removal failed. A successfully fetched replacement clears the mark.
    @ObservationIgnored private var invalidatedFiles: Set<String> = []
    /// The acts kept while the computer was off, never posted: an Undo can still take back such a Send.
    @ObservationIgnored private var onlyHere: Set<String> = []
    /// The sheet hash asked for, by job: asked once for each on a connection.
    @ObservationIgnored private var asked: [Int: String] = [:]
    /// Answers deleted here, with where they stood, for Undo.
    @ObservationIgnored private var held: [String: (Int, YourAnswers.Item)] = [:]
    /// Called with the list before and after each new one: what the notifications look at.
    @ObservationIgnored var onList: ((JobsList?, JobsList) -> Void)?
    /// Called when Ready to check's time changes: the daily count is planned again.
    @ObservationIgnored var onReadyAt: (() -> Void)?
    private static let log = Logger(subsystem: "com.bamyani.appidea2", category: "jobs")

    /// What is kept in the phone's defaults. On this phone only, never synced: a tap belongs to the phone
    /// that made it.
    fileprivate struct Kept: Codable {
        var outbox: [JobAct] = []
        var drafts: [Int: [String: Draft]] = [:]
        var typed: [Int: [String: Draft]] = [:]
        var answered: [String: [String: Draft]]?
        var tooLate: [Int: Date] = [:]
        var answers: YourAnswers?
        var seenNew: [Int]?
        var readyMinutes: Int?
        var epoch: Int?
    }

    /// The jobs, each tab's sections and its folds, kept until the list, the outbox or the taken acts change.
    private struct Worked {
        struct Key: Hashable {
            let tab: JobsTab
            let search: String
            let day: Date
        }

        var jobs: [JobsList.Job]?
        var sections: [Key: [JobsSection]] = [:]
        var folds: [JobsTab: [(fold: JobsSection.Fold, count: Int)]] = [:]
    }

    init(
        context: ModelContext, computer: ComputerLink?, cache: JobFiles = JobFiles(),
        calendar: Calendar = .autoupdatingCurrent, clock: @escaping () -> Date = { .now },
        memory: UserDefaults? = nil, fileSender: ((RelayMessage) throws -> Void)? = nil
    ) {
        self.context = context
        self.memory = memory
        self.computer = computer
        self.cache = cache
        self.fileSender = fileSender
        self.calendar = calendar
        self.clock = clock
        if let data = memory?.data(forKey: Self.phoneKey), let kept = try? JSONDecoder().decode(Kept.self, from: data) {
            outbox = kept.outbox
            drafts = kept.drafts
            typed = kept.typed
            answered = kept.answered ?? [:]
            tooLate = kept.tooLate
            answers = kept.answers
            seenNew = kept.seenNew.map(Set.init)
            readyAt = kept.readyMinutes.map(WakeTime.init(minutesAfterMidnight:)) ?? Self.readyPlaceholder
            epoch = kept.epoch
        }
        let record = try? context.fetch(FetchDescriptor<JobsRecord>()).first
        list = record?.deck.flatMap { try? JSONDecoder().decode(JobsList.self, from: $0) }
        for kept in JobSheet.all(in: context) {
            if let sheet = try? JSONDecoder().decode(JobSheetData.self, from: kept.json) { sheets[kept.num] = sheet }
        }
        try? context.save()
        computer?.onJobs = { [weak self] in self?.take($0) }
        computer?.onConnect = { [weak self] in self?.unanswered() ?? [] }
    }

    /// A different paired computer must never inherit local applications or queued actions.
    func resetForPairing() {
        startOver(for: -1)
        epoch = nil; answers = nil; notice = nil
        keep()
    }

    /// The time now.
    var now: Date { clock() }

    var paired: Bool { computer?.paired ?? false }
    var online: Bool { computer?.online ?? false }

    /// The computer is paired and away: taps wait on the phone.
    var computerOff: Bool { paired && !online }

    // MARK: What shows

    /// Every job, each where the acts on their way put it.
    var jobs: [JobsList.Job] {
        // Both read first, so a view showing the jobs follows them.
        let list = list
        let outbox = outbox
        if let jobs = worked.jobs { return jobs }
        let jobs = moved(list, outbox)
        worked.jobs = jobs
        return jobs
    }

    private func moved(_ list: JobsList?, _ outbox: [JobAct]) -> [JobsList.Job] {
        guard let list else { return [] }
        let settled = taken.values.filter { item in list.at.map { $0 < item.at } ?? true }.map(\.act)
        let moving = (outbox + settled).sorted { $0.sent < $1.sent }
        guard !moving.isEmpty else { return list.jobs }
        return list.jobs.map { job in
            var job = job
            for act in moving where act.nums.contains(job.num) {
                if let state = act.moves(job) {
                    job.state = state
                    job.since = act.sent
                    if state == .line { job.line = Int.max }
                }
            }
            return job
        }
    }

    /// The job with this number, where the acts put it.
    func job(_ num: Int) -> JobsList.Job? { jobs.first { $0.num == num } }

    /// The sheet of a job, as the computer last sent it.
    func sheet(of num: Int) -> JobSheetData? { sheets[num] }

    /// A tab's sections, each in order; with a search, only the jobs it matches.
    func sections(of tab: JobsTab) -> [JobsSection] {
        let jobs = jobs
        let search = search
        let now = now
        // The order changes only with the day (what's closing, what's old).
        let key = Worked.Key(tab: tab, search: search, day: calendar.startOfDay(for: now))
        if let sections = worked.sections[key] { return sections }
        let sections = JobsSection.of(tab, jobs.filter(shown), today: now, calendar: calendar)
        worked.sections[key] = sections
        return sections
    }

    /// A tab's folded rows (Dropped, Closed) and how many each holds.
    func folds(of tab: JobsTab) -> [(fold: JobsSection.Fold, count: Int)] {
        let jobs = jobs
        if let folds = worked.folds[tab] { return folds }
        let folds = JobsSection.folds(of: tab, jobs)
        worked.folds[tab] = folds
        return folds
    }

    /// A folded list's jobs, newest first.
    func fold(_ fold: JobsSection.Fold) -> [JobsList.Job] { JobsSection.fold(fold, jobs) }

    /// Search: the sections of every tab with jobs that match, in tab order (Dropped and Closed left out).
    var results: [(tab: JobsTab, jobs: [JobsList.Job])] {
        JobsTab.allCases.compactMap { tab in
            let found = sections(of: tab).flatMap(\.jobs)
            return found.isEmpty ? nil : (tab, found)
        }
    }

    /// The search as typed, without the spaces around it.
    var search: String { query.trimmingCharacters(in: .whitespacesAndNewlines) }

    /// The job shows with the search typed.
    func shown(_ job: JobsList.Job) -> Bool { JobsSearch.matches(search, num: job.num, job.company, job.role) }

    /// Something in Needs you: the dab on the In progress tab.
    var needsYou: Bool { jobs.contains { $0.state.needsYou } }

    /// The newest rule's line on Ready, while it applies to ready jobs: "Your new rule applies to 3 ready
    /// ones" with Fix them.
    var ruleCount: Int {
        guard let rule = list?.rule else { return 0 }
        let ready = Set(jobs.filter { $0.state.tab == .ready }.map(\.num))
        return Set(rule.nums).intersection(ready).count
    }

    /// The live line of a working job: this run's newest, else the list's.
    func live(_ job: JobsList.Job) -> String? {
        guard job.state.working, job.state != .line, !computerOff else { return nil }
        return lines[job.num] ?? job.live
    }

    // MARK: New

    /// Opens a folded New section in place, or folds it back.
    func toggleOpen(_ kind: JobsSection.Kind) {
        guard kind.folds else { return }
        if opened.contains(kind) { opened.remove(kind) } else { opened.insert(kind) }
    }

    /// Ticks or unticks a job in New's two sections.
    func toggleTick(_ num: Int) {
        if ticked.contains(num) {
            ticked.remove(num)
        } else if let job = job(num), job.state.section?.ticks == true {
            ticked.insert(num)
        }
    }

    /// Select all: ticks every job of the section the search shows, or clears them when all are ticked.
    func selectAll(_ kind: JobsSection.Kind) {
        let nums = Set(sections(of: kind.tab).first { $0.kind == kind }?.jobs.map(\.num) ?? [])
        guard !nums.isEmpty else { return }
        if nums.isSubset(of: ticked) { ticked.subtract(nums) } else { ticked.formUnion(nums) }
    }

    /// The ticked jobs still in New, best first: what Prepare N takes.
    var tickedToPrepare: [JobsList.Job] {
        jobs.filter { ticked.contains($0.num) && $0.state.section?.ticks == true }.sorted(by: JobsSection.best)
    }

    /// Prepare N: the ticked jobs go in line.
    func prepareTicked() {
        let nums = tickedToPrepare.map(\.num)
        ticked.subtract(nums)
        prepare(nums)
    }

    /// Prepare, from a job's page or Prepare N.
    func prepare(_ nums: [Int]) {
        let nums = nums.filter { job($0)?.state.tab == .new }
        guard !nums.isEmpty else { return }
        queue(JobAct(id: newID(), sent: now, kind: .prepare, nums: nums))
    }

    /// Not for me: from New, Ready, a Stuck job or a working one. Its work is kept.
    func drop(_ num: Int) {
        ticked.remove(num)
        queue(JobAct(id: newID(), sent: now, kind: .drop, nums: [num]))
    }

    /// Put back, from Dropped or Closed: back to New.
    func putBack(_ num: Int) {
        guard let state = job(num)?.state, state == .dropped || state == .closed else { return }
        queue(JobAct(id: newID(), sent: now, kind: .putBack, nums: [num]))
    }

    // MARK: Ready, one at a time

    /// The job Ready opens after this one: the next in its order, else the first left; `nil` with none.
    func next(after num: Int) -> Int? {
        let order = sections(of: .ready).flatMap(\.jobs).map(\.num)
        guard let at = order.firstIndex(of: num) else { return order.first }
        let rest = order[(at + 1)...] + order[..<at]
        return rest.first
    }

    /// Confirm: To check → Ready to send, with what he typed into Now. Refused while a note is written.
    /// What he typed stays on his page until the sheet that holds it comes.
    func confirm(_ num: Int) {
        guard noteCount(num) == 0, job(num)?.state == .check else { return }
        var act = JobAct(id: newID(), sent: now, kind: .confirm, nums: [num])
        act.sheet = sheets[num]?.hash
        act.typed = typedValues(num)
        queue(act)
    }

    /// Send: the job goes to the computer to submit, and the Undo line shows. Refused while a note is written.
    func send(_ num: Int) {
        guard noteCount(num) == 0, job(num)?.state == .ready else { return }
        var act = JobAct(id: newID(), sent: now, kind: .send, nums: [num])
        act.sheet = sheets[num]?.hash
        act.typed = typedValues(num)
        typed[num] = nil
        lastSend = (num, now)
        tooLate[num] = nil
        queue(act)
    }

    /// Undo a Send, until the computer submits it. Too late, the job's page says when it went.
    func undo(_ num: Int) {
        guard job(num)?.state == .sending else { return }
        if lastSend?.num == num { lastSend = nil }
        // A Send the computer never had simply goes.
        if let at = outbox.firstIndex(where: { $0.kind == .send && $0.nums == [num] }),
            onlyHere.contains(outbox[at].id)
        {
            onlyHere.remove(outbox[at].id)
            outbox.remove(at: at)
            keep()
            return
        }
        queue(JobAct(id: newID(), sent: now, kind: .undo, nums: [num]))
    }

    /// The line over the buttons of the page opened after a Send (decisions §7, `look/full/undo`).
    enum SentLine: Equatable {
        /// "Sending to Lendora", with Undo.
        case sending(company: String)
        /// "Already sent to Lendora, at 2:14 PM": the Undo came too late.
        case sent(company: String, at: Date)
    }

    /// The line for the job just sent: Sending with Undo for a few seconds after Send, or once Undo came
    /// too late, when it went; `nil` once Undo took it back or the few seconds are up.
    func sentLine(after num: Int) -> SentLine? {
        guard let job = job(num) else { return nil }
        if let at = tooLate[num] { return .sent(company: job.company, at: at) }
        guard let last = lastSend, last.num == num, now.timeIntervalSince(last.at) < Self.undoLineFor,
            job.state == .sending
        else { return nil }
        return .sending(company: job.company)
    }

    /// When the Sending line goes, for the page to look again.
    func sentLineEnds(after num: Int) -> Date? {
        guard let last = lastSend, last.num == num else { return nil }
        return last.at.addingTimeInterval(Self.undoLineFor)
    }

    // MARK: Notes

    /// The note on an answer (its row id) or on the whole application (`whole`).
    func note(_ num: Int, _ row: String) -> Draft? { drafts[num]?[row] }

    /// Writes a note; an empty one goes.
    func write(_ num: Int, _ row: String, text: String, remember: Bool) {
        let words = String(text.prefix(Self.longest))
        if words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            drafts[num]?[row] = nil
        } else {
            drafts[num, default: [:]][row] = Draft(text: words, remember: remember)
        }
        if drafts[num]?.isEmpty == true { drafts[num] = nil }
        keep()
    }

    /// Remove, on a written note.
    func removeNote(_ num: Int, _ row: String) { write(num, row, text: "", remember: false) }

    /// The notes written on a job: Send back N notes.
    func noteCount(_ num: Int) -> Int {
        drafts[num]?.values.filter { !$0.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }.count ?? 0
    }

    /// Now, typed on a Fixed answer.
    func typedValue(_ num: Int, _ row: String) -> Draft? { typed[num]?[row] }

    /// Types into Now; the answer the computer sent back clears it.
    func type(_ num: Int, _ row: String, value: String, remember: Bool) {
        let fixed = sheets[num]?.question(row)?.answer
        if value == fixed && !remember {
            typed[num]?[row] = nil
        } else {
            typed[num, default: [:]][row] = Draft(text: String(value.prefix(Self.longest)), remember: remember)
        }
        if typed[num]?.isEmpty == true { typed[num] = nil }
        keep()
    }

    /// An option tapped on a list question: his answer at once, shown Fixed, and sent as `typed` with
    /// Confirm, Send or Send back (fixes-plan B1). The sheet's own answer tapped again takes it back.
    /// `settling` keeps the tap even when it is the sheet's own answer: it settles an Unsure guess.
    func choose(_ num: Int, _ row: String, option: String, settling: Bool = false) {
        if settling {
            typed[num, default: [:]][row] = Draft(text: option, remember: false)
            keep()
        } else {
            type(num, row, value: option, remember: false)
        }
    }

    /// The option he tapped on a list question, until it goes.
    func chosen(_ num: Int, _ row: String) -> String? {
        guard sheets[num]?.question(row)?.choices.isEmpty == false else { return nil }
        return typed[num]?[row]?.text
    }

    /// Send back N notes: every note on the job goes in one trip, with what he typed into Now.
    func sendBack(_ num: Int) {
        guard noteCount(num) > 0 else { return }
        let sheet = sheets[num]
        var act = JobAct(id: newID(), sent: now, kind: .sendBack, nums: [num])
        act.notes = (drafts[num] ?? [:]).sorted { $0.key < $1.key }.map { row, draft in
            JobAct.Note(
                label: row == Self.whole ? nil : sheet?.question(row)?.label ?? Self.label(of: row), text: draft.text,
                remember: draft.remember)
        }
        act.typed = typedValues(num)
        drafts[num] = nil
        typed[num] = nil
        queue(act)
    }

    /// Fix them: the ready jobs the newest rule applies to.
    func fixThem() {
        guard let rule = list?.rule else { return }
        let ready = Set(jobs.filter { $0.state.tab == .ready }.map(\.num))
        let nums = rule.nums.filter(ready.contains)
        guard !nums.isEmpty else { return }
        queue(JobAct(id: newID(), sent: now, kind: .fixThem, nums: nums))
    }

    private func typedValues(_ num: Int) -> [JobAct.Typed] {
        let sheet = sheets[num]
        return (typed[num] ?? [:]).sorted { $0.key < $1.key }.map { row, draft in
            JobAct.Typed(
                label: sheet?.question(row)?.label ?? Self.label(of: row), value: draft.text, remember: draft.remember)
        }
    }

    /// The label in a row id ("Why us?#0" → "Why us?").
    static func label(of row: String) -> String {
        guard let hash = row.lastIndex(of: "#") else { return row }
        return String(row[..<hash])
    }

    // MARK: Needs you

    /// Allow, with Remember this on his own sign-ins.
    func allow(_ num: Int, remember: Bool) {
        guard let job = job(num), job.state == .allow, let ask = job.ask else { return }
        var act = JobAct(id: newID(), sent: now, kind: .allow, nums: [num])
        act.ask = ask.id
        act.remember = remember && ask.remember
        queue(act)
    }

    /// Deny, with what to do instead.
    func deny(_ num: Int, instead: String?) {
        guard let job = job(num), job.state == .allow, let ask = job.ask else { return }
        var act = JobAct(id: newID(), sent: now, kind: .deny, nums: [num])
        act.ask = ask.id
        let words = instead?.trimmingCharacters(in: .whitespacesAndNewlines)
        act.instead = words?.isEmpty == false ? words.map { String($0.prefix(Self.longest)) } : nil
        queue(act)
    }

    /// I'm at my computer, on a robot check.
    func did(_ num: Int) {
        guard let job = job(num), job.state == .robot else { return }
        var act = JobAct(id: newID(), sent: now, kind: .did, nums: [num])
        act.ask = job.ask?.id
        queue(act)
    }

    /// His answer to a question of the job's answer ask, until it goes; until he answers, the agent's, or for
    /// a date four weeks out, as the agent would answer a start date.
    func answer(_ num: Int, _ label: String) -> Draft? {
        guard let ask = job(num)?.ask, let question = ask.questions.first(where: { $0.label == label }) else {
            return nil
        }
        if let draft = answered[ask.id]?[label] { return draft.text.isEmpty ? nil : draft }
        if let proposed = Self.proposal(question) { return Draft(text: proposed, remember: false) }
        guard question.isDate else { return nil }
        return Draft(text: WheelDate(weeks: 4, after: now, calendar: calendar).text, remember: false)
    }

    /// The agent's answer as the question takes it: one of its options, a day the wheel shows (its words or
    /// 2026-11-24), or words; `nil` when it's none of these.
    static func proposal(_ question: JobsList.Ask.Question) -> String? {
        guard let proposed = question.proposed else { return nil }
        if question.isDate {
            let iso = proposed.split(separator: "-").compactMap { Int($0) }
            return WheelDate(text: proposed)?.text
                ?? (iso.count == 3 && iso[0] > 999 ? WheelDate(year: iso[0], month: iso[1], day: iso[2]).text : nil)
        }
        guard !question.options.isEmpty else { return proposed }
        return question.options.first { $0.caseInsensitiveCompare(proposed) == .orderedSame }
    }

    /// Writes his answer to a question of the job's answer ask; an empty one takes it back, and one emptied
    /// over the agent's answer stays empty.
    func answer(_ num: Int, _ label: String, value: String, remember: Bool) {
        guard let ask = job(num)?.ask, let question = ask.questions.first(where: { $0.label == label }) else { return }
        let text = String(value.prefix(Self.longest))
        let emptied = Self.proposal(question) == nil ? nil : Draft(text: "", remember: remember)
        answered[ask.id, default: [:]][label] =
            text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            ? emptied : Draft(text: text, remember: remember)
        if answered[ask.id]?.isEmpty == true { answered[ask.id] = nil }
        keep()
    }

    /// Send answer: every answer goes in one trip. With a required question still empty nothing goes, and
    /// its place in the ask comes back so its page opens.
    @discardableResult func sendAnswers(_ num: Int) -> Int? {
        guard let job = job(num), job.state == .answer, let ask = job.ask, !ask.questions.isEmpty else { return nil }
        let given = ask.questions.map { answer(num, $0.label) }
        if let empty = ask.questions.indices.first(where: { ask.questions[$0].required && given[$0] == nil }) {
            return empty
        }
        var act = JobAct(id: newID(), sent: now, kind: .answered, nums: [num])
        act.ask = ask.id
        act.typed = zip(ask.questions, given).compactMap { question, draft in
            draft.map { JobAct.Typed(label: question.label, value: $0.text, remember: $0.remember) }
        }
        answered[ask.id] = nil
        queue(act)
        return nil
    }

    /// Try again, on a Stuck job.
    func retry(_ num: Int) {
        guard job(num)?.state == .stuck else { return }
        queue(JobAct(id: newID(), sent: now, kind: .retry, nums: [num]))
    }

    /// I sent it: a send that wasn't confirmed, finished by him; Applied (fixes-plan B4).
    func sentByHand(_ num: Int) {
        guard let job = job(num), job.state == .stuck, job.ask?.unconfirmed == true else { return }
        queue(JobAct(id: newID(), sent: now, kind: .sentByHand, nums: [num]))
    }

    /// The New tab was seen: "3 new" leaves the overview.
    func sawNew() {
        let now = Set(jobs.filter { $0.state.tab == .new }.map(\.num))
        guard seenNew.map({ !now.isSubset(of: $0) }) ?? true else { return }
        seenNew = (seenNew ?? []).union(now)
        keep()
    }

    // MARK: People (decisions §11)

    /// The people at a job's company, as its sheet has them.
    func people(_ num: Int) -> [JobSheetData.Person] { sheets[num]?.people ?? [] }

    /// Find people: Looking from the tap until the computer says what it found.
    func finding(_ num: Int) -> JobSheetData.Finding? {
        sheetActs().contains { $0.kind == .findPeople && $0.num == num } ? .looking : sheets[num]?.finding
    }

    /// Find people, when the page has no one: on any job.


    /// The acts a sheet answers, on their way or taken by a computer whose next sheet hasn't come.
    private func sheetActs() -> [JobAct] {
        (outbox + taken.values.map(\.act)).filter { Self.answeredBySheet($0.kind) }.sorted { $0.sent < $1.sent }
    }

    private static func answeredBySheet(_ kind: JobAct.Kind) -> Bool { kind == .findPeople }

    // MARK: Your answers

    /// Saves, deletes, brings back or untidies one of Your answers. Shown at once.
    func change(_ id: String, _ op: JobAct.Change.Op, value: String? = nil) {
        guard var answers else { return }
        let change = JobAct.Change(answer: id, op: op, value: value)
        guard apply(change, to: &answers) else { return }
        self.answers = answers
        var act = JobAct(id: newID(), sent: now, kind: .answer)
        act.change = change
        queue(act)
    }

    /// One change as the computer will make it: a new value or sentence (no longer tidied), a deletion
    /// (held for Undo), a deletion undone, or a tidy undone (the old answers back as rows, the merged one
    /// gone). False when there is nothing to change.
    @discardableResult
    private func apply(_ change: JobAct.Change, to answers: inout YourAnswers) -> Bool {
        let at = answers.items.firstIndex { $0.id == change.answer }
        switch change.op {
        case .set:
            guard let at, let value = change.value else { return false }
            if answers.items[at].rule { answers.items[at].name = value } else { answers.items[at].value = value }
            answers.items[at].tidied = nil
        case .delete:
            guard let at else { return false }
            held[change.answer] = (at, answers.items.remove(at: at))
        case .restore:
            guard at == nil, let (place, item) = held[change.answer] else { return false }
            answers.items.insert(item, at: min(place, answers.items.count))
        case .untidy:
            guard let at, let from = answers.items[at].tidied?.from, !from.isEmpty else { return false }
            let merged = answers.items.remove(at: at)
            answers.items.insert(contentsOf: from.enumerated().map { merged.untidied($1, n: $0) }, at: at)
        }
        return true
    }

    /// The answers Your answers can open: not the old ones a tidy undone brings back, until the computer
    /// sends them with their own ids.
    func opens(_ item: YourAnswers.Item) -> Bool { !item.id.contains(YourAnswers.Item.untidiedMark) }

    /// Changes when the daily "ready to check" comes. On this phone only.
    func setReadyAt(_ time: WakeTime) {
        guard time != readyAt else { return }
        readyAt = time
        keep()
        onReadyAt?()
    }

    /// 9:00 AM until he picks a time (a placeholder, decisions §9).
    static let readyPlaceholder = WakeTime(hour: 9, minute: 0)

    /// Asks for Your answers, when the page opens.
    func askForAnswers() {
        guard let computer, computer.online else { return }
        try? computer.post(.answersAsk(id: newID()))
    }

    // MARK: Sending

    /// Keeps an act and sends it now if the computer is on.
    private func queue(_ incoming: JobAct) {
        var act = incoming
        guard let epoch else { notice = "Refresh Jobs before taking an action."; return }
        act.epoch = epoch
        guard paired else {
            notice = Self.notPaired
            return
        }
        notice = nil
        outbox.append(act)
        keep()
        guard let computer, computer.online else {
            onlyHere.insert(act.id)
            return
        }
        do {
            try computer.post(.act(act))
        } catch {
            onlyHere.insert(act.id)
            Self.log.info("An act waits for the computer: \(error.localizedDescription)")
        }
    }

    /// What goes on each connection: the list asked for, then the acts not answered, oldest first. An act
    /// unanswered for a week is given up and its job goes back to where the computer last said.
    func unanswered() -> [RelayMessage] {
        let before = outbox.count
        outbox.removeAll { now.timeIntervalSince($0.sent) >= Self.giveUpAfter }
        if outbox.count != before { keep() }
        onlyHere.removeAll()
        // The computer drops the sheets it queued when the link drops: ask again for any not kept.
        asked = [:]
        return [.jobsAsk(sent: now)] + outbox.map { .act($0) }
    }

    /// Jobs is on screen with the computer on: the list now.
    func askForList() {
        guard let computer, computer.online else { return }
        try? computer.post(.jobsAsk(sent: now))
    }

    /// The computer is back: the list is asked for and what waited goes, oldest first (the computer takes
    /// an act once, so one that also went on connecting counts once); the notice about it goes.
    func computerIsBack() {
        if notice == Self.notPaired { notice = nil }
        guard let computer, computer.online else { return }
        for message in [RelayMessage.jobsAsk(sent: now)] {
            do {
                try computer.post(message)
                if case .act(let act) = message { onlyHere.remove(act.id) }
            } catch {
                Self.log.info("What waited didn't go: \(error.localizedDescription)")
                return
            }
        }
    }

    // MARK: From the computer

    func take(_ message: RelayMessage) {
        switch message {
        case .jobs(let list): take(list)
        case .jobLine(let num, let line): lines[num] = line
        case .done(let done): take(done)
        case .answers(_, let answers): take(answers)
        case .sheet(let sheet): take(sheet)
        case .fileBack(let back): take(back)
        default: break
        }
    }

    private func take(_ list: JobsList) {
        guard list.error == nil, list.epoch != nil else { notice = list.error ?? "Refresh Jobs when your computer reconnects."; return }
        if let epoch = list.epoch, epoch != self.epoch {
            // The first epoch a phone hears counts as a change when it holds jobs from before it (v8's).
            if self.epoch != nil || holdsJobs { startOver(for: epoch) }
            self.epoch = epoch
            keep()
        }
        if list.error != nil, var kept = self.list {
            // The jobs kept stay; the screen says the computer couldn't read them this time.
            kept.error = list.error
            self.list = kept
            return
        }
        let before = self.list
        var refresh: Set<String> = []
        for job in list.jobs {
            let previous = before?.jobs.first { $0.num == job.num }
            let oldHash = previous?.sheet ?? sheets[job.num]?.hash
            if oldHash != job.sheet {
                refresh.formUnion(invalidateFiles(Set([previous?.resume, previous?.coverLetter, previous?.report, previous?.jd,
                    job.resume, job.coverLetter, job.report, job.jd, sheets[job.num]?.resume].compactMap { $0 })))
            }
        }
        self.list = list
        taken = taken.filter { item in
            Self.answeredBySheet(item.value.act.kind) || (list.at.map { $0 < item.value.at } ?? true)
        }
        for job in list.jobs where !job.state.working { lines[job.num] = nil }
        ticked.formIntersection(Set(list.jobs.filter { $0.state.section?.ticks == true }.map(\.num)))
        if seenNew == nil { seenNew = Set(list.jobs.filter { $0.state.tab == .new }.map(\.num)) }
        JobsRecord.stored(in: context).deck = try? JSONEncoder().encode(list)
        prune(keeping: Set(list.jobs.map(\.num)))
        save()
        keep()
        askForSheets(list)
        for path in refresh where names(path) { open(path) }
        onList?(before, list)
    }

    private func take(_ done: RelayMessage.Done) {
        guard let at = outbox.firstIndex(where: { $0.id == done.id }) else { return }
        let act = outbox.remove(at: at)
        if done.ok {
            taken[act.id] = (act, done.at ?? now)
        } else if act.kind == .undo, done.why == "sent", let num = act.num {
            tooLate[num] = done.at ?? now
        } else {
            notice = done.why ?? "Your computer couldn't do that."
        }
        keep()
    }

    private func take(_ answers: YourAnswers) {
        // The changes still on their way stay as he made them, in his order.
        var answers = answers
        for act in outbox where act.kind == .answer {
            if let change = act.change { apply(change, to: &answers) }
        }
        self.answers = answers
        keep()
    }

    /// Anything kept by a job's number.
    private var holdsJobs: Bool {
        list != nil || !sheets.isEmpty || !outbox.isEmpty || !drafts.isEmpty || !typed.isEmpty || !answered.isEmpty
            || !tooLate.isEmpty || seenNew != nil
    }

    /// A new epoch: the computer numbers its jobs anew, so everything kept by number goes before the list
    /// is taken: the sheets, the list kept, the acts on their way, the notes, what he typed
    /// and answered, what was seen, and the files. Your answers, Ready to check's time and the rest of the
    /// phone stay.
    private func startOver(for epoch: Int) {
        Self.log.info("Jobs start over: epoch \(self.epoch.map(String.init) ?? "none") → \(epoch)")
        list = nil
        sheets = [:]
        for kept in JobSheet.all(in: context) { context.delete(kept) }
        if let record = try? context.fetch(FetchDescriptor<JobsRecord>()).first { record.deck = nil }
        outbox = []
        drafts = [:]
        typed = [:]
        answered = [:]
        tooLate = [:]
        seenNew = nil
        lines = [:]
        ticked = []
        taken = [:]
        asked = [:]
        onlyHere = []
        lastSend = nil
        files = [:]
        fileAsks = [:]
        fresh = []
        invalidatedFiles = []
        cache.clear()
        save()
    }

    /// A job gone from the list takes its sheet with it; every job listed, an Applied one too, keeps its own,
    /// so its page opens with the computer off (fixes-plan B5).
    private func prune(keeping nums: Set<Int>) {
        for kept in JobSheet.all(in: context) where !nums.contains(kept.num) { context.delete(kept) }
        sheets = sheets.filter { nums.contains($0.key) }
    }

    /// A new sheet replaces the old one.
    private func take(_ sheet: JobSheetData) {
        var refresh: Set<String> = []
        let previous = sheets[sheet.num]
        let job = list?.jobs.first { $0.num == sheet.num }
        if (previous?.hash ?? job?.sheet) != sheet.hash {
            refresh = invalidateFiles(Set([previous?.resume, sheet.resume, job?.resume, job?.coverLetter,
                job?.report, job?.jd].compactMap { $0 }))
        }
        guard let json = try? JSONEncoder().encode(sheet) else { return }
        let num = sheet.num
        let old = try? context.fetch(FetchDescriptor<JobSheet>(predicate: #Predicate { $0.num == num }))
        if let row = old?.first {
            row.json = json
            row.at = now
            for extra in old?.dropFirst() ?? [] { context.delete(extra) }
        } else {
            context.insert(JobSheet(num: num, json: json, at: now))
        }
        sheets[num] = sheet
        for path in refresh where names(path) { open(path) }
        // What he typed that the sheet now holds has gone (a Confirm's typed answers).
        if let mine = typed[num]?.filter({ row, draft in draft.remember || sheet.question(row)?.answer != draft.text })
        {
            typed[num] = mine.isEmpty ? nil : mine
            keep()
        }
        // A sheet that comes after an act's answer says what came of it (its `at` is when its answers
        // were made, not when it was sent).
        taken = taken.filter { item in !(Self.answeredBySheet(item.value.act.kind) && item.value.act.num == num) }
        save()
    }

    /// After a list: the sheets whose hash isn't the one kept, in one ask, each hash once.
    private func askForSheets(_ list: JobsList) {
        guard let computer, computer.online else { return }
        let nums = list.jobs.compactMap { job -> Int? in
            guard let hash = job.sheet, hash != sheets[job.num]?.hash, asked[job.num] != hash else { return nil }
            return job.num
        }
        guard !nums.isEmpty else { return }
        do {
            try computer.post(.sheetAsk(RelayMessage.SheetAsk(id: newID(), nums: nums)))
            for job in list.jobs where nums.contains(job.num) { asked[job.num] = job.sheet }
        } catch {
            Self.log.info("No sheets asked for: \(error.localizedDescription)")
        }
    }

    /// A job's page opened: its sheet, if the phone hasn't it.
    func askForSheet(_ num: Int) {
        guard let computer, computer.online, let job = job(num), job.sheet != sheets[num]?.hash else { return }
        try? computer.post(.sheetAsk(RelayMessage.SheetAsk(id: newID(), nums: [num])))
    }

    // MARK: Files

    static let notOnes = "That file isn't one of this job's."

    /// Opens a file a job names: the copy kept shows at once, and a fresh one is asked for once a run
    /// while the computer is on.
    func open(_ path: String) {
        guard names(path) else {
            files[path] = .failed(Self.notOnes)
            return
        }
        if files[path] == nil, !invalidatedFiles.contains(path), let kept = cache.cached(path) { files[path] = .ready(kept) }
        guard !fresh.contains(path), !fileAsks.values.contains(path) else { return }
        let id = newID()
        do {
            if let fileSender {
                try fileSender(.file(id: id, path: path))
            } else {
                guard let computer else { throw ComputerLink.Problem.notPaired }
                try computer.post(.file(id: id, path: path))
            }
            fileAsks[id] = path
            if files[path].map(Self.isReady) != true { files[path] = .asking }
        } catch {
            if files[path].map(Self.isReady) != true { files[path] = .failed("Your computer is offline.") }
        }
    }

    /// A file as the phone has it, the copy kept showing before it was asked for.
    func file(_ path: String) -> FileState? {
        files[path] ?? (invalidatedFiles.contains(path) ? nil : cache.cached(path).map { .ready($0) })
    }

    /// Forget both cached bytes and request IDs, so an old response cannot repopulate a changed file.
    private func invalidateFiles(_ paths: Set<String>) -> Set<String> {
        let refresh = Set(paths.filter { files[$0] != nil })
        for path in paths {
            if cache.cached(path) != nil || files[path] != nil || fileAsks.values.contains(path) {
                invalidatedFiles.insert(path)
            }
            files[path] = nil
            fresh.remove(path)
            cache.remove(path)
        }
        fileAsks = fileAsks.filter { !paths.contains($0.value) }
        return refresh
    }

    private static func isReady(_ state: FileState) -> Bool {
        if case .ready = state { return true }
        return false
    }

    /// A job of the list names `path` (a report, resume, cover letter or saved posting).
    private func names(_ path: String) -> Bool {
        (list?.jobs ?? []).contains { [$0.report, $0.resume, $0.coverLetter, $0.jd].contains(path) }
            || sheets.values.contains { $0.resume == path }
    }

    private func take(_ back: RelayMessage.FileBack) {
        guard let path = fileAsks.removeValue(forKey: back.id), path == back.path else { return }
        guard let data = back.data, back.error == nil else {
            if case .ready = files[path] { return }
            files[path] = .failed(back.error ?? "The file didn't come.")
            return
        }
        do {
            files[path] = .ready(try cache.keep(data, for: path))
            fresh.insert(path)
            invalidatedFiles.remove(path)
        } catch is JobFiles.TooBig {
            files[path] = .failed("The file is too big to keep.")
        } catch {
            Self.log.error("A job's file wasn't kept: \(error.localizedDescription)")
            files[path] = .failed("The file couldn't be kept on this phone.")
        }
    }

    // MARK: Keeping

    /// "20261027-1415-3f2a": the day, the time and four random hex digits.
    private func newID() -> String {
        UUID().uuidString
    }

    private func keep() {
        guard let memory else { return }
        let kept = Kept(
            outbox: outbox, drafts: drafts, typed: typed, answered: answered, tooLate: tooLate, answers: answers,
            seenNew: seenNew?.sorted(), readyMinutes: readyAt.minutesAfterMidnight, epoch: epoch)
        guard let data = try? JSONEncoder().encode(kept) else { return }
        memory.set(data, forKey: Self.phoneKey)
    }

    private func save() {
        do {
            try context.save()
        } catch {
            Self.log.error("Jobs weren't saved: \(error.localizedDescription)")
        }
    }
}

extension JobsModel.Kept {
    /// Read leniently: a tap this phone no longer makes (v8's Stage, Write, I sent it) is left out, never the
    /// whole of what is kept.
    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        outbox = c.lenient([JobAct].self, .outbox)
        drafts = (try? c.decodeIfPresent([Int: [String: JobsModel.Draft]].self, forKey: .drafts)) ?? [:]
        typed = (try? c.decodeIfPresent([Int: [String: JobsModel.Draft]].self, forKey: .typed)) ?? [:]
        answered = (try? c.decodeIfPresent([String: [String: JobsModel.Draft]].self, forKey: .answered)) ?? nil
        tooLate = (try? c.decodeIfPresent([Int: Date].self, forKey: .tooLate)) ?? [:]
        answers = (try? c.decodeIfPresent(YourAnswers.self, forKey: .answers)) ?? nil
        seenNew = (try? c.decodeIfPresent([Int].self, forKey: .seenNew)) ?? nil
        readyMinutes = (try? c.decodeIfPresent(Int.self, forKey: .readyMinutes)) ?? nil
        epoch = (try? c.decodeIfPresent(Int.self, forKey: .epoch)) ?? nil
    }
}

#if DEBUG
    extension JobsModel {
        /// A model in the state a snapshot needs, on a link that's never connected.
        static func sample(
            context: ModelContext, list: JobsList? = SampleJobs.list, sheets: [JobSheetData] = SampleJobs.sheets,
            computer: ComputerLink? = nil, cache: JobFiles = JobFiles(), ticked: Set<Int> = [],
            opened: Set<JobsSection.Kind> = [], answers: YourAnswers? = nil,
            clock: @escaping () -> Date = { SampleJobs.now }
        ) -> JobsModel {
            if let list { JobsRecord.stored(in: context).deck = try? JSONEncoder().encode(list) }
            for sheet in sheets {
                if let json = try? JSONEncoder().encode(sheet) {
                    context.insert(JobSheet(num: sheet.num, json: json, at: SampleJobs.now))
                }
            }
            let model = JobsModel(
                context: context, computer: computer, cache: cache, calendar: SampleJobs.calendar, clock: clock)
            for num in ticked { model.toggleTick(num) }
            for kind in opened { model.toggleOpen(kind) }
            if let answers { model.answers = answers }
            return model
        }
    }
#endif
