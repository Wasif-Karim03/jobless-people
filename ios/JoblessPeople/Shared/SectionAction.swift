/// The link at the right of a section's title, such as "New note" (brand book, "Section screens").
struct SectionAction {
    let title: String
    /// `nil` for words alone, as Morrow's Earlier.
    var icon: IconName? = .add
    let run: () -> Void
}
