import SwiftUI

/// One button pinned at a job page's foot.
struct JobPageAction {
    let title: String
    /// While the computer is off it asks first; `nil` for a tap that doesn't wait for it.
    var whenOff: WhenOff?
    /// Asks once more before it runs: Keep over it again (Not for me, Bamyani, October 28, #750).
    var confirms = false
    let run: () -> Void

    /// The ask's words: the main button's ("Apply when it's on") and what happens ("It goes to Lendora once
    /// your computer is on.").
    struct WhenOff: Equatable {
        let title: String
        let line: String
    }

    init(title: String, whenOff: WhenOff? = nil, confirms: Bool = false, run: @escaping () -> Void) {
        self.title = title
        self.whenOff = whenOff
        self.confirms = confirms
        self.run = run
    }
}

/// The buttons pinned at a job page's foot (decisions §9, `look/full/app`): a soft one over the main one,
/// or one alone, 34 above the screen's foot, on the page's paper fading in over the list. A line can sit
/// over them (Sending to Lendora, Undo), or a note being written on the whole application. Just after an
/// Apply or a Confirm they're faded and don't answer for a second, so a double tap can't send a job. While
/// the keyboard is up the buttons step aside and a note here sits just above it. While the computer is off,
/// a tap that needs it asks first (decisions "When the Mac is off", `look/full/macoff`): "Your computer is
/// off" and what happens in place of the buttons' line, over Not now and "Apply when it's on". A tap that
/// confirms (Not for me) turns the buttons into Keep over it once more.
struct JobPagePin<Above: View>: View {
    var soft: JobPageAction?
    var main: JobPageAction?
    /// Faded and not answering: the page opened right after an Apply, or Confirm was just tapped.
    var guarded = false
    /// A field sits over the buttons: more room above it and a longer fade.
    var deep = false
    /// The computer is off: a tap with `whenOff` asks first.
    var computerOff = false
    /// Opens with the main button's ask showing (snapshots).
    var asksFirst = false
    /// Opens with the soft button's Keep showing (snapshots).
    var confirmsFirst = false
    /// How tall it stands, in design points: the room the page leaves under its list.
    var onHeight: (CGFloat) -> Void = { _ in }
    @ViewBuilder let above: Above
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale
    @State private var keyboard: CGFloat = 0
    /// The tap waiting on its ask.
    @State private var asking: JobPageAction?
    /// Not now answered the ask it opened with.
    @State private var answered = false
    /// The tap waiting on Keep or a second tap.
    @State private var confirming: JobPageAction?
    /// Keep answered the confirm it opened with.
    @State private var kept = false

    var body: some View {
        let m = JobPageMetrics.self
        let typing = keyboard > 0
        let ask = computerOff ? asking ?? (asksFirst && !answered ? main : nil) : nil
        let confirm = confirming ?? (confirmsFirst && !kept && soft?.confirms == true ? soft : nil)
        let roomy = deep || ask != nil
        VStack(spacing: 0) {
            if let ask, let off = ask.whenOff {
                OffAsk(line: off.line)
                if !typing {
                    buttons(
                        soft: JobPageAction(title: "Not now") { answer(nil) },
                        main: JobPageAction(title: off.title) { answer(ask) }, guarded: false)
                }
            } else if let confirm {
                above
                if !typing {
                    buttons(
                        soft: JobPageAction(title: "Keep") { settle(nil) },
                        main: JobPageAction(title: confirm.title) { settle(confirm) }, guarded: false)
                }
            } else {
                above
                if !typing { buttons(soft: soft.map(asked), main: main.map(asked), guarded: guarded) }
            }
        }
        .padding(.top, scale(roomy ? m.deepTop : m.pinTop))
        .padding(.bottom, typing ? keyboard + scale(m.aboveKeyboard) : scale(m.pinBottom))
        .frame(width: scale(DesignScale.designWidth))
        .background(alignment: .top) { ground(fade: roomy ? m.deepFade : m.pinFade) }
        .onGeometryChange(for: CGFloat.self, of: \.size.height) { onHeight(scale.points(of: $0)) }
        .opacity(typing && !roomy ? 0 : 1)
        .frame(width: scale(DesignScale.designWidth), height: scale.screenHeight, alignment: .bottom)
        .keyboardHeight($keyboard, screenHeight: scale.screenHeight)
    }

