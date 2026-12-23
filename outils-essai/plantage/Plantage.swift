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
  /// Les secondes ecoulees de la seance, lues a l'ecran ; -1 si elles n'y sont pas.
  func voix() -> Int {
    let d = app.debugDescription
    let r = try! NSRegularExpression(pattern: "label: '(\\d+):(\\d\\d)'")
    guard let m = r.firstMatch(in: d, range: NSRange(d.startIndex..., in: d)),
      let x = Int(d[Range(m.range(at: 1), in: d)!]), let y = Int(d[Range(m.range(at: 2), in: d)!]) else { return -1 }
    return x * 60 + y
  }
  func verdict(_ quoi: String, _ secondes: Double) -> Bool {
    if tient(secondes) { note("\(quoi) : OK, voix a \(voix()) s"); return true }
    if app.state != .notRunning {
      note("\(quoi) : pas revenue seule, etat \(app.state.rawValue)"); app.activate()
      if tient(secondes) { note("\(quoi) : rappelee, OK, voix a \(voix()) s"); return true }
    }
    note("\(quoi) : ARRETEE, etat \(app.state.rawValue)"); dors(20)
    XCTFail("ARRETEE : \(quoi)")
    return false
  }
  // Un tour par essai : xcodebuild les enchaine (-test-iterations), meme apres un echec.
  func testVerrou() throws {
    let fin = Double((try? String(contentsOfFile: "/tmp/fin", encoding: .utf8))?.trimmingCharacters(in: .whitespacesAndNewlines) ?? "0") ?? 0
    if Date().timeIntervalSince1970 > fin { throw XCTSkip("fini") }
    note("DEBUT")
    ecouter()
    note("voix a \(voix()) s")
    for d in [8.0, 25, 45, 15] {
      note("verrouille, \(Int(d)) s"); verrou(); dors(d); verrou(); dors(2.5)
      note("rallume, etat \(app.state.rawValue)"); XCUIDevice.shared.press(.home)
      if !verdict("deverrouille apres \(Int(d)) s", 9) { return }
      XCUIDevice.shared.press(.home); dors(5); app.activate()
      if !verdict("revenue de l'accueil", 7) { return }
    }
    note("TOUR COMPLET")
  }

  func testBoucle() throws {
    continueAfterFailure = true
    if mode == "verrou" { throw XCTSkip("voir testVerrou") }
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
