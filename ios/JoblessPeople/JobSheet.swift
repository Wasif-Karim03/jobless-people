import Foundation
import SwiftData

/// A job's sheet as the computer last sent it (protocol v4, `sheet`): the JSON of `JobSheetData`, and
/// when the phone got it. One per job, replaced on each `sheet`. Ready for iCloud sync: defaults
/// everywhere, nothing unique.
@Model
final class JobSheet {
    /// The tracker's number.
    var num: Int = 0
    /// The sheet exactly as the computer sent it.
    var json: Data = Data()
    /// When the phone got it.
    var at: Date = Date.distantPast

    init(num: Int, json: Data, at: Date) {
        self.num = num
        self.json = json
        self.at = at
    }

    /// Every sheet kept.
    static func all(in context: ModelContext) -> [JobSheet] {
        (try? context.fetch(FetchDescriptor<JobSheet>(sortBy: [SortDescriptor(\.num)]))) ?? []
    }
}
