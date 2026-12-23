import XCTest

// En boucle : l'appli passe a l'arriere-plan, le rappel arrive, un appui la ramene.
// S'arrete-t-elle ? L'appli d'essai prevoit un rappel 2 et 3 minutes apres chaque retour.
final class Plantage: XCTestCase {
  let sb = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  let app = XCUIApplication(bundleIdentifier: "com.lisetlead.app")
  let mode = ProcessInfo.processInfo.environment["ESSAI_MODE"] ?? "rappel"
  let duree = Double(ProcessInfo.processInfo.environment["ESSAI_DUREE"] ?? "1500") ?? 1500

  func note(_ t: String) { NSLog("ESSAI-RAPPEL === %@", t) }
  func attendre(_ d: Date) { let s = d.timeIntervalSinceNow; if s > 0 { Thread.sleep(forTimeInterval: s) } }
  func minute(_ k: Double) -> Date {
    Date(timeIntervalSinceReferenceDate: (floor(Date().timeIntervalSinceReferenceDate / 60) + k) * 60)
  }
  func rappel() -> XCUIElement {
    sb.descendants(matching: .any)
      .matching(NSPredicate(format: "label CONTAINS[c] 'Votre livre vous attend'")).firstMatch
  }
  /// Elle est revenue, et elle est encore la vingt secondes plus tard. L'etat lu par
  /// l'outil ne change que si sa boucle tourne : dormir le figeait (17 fausses alertes).
  func tient(_ secondes: Double) -> Bool {
    guard app.wait(for: .runningForeground, timeout: 30) else { return false }
    let fin = Date().addingTimeInterval(secondes)
    while Date() < fin {
      RunLoop.current.run(until: Date().addingTimeInterval(0.5))
      if app.state == .notRunning { return false }
    }
    return app.state == .runningForeground
  }

  // ---- L'ecoute, l'ecran verrouille puis rallume, en boucle ----
  func dors(_ s: Double) { RunLoop.current.run(until: Date(timeIntervalSinceNow: s)) }
  func verrou() { XCUIDevice.shared.perform(NSSelectorFromString("pressLockButton")) }
  func bouton(_ t: String) -> XCUIElement {
    app.descendants(matching: .any).matching(NSPredicate(format: "(elementType == %d OR elementType == %d) AND label CONTAINS %@",
      XCUIElement.ElementType.button.rawValue, XCUIElement.ElementType.link.rawValue, t)).firstMatch
  }
  func toucher(_ t: String, _ s: Double) -> Bool {
    let b = bouton(t)
    guard b.waitForExistence(timeout: s) else { return false }
    b.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap(); dors(1.5)
    return true
  }
  func ecouter() {
    app.launch()
    let neuf = toucher("Je n’ai pas le temps", 40) && toucher("Écouter la première séance", 20)
    if !neuf { _ = toucher("Reprendre", 20) }
    dors(8)
    note("ecoute lancee (\(neuf ? "premiere fois" : "reprise")), etat \(app.state.rawValue)")
  }
  func verrouEnBoucle() {
    ecouter()
    let fin = Date().addingTimeInterval(duree)
    var tour = 0, morts = 0
    while Date() < fin {
      tour += 1
      let d = [6.0, 20, 60, 12][tour % 4]
      note("tour \(tour) : verrouille, \(Int(d)) s"); verrou(); dors(d); verrou(); dors(2.5)
      note("tour \(tour) : rallume, etat \(app.state.rawValue)"); XCUIDevice.shared.press(.home)
      var vivante = tient(10)
      if vivante {
        note("tour \(tour) : deverrouille, OK")
        XCUIDevice.shared.press(.home); dors(6); app.activate(); vivante = tient(8)
        if vivante { note("tour \(tour) : revenue de l'accueil, OK") }
      }
      if !vivante { morts += 1; note("tour \(tour) : ARRETEE, etat \(app.state.rawValue)"); dors(15); ecouter() }
    }
    note("FIN verrou : \(tour) tours, \(morts) arrets")
    XCTAssertEqual(morts, 0)
  }

  func testBoucle() throws {
    continueAfterFailure = true
    if mode == "verrou" { verrouEnBoucle(); return }
    app.launch()
    let oui = sb.alerts.buttons.matching(NSPredicate(format: "label IN {'Allow','Autoriser'}")).firstMatch
    _ = oui.waitForExistence(timeout: 240)
    var appuis = 0
    while oui.exists && appuis < 8 { oui.tap(); appuis += 1; sleep(4) }
    sleep(12)
    let fin = Date().addingTimeInterval(duree)
    let dehors: [Double] = [6, 15, 28, 45]
    var tour = 0, morts = 0, sansBandeau = 0
    while Date() < fin {
      let d = dehors[tour % dehors.count]
      tour += 1
      if app.state != .runningForeground { app.launch(); sleep(15) }
      let quand = minute(2)
      if mode == "rappel" { attendre(quand.addingTimeInterval(-d)) }
      XCUIDevice.shared.press(.home)
      note("tour \(tour) : a l'arriere-plan, \(Int(d)) s")
      if mode == "rappel" {
        var vu = false
        while Date() < quand.addingTimeInterval(80) { if rappel().exists { vu = true; break }; usleep(200_000) }
        if !vu { sansBandeau += 1; note("tour \(tour) : PAS DE BANDEAU, etat \(app.state.rawValue)"); app.activate(); sleep(10); continue }
        note("tour \(tour) : bandeau, etat de l'appli \(app.state.rawValue)")
        rappel().tap()
      } else {
        Thread.sleep(forTimeInterval: d)
        note("tour \(tour) : retour, etat de l'appli \(app.state.rawValue)")
        app.activate()
      }
      if tient(20) { note("tour \(tour) : OK") } else {
        morts += 1
        note("tour \(tour) : ARRETEE, etat \(app.state.rawValue)")
        sleep(20)
      }
    }
    note("FIN \(mode) : \(tour) tours, \(morts) arrets, \(sansBandeau) sans bandeau")
    XCTAssertEqual(morts, 0)
  }
}
