import ExpoModulesCore
import Photos

struct ListOptions: Record {
  /// Every image we may see, not just screenshots. Used when the person picked individual photos.
  @Field var everything: Bool = false
  /// Album ids to include as well as screenshots.
  @Field var folders: [String] = []
}

struct ReadOptions: Record {
  /// Android only: iOS works out the language itself.
  @Field var hindi: Bool = false
  @Field var labels: Bool = true
  /// Whether the system may fetch the original from the person's own iCloud library.
  @Field var allowCloud: Bool = true
}

final class ImageGoneException: GenericException<String> {
  override var code: String { "ERR_IMAGE_GONE" }
  override var reason: String { "Image \(param) is no longer on this device" }
}

final class UnreadableImageException: GenericException<String> {
  override var code: String { "ERR_UNREADABLE" }
  override var reason: String { "Could not read image \(param)" }
}

public final class ScreenshotReaderModule: Module {
  /// Two at a time keeps the Neural Engine busy without starving the interface.
  private let queue = DispatchQueue(label: "screenshot-reader", qos: .utility, attributes: .concurrent)

  public func definition() -> ModuleDefinition {
    Name("ScreenshotReader")

    AsyncFunction("list") { (options: ListOptions) -> [[String: Any]] in
      PhotoStore.list(everything: options.everything, albums: options.folders)
    }.runOnQueue(queue)

    AsyncFunction("folders") { () -> [[String: Any]] in
      PhotoStore.albums()
    }.runOnQueue(queue)

    AsyncFunction("read") { (id: String, options: ReadOptions) -> [String: Any] in
      try autoreleasepool {
        let (data, _) = try PhotoStore.data(for: id, allowCloud: options.allowCloud)
        return try PictureReader.read(data, id: id, labels: options.labels)
      }
    }.runOnQueue(queue)

    AsyncFunction("copyToFile") { (id: String, destination: URL) -> String in
      let (data, type) = try PhotoStore.data(for: id, allowCloud: true)
      try data.write(to: destination, options: [.atomic, .completeFileProtection])
      return type
    }.runOnQueue(queue)
  }
}
