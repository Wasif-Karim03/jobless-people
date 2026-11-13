import SwiftUI

// The original painted page keeps its bottom fade. This edition has only Jobs and its settings.
struct Dock: View {
    let active: AppTab
    var ground: ColorToken = .bg
    var undoHere = false
    @Environment(\.designScale) private var scale
    @Environment(\.applicationSettings) private var settings
    var body: some View {
        VStack { Spacer(); HStack { Spacer(); QuietButton(title: "Settings", action: settings) }.padding(.horizontal, scale(24)).background { PaperGround(ground) } }
    }
}
extension EnvironmentValues { @Entry var applicationSettings: () -> Void = {} }
