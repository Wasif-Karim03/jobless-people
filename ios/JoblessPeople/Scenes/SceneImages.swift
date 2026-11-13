import ImageIO
import UIKit

/// A painting's layer images, read from their files and decoded before they show, at the pixels
/// the screen has: the files are 3x, and a 2x phone gets them downsampled as they're read. Not
/// `UIImage(named:)`: its cache would keep every scene of the day decoded, and it doesn't look for
/// 3x files on a 2x phone.
///
/// One for the app, by asset and scale: views that show a layer at once share its image and its
/// decoding. It holds the images of the painting last asked for, so a tab switch finds them decoded
/// (Bamyani, October 13: each switch decoded them again and faded them in). Another painting's
/// image goes once no view holds it, as a turn's old painting does once its bands have crossed.
final class SceneImages {
    static let shared = SceneImages()
    /// The files' pixels per point.
    nonisolated static let fileScale: CGFloat = 3

    private var kept: [Key: Kept] = [:]
    private var decoding: [Key: Task<UIImage?, Never>] = [:]
    /// The painting last asked for: its images, every cut and scale, even while no view shows them.
    private var held: [Key: UIImage] = [:]

    /// `layers`' images at `scale` pixels per design point; by default the files' own.
    static func load(_ layers: [SceneLayer], scale: CGFloat = fileScale) async -> [String: UIImage] {
        await shared.images(for: layers, scale: scale)
    }

    /// The pixels per design point a screen shows: its own per point times the width factor, at
    /// most the files'. At 3x it is the files as they are.
    static func scale(display: CGFloat, design: DesignScale) -> CGFloat {
        min(fileScale, display * design.factor)
    }

    /// The images of `layers` at `scale`, decoding only those no view holds yet.
    func images(for layers: [SceneLayer], scale: CGFloat) async -> [String: UIImage] {
        let scale = min(Self.fileScale, scale)
        var images: [String: UIImage] = [:]
        for layer in layers {
            let key = Key(asset: layer.asset, scale: scale)
            if let image = kept[key]?.image {
                images[layer.asset] = image
                continue
            }
            let task = decoding[key] ?? Task { await Self.decode(layer, scale: scale) }
            decoding[key] = task
            let image = await task.value
            if decoding[key] == task { decoding[key] = nil }
            guard let image else { continue }
            kept[key] = Kept(image: image)
            images[layer.asset] = image
        }
        let paintings = Set(layers.map { Self.painting(of: $0.asset) })
        held = held.filter { paintings.contains(Self.painting(of: $0.key.asset)) }
        for (asset, image) in images { held[Key(asset: asset, scale: scale)] = image }
        return images
    }

    /// Every one of `layers`' images at `scale` if all are decoded already, else nil.
    func decoded(_ layers: [SceneLayer], scale: CGFloat) -> [String: UIImage]? {
        let scale = min(Self.fileScale, scale)
        var images: [String: UIImage] = [:]
        for layer in layers {
            guard let image = kept[Key(asset: layer.asset, scale: scale)]?.image else { return nil }
            images[layer.asset] = image
        }
        return images
    }

    /// The painting a layer is cut from: its asset's first word, "morning" in "morning-01-clouds".
    private static func painting(of asset: String) -> Substring { asset.prefix { $0 != "-" } }

    /// One layer's file, decoded off the main actor as it's read: as it is at the files' scale, else
    /// downsampled to the layer's size at `scale`. ImageIO decodes, not `byPreparingForDisplay()`:
    /// that failed on every layer ("Error -17102 decompressing image") and handed the file back
    /// undecoded, to be decoded on the main thread as it first drew (October 19).
    @concurrent nonisolated private static func decode(_ layer: SceneLayer, scale: CGFloat) async -> UIImage? {
        guard let url = Bundle.main.url(forResource: "\(layer.asset)@3x", withExtension: "png"),
            let source = CGImageSourceCreateWithURL(url as CFURL, [kCGImageSourceShouldCache: false] as CFDictionary)
        else { return nil }
        let image: CGImage?
        if scale < fileScale {
            let longest = (max(layer.frame.width, layer.frame.height) * scale).rounded(.up)
            let options: [CFString: Any] = [
                kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceCreateThumbnailWithTransform: true,
                kCGImageSourceShouldCacheImmediately: true,
                kCGImageSourceThumbnailMaxPixelSize: Int(longest),
            ]
            image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
        } else {
            let options: [CFString: Any] = [
                kCGImageSourceShouldCache: true,
                kCGImageSourceShouldCacheImmediately: true,
            ]
            image = CGImageSourceCreateImageAtIndex(source, 0, options as CFDictionary)
        }
        return image.map { UIImage(cgImage: $0, scale: scale, orientation: .up) }
    }

    private struct Key: Hashable {
        var asset: String
        var scale: CGFloat
    }

    /// Held weakly: the views that show it keep it.
    private struct Kept {
        weak var image: UIImage?
    }
}
