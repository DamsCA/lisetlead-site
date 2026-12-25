import UIKit
import XCTest

// Regarde la petite appli demander « Se connecter avec Apple », decrit et photographie ce qui s'ouvre,
// le referme, et dit si l'appli est encore la. Rien n'est tape dans la fenetre d'Apple.
final class PommeUI: XCTestCase {
  let sb = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  let pomme = XCUIApplication(bundleIdentifier: "com.apple.AuthKitUIService")
  let sortie = ProcessInfo.processInfo.environment["ESSAI_SORTIE"] ?? "/tmp/pomme"
  var n = 0

  func note(_ t: String) {
    let h = DateFormatter()
    h.dateFormat = "HH:mm:ss"
    h.timeZone = TimeZone(identifier: "UTC")
    let l = "\(h.string(from: Date())) \(t)\n"
    print("ESSAI \(l)", terminator: "")
    let f = URL(fileURLWithPath: "\(sortie)/journal.txt")
    if let p = try? FileHandle(forWritingTo: f) {
      p.seekToEndOfFile()
      p.write(l.data(using: .utf8)!)
      try? p.close()
    } else {
      try? l.write(to: f, atomically: true, encoding: .utf8)
    }
  }

  func photo(_ nom: String) {
    n += 1
    let u = URL(fileURLWithPath: "\(sortie)/\(String(format: "%02d", n))-\(nom).png")
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: u)
  }

  func dors(_ s: Double) { RunLoop.current.run(until: Date(timeIntervalSinceNow: s)) }

  // Ce qui est ouvert par-dessus l'appli : l'alerte du telephone, ou la feuille d'Apple.
  func dessus(_ app: XCUIApplication) -> (String, XCUIElement)? {
    for (qui, x) in [("telephone", sb), ("feuille d'Apple", pomme), ("appli", app)] {
      if qui == "feuille d'Apple" && x.state != .runningForeground { continue }
      let a = x.alerts.firstMatch
      if a.exists { return ("alerte, \(qui)", a) }
      if qui == "feuille d'Apple" { return (qui, x) }
      let f = x.sheets.firstMatch
      if f.exists { return ("feuille, \(qui)", f) }
    }
    return nil
  }

  func tour(_ facon: String) {
    continueAfterFailure = true
    let app = XCUIApplication(bundleIdentifier: "com.lisetlead.app")
    app.launchArguments = [facon]
    note("##### facon \(facon)")
    app.launch()
    let debut = Date()
    var vues = 0
    var prochaine = 0.0
    while Date().timeIntervalSince(debut) < 125 {
      dors(1)
      let t = Date().timeIntervalSince(debut)
      if t >= prochaine {
        prochaine = t + 10
        photo("\(facon)-\(Int(t))s")
        note("\(Int(t)) s : etat de l'appli \(app.state.rawValue) (4 = devant), feuille d'Apple \(pomme.state.rawValue)")
      }
      if app.state == .notRunning {
        note("FERMEE TOUTE SEULE a \(Int(t)) s")
        photo("\(facon)-fermee")
        break
      }
      guard let (qui, a) = dessus(app) else { continue }
      vues += 1
      let boutons = a.buttons.allElementsBoundByIndex.map { $0.label }
      let textes = a.staticTexts.allElementsBoundByIndex.prefix(8).map { $0.label }
      note("FENETRE \(vues), \(qui) : « \(a.label) » ; textes \(textes) ; boutons \(boutons)")
      photo("\(facon)-fenetre-\(vues)")
      dors(6)
      photo("\(facon)-fenetre-\(vues)-6s-apres")
      let l = a.buttons.allElementsBoundByIndex
      let fermer = l.first(where: { ["Close", "Cancel", "Not Now", "Dismiss", "OK", "close", "Fermer", "Annuler"].contains($0.label) }) ?? l.first
      if let b = fermer {
        note("je touche « \(b.label) »")
        b.tap()
        dors(2)
        photo("\(facon)-refermee-\(vues)")
        note("apres : etat de l'appli \(app.state.rawValue)")
      } else {
        note("aucun bouton pour refermer : " + String(a.debugDescription.prefix(1500)))
      }
    }
    note("fin de \(facon) : \(vues) fenetre(s) vue(s), etat de l'appli \(app.state.rawValue)")
    if vues == 0 { note(String(sb.debugDescription.prefix(1500))) }
    app.terminate()
  }

  func testNouvelle() { tour("nouvelle") }
  func testAncienne() { tour("ancien") }
}
