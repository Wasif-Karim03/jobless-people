import UIKit

/// The Brush icons as pictures, each drawn once per size. Shown as vectors, every icon's thousands
/// of points were drawn again whenever a screen was built: about half of a tab switch (Bamyani,
/// October 13: the switch was slow). Each is kept on disk too, so a launch reads them back: drawing
/// the first screen's took 317 ms of every launch (October 30).
enum IconImages {
    private static var drawn: [Key: UIImage] = [:]

    /// `name` at `points` square and `scale` pixels per point, as a template; nil when it isn't in
    /// the assets or has no size.
    static func image(_ name: IconName, points: CGFloat, scale: CGFloat) -> UIImage? {
        let key = Key(name: name, points: points, scale: scale)
        if let image = drawn[key] { return image }
        guard points > 0, scale > 0 else { return nil }
        let file = Shelf.file(of: key)
        if let file, let data = try? Data(contentsOf: file), let kept = UIImage(data: data, scale: scale) {
            let image = kept.withRenderingMode(.alwaysTemplate)
            drawn[key] = image
            return image
        }
        guard let vector = UIImage(named: name.rawValue) else { return nil }
        let format = UIGraphicsImageRendererFormat()
        format.scale = scale
        let size = CGSize(width: points, height: points)
        let image = UIGraphicsImageRenderer(size: size, format: format)
            .image { _ in vector.draw(in: CGRect(origin: .zero, size: size)) }
            .withRenderingMode(.alwaysTemplate)
        drawn[key] = image
        if let file { Task { await Shelf.keep(image, at: file) } }
        return image
    }

    /// Drops the pictures in memory, as a new launch starts (tests).
    static func forget() { drawn = [:] }

    struct Key: Hashable {
        var name: IconName
        var points: CGFloat
        var scale: CGFloat
    }

    /// The drawn icons on disk, in Caches, for this build's assets only.
    enum Shelf {
        /// Named for when the assets were built, so new icons are drawn again; another build's go.
        static let folder: URL? = {
            let files = FileManager.default
            guard let caches = files.urls(for: .cachesDirectory, in: .userDomainMask).first,
                let assets = Bundle.main.url(forResource: "Assets", withExtension: "car"),
                let built = try? assets.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate
            else { return nil }
            let shelf = caches.appending(path: "Icons", directoryHint: .isDirectory)
            let folder = shelf.appending(path: "\(Int(built.timeIntervalSince1970))", directoryHint: .isDirectory)
            guard !files.fileExists(atPath: folder.path()) else { return folder }
            try? files.removeItem(at: shelf)
            return (try? files.createDirectory(at: folder, withIntermediateDirectories: true)).map { folder }
        }()

        static func file(of key: Key) -> URL? {
            folder?.appending(path: "\(key.name.rawValue)-\(key.points)-\(key.scale).png")
        }

        /// Written off the main actor: the drawing is what the screen waits for, not the file.
        @concurrent nonisolated static func keep(_ image: UIImage, at file: URL) async {
            try? image.pngData()?.write(to: file, options: .atomic)
        }
    }
}
