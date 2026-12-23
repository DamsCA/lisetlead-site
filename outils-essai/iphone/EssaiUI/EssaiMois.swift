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
  func toucher(_ t: String, _ s: Double = 60) -> Bool {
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

  // La position de la voix, avec les instants entre lesquels elle a ete lue : sur un
  // Mac lent, lire l'ecran prend parfois vingt secondes.
  struct Position { let s: Int; let debut: Date; let fin: Date }

  func position() -> Position {
    let d = Date()
    let s = temps().0 ?? -1
    return Position(s: s, debut: d, fin: Date())
  }

  // La voix a-t-elle avance comme l'horloge, d'une lecture a l'autre ?
  func suit(_ nom: String, _ a: Position, _ b: Position) {
    let mini = b.debut.timeIntervalSince(a.fin), maxi = b.fin.timeIntervalSince(a.debut)
    let voix = Double(b.s - a.s)
    note(nom, "\(a.s) s puis \(b.s) s, de \(Int(mini)) a \(Int(maxi)) s plus tard", a.s >= 0 && voix >= mini - 4 && voix <= maxi + 4)
  }

  func verrou(_ nom: String, _ s: Double) {
    let a = position()
    verrouiller(); dors(s); verrouiller(); dors(2.5); photo("ecran-verrouille")
    XCUIDevice.shared.press(.home); dors(2.5)
    if app.state != .runningForeground { app.activate(); dors(2) }
    suit(nom, a, position()); photo("apres-deverrouillage")
  }

  // Jusqu'a la voix de la premiere seance.
  func ecouter() -> Position {
    app.launch()
    let question = voir("Qu’est-ce qui vous empêche de lire", 260)
    note("la question", question ? "affichee" : ecran(), question); dors(1); photo("question")
    toucher("Je n’ai pas le temps")
    let promesse = voir("Moins de dix minutes par jour suffisent", 60)
    note("la promesse", promesse ? "affichee" : ecran(), promesse); photo("promesse")
    toucher("Écouter la première séance")
    var p = position()
    for _ in 0..<12 where p.s < 2 { dors(3); p = position() }
    photo("seance")
    return p
  }

  func marquer(_ nom: String) {
    let f = "\(sortie)/reperes.txt"
    let deja = (try? String(contentsOfFile: f, encoding: .utf8)) ?? ""
    try? (deja + "\(Int(Date().timeIntervalSince1970)) \(nom)\n").write(toFile: f, atomically: true, encoding: .utf8)
  }

  // Le travail du telephone pendant l'ecoute : rien n'est lu a l'ecran pendant la mesure.
  func testCharge() {
    continueAfterFailure = true
    let a = ecouter()
    marquer("ecoute"); dors(80); marquer("fin-ecoute")
    let b = position(); suit("la voix avance pendant la mesure", a, b)
    verrouiller(); dors(6); marquer("verrou"); dors(60); marquer("fin-verrou")
    verrouiller(); dors(2.5); XCUIDevice.shared.press(.home); dors(2.5)
    if app.state != .runningForeground { app.activate(); dors(2) }
    suit("la voix a continue ecran verrouille", b, position())
  }

  // Telephone en poche. iOS endort au bout d'une demi-minute une appli dont il ne compte
  // pas le son : les essais plus courts ne pouvaient pas le voir.
  func testVerrouLong() {
    continueAfterFailure = true
    _ = ecouter(); dors(6)
    verrou("verrouille deux minutes et demie, la voix a continue", 150)
    let c = position()
    XCUIDevice.shared.press(.home); dors(70); app.activate(); dors(2.5)
    suit("plus d’une minute derriere une autre appli, la voix a continue", c, position())
    verrou("verrouille encore une minute, la voix a continue", 70)
    note("fin", "\(rates) NON")
  }

  // Le temoin : l'appli d'avant, sur le meme Mac.
  func testVerrouTemoin() {
    continueAfterFailure = true
    _ = ecouter(); dors(6)
    verrou("verrouille une minute et quart, la voix a continue", 75)
  }

  func clavier() -> Bool { app.keyboards.count > 0 }

  func testMois() {
    continueAfterFailure = true
    let p = ecouter()
    dors(8); let q = position(); suit("la voix avance", p, q)
    if q.s - p.s < 2 {
      toucher("Écouter"); dors(6); let c = position(); dors(6); photo("second-appui"); suit("apres un second appui", c, position())
    }

    // Ecran verrouille, comme telephone en poche.
    verrou("la voix a continue ecran verrouille", 60)

    // L'appli derriere une autre, puis de retour.
    let c = position()
    XCUIDevice.shared.press(.home); dors(20); photo("ecran-d-accueil"); app.activate(); dors(2.5)
    suit("la voix a continue derriere une autre appli", c, position())

    // Et verrouille apres ce passage derriere une autre appli.
    verrou("la voix a continue ecran verrouille, au retour d’une autre appli", 60)

    toucher("Quitter la séance"); _ = voir("Continuer gratuitement", 30); photo("offre")
    let o = textes().joined(separator: " · ")
    note("retour apres plus d’une minute : l’offre", String(o.prefix(700)), o.contains("30 séances") && o.contains("Continuer gratuitement"))
    toucher("Continuer gratuitement"); dors(2); photo("programme"); note("puis le programme", ecran())
    toucher("Ma bibliothèque"); dors(6); photo("bibliotheque")
    note("la bibliotheque", ecran(), voir("Importer des livres", 30)); note("clavier a l’arrivee", clavier() ? "ouvert" : "ferme", !clavier())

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
      note("retour du defi a la bibliotheque", ecran(200), voir("Importer des livres", 30))
    }

    app.terminate(); dors(2); app.launch()
    let reprise = voir("Reprendre", 260); photo("rouverte"); note("rouverte plus tard", ecran(260), reprise)
    if toucher("Reprendre") {
      dors(4)
      if bouton("Écouter").exists { toucher("Écouter") }
      let av = bouton("Avancer de 15 secondes")
      for _ in 0..<45 where (temps().1 ?? 0) > 25 { av.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap(); dors(0.3) }
      note("reste a ecouter", "\(temps().1 ?? -1) s"); dors(35); photo("action")
      note("la fin de la seance", ecran(), voir("terminée", 60))
      toucher("Continuer"); dors(3); photo("apres-l-action"); note("apres l’action", ecran(600))
    }
    note("fin", "\(rates) NON")
    XCTAssertEqual(rates, 0)
  }
}
