import XCTest

/// Uses the finished app the way a person would. Results and pictures go to the folder named by SHOTS.
final class TryTests: XCTestCase {
  private let app = XCUIApplication(bundleIdentifier: "com.mehulkumars.screenshelf")
  private let phone = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  private let out = URL(fileURLWithPath: ProcessInfo.processInfo.environment["SHOTS"] ?? NSTemporaryDirectory())
  private var taken = 0
  private var report = ""

  private struct Failed: Error, CustomStringConvertible { let description: String }

  private func note(_ line: String) {
    report += line + "\n"
    try? report.write(to: out.appendingPathComponent("results.txt"), atomically: true, encoding: .utf8)
  }

  private func picture(_ name: String) {
    taken += 1
    let file = out.appendingPathComponent(String(format: "%02d-%@.png", taken, name))
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: file)
  }

  /// Whether the clock at the top left is lighter than what is behind it, judged from the picture on the screen.
  private func clockIsLight() throws -> Bool {
    guard let image = XCUIScreen.main.screenshot().image.cgImage else { throw Failed(description: "no picture of the screen") }
    let w = CGFloat(image.width), h = CGFloat(image.height)
    guard let clock = image.cropping(to: CGRect(x: w * 0.12, y: h * 0.026, width: w * 0.13, height: h * 0.022).integral) else { throw Failed(description: "could not cut out the clock") }
    var grey = [UInt8](repeating: 0, count: clock.width * clock.height)
    let drawn = grey.withUnsafeMutableBytes { buffer -> Bool in
      guard let context = CGContext(data: buffer.baseAddress, width: clock.width, height: clock.height, bitsPerComponent: 8, bytesPerRow: clock.width, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return false }
      context.draw(clock, in: CGRect(x: 0, y: 0, width: clock.width, height: clock.height))
      return true
    }
    guard drawn else { throw Failed(description: "could not read the clock") }
    grey.sort()
    let behind = Int(grey[grey.count / 2])
    return Int(grey[grey.count * 98 / 100]) - behind > behind - Int(grey[grey.count * 2 / 100])
  }

  @discardableResult
  private func step(_ name: String, _ job: () throws -> String?) -> Bool {
    let start = Date()
    do {
      let extra = try job()
      note("ok    \(name) (\(String(format: "%.1f", Date().timeIntervalSince(start)))s)\(extra.map { ": " + $0 } ?? "")")
      return true
    } catch {
      picture("failed")
      note("FAIL  \(name): \(error)\n      On screen: \(words().prefix(30).joined(separator: " / ").prefix(900))")
      return false
    }
  }

  private func words() -> [String] {
    guard let tree = try? app.snapshot() else { return ["nothing: the app is not running"] }
    var found: [String] = []
    func walk(_ e: XCUIElementSnapshot) {
      if !e.label.isEmpty, found.last != e.label { found.append(e.label) }
      e.children.forEach(walk)
    }
    walk(tree)
    return found
  }

  private func find(_ format: String, _ text: String) -> XCUIElement {
    app.descendants(matching: .any).matching(NSPredicate(format: "label \(format) %@", text)).firstMatch
  }

  @discardableResult
  private func wait(_ text: String, exactly: Bool = false, for seconds: TimeInterval = 20) throws -> XCUIElement {
    let e = find(exactly ? "==" : "CONTAINS[c]", text)
    guard e.waitForExistence(timeout: seconds) else { throw Failed(description: "did not see \"\(text)\"") }
    return e
  }

  private func search(_ text: String, expect: String) throws {
    let clear = find("==", "Clear")
    if clear.exists { clear.tap() }
    try wait("Search your screenshots", exactly: true).tap()
    app.typeText(text)
    try wait(expect, for: 15)
  }

  func testTheApp() {
    continueAfterFailure = true
    app.launch()

    // An earlier try may have got past this already, in which case the library is what opens.
    let library = find("ENDSWITH", " screenshots")
    guard step("opens to the welcome screen", {
      let welcome = find("==", "Allow photo access")
      let end = Date().addingTimeInterval(120)
      while !welcome.exists, !library.exists {
        if Date() > end { throw Failed(description: "neither the welcome screen nor the library showed") }
        sleep(1)
      }
      if library.exists { return "already past it" }
      sleep(2)
      picture("welcome")
      return nil
    }) else { return XCTFail("The app did not open") }

    let read = step("finds and reads all 30 screenshots") {
      let start = Date()
      if !library.exists { try wait("Allow photo access", exactly: true).tap() }
      // The box slides in late on a slow machine, and a tap while it moves is lost, so keep at it until it has gone.
      let allow = phone.buttons["Allow Full Access"]
      let welcome = find("==", "Allow photo access")
      let end = Date().addingTimeInterval(240)
      while !library.exists, welcome.exists || allow.exists {
        if Date() > end { throw Failed(description: "the photo permission box did not go away") }
        if allow.exists, allow.isHittable { allow.tap() }
        sleep(2)
      }
      try wait("30 screenshots", exactly: true, for: 600)
      sleep(1)
      picture("wall")
      return String(format: "about %.0f ms each on this simulator", Date().timeIntervalSince(start) * 1000 / 30)
    }
    guard read else { return XCTFail("It did not read the screenshots") }

    for (text, expected) in [
      ("shoes", "Court Low Sneakers"), ("paisa", "Sharma Medical"), ("sneekers", "Showing sneakers"), ("flight", "Boarding pass"),
      ("blood report", "Complete blood count"), ("wifi password", ", private"), ("zebra", "No match"),
    ] {
      step("search: \(text)") {
        try search(text, expect: expected)
        if text == "shoes" { sleep(1); picture("search") }
        return nil
      }
    }

    var lightOnPicture: Bool?, lightOnShelf: Bool?
    step("opens a screenshot and finds the address on it") {
      try search("electricity", expect: "Matched:")
      try wait("Matched:").tap()
      try wait("Copy text", exactly: true)
      sleep(1)
      picture("viewer")
      lightOnPicture = try clockIsLight()
      try wait(". Details").tap()
      try wait("help@yamunapower")
      sleep(1)
      picture("details")
      return nil
    }

    step("closes back to the library") {
      app.swipeDown(velocity: .fast) // Pulling the details down closes them and leaves the picture open.
      sleep(3)
      if find("CONTAINS", "help@yamunapower").exists { throw Failed(description: "pulling the details down did not close them") }
      try wait("Close", exactly: true).tap()
      sleep(2)
      // The same cross clears the words, then leaves the search.
      try wait("Clear", exactly: true).tap()
      try wait("Close search", exactly: true).tap()
      try wait("Shelf", exactly: true).tap()
      sleep(1)
      picture("shelf")
      lightOnShelf = try clockIsLight()
      return nil
    }

    step("the clock is readable on every screen") {
      guard lightOnPicture == true else { throw Failed(description: "it is dark on a picture, which is always dark") }
      guard lightOnShelf == false else { throw Failed(description: "it is light on the shelf, which is light") }
      return nil
    }

    step("keeps its library after a restart") {
      app.terminate()
      app.launch()
      try wait("30 screenshots", exactly: true, for: 40)
      sleep(3)
      picture("restart")
      return nil
    }

    if report.contains("FAIL") { XCTFail("Some steps failed") }
  }
}
