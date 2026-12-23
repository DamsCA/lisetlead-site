import XCTest

// Le mois guide sur un iPhone simule, avec de vrais appuis : la question, la
// seance, l'ecran verrouille, l'offre, la bibliotheque, la fin de la seance.
final class EssaiMois: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.lisetlead.app")
  let sortie = ProcessInfo.processInfo.environment["ESSAI_SORTIE"] ?? "/tmp/essai-iphone"
  var lignes: [String] = []
  var numero = 0
  var rates = 0

  func note(_ nom: String, _ vu: String, _ bon: Bool? = nil) {
    if bon == false { rates += 1 }
    let l = "\(bon == nil ? "   " : bon! ? "OK " : "NON") \(nom) : \(vu)"
    lignes.append(l)
    print("ESSAI \(l)")
    try? (lignes.joined(separator: "\n") + "\n\(rates) NON\n").write(toFile: "\(sortie)/resultat.txt", atomically: true, encoding: .utf8)
  }

  func photo(_ nom: String) {
    numero += 1
    let f = String(format: "%02d", numero)
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(sortie)/\(f)-\(nom).png"))
  }

  func dors(_ s: Double) { RunLoop.current.run(until: Date(timeIntervalSinceNow: s)) }

  // Tout ce que l'appli donne a lire a un lecteur d'ecran.
  func textes() -> [String] {
    let d = app.debugDescription
    let r = try! NSRegularExpression(pattern: "label: '(.*?)'(?=[,\\n]|$)", options: [.dotMatchesLineSeparators])
    var vus: [String] = []
    for m in r.matches(in: d, range: NSRange(d.startIndex..., in: d)) {
      let t = String(d[Range(m.range(at: 1), in: d)!]).trimmingCharacters(in: .whitespacesAndNewlines)
      if !t.isEmpty && vus.last != t { vus.append(t) }
    }
    return vus
  }

  func ecran(_ n: Int = 420) -> String { String(textes().joined(separator: " · ").prefix(n)) }

  func voir(_ t: String, _ s: Double = 25) -> Bool {
    let fin = Date(timeIntervalSinceNow: s)
    repeat {
      if textes().contains(where: { $0.contains(t) }) { return true }
      dors(0.7)
    } while Date() < fin
    return false
  }

  func bouton(_ t: String) -> XCUIElement {
    app.descendants(matching: .any).matching(NSPredicate(format: "(elementType == %d OR elementType == %d) AND label CONTAINS %@",
      XCUIElement.ElementType.button.rawValue, XCUIElement.ElementType.link.rawValue, t)).firstMatch
  }

  @discardableResult
  func toucher(_ t: String, _ s: Double = 12) -> Bool {
    let b = bouton(t)
    guard b.waitForExistence(timeout: s) else { note("bouton « \(t) »", ecran(), false); photo("sans-bouton"); return false }
    b.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
    dors(1.2)
    return true
  }

  // « 0:12 » ecoulees, « −8:13 » restantes.
  // Le signe est parfois une etiquette a part, juste avant.
  func temps() -> (Int?, Int?) {
    var lu: Int?, reste: Int?, moins = false
    for t in textes() {
      if ["-", "−", "–"].contains(t) { moins = true; continue }
      let colle = t.hasPrefix("-") || t.hasPrefix("−") || t.hasPrefix("–")
      let p = (colle ? String(t.dropFirst()).trimmingCharacters(in: .whitespaces) : t).split(separator: ":")
      if p.count == 2, p[1].count == 2, let m = Int(p[0]), let s = Int(p[1]) {
        if colle || moins { reste = m * 60 + s } else { lu = m * 60 + s }
      }
      moins = false
    }
    return (lu, reste)
  }

  func verrouiller() { XCUIDevice.shared.perform(NSSelectorFromString("pressLockButton")) }

  func clavier() -> Bool { app.keyboards.count > 0 }

  func testMois() {
    continueAfterFailure = true
    app.launch()
    note("la question", voir("Qu’est-ce qui vous empêche de lire", 60) ? "affichee" : ecran(), voir("Qu’est-ce qui vous empêche de lire", 1))
    dors(1); photo("question")
    toucher("Je n’ai pas le temps")
    note("la promesse", "\(voir("Moins de dix minutes par jour suffisent"))", voir("Moins de dix minutes par jour suffisent", 1)); photo("promesse")
    toucher("Écouter la première séance"); dors(9); photo("seance")
    let a = temps().0 ?? -1, t1 = Date(); dors(5); let b = temps().0 ?? -1, d1 = Int(Date().timeIntervalSince(t1).rounded())
    note("la voix avance", "\(a) s puis \(b) s, \(d1) s plus tard", a >= 0 && abs(b - a - d1) <= 3)
    if b - a < 2 { toucher("Écouter"); dors(6); let c = temps().0 ?? -1; dors(5); let d = temps().0 ?? -1; photo("second-appui"); note("apres un second appui", "\(c) s puis \(d) s", d - c >= 3) }

    // Ecran verrouille, comme telephone en poche.
    let avant = temps().0 ?? -1, t0 = Date()
    verrouiller(); dors(60); verrouiller(); dors(2.5); photo("ecran-verrouille")
    XCUIDevice.shared.press(.home); dors(2.5); photo("apres-deverrouillage")
    if app.state != .runningForeground { app.activate(); dors(2) }
    let apres = temps().0 ?? -1, mur = Int(Date().timeIntervalSince(t0).rounded())
    note("la voix a continue ecran verrouille", "\(avant) s, puis \(apres) s apres \(mur) s", avant >= 0 && abs(apres - avant - mur) <= 10)

    // L'appli derriere une autre, puis de retour.
    let av2 = temps().0 ?? -1, t2 = Date()
    XCUIDevice.shared.press(.home); dors(15); photo("ecran-d-accueil"); app.activate(); dors(2.5)
    let ap2 = temps().0 ?? -1, mur2 = Int(Date().timeIntervalSince(t2).rounded())
    note("la voix a continue derriere une autre appli", "\(av2) s, puis \(ap2) s apres \(mur2) s", av2 >= 0 && abs(ap2 - av2 - mur2) <= 6)

    toucher("Quitter la séance"); dors(3.5); photo("offre")
    let o = textes().joined(separator: " · ")
    note("retour apres plus d’une minute : l’offre", String(o.prefix(700)), o.contains("30 séances") && o.contains("Continuer gratuitement"))
    toucher("Continuer gratuitement"); dors(2); photo("programme"); note("puis le programme", ecran())
    toucher("Ma bibliothèque"); dors(6); photo("bibliotheque")
    note("la bibliotheque", ecran(), voir("Importer des livres", 3)); note("clavier a l’arrivee", clavier() ? "ouvert" : "ferme", !clavier())

    // Une page faite aussi pour le site : l'heure et la batterie ne la couvrent plus.
    // (Le lien « Essai du defi » n'existe que dans cette construction d'essai.)
    if toucher("Essai du defi") {
      dors(5); photo("page-du-defi")
      let l = bouton("Ouvrir la liseuse"), zone = app.windows.firstMatch.frame
      let y = l.exists ? Int(l.frame.minY) : -1
      note("le haut de la page du defi", "« Ouvrir la liseuse » a \(y) pt du haut, ecran de \(Int(zone.width)) x \(Int(zone.height)) pt", y >= 47)
      app.swipeUp(); dors(1.5); photo("page-du-defi-defilee")
      app.swipeDown(); app.swipeDown(); dors(1.5)
      toucher("Ouvrir la liseuse"); dors(4); photo("retour-du-defi")
      note("retour du defi a la bibliotheque", ecran(200), voir("Importer des livres", 5))
    }

    app.terminate(); dors(2); app.launch(); dors(8); photo("rouverte"); note("rouverte plus tard", ecran(260), voir("Reprendre", 4))
    if toucher("Reprendre") {
      dors(4)
      if bouton("Écouter").exists { toucher("Écouter") }
      let av = bouton("Avancer de 15 secondes")
      for _ in 0..<45 where (temps().1 ?? 0) > 25 { av.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap(); dors(0.3) }
      note("reste a ecouter", "\(temps().1 ?? -1) s"); dors(35); photo("action")
      note("la fin de la seance", ecran(), voir("terminée", 5))
      toucher("Continuer"); dors(3); photo("apres-l-action"); note("apres l’action", ecran(600))
    }
    note("fin", "\(rates) NON")
    XCTAssertEqual(rates, 0)
  }
}
