import XCTest

// Dans le vrai Safari d'un iPhone, simulé (chez GitHub) ou prêté par Google (Firebase Test Lab) :
// on touche la fenêtre d'accueil de lisetlead.com avec un doigt, comme un lecteur.
// Rien n'est tapé dans une page de connexion. Sur le vrai site, la marque « lel-moi » est posée d'abord :
// ces visites ne comptent pas dans l'audience.
final class Toucher: XCTestCase {
  let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
  let boutique = XCUIApplication(bundleIdentifier: "com.apple.AppStore")
  let sb = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  let base = ProcessInfo.processInfo.environment["ESSAI_BASE"] ?? "https://lisetlead.com"
  let sortie = ProcessInfo.processInfo.environment["ESSAI_SORTIE"]
  var numero = 0
  var vrai: Bool { base.hasPrefix("https://lisetlead.com") }

  struct Vu {
    let genre: XCUIElement.ElementType
    let nom: String
    let cadre: CGRect
  }

  override func setUp() { continueAfterFailure = true }

  func dors(_ s: Double) { RunLoop.current.run(until: Date(timeIntervalSinceNow: s)) }

  func note(_ t: String) {
    let h = DateFormatter()
    h.dateFormat = "HH:mm:ss.S"
    h.timeZone = TimeZone(identifier: "UTC")
    let l = "ESSAI \(h.string(from: Date())) \(t)"
    print(l)
    NSLog("%@", l)
    guard let sortie, let d = (l + "\n").data(using: .utf8) else { return }
    let f = URL(fileURLWithPath: "\(sortie)/journal.txt")
    if let p = try? FileHandle(forWritingTo: f) { p.seekToEndOfFile(); p.write(d); try? p.close() } else { try? d.write(to: f) }
  }

  func photo(_ nom: String) {
    numero += 1
    let n = String(format: "%02d-%@", numero, nom)
    let image = XCUIScreen.main.screenshot()
    if let sortie { try? image.pngRepresentation.write(to: URL(fileURLWithPath: "\(sortie)/\(n).png")) }
    let p = XCTAttachment(screenshot: image, quality: .medium)
    p.name = n
    p.lifetime = .keepAlways
    add(p)
  }

  // Tout ce qui porte un nom à l'écran, lu en une fois.
  func lire(_ app: XCUIApplication) -> [Vu] {
    guard let racine = try? app.snapshot() else { return [] }
    var l: [Vu] = []
    func voir(_ e: XCUIElementSnapshot) {
      let nom = e.label.isEmpty ? ((e.value as? String) ?? "") : e.label
      if !nom.isEmpty { l.append(Vu(genre: e.elementType, nom: nom.replacingOccurrences(of: "\n", with: " "), cadre: e.frame)) }
      e.children.forEach(voir)
    }
    voir(racine)
    return l
  }

  func resume(_ app: XCUIApplication, _ n: Int = 26) -> String {
    var vus = Set<String>()
    return lire(app).filter { $0.cadre.width > 4 && vus.insert($0.nom).inserted }.prefix(n).map { String($0.nom.prefix(46)) }.joined(separator: " | ")
  }

  func attendre(_ mots: [String], _ s: Double) -> Vu? {
    let fin = Date(timeIntervalSinceNow: s)
    repeat {
      if let v = lire(safari).first(where: { v in v.cadre.width > 8 && v.cadre.height > 8 && mots.contains { v.nom.contains($0) } }) { return v }
      dors(0.3)
    } while Date() < fin
    return nil
  }

