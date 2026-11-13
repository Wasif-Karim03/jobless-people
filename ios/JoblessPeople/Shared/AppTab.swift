enum AppTab: String, CaseIterable, Codable, Identifiable, Sendable {
    case jobs
    var id: Self { self }
    var title: String { "Jobs" }
    var icon: IconName { .jobs }
}
