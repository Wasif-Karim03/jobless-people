import PDFKit
import SwiftUI

/// A PDF's pages one under the other, each the page's width on the look's paper, 16 apart, scrolling from
/// where the page's words would start; read only, pinch or double-tap to zoom (decisions §6,
/// `look/full/file`). Drawn as pictures, so every page shows whole at once.
struct PaperPages: UIViewRepresentable {
    let url: URL
    /// 0xRRGGBB: the look's `paper` and `scrim`.
    let paper: UInt32
    let scrim: UInt32
    @Environment(\.designScale) private var scale
    @Environment(\.displayScale) private var displayScale

    func makeUIView(context: Context) -> PaperScroller { PaperScroller() }

    func updateUIView(_ view: PaperScroller, context: Context) {
        let m = JobPageMetrics.self
        view.place(
            .init(
                url: url, paper: paper, scrim: scrim, width: scale(JobsMetrics.width), gap: scale(m.fileGap),
                top: scale(NotePageMetrics.pageFade + m.underRoom + m.fileTop),
                bottom: scale(NotePageMetrics.bottomRoom), shadowDown: scale(m.paperDown),
                shadowBlur: scale(m.paperBlur), pixels: displayScale))
    }
}

/// The scroll view the pages sit in, zooming them together.
final class PaperScroller: UIScrollView, UIScrollViewDelegate {
    struct Layout: Equatable {
        var url: URL
        var paper: UInt32
        var scrim: UInt32
        var width: CGFloat
        var gap: CGFloat
        var top: CGFloat
        var bottom: CGFloat
        var shadowDown: CGFloat
        var shadowBlur: CGFloat
        var pixels: CGFloat
    }

    private let pages = UIView()
    private var layout: Layout?
    private var laidOutWidth: CGFloat = 0

    init() {
        super.init(frame: .zero)
        delegate = self
        minimumZoomScale = 1
        maximumZoomScale = Paper.zoom
        showsVerticalScrollIndicator = false
        showsHorizontalScrollIndicator = false
        contentInsetAdjustmentBehavior = .never
        backgroundColor = .clear
        addSubview(pages)
        let twice = UITapGestureRecognizer(target: self, action: #selector(zoomByTwoTaps(_:)))
        twice.numberOfTapsRequired = 2
        addGestureRecognizer(twice)
    }

    required init?(coder: NSCoder) { nil }

    func place(_ new: Layout) {
        guard new != layout else { return }
        let first = layout == nil
        let redraw = layout.map { $0.url != new.url || $0.paper != new.paper || $0.width != new.width } ?? true
        layout = new
        contentInset = UIEdgeInsets(top: new.top, left: 0, bottom: new.bottom, right: 0)
        if redraw { draw(new) }
        laidOutWidth = 0
        setNeedsLayout()
        if first { contentOffset = CGPoint(x: 0, y: -new.top) }
    }

    /// Each page as a picture on the paper, sharp enough to zoom into.
    private func draw(_ layout: Layout) {
        pages.subviews.forEach { $0.removeFromSuperview() }
        guard let document = PDFDocument(url: layout.url) else { return }
        let paper = UIColor(Color(hex: layout.paper))
        for index in 0..<document.pageCount {
            guard let page = document.page(at: index) else { continue }
            let view = UIImageView(
                image: Paper.image(page, pixels: layout.width * layout.pixels * Paper.sharpness, paper: paper))
            view.layer.shadowColor = UIColor(Color(hex: layout.scrim)).cgColor
            view.layer.shadowOpacity = Float(JobPageMetrics.paperShadow)
            view.layer.shadowOffset = CGSize(width: 0, height: layout.shadowDown)
            view.layer.shadowRadius = layout.shadowBlur / 2
            view.isAccessibilityElement = true
            view.accessibilityLabel = page.string ?? "Page \(index + 1)"
            pages.addSubview(view)
        }
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        guard let layout, zoomScale == 1, bounds.width > 0, bounds.width != laidOutWidth else { return }
        laidOutWidth = bounds.width
        let left = (bounds.width - layout.width) / 2
        var y: CGFloat = 0
        for case let view as UIImageView in pages.subviews {
            let size = view.image?.size ?? .zero
            let height = size.width > 0 ? layout.width * size.height / size.width : 0
            view.frame = CGRect(x: left, y: y, width: layout.width, height: height)
            view.layer.shadowPath = UIBezierPath(rect: view.bounds).cgPath
            y += height + layout.gap
        }
        pages.frame = CGRect(x: 0, y: 0, width: bounds.width, height: max(0, y - layout.gap))
        contentSize = pages.frame.size
    }

    func viewForZooming(in scrollView: UIScrollView) -> UIView? { pages }

    @objc private func zoomByTwoTaps(_ tap: UITapGestureRecognizer) {
        guard zoomScale == 1 else {
            setZoomScale(1, animated: true)
            return
        }
        let at = tap.location(in: pages)
        let size = CGSize(width: bounds.width / Paper.twoTaps, height: bounds.height / Paper.twoTaps)
        zoom(
            to: CGRect(origin: CGPoint(x: at.x - size.width / 2, y: at.y - size.height / 2), size: size), animated: true
        )
    }
}

/// A PDF page drawn on the look's paper: its white multiplied by `paper`, so a sheet sits on the page in
/// Light and doesn't glare in Evening.
enum Paper {
    /// How far a page zooms, how far two taps take it, and how many times sharper than the screen it's drawn.
    static let zoom: CGFloat = 3
    static let twoTaps: CGFloat = 2
    static let sharpness: CGFloat = 2

    /// The page `pixels` wide, as tall as its own shape asks.
    static func image(_ page: PDFPage, pixels: CGFloat, paper: UIColor) -> UIImage {
        let plain = page.thumbnail(of: CGSize(width: pixels, height: pixels * 4), for: .mediaBox)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: plain.size, format: format).image { context in
            let all = CGRect(origin: .zero, size: plain.size)
            plain.draw(in: all)
            paper.setFill()
            context.fill(all, blendMode: .multiply)
        }
    }
}
