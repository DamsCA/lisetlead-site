import XCTest

// Un essai par machine (matrice) : chacun repart d'une appli neuve.
final class Essai: XCTestCase {
  let sb = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  let app = XCUIApplication(bundleIdentifier: "com.lisetlead.app")

  func note(_ t: String) { NSLog("ESSAI-RAPPEL === %@", t) }
  func photo(_ nom: String) {
    let d = XCUIScreen.main.screenshot().pngRepresentation
    try? d.write(to: URL(fileURLWithPath: "/tmp/essai-\(nom).png"))
  }
  func rappel() -> XCUIElement {
    sb.descendants(matching: .any)
      .matching(NSPredicate(format: "label CONTAINS[c] 'Votre livre vous attend'")).firstMatch
  }
  func surLeDefi(_ secondes: Double) -> Bool {
    app.webViews.staticTexts.matching(NSPredicate(format: "label CONTAINS[c] 'gagnez un livre'"))
      .firstMatch.waitForExistence(timeout: secondes)
  }
  func ouvrirEtAutoriser() {
    continueAfterFailure = true
    app.launch()
    XCTAssertTrue(sb.alerts.firstMatch.waitForExistence(timeout: 240), "la demande d'autorisation")
    photo("1-demande")
    // Sur une machine chargee, le premier appui se perd parfois : on recommence.
    let oui = sb.alerts.buttons.matching(NSPredicate(format: "label IN {'Allow','Autoriser'}")).firstMatch
    var appuis = 0
    while oui.exists && appuis < 8 { oui.tap(); appuis += 1; sleep(4) }
    note("appuis sur Autoriser : \(appuis), fenetre partie : \(!sb.alerts.firstMatch.exists)")
    note("autorise")
    sleep(20)
  }

  /// Guette le bandeau. Les photos viennent du Mac (essai-ios.sh), pas d'ici.
  func guetter(_ secondes: Double) -> Bool {
    let fin = Date().addingTimeInterval(secondes)
    while Date() < fin {
      if rappel().exists { return true }
      usleep(200_000)
    }
    return false
  }
  func centreDeNotifications() {
    let haut = sb.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.002))
    haut.press(forDuration: 0.1, thenDragTo: sb.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.9)))
    sleep(4)
  }
  func attendreEtToucher(_ nom: String, _ delai: Double) {
    let bandeau = guetter(200)
    note(bandeau ? "bandeau vu" : "PAS DE BANDEAU")
    if !bandeau {
      centreDeNotifications()
      photo("2-centre")
      note(rappel().waitForExistence(timeout: 20) ? "dans le centre de notifications" : "PAS DANS LE CENTRE")
    }
    XCTAssertTrue(bandeau, "bandeau, \(nom)")
    guard rappel().exists else { return }
    rappel().tap()
    note("rappel touche")
    XCTAssertTrue(surLeDefi(delai), "l'appui ouvre le defi, \(nom)")
    sleep(15)
    photo("3-defi")
    note("fin")
  }

  /// L'appli passe a l'arriere-plan : le rappel arrive, un appui ouvre le defi.
  func testFond() throws {
    ouvrirEtAutoriser()
    XCUIDevice.shared.press(.home)
    note("arriere-plan")
    attendreEtToucher("appli a l'arriere-plan", 90)
  }

  /// L'appli est fermee : le rappel arrive quand meme, un appui la demarre sur le defi.
  func testFerme() throws {
    ouvrirEtAutoriser()
    app.terminate()
    note("fermee")
    attendreEtToucher("appli fermee", 240)
  }

  /// Le retour dans l'appli : la page doit relire l'etat et reprogrammer (journal).
  func testRetour() throws {
    ouvrirEtAutoriser()
    for (i, dehors) in [3, 20, 60].enumerated() {
      XCUIDevice.shared.press(.home)
      note("retour \(i) : sortie")
      sleep(UInt32(dehors))
      app.activate()
      note("retour \(i) : revenue apres \(dehors) s")
      sleep(45)
      note("retour \(i) : 45 s devant")
      photo("retour-\(i)")
    }
    note("fin")
  }
}
