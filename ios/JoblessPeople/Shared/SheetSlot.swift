import SwiftUI

extension EnvironmentValues {
    /// How far a sheet is from its place as it comes and goes (`SheetSlot`): 0 in place, 1 just
    /// below the screen.
    @Entry var sheetAway: CGFloat = 0
}

/// Where a sheet shows over the screen (M2): it keeps the sheet while it leaves, so the sheet rises
/// on Settle and goes down on Leave on its own (`BrushSheet`), its dim fading with it. A transition
/// can't do it: what it sets doesn't reach the sheet inside it.
struct SheetSlot<Item: Equatable, Sheet: View>: View {
    /// The sheet's item while it's open.
    let item: Item?
    /// Which opening this is (`MainView`'s count): opened again, the sheet starts fresh; leaving, it
    /// keeps its own while something else opens.
    var opening = 0
    @ViewBuilder let sheet: (Item) -> Sheet
    /// The item showing, kept while the sheet leaves, and the opening it came with.
    @State private var kept: Item?
    @State private var keptOpening = 0
    @State private var away: CGFloat = 1
    @State private var open = false
    /// Which leave this is: an earlier one ending late leaves the sheet alone.
    @State private var leaves = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            if let kept {
                sheet(kept)
                    .id(keptOpening)
                    .environment(\.sheetAway, away)
                    // Leaving, it takes no tap and says nothing: the screen under is back.
                    .allowsHitTesting(open)
                    .accessibilityHidden(!open)
                    .transition(.identity)
                    .onAppear(perform: rise)
            }
        }
        .onChange(of: item, initial: true) { old, new in
            open = new != nil
            if let new {
                if old == nil || kept == nil { keptOpening = opening }
                kept = new
                // Opened again while it was leaving: it comes back from where it is.
                if old == nil, away > 0 { rise() }
            } else if kept != nil {
                leave()
            }
        }
    }

    private func rise() {
        withAnimation(MotionToken.settle.animation(reduceMotion: reduceMotion)) { away = 0 }
    }

    private func leave() {
        leaves += 1
        let leave = leaves
        withAnimation(MotionToken.leave.animation(reduceMotion: reduceMotion), completionCriteria: .logicallyComplete) {
            away = 1
        } completion: {
            // Not if it was opened again meanwhile, or left again since.
            if !open, leave == leaves { kept = nil }
        }
    }
}

extension SheetSlot where Item == Bool {
    /// A sheet with nothing of its own to keep.
    init(isPresented: Bool, opening: Int = 0, @ViewBuilder sheet: @escaping () -> Sheet) {
        self.init(item: isPresented ? true : nil, opening: opening) { _ in sheet() }
    }
}