  func toucher(_ v: Vu) {
    safari.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: v.cadre.midX, dy: v.cadre.midY)).tap()
  }

  // Les fenêtres du téléphone lui-même et les premiers pas de Safari ou du clavier.
  func ecarter() {
    for nom in ["Continue", "Not Now", "Continuer", "Plus tard", "OK"] {
      let b = safari.buttons[nom]
      if b.exists && b.isHittable { note("écarté : « \(nom) »"); b.tap(); dors(1) }
    }
  }

  func ouvrir(_ chemin: String) {
    safari.open(URL(string: base + chemin)!)
    _ = safari.wait(for: .runningForeground, timeout: 40)
  }

  // Le nom du site, tel que la barre de Safari le montre.
  func adresse() -> String {
    for v in lire(safari) where v.nom.count < 60 {
      if v.nom.contains(".com") || v.nom.contains("localhost") { return v.nom }
    }
    return "?"
  }

  // Ce qu'on tape dans la barre d'adresse.
  func taper(_ t: String) -> Bool {
    let barre = safari.descendants(matching: .any).matching(NSPredicate(format: "identifier == 'TabBarItemTitle' OR label == 'Address' OR label == 'Adresse' OR identifier == 'URL'")).firstMatch
    guard barre.waitForExistence(timeout: 15) else { note("pas de barre d'adresse : \(resume(safari))"); return false }
    barre.tap()
    dors(1.5)
    ecarter()
    let champ = safari.textFields.firstMatch
    guard champ.waitForExistence(timeout: 8) else { note("pas de champ d'adresse : \(resume(safari))"); return false }
    champ.typeText(t + "\n")
    dors(2)
    return true
  }

  // /stats n'envoie rien aux compteurs : on y pose la marque, puis on relit qu'elle y est.
  func poserLaMarque() -> Bool {
    ouvrir("/stats")
    dors(8)
    ecarter()
    photo("avant-la-marque")
    _ = taper("javascript:localStorage.setItem('lel-moi','1');document.body.innerHTML='<h1>marque '+localStorage.getItem('lel-moi')+' posee</h1>';void(0)")
    let posee = attendre(["marque 1 posee"], 10) != nil
    note("marque posée : \(posee)")
    photo("marque")
    return posee
  }

  // La fenêtre d'accueil, dans un onglet neuf.
  func accueil(_ nom: String, _ chemin: String = "/") -> Bool {
    let t = Date()
    ouvrir(chemin)
    guard attendre(["je visite d’abord"], 90) != nil else { note("\(nom) : PAS DE FENÊTRE. \(resume(safari))"); photo("\(nom)-sans-fenetre"); return false }
    note("\(nom) : fenêtre lue après \(String(format: "%.1f", Date().timeIntervalSince(t))) s")
    dors(2.5)
    photo("\(nom)-fenetre")
    return true
  }

  // Touche le bouton doré ; combien de temps met l'App Store à venir devant ?
  func versLaBoutique(_ nom: String, _ mots: [String]) {
    guard let b = attendre(mots, 20) else { note("\(nom) : bouton introuvable. \(resume(safari))"); return }
    let t = Date()
    toucher(b)
    var devant = false
    while Date().timeIntervalSince(t) < 14 {
      if boutique.state == .runningForeground { devant = true; break }
      dors(0.15)
    }
    note("\(nom) : App Store devant \(devant) après \(String(format: "%.1f", Date().timeIntervalSince(t))) s, Safari \(safari.state.rawValue)")
    if !devant { note("\(nom) : à l'écran \(resume(safari)) ; système \(resume(sb, 12))") }
    dors(3)
    photo("\(nom)-boutique")
    if devant { note("\(nom) : boutique \(resume(boutique, 18))"); boutique.terminate(); dors(1) }
    safari.activate()
    dors(2)
    photo("\(nom)-au-retour")
    note("\(nom) : au retour \(resume(safari, 16))")
    let ok = safari.alerts.buttons.firstMatch
    if ok.exists { note("\(nom) : message de Safari « \(safari.alerts.firstMatch.label) »"); ok.tap(); dors(1) }
  }

  func testToucher() {
    var compte = false
    if vrai { compte = !poserLaMarque() } else { ouvrir("/appli"); dors(6); ecarter(); photo("safari") }
    // Si la marque n'a pas pris sur le vrai site, un seul passage : le bouton doré.
    if accueil("dore") { versLaBoutique("dore", ["Recevoir mes 3 livres offerts"]) }
    if compte { note("la marque n'a pas pris : je m'arrête là"); return }

    if accueil("plus-tard"), let b = attendre(["je visite d’abord"], 5) {
      toucher(b)
      let t = Date()
      var partie = false
      while Date().timeIntervalSince(t) < 60 { if attendre(["je visite d’abord"], 0.1) == nil { partie = true; break } }
      note("plus-tard : fenêtre partie \(partie) après \(String(format: "%.1f", Date().timeIntervalSince(t))) s")
      dors(8)
      photo("plus-tard-apres")
      note("plus-tard : à l'écran \(resume(safari))")
    }
    if accueil("email"), let b = attendre(["E-mail"], 5) {
      toucher(b)
      dors(12)
      photo("email-apres")
      note("email : \(adresse()) ; à l'écran \(resume(safari))")
    }
    if accueil("apple"), let b = lire(safari).first(where: { $0.nom == "Apple" && $0.cadre.width > 30 }) {
      toucher(b)
      dors(14)
      photo("apple-apres")
      note("apple : \(adresse()) ; à l'écran \(resume(safari)) ; système \(resume(sb, 12))")
      safari.terminate()
      dors(2)
    }
    if accueil("google"), let b = lire(safari).first(where: { $0.nom == "Google" && $0.cadre.width > 30 }) {
      toucher(b)
      dors(14)
      photo("google-apres")
      note("google : \(adresse()) ; à l'écran \(resume(safari))")
    }
    ouvrir("/appli")
    dors(6)
    photo("appli")
    versLaBoutique("appli", ["Ouvrir l’App Store"])
    // Chez GitHub, seulement pour savoir si cette façon de poser la marque marchera sur un vrai iPhone.
    if !vrai { _ = poserLaMarque() }
    note("FIN")
  }
}
