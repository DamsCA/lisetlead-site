import XCTest

// La carte de l'ecran verrouille : la seance y est-elle, et ses boutons marchent-ils ?
// D'abord la vraie appli (lancee par « simctl launch »), puis une appli minuscule, sur le
// meme iPhone simule : si elle n'a pas sa carte non plus, c'est le simulateur.
final class Carte: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.lisetlead.app")
  let dossier = "/tmp/carte"

  func dors(_ s: Double) { RunLoop.current.run(until: Date(timeIntervalSinceNow: s)) }
  func verrou() { XCUIDevice.shared.perform(NSSelectorFromString("pressLockButton")) }
  /// Ce qu'iOS dit de lui-meme : 1 = verrouille. Sans regarder l'appli.
  func etat(_ nom: String) -> UInt64 {
    typealias Inscrire = @convention(c) (UnsafePointer<CChar>, UnsafeMutablePointer<Int32>) -> UInt32
    typealias Lire = @convention(c) (Int32, UnsafeMutablePointer<UInt64>) -> UInt32
    typealias Rendre = @convention(c) (Int32) -> UInt32
    let tout = UnsafeMutableRawPointer(bitPattern: -2)
    guard let a = dlsym(tout, "notify_register_check"), let b = dlsym(tout, "notify_get_state"), let c = dlsym(tout, "notify_cancel") else { return 9 }
    var jeton: Int32 = 0, v: UInt64 = 8
    guard unsafeBitCast(a, to: Inscrire.self)("com.apple.springboard.\(nom)", &jeton) == 0 else { return 7 }
    _ = unsafeBitCast(b, to: Lire.self)(jeton, &v); _ = unsafeBitCast(c, to: Rendre.self)(jeton)
    return v
  }
  /// Sur un Mac lent, un appui peut etre pris pour un appui long, et rien ne se verrouille.
  func verrouiller() -> Bool {
    for n in 1...4 {
      verrou()
      let t = Date()
      while etat("lockstate") != 1 && Date().timeIntervalSince(t) < 12 { dors(0.5) }
      note("appui \(n) : verrou \(etat("lockstate")), ecran eteint \(etat("hasBlankedScreen"))")
      if etat("lockstate") == 1 || etat("hasBlankedScreen") == 1 { return true }
      let e = app.state.rawValue
      note("etat de l'appli \(e)")
      if e == 2 || e == 3 { return true }
      dors(3)
    }
    return false
  }
  func note(_ t: String) {
    NSLog("CARTE === %@", t)
    let f = "\(dossier)/notes.txt", deja = (try? String(contentsOfFile: f, encoding: .utf8)) ?? ""
    try? (deja + "\(Int(Date().timeIntervalSince1970)) \(t)\n").write(toFile: f, atomically: true, encoding: .utf8)
  }
  /// Le script du Mac remet l'appli au premier plan, puis le dit.
  func rendezVous(_ nom: String) {
    try? "oui".write(toFile: "\(dossier)/pret-\(nom)", atomically: true, encoding: .utf8)
    let fin = Date(timeIntervalSinceNow: 90)
    while !FileManager.default.fileExists(atPath: "\(dossier)/va-\(nom)") && Date() < fin { dors(0.3) }
  }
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
  func voix() -> Int {
    let r = try! NSRegularExpression(pattern: "'(\\d+):(\\d\\d)'")
    for _ in 1...3 {
      let d = app.debugDescription
      if let m = r.firstMatch(in: d, range: NSRange(d.startIndex..., in: d)),
        let x = Int(d[Range(m.range(at: 1), in: d)!]), let y = Int(d[Range(m.range(at: 2), in: d)!]) { return x * 60 + y }
      ecris("voix-introuvable", d); dors(3)
    }
    return -1
  }
  func ecris(_ nom: String, _ t: String) { try? t.write(toFile: "\(dossier)/\(nom).txt", atomically: true, encoding: .utf8) }
  func photo(_ nom: String) {
    // Prise par le Mac : sur une machine lente, celle de l'outil d'essai arrete tout.
    try? "oui".write(toFile: "\(dossier)/photo-\(nom)", atomically: true, encoding: .utf8); dors(2)
  }

  // 1. La voix de la premiere seance, au premier plan.
  func testCommencer() {
    rendezVous("commencer")
    let t0 = Date()
    var vu = ""
    while vu.isEmpty && Date().timeIntervalSince(t0) < 260 {
      for t in ["Je n’ai pas le temps", "Écouter la première séance", "Reprendre"] where vu.isEmpty && bouton(t).exists { vu = t }
      if vu.isEmpty { dors(2) }
    }
    note("premier ecran « \(vu) »")
    if vu == "Je n’ai pas le temps" { _ = toucher(vu, 5); vu = "Écouter la première séance" }
    if !vu.isEmpty { _ = toucher(vu, 60) }
    var a = voix()
    let t1 = Date()
    while Date().timeIntervalSince(t1) < 90 {
      dors(4)
      let b = voix()
      if a >= 0 && b > a { a = b; break }
      if a >= 0 && b == a && bouton("Écouter").exists { _ = toucher("Écouter", 2) }
      a = b
    }
    photo("commence"); note("voix \(voix())")
  }

  let ecran = XCUIApplication(bundleIdentifier: "com.apple.springboard")

  /// Ecran rallume : la carte arrive-t-elle, et en combien de temps ?
  func chercher(_ titre: String, _ nom: String) -> Bool {
    let t = Date()
    var d = ""
    repeat {
      if etat("hasBlankedScreen") == 1 { verrou(); dors(2) }
      d = ecran.debugDescription
      let vu = d.contains(titre), pause = d.contains("label: 'Pause'")
      if vu || pause || d.contains("UIA.MediaControls.LockscreenView") {
        note("\(nom) : CARTE en \(Int(Date().timeIntervalSince(t))) s, titre \(vu), pause \(pause)")
        ecris("arbre-\(nom)", d); photo("carte-\(nom)")
        return true
      }
      dors(2)
    } while Date().timeIntervalSince(t) < 45
    note("\(nom) : PAS DE CARTE en 45 s"); ecris("arbre-\(nom)", d); photo("carte-\(nom)")
    return false
  }
  func deverrouiller() {
    if etat("hasBlankedScreen") == 1 { verrou(); dors(2) }
    XCUIDevice.shared.press(.home); dors(3)
  }
  func touche(_ noms: [String]) -> Bool {
    if etat("hasBlankedScreen") == 1 { verrou(); dors(4) }
    let b = ecran.descendants(matching: .any).matching(NSPredicate(format: "label IN %@", noms)).firstMatch
    guard b.waitForExistence(timeout: 20) else { note("pas de bouton \(noms[0])"); return false }
    let nom = b.label
    b.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap(); note("bouton « \(nom) » touche")
    return true
  }

  // 2. La vraie appli, en pleine lecture. Pause, une minute, puis lecture ; puis en poche.
  func testAppli() {
    let n = ProcessInfo.processInfo.environment["CARTE_N"] ?? "1"
    rendezVous("appli\(n)"); dors(6)
    note("appli \(n) : voix au depart \(voix())")
    note("appli \(n) : verrouille \(verrouiller() ? "oui" : "NON")"); dors(16)
    if chercher("Séance 1", "appli-\(n)") {
      let trouve = touche(["Pause"])
      dors(4); photo("en-pause-\(n)"); ecris("en-pause-\(n)", ecran.debugDescription); dors(56)
      if etat("hasBlankedScreen") == 1 { verrou(); dors(3) }
      let d = ecran.debugDescription
      photo("pause-longue-\(n)"); ecris("pause-longue-\(n)", d)
      note("appli \(n) : une minute apres (touche \(trouve)), bouton Lecture \(d.contains("label: 'Lecture'")), bouton Pause \(d.contains("label: 'Pause'"))")
      deverrouiller(); if app.state != .runningForeground { app.activate(); dors(3) }
      note("appli \(n) : voix pendant la pause \(voix())")
      note("appli \(n) : reverrouille \(verrouiller() ? "oui" : "NON")"); dors(6)
      if touche(["Lecture"]) { dors(6); photo("reprise-\(n)"); ecris("reprise-\(n)", ecran.debugDescription) }
      dors(60)
    }
    deverrouiller(); if app.state != .runningForeground { app.activate(); dors(3) }
    note("appli \(n) : voix \(voix())"); photo("appli-\(n)-apres")
  }

  // 3. Le temoin.
  func testTemoins() {
    let t = XCUIApplication(bundleIdentifier: "com.lisetlead.temoin")
    for (i, mode) in ["natif", "web", "web-mix", "web-mix-gardien", "natif"].enumerated() {
      t.launchEnvironment["MODE"] = mode
      t.launch(); dors(8)
      let nom = "temoin-\(i)-\(mode)"
      let vrai = verrouiller(); dors(8); verrou(); dors(3)
      if !vrai { note("\(nom) : ecran PAS verrouille") }
      _ = chercher("TEMOIN \(mode)", nom)
      deverrouiller(); t.terminate(); dors(2)
    }
  }
}
