import SwiftUI

/// What it did (decisions §9; `look/full/did`): Back, **What it did** and the company on the band; every
/// step oldest first, a tap showing its command.
struct WhatItDidPage: View {
    let jobs: JobsModel
    let num: Int
    var onBack: () -> Void = {}
    @Environment(\.designScale) private var scale

    var body: some View {
        JobPageFrame(title: "What it did", under: jobs.job(num)?.company, onBack: onBack) {
            Group {
                if let steps = jobs.sheet(of: num)?.steps, !steps.isEmpty {
                    JobSteps(steps: steps, id: "\(num)", calendar: jobs.calendar)
                } else {
                    JobPageLine(words: jobs.online ? WorkingPage.asking : ApplicationPage.askingOff)
                }
            }
            .padding(.leading, scale(JobsMetrics.margin))
        }
        .task { jobs.askForSheet(num) }
    }
}

#if DEBUG
    #Preview("Plumb, Light") {
        ScreenFrame(daylight: .morning) { JobsPagePreview { WhatItDidPage(jobs: $0, num: 822) } }
    }

    #Preview("Plumb, Evening") {
        ScreenFrame(daylight: .evening) { JobsPagePreview { WhatItDidPage(jobs: $0, num: 822) } }
    }
#endif
