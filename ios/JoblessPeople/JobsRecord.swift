import Foundation
import SwiftData

/// What Jobs keeps on the phone: the newest jobs list as the computer sent it, and the conversation
/// key from before protocol v8. One row. Ready for iCloud sync: defaults everywhere, nothing unique.
@Model
final class JobsRecord {
    /// The jobs list's JSON (`JobsList`); named `deck` from protocol v3, kept so the store needs no new version.
    @Attribute(.externalStorage) var deck: Data?
    /// The "Jobs" conversation's key, once Send made it.
    var conversation: String?

    init() {}

    /// The one row, made when it's first needed.
    static func stored(in context: ModelContext) -> JobsRecord {
        if let record = try? context.fetch(FetchDescriptor<JobsRecord>()).first { return record }
        let record = JobsRecord()
        context.insert(record)
        return record
    }
}
