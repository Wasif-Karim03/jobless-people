import CoreGraphics

/// The brush images, at their design size: pixels ÷ 3.
enum Art: Hashable, Sendable {
    case paintingWide
    /// Today's taller cut of the same painting.
    case paintingTall
    /// 1, 2 or 3.
    case divider(Int)
    case tabMark
    case button
    case switchOn
    case switchOff
    case wheelBand
    /// Morrow's Talk to tabs, chosen and not, in their place: 1, 2 or 3.
    case tabOn(Int)
    case tabOff(Int)
    /// 1 or 2.
    case fieldLine(Int)
    case sheetEdge
    /// A done day on Habits: 1, 2 or 3.
    case dayDone(Int)
    /// The pale stroke behind a short label: the moment strip's and the valley widget's.
    case wordsStroke
    /// The paper's tooth, one seamless tile laid over the grounds.
    case paperGrain
    /// A painted open ring, 17 across: a task's on Plan or a checklist line's. 1, 2 or 3.
    case ringOpen(Int)
    /// Today's open day on Habits, painted, 10 across: 1, 2 or 3.
    case dayOpen(Int)
    /// A skipped step's ring, painted in short strokes, 21 across the middle: 1, 2 or 3.
    case ringDashed(Int)
    /// A puzzle's paper tile face down: a wash in the hour's sky paint (critique 25).
    case tileDown
    /// Face up: the page's surface with a faint wash.
    case tileUp
    /// The wet layer laid over a tile at multiply while it's held.
    case tilePressed
    /// The same three at a Which came first? strip's size (342 by 104), so the paper is never stretched.
    case stripDown
    case stripUp
    case stripPressed
    /// A tile's brushed edge at the valley boards' size (342 by 333), to cut a painting to.
    case boardUp
    /// A pad in Repeat: 1 to 4, each its own dab of a scene's paint.
    case pad(Int)
    /// A Jobs tab: 1 New, 2 In progress, 3 Ready, 4 Applied, each drawn at its own width.
    case jobsTab(Int)

    nonisolated static let todayCases: [Art] = [
        .paintingWide, .paintingTall, .divider(1), .divider(2), .divider(3), .tabMark,
    ]
    nonisolated static let controlCases: [Art] = [
        .button, .switchOn, .switchOff, .wheelBand, .fieldLine(1), .fieldLine(2), .sheetEdge,
    ] + (1...3).flatMap { [Art.tabOn($0), .tabOff($0)] }
    nonisolated static let habitsCases: [Art] = [.dayDone(1), .dayDone(2), .dayDone(3)]
    nonisolated static let strokeCases: [Art] = [.wordsStroke]
    nonisolated static let paperCases: [Art] = [.paperGrain]
    nonisolated static let ringCases: [Art] = (1...3).flatMap { [Art.ringOpen($0), .dayOpen($0), .ringDashed($0)] }

    /// Which of the three painted rings an item gets, from its id: the same one every launch
    /// (`hashValue` changes per launch), so a ring keeps its shape. FNV-1a over the id's bytes.
    nonisolated static func variant(for id: String) -> Int {
        var hash: UInt32 = 2_166_136_261
        for byte in id.utf8 {
            hash = (hash ^ UInt32(byte)) &* 16_777_619
        }
        return Int(hash % 3) + 1
    }
    nonisolated static let jobsCases: [Art] = (1...4).map { Art.jobsTab($0) }
    nonisolated static let puzzleCases: [Art] = [.tileDown, .tileUp, .tilePressed, .stripDown, .stripUp, .stripPressed, .boardUp, .pad(1), .pad(2), .pad(3), .pad(4)]

    var size: CGSize {
        switch self {
        case .paintingWide: CGSize(width: 390, height: 380)
        case .paintingTall: CGSize(width: 390, height: 480)
        case .divider: CGSize(width: 342, height: 5)
        case .tabMark: CGSize(width: 36, height: 14)
        case .button: CGSize(width: 366, height: 76)
        case .switchOn, .switchOff: CGSize(width: 54, height: 32)
        case .wheelBand: CGSize(width: 366, height: 68)
        case .tabOn, .tabOff: CGSize(width: 108, height: 56)
        case .fieldLine: CGSize(width: 342, height: 5)
        case .sheetEdge: CGSize(width: 502, height: 116)
        case .dayDone: CGSize(width: 14, height: 14)
        case .wordsStroke: CGSize(width: 502, height: 152)
        case .paperGrain: CGSize(width: 64, height: 64)
        case .ringOpen: CGSize(width: 20, height: 20)
        case .dayOpen: CGSize(width: 14, height: 14)
        case .ringDashed: CGSize(width: 26, height: 26)
        case .tileDown, .tileUp, .tilePressed: CGSize(width: 78, height: 78)
        case .stripDown, .stripUp, .stripPressed: CGSize(width: 342, height: 104)
        case .boardUp: CGSize(width: 342, height: 333)
        case .pad: CGSize(width: 166, height: 166)
        case .jobsTab(let place): CGSize(width: [59, 105, 73, 81][min(max(place, 1), 4) - 1], height: 41)
        }
    }

    func assetName(for daylight: Daylight) -> String {
        let look = daylight.look.rawValue
        // A face-down tile takes the hour's sky: Evening's, or Light's at morning or midday.
        let sky: Painting = daylight.look == .evening ? .evening : daylight.painting == .midday ? .midday : .morning
        return switch self {
        case .paintingWide: "\(daylight.painting.rawValue)-wide"
        case .paintingTall: "\(daylight.painting.rawValue)-tall"
        case .divider(let number): "divider-\(number)-\(look)"
        case .tabMark: "tab-mark-\(look)"
        case .button: "button-\(look)"
        case .switchOn: "switch-on-\(look)"
        case .switchOff: "switch-off-\(look)"
        case .wheelBand: "wheel-band-\(look)"
        case .tabOn(let place): "tab-on-\(place)-\(look)"
        case .tabOff(let place): "tab-off-\(place)-\(look)"
        case .fieldLine(let number): "field-line-\(number)-\(look)"
        case .sheetEdge: "sheet-edge-\(look)"
        case .dayDone(let number): "day-done-\(number)-\(look)"
        case .wordsStroke: "words-stroke-1-\(look)"
        case .paperGrain: "paper-grain-\(look)"
        case .ringOpen(let number): "ring-open-\(number)-\(look)"
        case .dayOpen(let number): "day-open-\(number)-\(look)"
        case .ringDashed(let number): "ring-dashed-\(number)-\(look)"
        case .tileDown: "tile-down-\(sky.rawValue)"
        case .tileUp: "tile-up-\(look)"
        case .tilePressed: "tile-pressed-\(look)"
        case .stripDown: "tile-strip-down-\(sky.rawValue)"
        case .stripUp: "tile-strip-up-\(look)"
        case .stripPressed: "tile-strip-pressed-\(look)"
        case .boardUp: "tile-board-up-\(look)"
        case .pad(let number): "pad-\(number)-\(look)"
        case .jobsTab(let place): "jobs-tab-\(place)-\(look)"
        }
    }
}
