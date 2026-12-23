import XCTest

final class GardeUI: XCTestCase {
  func dors(_ s: Double) { RunLoop.current.run(until: Date(timeIntervalSinceNow: s)) }
  func verrou() { XCUIDevice.shared.perform(NSSelectorFromString("pressLockButton")) }
  func testGarde() {
    let app = XCUIApplication(bundleIdentifier: "com.lisetlead.garde")
    app.launchEnvironment["MUET"] = ProcessInfo.processInfo.environment["MUET"] ?? ""
    let essais: [(String, Double)] = [
      ("rien", 12), ("natifseul", 12), ("session-muet", 12), ("weblong", 12), ("session-webvoix", 12),
      ("session-webvoix-gardien", 14), ("session-webvoix", 50), ("session-webvoix-gardien", 60), ("weblong", 50),
    ]
    for (mode, s) in essais {
      app.launchEnvironment["MODE"] = mode
      app.launch(); dors(9)
      NSLog("GARDE === %@ : verrouille %d s", mode, Int(s))
      verrou(); dors(s); verrou(); dors(2.5); XCUIDevice.shared.press(.home); dors(4)
      NSLog("GARDE === %@ : fini, etat %d", mode, app.state.rawValue)
      app.terminate()
    }
  }
}
