/// Where a job stands, as the computer says (protocol v9, `docs/relay-protocol.md` §5): its tab, its
/// section and the word its row carries. The states end at Sent: what comes after Applied is Duet's.
nonisolated enum JobState: String, Codable, CaseIterable, Sendable {
    /// New: no account needed, needs an account, dropped (Not for me) and closed.
    case new, account, dropped, closed
    /// In progress, Needs you: a step to allow, a robot check at the computer, stuck, questions only he can
    /// answer.
    case allow, robot, stuck, answer
    /// In progress, Working.
    case sending, fixing, preparing, making, line
    /// Ready: to check (Fixed or unsure), ready to send.
    case check, ready
    /// Applied.
    case sent

    var tab: JobsTab {
        switch self {
        case .new, .account, .dropped, .closed: .new
        case .allow, .robot, .stuck, .answer, .sending, .fixing, .preparing, .making, .line: .inProgress
        case .check, .ready: .ready
        case .sent: .applied
        }
    }

    /// The section it is listed in; `nil` for the folded ones (Dropped, Closed).
    var section: JobsSection.Kind? {
        switch self {
        case .new: .noAccount
        case .account: .needsAccount
        case .allow, .robot, .stuck, .answer: .needsYou
        case .sending, .fixing, .preparing, .making, .line: .working
        case .check: .toCheck
        case .ready: .readyToSend
        case .sent: .sent
        case .dropped, .closed: nil
        }
    }

    /// Needs you: its ask is his.
    var needsYou: Bool { section == .needsYou }

    /// The computer is on it or it waits in line.
    var working: Bool { section == .working }

    /// The word on a Needs you row's paper mark, or at a Working row's right (decisions §8, §10 #13).
    var word: String? {
        switch self {
        case .allow: "Allow?"
        case .robot: "Robot check"
        case .stuck: "Stuck"
        case .answer: "Answer?"
        case .sending: "Sending"
        case .fixing: "Fixing your note"
        case .preparing: "Preparing"
        case .making: "Making the account"
        case .line: "In line"
        default: nil
        }
    }
}

extension JobState {
    /// A v8 computer's Interview and Turned down are Sent: the phone stops at Applied (v9).
    nonisolated static let retired = ["interview": JobState.sent, "turned-down": .sent]

    nonisolated init(from decoder: any Decoder) throws {
        let raw = try decoder.singleValueContainer().decode(String.self)
        guard let state = JobState(rawValue: raw) ?? Self.retired[raw] else {
            throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: raw))
        }
        self = state
    }
}

/// Jobs' four tabs, left to right as a job moves.
nonisolated enum JobsTab: String, CaseIterable, Hashable, Sendable {
    case new, inProgress, ready, applied

    var title: String {
        switch self {
        case .new: "New"
        case .inProgress: "In progress"
        case .ready: "Ready"
        case .applied: "Applied"
        }
    }

    /// The one line a tab shows when it has nothing (decisions §4, §10).
    var empty: String {
        switch self {
        case .new: "Nothing new yet."
        case .inProgress: "Nothing in progress."
        case .ready: "Nothing is ready yet."
        case .applied: "Nothing sent yet."
        }
    }
}
