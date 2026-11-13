import Foundation

/// How a job's sheet reads on the application page (decisions §5, §10 #7): the changes first (Fixed), then
/// the agent's guesses (Unsure), then what was written for the job with the answers the tidy changed
/// (Tidied), then every other question in the form's order (Bamyani, October 30: nothing folded).
nonisolated extension JobSheetData.Question {
    /// The answer, trimmed; `nil` when there is none.
    var answer: String? {
        let text = value?.trimmingCharacters(in: .whitespacesAndNewlines)
        return text?.isEmpty == false ? text : nil
    }

    /// Ticked by the computer when it sends: never a note.
    var isConsent: Bool { kind == "consent" || source == "consent" }

    /// A note changed it.
    var isFixed: Bool { fixed != nil }

    /// Remember this starts ticked on a standard answer (salary, start date), unticked on one written for
    /// the job (decisions §1).
    var remembersByDefault: Bool { !written }

    /// A lone check box (no options of its own): the form records it as `checked` or `unchecked`.
    var isBox: Bool { kind == "checkbox" && options.isEmpty }

    /// A group of check boxes: any number of its options can be on.
    var isGroup: Bool { kind == "checkbox" && !options.isEmpty }

    /// The options to tap on a list, a set of buttons or a group of boxes (fixes-plan B1), Yes and No on a
    /// lone box; none on a written answer or a consent box.
    var choices: [String] {
        guard !isConsent else { return [] }
        if isBox { return ["Yes", "No"] }
        guard ["select", "radio", "combobox", "checkbox"].contains(kind) else { return [] }
        return options
    }

    /// The options an answer holds: one, or several with "; " between them.
    func picks(_ answer: String?) -> [String] {
        guard let answer else { return [] }
        if isBox {
            switch answer.lowercased() {
            case "checked", "yes", "true": return ["Yes"]
            case "unchecked", "no", "false": return ["No"]
            default: return []
            }
        }
        if choices.contains(answer) { return [answer] }
        let parts = Set(answer.split(separator: ";").map { $0.trimmingCharacters(in: .whitespaces) })
        return choices.filter(parts.contains)
    }

    /// What goes back for a tapped option: `checked` or `unchecked` for a lone box, else the option.
    func wire(_ option: String) -> String {
        isBox ? (option == "Yes" ? "checked" : "unchecked") : option
    }

    /// A list that takes several: a group of boxes, or (Workday's Field of Study) a list whose
    /// answer holds more than one of its options. A tap there adds or takes off one.
    var takesSeveral: Bool { isGroup || picks(answer).count > 1 }

    /// The answer with an option added or taken off, in the list's order; the last one stays.
    func toggling(_ option: String, in answer: String?) -> String {
        var on = picks(answer)
        if let at = on.firstIndex(of: option) {
            if on.count > 1 { on.remove(at: at) }
        } else {
            on.append(option)
        }
        return choices.filter(on.contains).joined(separator: "; ")
    }
}

nonisolated extension JobSheetData {
    /// One question where the page shows it, with an id that stays the same when a label repeats.
    struct Row: Identifiable, Equatable, Sendable {
        enum Mark: Equatable, Sendable { case none, fixed, unsure, tidied }
        let id: String
        let question: Question
        let mark: Mark

        /// Unsure or Fixed: it opens on its own page (fixes-plan decision 7).
        var needsHim: Bool { mark == .fixed || mark == .unsure }
    }

    /// Every question with its id ("label#0"), in the sheet's order.
    var rows: [(id: String, question: Question)] {
        var seen: [String: Int] = [:]
        return questions.map { question in
            let n = seen[question.label, default: 0]
            seen[question.label] = n + 1
            return ("\(question.label)#\(n)", question)
        }
    }

    /// Every question, in the page's order: Fixed, Unsure, then written for the job and Tidied, then the
    /// rest as the form has them.
    var shown: [Row] {
        let all = rows
        let fixed = all.filter { $0.question.isFixed }
        let unsure = all.filter { !$0.question.isFixed && $0.question.unsure }
        let written = all.filter {
            !$0.question.isFixed && !$0.question.unsure && ($0.question.written || $0.question.tidied)
        }
        let rest = all.filter {
            !$0.question.isFixed && !$0.question.unsure && !$0.question.written && !$0.question.tidied
        }
        return fixed.map { Row(id: $0.id, question: $0.question, mark: .fixed) }
            + unsure.map { Row(id: $0.id, question: $0.question, mark: .unsure) }
            + written.map { Row(id: $0.id, question: $0.question, mark: $0.question.tidied ? .tidied : .none) }
            + rest.map { Row(id: $0.id, question: $0.question, mark: .none) }
    }

    /// The application as it went, on an applied job's page: every question in the form's order, unmarked.
    var asSent: [Row] {
        rows.map { Row(id: $0.id, question: $0.question, mark: .none) }
    }

    /// The rows that need him, in the page's order: the ones Next walks (decision 8).
    var marked: [String] { shown.filter(\.needsHim).map(\.id) }

    /// The agent's guesses still marked.
    var unsureCount: Int { questions.filter { $0.unsure && !$0.isFixed }.count }

    /// The question with this id.
    func question(_ id: String) -> Question? { rows.first { $0.id == id }?.question }
}
