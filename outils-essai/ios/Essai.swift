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
    let oui = sb.alerts.buttons.matching(NSPredicate(format: "label IN {'Allow','Autoriser'}")).firstMatch
    if oui.exists { oui.tap() }
    note("autorise")
    sleep(12)
  }

  /// L'appli passe a l'arriere-plan : le rappel arrive, un appui ouvre le defi.
  func testFond() throws {
    ouvrirEtAutoriser()
    XCUIDevice.shared.press(.home)
    note("arriere-plan")
    XCTAssertTrue(rappel().waitForExistence(timeout: 260), "rappel, appli a l'arriere-plan")
    photo("2-rappel")
    note("rappel vu")
    rappel().tap()
    note("rappel touche")
    XCTAssertTrue(surLeDefi(90), "l'appui ouvre le defi")
    photo("3-defi")
    note("fin")
  }

  /// L'appli est fermee : le rappel arrive quand meme, un appui la demarre sur le defi.
  func testFerme() throws {
    ouvrirEtAutoriser()
    app.terminate()
    note("fermee")
    XCTAssertTrue(rappel().waitForExistence(timeout: 260), "rappel, appli fermee")
    photo("2-rappel")
    note("rappel vu")
    rappel().tap()
    note("rappel touche")
    XCTAssertTrue(surLeDefi(240), "l'appui ouvre le defi, appli fermee")
    photo("3-defi")
    note("fin")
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
