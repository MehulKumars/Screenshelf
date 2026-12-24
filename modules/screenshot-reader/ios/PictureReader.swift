import CoreGraphics
import Foundation
import ImageIO
import Vision

/// Reads the text, contents and fingerprint of one picture. Everything runs on the phone.
enum PictureReader {
  private static let tall = 2.6
  private static let cell = 8

  static func read(_ data: Data, id: String, labels: Bool) throws -> [String: Any] {
    guard let source = CGImageSourceCreateWithData(data as CFData, nil),
      let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
    else { throw UnreadableImageException(id) }

    var lines: [[String: Any]] = []
    for tile in tiles(of: image) {
      lines += try autoreleasepool { try readLines(tile.image, top: tile.top, fullHeight: Double(image.height)) }
    }
    return ["lines": lines, "labels": labels ? label(image) : [], "hash": hash(image), "grid": colours(image)]
  }

  /// Splits long scrolling screenshots into pieces about as tall as a normal screen. Vision shrinks what it is given,
  /// so text in a very tall picture would otherwise become too small to read.
  private static func tiles(of image: CGImage) -> [(image: CGImage, top: Double)] {
    let width = image.width
    let height = image.height
    guard Double(height) > Double(width) * tall else { return [(image, 0)] }

    var out: [(CGImage, Double)] = []
    let tileHeight = width * 2
    let step = tileHeight - width / 6  // The overlap keeps lines on a seam whole in at least one tile.
    var top = 0
    while top < height {
      let bottom = min(top + tileHeight, height)
      if let piece = image.cropping(to: CGRect(x: 0, y: top, width: width, height: bottom - top)) {
        out.append((piece, Double(top)))
      }
      if bottom == height { break }
      top += step
    }
    return out
  }

  private static func readLines(_ image: CGImage, top: Double, fullHeight: Double) throws -> [[String: Any]] {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    request.automaticallyDetectsLanguage = true
    if let supported = try? request.supportedRecognitionLanguages() {
      // Prefer the languages this phone is set up for. English comes along because most screens have some.
      let wanted = Locale.preferredLanguages.compactMap { preferred in
        supported.first { $0.prefix(2) == preferred.prefix(2) }
      }
      var ordered: [String] = []
      for language in wanted + ["en-US"] where supported.contains(language) && !ordered.contains(language) {
        ordered.append(language)
      }
      request.recognitionLanguages = ordered
    }
    // Screenshots are always upright. Saying so stops Vision from guessing.
    try VNImageRequestHandler(cgImage: image, orientation: .up).perform([request])

    let height = Double(image.height)
    return (request.results ?? []).compactMap { observation in
      guard let best = observation.topCandidates(1).first else { return nil }
      let text = best.string
      var words: [String] = []
      var positions: [Double] = []
      for piece in text.split(whereSeparator: \.isWhitespace) {
        words.append(String(piece))
        let box = (try? best.boundingBox(for: piece.startIndex..<piece.endIndex))??.boundingBox ?? observation.boundingBox
        positions += [box.minX, box.width]
      }
      guard !words.isEmpty else { return nil }
      let box = observation.boundingBox  // Origin at the bottom left, unlike everything else.
      return [
        "t": words.joined(separator: " "),
        "x": box.minX,
        "y": ((1 - box.maxY) * height + top) / fullHeight,
        "w": box.width,
        "h": box.height * height / fullHeight,
        "c": Double(best.confidence),
        "wx": positions,
      ]
    }
  }

  private static func label(_ image: CGImage) -> [[String: Any]] {
    let request = VNClassifyImageRequest()
    // Labels are a bonus. If the classifier is unavailable, as on some simulators, text search still works.
    guard (try? VNImageRequestHandler(cgImage: image, orientation: .up).perform([request])) != nil else { return [] }
    return (request.results ?? [])
      .filter { $0.hasMinimumRecall(0.01, forPrecision: 0.9) }
      .prefix(8)
      .map { ["name": $0.identifier, "c": max(Double($0.confidence), 0.6)] }
  }

  /// Average colour of each cell in a grid 8 wide and 16 high.
  private static func colours(_ image: CGImage) -> String {
    let w = 8 * cell
    let h = 16 * cell
    var pixels = [UInt8](repeating: 0, count: w * h * 4)
    let drawn = pixels.withUnsafeMutableBytes { buffer -> Bool in
      guard let context = CGContext(
        data: buffer.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
      else { return false }
      context.interpolationQuality = .medium
      context.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
      return true
    }
    guard drawn else { return "" }

    var sums = [Int](repeating: 0, count: 8 * 16 * 3)
    for y in 0..<h {
      for x in 0..<w {
        let at = (y / cell * 8 + x / cell) * 3
        let p = (y * w + x) * 4
        for c in 0..<3 { sums[at + c] += Int(pixels[p + c]) }
      }
    }
    return sums.map { String(format: "%02x", $0 / (cell * cell)) }.joined()
  }

  /// One bit per pair of neighbours in a 9 by 8 grid of average brightness. Near-identical pictures get near-identical bits.
  private static func hash(_ image: CGImage) -> String {
    let w = 9 * cell
    let h = 8 * cell
    var pixels = [UInt8](repeating: 0, count: w * h)
    let drawn = pixels.withUnsafeMutableBytes { buffer -> Bool in
      guard let context = CGContext(
        data: buffer.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w,
        space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)
      else { return false }
      context.interpolationQuality = .high
      context.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
      return true
    }
    guard drawn else { return "" }

    var grid = [[Int]](repeating: [Int](repeating: 0, count: 9), count: 8)
    for y in 0..<h { for x in 0..<w { grid[y / cell][x / cell] += Int(pixels[y * w + x]) } }
    return grid.map { row in
      let bits = (0..<8).reduce(0) { $0 << 1 | (row[$1] < row[$1 + 1] ? 1 : 0) }
      return String(format: "%02x", bits)
    }.joined()
  }
}
