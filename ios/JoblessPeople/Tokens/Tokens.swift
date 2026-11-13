// Generated from design/tokens.json by app/tools/gen_tokens.py. Don't edit; rerun the script.

import CoreGraphics

enum ColorToken: String, CaseIterable, Sendable {
    case bg = "bg"
    case surface = "surface"
    case surfaceMuted = "surface-muted"
    case paper = "paper"
    case border = "border"
    case borderStrong = "border-strong"
    case switchOff = "switch-off"
    case text = "text"
    case textMuted = "text-muted"
    case textFaint = "text-faint"
    case accent = "accent"
    case onAccent = "on-accent"
    case accentSoft = "accent-soft"
    case scrim = "scrim"
    case ink = "ink"
    case onInk = "on-ink"
    case success = "success"
    case successSoft = "success-soft"
    case warning = "warning"
    case warningSoft = "warning-soft"
    case error = "error"
    case errorSoft = "error-soft"
    case done = "done"
    case doneSoft = "done-soft"
    case pending = "pending"
    case pendingSoft = "pending-soft"
    case skipped = "skipped"
    case skippedSoft = "skipped-soft"

    /// 0xRRGGBB in Light and in Evening.
    var hex: (light: UInt32, evening: UInt32) {
        switch self {
        case .bg: (0xF3F0E8, 0x0B0B03)
        case .surface: (0xF8F6F0, 0x131309)
        case .surfaceMuted: (0xE8E3D6, 0x1C1C10)
        case .paper: (0xFDFCF9, 0xE4E0D4)
        case .border: (0xDDD6C7, 0x272719)
        case .borderStrong: (0x77736A, 0x6B6A52)
        case .switchOff: (0x848076, 0x6B6A52)
        case .text: (0x0A232C, 0xD0C5A1)
        case .textMuted: (0x3A4F57, 0xAAA183)
        case .textFaint: (0x566569, 0x8B846F)
        case .accent: (0x044F53, 0xBBAC5E)
        case .onAccent: (0xF8F6F0, 0x121003)
        case .accentSoft: (0xDFE7DF, 0x28240D)
        case .scrim: (0x0A232C, 0x000000)
        case .ink: (0x0A232C, 0x1C1C10)
        case .onInk: (0xF8F6F0, 0xD0C5A1)
        case .success: (0x45613E, 0x899E63)
        case .successSoft: (0xE3E8D6, 0x1F2412)
        case .warning: (0x7F5B14, 0xE09348)
        case .warningSoft: (0xF1E6CC, 0x321D0A)
        case .error: (0x8C3532, 0xD16B61)
        case .errorSoft: (0xF3E1D9, 0x331714)
        case .done: (0x45613E, 0x899E63)
        case .doneSoft: (0xE3E8D6, 0x1F2412)
        case .pending: (0x3C5260, 0xA49C84)
        case .pendingSoft: (0xE1E4DF, 0x221F16)
        case .skipped: (0x636768, 0x898476)
        case .skippedSoft: (0xE9E5DC, 0x191710)
        }
    }

    /// 0xRRGGBB in Evening's lamplight, once Dim the lights is done; nil where it stays as it is.
    var lamplight: UInt32? {
        switch self {
        case .text: 0xB6AB88
        case .paper: 0xC7C3B7
        case .textMuted: 0x948B6E
        case .accent: 0xA49547
        case .onInk: 0xB6AB88
        default: nil
        }
    }
}

enum TextStyle: String, CaseIterable, Sendable {
    case display = "display"
    case title1 = "title-1"
    case title2 = "title-2"
    case headline = "headline"
    case body = "body"
    case callout = "callout"
    case caption = "caption"
    case label = "label"
    case numeral = "numeral"

    var spec: TypeSpec {
        switch self {
        case .display:
            TypeSpec(family: .display, size: 34, lineHeight: 40, weight: 400, trackingEm: 0, uppercase: false)
        case .title1: TypeSpec(family: .display, size: 28, lineHeight: 36, weight: 400, trackingEm: 0, uppercase: false)
        case .title2: TypeSpec(family: .display, size: 22, lineHeight: 28, weight: 400, trackingEm: 0, uppercase: false)
        case .headline: TypeSpec(family: .sans, size: 17, lineHeight: 24, weight: 600, trackingEm: 0, uppercase: false)
        case .body: TypeSpec(family: .sans, size: 16, lineHeight: 24, weight: 400, trackingEm: 0, uppercase: false)
        case .callout: TypeSpec(family: .sans, size: 14, lineHeight: 20, weight: 400, trackingEm: 0, uppercase: false)
        case .caption: TypeSpec(family: .sans, size: 12, lineHeight: 16, weight: 400, trackingEm: 0, uppercase: false)
        case .label: TypeSpec(family: .sans, size: 11, lineHeight: 16, weight: 500, trackingEm: 0.08, uppercase: true)
        case .numeral: TypeSpec(family: .sans, size: 26, lineHeight: 32, weight: 500, trackingEm: 0, uppercase: false)
        }
    }
}

enum SpaceToken: String, CaseIterable, Sendable {
    case space1 = "space-1"
    case space2 = "space-2"
    case space3 = "space-3"
    case space4 = "space-4"
    case space5 = "space-5"
    case space6 = "space-6"
    case space8 = "space-8"
    case space10 = "space-10"
    case space12 = "space-12"
    case space16 = "space-16"
    case screenMargin = "screen-margin"
    case cardPadding = "card-padding"
    case gapLine = "gap-line"
    case gapBlock = "gap-block"
    case gapSection = "gap-section"
    case rowMinHeight = "row-min-height"

    var points: CGFloat {
        switch self {
        case .space1: 4
        case .space2: 8
        case .space3: 12
        case .space4: 16
        case .space5: 20
        case .space6: 24
        case .space8: 32
        case .space10: 40
        case .space12: 48
        case .space16: 64
        case .screenMargin: 24
        case .cardPadding: 20
        case .gapLine: 8
        case .gapBlock: 20
        case .gapSection: 40
        case .rowMinHeight: 64
        }
    }
}

enum RadiusToken: String, CaseIterable, Sendable {
    case radiusSm = "radius-sm"
    case radiusMd = "radius-md"
    case radiusLg = "radius-lg"
    case radiusXl = "radius-xl"

    var points: CGFloat {
        switch self {
        case .radiusSm: 6
        case .radiusMd: 10
        case .radiusLg: 16
        case .radiusXl: 24
        }
    }
}

enum MotionToken: String, CaseIterable, Sendable {
    case snap = "snap"
    case settle = "settle"
    case fold = "fold"
    case push = "push"
    case leave = "leave"
    case inkIn = "ink-in"
    case inkOut = "ink-out"
    case scrimIn = "scrim-in"
    case scrimOut = "scrim-out"
    case reduced = "reduced"

    var spec: MotionSpec {
        switch self {
        case .snap: .spring(response: 0.25, damping: 1)
        case .settle: .spring(response: 0.5, damping: 0.74)
        case .fold: .spring(response: 0.42, damping: 0.72)
        case .push: .spring(response: 0.38, damping: 1)
        case .leave: .spring(response: 0.28, damping: 1)
        case .inkIn: .easeOut(duration: 0.09)
        case .inkOut: .spring(response: 0.3, damping: 0.6)
        case .scrimIn: .easeOut(duration: 0.3)
        case .scrimOut: .easeOut(duration: 0.22)
        case .reduced: .easeOut(duration: 0.2)
        }
    }
}
