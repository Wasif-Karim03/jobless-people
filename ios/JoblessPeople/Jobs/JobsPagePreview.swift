#if DEBUG
    import SwiftData
    import SwiftUI

    /// A Jobs page in a preview, on the sample jobs and sheets with a computer paired.
    struct JobsPagePreview<Page: View>: View {
        var list = SampleJobs.list
        var answers: YourAnswers?
        @ViewBuilder let page: (JobsModel) -> Page
        @State private var container = try? AppStore.container(inMemory: true)

        var body: some View {
            if let context = container?.mainContext {
                page(
                    .sample(
                        context: context, list: list, computer: .sample(context: context), cache: SampleJobs.files,
                        answers: answers))
            }
        }
    }
#endif
