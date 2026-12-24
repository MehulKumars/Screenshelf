import Photos
import UniformTypeIdentifiers

enum PhotoStore {
  static func list(everything: Bool, albums: [String]) -> [[String: Any]] {
    let options = PHFetchOptions()
    options.sortDescriptors = [NSSortDescriptor(key: "creationDate", ascending: false)]
    if !everything {
      options.predicate = NSPredicate(format: "(mediaSubtypes & %d) != 0", PHAssetMediaSubtype.photoScreenshot.rawValue)
    }

    var seen = Set<String>()
    var found: [[String: Any]] = []
    func add(_ assets: PHFetchResult<PHAsset>) {
      assets.enumerateObjects { asset, _, _ in
        guard seen.insert(asset.localIdentifier).inserted else { return }
        found.append([
          "id": asset.localIdentifier,
          "uri": "ph://\(asset.localIdentifier)",
          "filename": "",
          "width": asset.pixelWidth,
          "height": asset.pixelHeight,
          "takenAt": (asset.creationDate ?? asset.modificationDate ?? Date()).timeIntervalSince1970 * 1000,
        ])
      }
    }
    add(PHAsset.fetchAssets(with: .image, options: options))

    if !everything && !albums.isEmpty {
      let images = PHFetchOptions()
      images.predicate = NSPredicate(format: "mediaType = %d", PHAssetMediaType.image.rawValue)
      PHAssetCollection.fetchAssetCollections(withLocalIdentifiers: albums, options: nil).enumerateObjects { album, _, _ in
        add(PHAsset.fetchAssets(in: album, options: images))
      }
    }
    return found
  }

  static func albums() -> [[String: Any]] {
    let images = PHFetchOptions()
    images.predicate = NSPredicate(format: "mediaType = %d", PHAssetMediaType.image.rawValue)
    var found: [[String: Any]] = []
    PHAssetCollection.fetchAssetCollections(with: .album, subtype: .any, options: nil).enumerateObjects { album, _, _ in
      let count = PHAsset.fetchAssets(in: album, options: images).count
      if count > 0 {
        found.append(["id": album.localIdentifier, "name": album.localizedTitle ?? "Unnamed album", "count": count])
      }
    }
    return found.sorted { ($0["count"] as? Int ?? 0) > ($1["count"] as? Int ?? 0) }
  }

  /// The original file and its MIME type. Blocks, so only call it from a background queue.
  static func data(for id: String, allowCloud: Bool) throws -> (Data, String) {
    guard let asset = PHAsset.fetchAssets(withLocalIdentifiers: [id], options: nil).firstObject else {
      throw ImageGoneException(id)
    }
    let options = PHImageRequestOptions()
    options.isSynchronous = true
    options.deliveryMode = .highQualityFormat
    options.version = .current
    options.isNetworkAccessAllowed = allowCloud

    var result: (Data, String)?
    PHImageManager.default().requestImageDataAndOrientation(for: asset, options: options) { data, type, _, _ in
      if let data {
        result = (data, type.flatMap { UTType($0)?.preferredMIMEType } ?? "image/png")
      }
    }
    guard let result else { throw UnreadableImageException(id) }
    return result
  }
}
