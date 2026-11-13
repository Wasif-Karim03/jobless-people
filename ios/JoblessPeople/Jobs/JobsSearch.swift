import Foundation

/// "Search jobs" (Bamyani, October 22: "add a search"): a job matches by its company, its role or its
/// number ("886" or "#886"), ignoring case and accents.
enum JobsSearch {
    static func matches(_ search: String, num: Int, _ words: String...) -> Bool {
        search.isEmpty || "#\(num)".contains(search)
            || words.contains { $0.localizedStandardContains(search) }
    }
}