    private func buttons(soft: JobPageAction?, main: JobPageAction?, guarded: Bool) -> some View {
        VStack(spacing: scale(JobPageMetrics.buttonGap)) {
            if let soft { SoftButton(title: soft.title, action: soft.run) }
            if let main { MainButton(title: main.title, action: main.run) }
        }
        // Each button fades as one piece, its words with it.
        .compositingGroup()
        .opacity(guarded ? JobPageMetrics.guardedOpacity : 1)
        .allowsHitTesting(!guarded)
        .animation(.easeOut(duration: 0.2), value: guarded)
    }

    /// A tap that confirms asks once more; one that waits for the computer asks first while it's off.
    private func asked(_ action: JobPageAction) -> JobPageAction {
        if action.confirms {
            return JobPageAction(title: action.title) {
                withAnimation(.easeOut(duration: 0.2)) { confirming = action }
                AccessibilityNotification.Announcement("Keep, or \(action.title) once more").post()
            }
        }
        guard computerOff, action.whenOff != nil else { return action }
        return JobPageAction(title: action.title, whenOff: action.whenOff) {
            withAnimation(.easeOut(duration: 0.2)) { asking = action }
            AccessibilityNotification.Announcement("Your computer is off").post()
        }
    }

    /// Keep (`nil`) leaves the job where it was; the other runs the tap.
    private func settle(_ action: JobPageAction?) {
        withAnimation(.easeOut(duration: 0.2)) {
            confirming = nil
            kept = true
        }
        action?.run()
    }

    /// Not now (`nil`) leaves the job where it was; the other runs the tap, to go once the computer is on.
    private func answer(_ action: JobPageAction?) {
        withAnimation(.easeOut(duration: 0.2)) {
            asking = nil
            answered = true
        }
        action?.run()
    }

    /// The page's paper, clear at the top and whole `fade` lower.
    private func ground(fade: CGFloat) -> some View {
        let paper = daylight.color(.surface)
        return VStack(spacing: 0) {
            LinearGradient(colors: [paper.opacity(0), paper], startPoint: .top, endPoint: .bottom)
                .frame(height: scale(fade))
            paper
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

extension JobPagePin where Above == EmptyView {
    init(
        soft: JobPageAction? = nil, main: JobPageAction? = nil, guarded: Bool = false, computerOff: Bool = false,
        asksFirst: Bool = false, confirmsFirst: Bool = false, onHeight: @escaping (CGFloat) -> Void = { _ in }
    ) {
        self.init(
            soft: soft, main: main, guarded: guarded, deep: false, computerOff: computerOff, asksFirst: asksFirst,
            confirmsFirst: confirmsFirst, onHeight: onHeight
        ) { EmptyView() }
    }
}

/// "Your computer is off" (`headline`) and what happens once it's on (body, muted), over Not now.
private struct OffAsk: View {
    let line: String
    @Environment(\.daylight) private var daylight
    @Environment(\.designScale) private var scale

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Your computer is off")
                .textStyle(.headline)
                .foregroundStyle(daylight.color(.text))
            Text(verbatim: line)
                .textStyle(.body)
                .foregroundStyle(daylight.color(.textMuted))
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, scale(JobPageMetrics.offLineGap))
        }
        .accessibilityElement(children: .combine)
        .padding(.leading, scale(JobsMetrics.margin))
        .padding(.bottom, scale(JobPageMetrics.offAskBelow))
        .frame(width: scale(DesignScale.designWidth), alignment: .leading)
    }
}

/// The pinned buttons, in design points (`look/full`): 18 of paper over them, fading in over 22; the soft
/// button 20 over the main one; the main one 34 above the foot. A note over them gets 44, fading in over
/// 30. A line over them sits 16 above.
extension JobPageMetrics {
    static let pinTop: CGFloat = 18
    static let pinFade: CGFloat = 22
    static let pinBottom: CGFloat = 34
    static let buttonGap = SpaceToken.space5.points
    static let deepTop: CGFloat = 44
    static let deepFade: CGFloat = 30
    static let lineAbove = SpaceToken.space4.points
    /// The computer-off ask (`look/full/macoff`): its line 4 under "Your computer is off", 4 over Not now.
    static let offLineGap: CGFloat = 4
    static let offAskBelow: CGFloat = 4
    static let aboveKeyboard = SpaceToken.space3.points
    /// After a Send, the next page's buttons at 40% for about a second (`look/dbltap.html` B).
    static let guardedOpacity = 0.4
    static let guardFor: Duration = .seconds(1)

    /// Where the pin starts with the main button alone, or with the soft one over it.
    static func pinY(buttons: Int) -> CGFloat {
        let box = FirstRunMetrics.buttonBox.height
        let stack = CGFloat(buttons) * box + CGFloat(max(0, buttons - 1)) * buttonGap
        return DesignScale.designHeight - pinBottom - stack - pinTop
    }
}
