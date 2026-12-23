import XCTest

final class Essai: XCTestCase {
  let sb = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  let app = XCUIApplication(bundleIdentifier: "com.lisetlead.app")

  func photo(_ nom: String) {
    let d = XCUIScreen.main.screenshot().pngRepresentation
    try? d.write(to: URL(fileURLWithPath: "/tmp/essai-\(nom).png"))
  }
  func rappel() -> XCUIElement {
    sb.descendants(matching: .any)
      .matching(NSPredicate(format: "label CONTAINS[c] 'Votre livre vous attend'")).firstMatch
  }
  func surLeDefi() -> Bool {
    app.webViews.staticTexts.matching(NSPredicate(format: "label CONTAINS[c] 'classement'"))
      .firstMatch.waitForExistence(timeout: 40)
  }

  func testRappel() throws {
    continueAfterFailure = true
    app.launch()
    let fenetre = sb.alerts.firstMatch
    let demande = fenetre.waitForExistence(timeout: 120)
    photo("1-demande")
    XCTAssertTrue(demande, "la demande d'autorisation")
    let oui = sb.alerts.buttons.matching(NSPredicate(format: "label IN {'Allow','Autoriser'}")).firstMatch
    if oui.exists { oui.tap() }
    sleep(4)

    // 1. L'appli reste devant : rien ne doit s'afficher.
    let devant = rappel().waitForExistence(timeout: 200)
    photo("2-appli-devant")
    XCTAssertFalse(devant, "rien quand l'appli est devant")

    // 2. Appli a l'arriere-plan : le rappel arrive, un appui ouvre le defi.
    XCUIDevice.shared.press(.home); sleep(2); app.activate(); sleep(5)
    XCUIDevice.shared.press(.home)
    XCTAssertTrue(rappel().waitForExistence(timeout: 200), "rappel, appli a l'arriere-plan")
    photo("3-rappel")
    rappel().tap()
    XCTAssertTrue(surLeDefi(), "l'appui ouvre le defi")
    photo("4-defi")

    // 3. Appli fermee : meme chose, au demarrage.
    XCUIDevice.shared.press(.home); sleep(2); app.activate(); sleep(5)
    app.terminate()
    XCTAssertTrue(rappel().waitForExistence(timeout: 200), "rappel, appli fermee")
    photo("5-rappel-ferme")
    rappel().tap()
    XCTAssertTrue(surLeDefi(), "l'appui ouvre le defi, appli fermee")
    photo("6-defi-ferme")
  }
}
