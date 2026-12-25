import UIKit
import XCTest

// Un robot qui touche a tout, comme celui d'Apple. A chaque pas il lit l'ecran en une fois,
// choisit le bouton le moins essaye, le touche, et regarde si l'appli est encore la.
// Il ne compte pas dans l'audience (marque « lel-moi » posee avant) et n'envoie rien :
// les boutons qui ecrivent chez nous ou qui paient lui sont interdits.
final class Fouineur: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.lisetlead.app")
  let sb = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  let sortie = ProcessInfo.processInfo.environment["ESSAI_SORTIE"] ?? "/tmp/fouineur"
  let duree = Double(ProcessInfo.processInfo.environment["ESSAI_DUREE"] ?? "420") ?? 420
  var derniers: [String] = []
  var sortes = Set<String>()
  var cadre = false
  var essais: [String: Int] = [:]
  var fermetures = 0
  var clicks = 0

  struct Cible {
    let nom: String
    let genre: String
    let point: CGPoint
  }

  let interdits = [
    "Envoyer", "Send", "Créer mon compte", "S’inscrire", "S'inscrire", "Sign up", "Sign Up", "Acheter", "Buy",
    "Essayer 7 jours", "Commencer mes", "Supprimer", "Delete", "Restaurer mes achats", "Emergency", "SOS",
  ]

  override func setUp() {
    try? FileManager.default.createDirectory(atPath: sortie, withIntermediateDirectories: true)
  }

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

  func dors(_ s: Double) { RunLoop.current.run(until: Date(timeIntervalSinceNow: s)) }

  func photo(_ nom: String) {
    clicks += 1
    let n = String(format: "%03d", clicks)
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(sortie)/\(n)-\(nom).png"))
  }

  func ou(_ p: CGPoint) -> XCUICoordinate {
    let zero = CGVector(dx: 0, dy: 0)
    // Un iPad montre une appli d'iPhone agrandie, dans une fenetre centree : il faut passer a l'echelle de l'ecran.
    let a = app.frame, e = sb.frame
    if UIDevice.current.model.hasPrefix("iPad"), a.width > 0, a.width < e.width {
      let k = min(e.width / a.width, e.height / a.height)
      if !cadre { cadre = true; note("cadres : appli \(a), ecran \(e), echelle \(k)") }
      return sb.coordinate(withNormalizedOffset: zero).withOffset(
        CGVector(dx: (e.width - a.width * k) / 2 + p.x * k, dy: (e.height - a.height * k) / 2 + p.y * k))
    }
    return app.coordinate(withNormalizedOffset: zero).withOffset(CGVector(dx: p.x, dy: p.y))
  }

  // Tout ce qui se touche a l'ecran, lu en une seule fois.
  func lire() -> [Cible] {
    guard let racine = try? app.snapshot() else { return [] }
    let ecran = racine.frame
    var l: [Cible] = []
    func voir(_ e: XCUIElementSnapshot) {
      var genre = ""
      switch e.elementType {
      case .button, .menuItem, .tab, .popUpButton, .menuButton, .disclosureTriangle: genre = "bouton"
      case .link: genre = "lien"
      case .switch, .checkBox, .radioButton, .toggle: genre = "case"
      case .textField, .secureTextField, .textView, .searchField: genre = "champ"
      case .image: genre = "image"
      case .cell: genre = "cellule"
      case .staticText: genre = "texte"
      default:
        // Les menus en haut de la bibliotheque : l'iPhone leur donne une sorte a part, on les garde par leur nom.
        if ["Settings Menu", "Menu des paramètres", "Import Books", "Importer des livres"].contains(e.label) {
          genre = "bouton"
          if sortes.insert(e.label).inserted { note("sorte de « \(e.label) » : \(e.elementType.rawValue)") }
        }
      }
      if !genre.isEmpty {
        let f = e.frame.intersection(ecran)
        if !f.isNull && f.width > 8 && f.height > 8 {
          let nom = e.label.isEmpty ? (e.identifier.isEmpty ? "sans nom" : e.identifier) : e.label
          let court = String(nom.replacingOccurrences(of: "\n", with: " ").prefix(60))
          l.append(Cible(nom: court, genre: genre, point: CGPoint(x: f.midX, y: f.midY)))
        }
      }
      for c in e.children { voir(c) }
    }
    voir(racine)
    return l
  }

  // Vrai si l'appli est encore la ; sinon on le note et on la rouvre.
  @discardableResult
  func encoreLa(_ quoi: String) -> Bool {
    dors(0.25)
    if app.state != .notRunning { return true }
    fermetures += 1
    note("FERMEE TOUTE SEULE, n° \(fermetures), apres : " + (derniers.suffix(7) + [quoi]).joined(separator: " > "))
    dors(3)
    app.launch()
    dors(5)
    return false
  }

  func faire(_ quoi: String, _ geste: () -> Void) {
    geste()
    dors(0.9)
    encoreLa(quoi)
    derniers.append(quoi)
    if derniers.count > 30 { derniers.removeFirst(10) }
  }

  // Une fenetre du telephone lui-meme (autorisation, connexion) : on repond au hasard.
  func alerte() -> Bool {
    let a = sb.alerts.firstMatch
    guard a.exists else { return false }
    let boutons = a.buttons.allElementsBoundByIndex
    let refus = a.label.lowercased().contains("notification") ? boutons.first(where: { $0.label.contains("Don") || $0.label.contains("Ne pas") }) : nil
    guard let b = refus ?? boutons.randomElement() else { return false }
    let quoi = "alerte « \(a.label.prefix(70)) » : \(b.label)"
    note(quoi)
    photo("alerte")
    faire(quoi) { b.tap() }
    return true
  }

  func trouver(_ noms: [String], _ secondes: Double = 12) -> Cible? {
    let fin = Date(timeIntervalSinceNow: secondes)
    repeat {
      let l = lire()
      for n in noms {
        let bons = l.filter { $0.nom.contains(n) && $0.genre != "image" }
        if let c = bons.first(where: { $0.genre != "texte" }) ?? bons.first { return c }
      }
      dors(0.6)
    } while Date() < fin
    return nil
  }

  @discardableResult
  func toucher(_ noms: [String], _ secondes: Double = 12) -> Bool {
    guard let c = trouver(noms, secondes) else {
      note("pas vu : \(noms.joined(separator: " / ")) ; a l'ecran : " + lire().filter { $0.genre != "texte" }.prefix(18).map { $0.nom }.joined(separator: " · "))
      photo("pas-vu")
      return false
    }
    note("touche « \(c.nom) »")
    faire(c.nom) { ou(c.point).tap() }
    return true
  }

  func ouvrir() {
    app.launch()
    dors(7)
    note("ouverte, etat \(app.state.rawValue) : " + lire().prefix(10).map { $0.nom }.joined(separator: " · "))
  }

  func annuler() {
    for _ in 0..<3 {
      if alerte() { continue }
      if let c = lire().first(where: { ["Annuler", "Cancel", "Fermer", "Close", "Done", "OK"].contains($0.nom) }) {
        faire(c.nom) { ou(c.point).tap() }
      } else { return }
    }
  }

  // 0. Fermer l'appli d'un glissement vers le haut, comme on le fait sur son telephone. L'appli en est
  // prevenue (« applicationWillTerminate »), ce que « terminate() » ne fait pas : si elle tombe a ce
  // moment-la, personne ne le voit, mais le telephone ecrit un rapport de plantage.
  func testFermer() {
    continueAfterFailure = true
    note("##### fermer d'un glissement")
    for tour in 0..<4 {
      ouvrir()
      if tour % 2 == 1 {
        toucher(["bibliothèque", "livres", "library"], 8)
        dors(4)
      }
      let bas = sb.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.998))
      let milieu = sb.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
      let haut = sb.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.03))
      bas.press(forDuration: 0.05, thenDragTo: milieu, withVelocity: .slow, thenHoldForDuration: 1.2)
      dors(1.5)
      photo("selecteur-\(tour)")
      milieu.press(forDuration: 0.05, thenDragTo: haut, withVelocity: .fast, thenHoldForDuration: 0)
      dors(4)
      photo("glissee-\(tour)")
      note("tour \(tour) : apres le glissement, etat \(app.state.rawValue) (1 = fermee)")
      XCUIDevice.shared.press(.home)
      dors(1)
    }
  }

  // La question du telephone au moment de se connecter : continuer (une page web s'ouvre, on la referme
  // ensuite) ou refuser. Rien n'est jamais tape dans la page de Google ni dans celle d'Apple.
  func reponseConnexion(continuer: Bool) {
    let a = sb.alerts.firstMatch
    guard a.waitForExistence(timeout: 20) else {
      note("le telephone ne demande rien")
      return
    }
    let l = a.buttons.allElementsBoundByIndex
    let oui = continuer ? l.first(where: { ["Continue", "Continuer"].contains($0.label) }) : nil
    let non = l.first(where: { ["Cancel", "Annuler", "Close", "Fermer", "Not Now", "Plus tard"].contains($0.label) })
    note("le telephone demande « \(a.label.prefix(110)) » ; boutons : " + l.map { $0.label }.joined(separator: " · "))
    photo("question")
    guard let b = oui ?? non ?? l.first else { return }
    note("je reponds « \(b.label) »")
    faire(b.label) { b.tap() }
    dors(3)
  }

  // La page de Google appartient a Safari, pas a l'appli : le robot ne voit sa croix que la-bas.
  func fermerFenetre() {
    for id in ["com.apple.SafariViewService", "com.apple.AuthKitUIService"] {
      let web = XCUIApplication(bundleIdentifier: id)
      guard web.state == .runningForeground || web.state == .runningBackground else { continue }
      // On vise la croix par son nom : pendant que le clavier monte, la liste des boutons change sous le
      // robot, et la lire en entier l'a deja fait echouer (25/12, iPad).
      let b = web.buttons.matching(NSPredicate(format: "label IN %@", ["Cancel", "Close", "Annuler", "Fermer"])).firstMatch
      note("fenetre de \(id), croix : \(b.waitForExistence(timeout: 5))")
      if b.exists && b.isHittable {
        note("je touche la croix")
        faire("fermer la fenetre") { b.tap() }
        dors(2)
        if surLaPage() { return }
      }
    }
    annuler()
    if !surLaPage() {
      note("je touche la croix a l'aveugle, en haut a gauche")
      faire("croix") { ou(CGPoint(x: 38, y: 110)).tap() }
      dors(2)
    }
  }

  func surLaPage() -> Bool { trouver(["with Google", "avec Google"], 3) != nil }

  // La page de connexion se trouve dans le menu (trois traits), en haut a droite de la bibliotheque.
  // Le lien « Sign in to sync your library » est cache sous la barre du bas : le toucher ne fait rien.
  func allerSeConnecter() {
    let menu = ["Settings Menu", "Menu des paramètres"]
    if trouver(menu, 4) != nil {
      toucher(menu, 2)
    } else if let loupe = lire().first(where: { ["Search", "Rechercher"].contains($0.nom) && $0.genre != "texte" }) {
      note("le menu n'a pas de nom ici : je touche a droite de la loupe (\(Int(loupe.point.x)), \(Int(loupe.point.y)))")
      faire("menu") { ou(CGPoint(x: loupe.point.x + 52, y: loupe.point.y)).tap() }
    }
    dors(1)
    photo("menu")
    note("menu : " + lire().filter { $0.genre != "texte" }.prefix(16).map { $0.nom }.joined(separator: " · "))
    toucher(["Sign In", "Se connecter"], 6)
  }

  // 1. L'ecran de connexion : la page de Google ouverte puis refermee, celle d'Apple, Google refuse,
  // puis les deux clavier ouvert (le cas de Readest).
  func testConnexion() {
    continueAfterFailure = true
    note("##### connexion")
    ouvrir()
    allerSeConnecter()
    dors(3)
    photo("connexion")
    note("page de connexion : " + lire().filter { $0.genre != "texte" }.prefix(12).map { $0.nom }.joined(separator: " · "))
    let tours: [(String, Bool, Bool)] = [
      ("Google", true, false), ("Apple", false, false), ("Google", false, false), ("Google", true, true), ("Apple", false, true),
    ]
    for (i, (qui, continuer, clavier)) in tours.enumerated() {
      note("--- \(qui), \(continuer ? "continuer" : "refuser"), clavier \(clavier ? "ouvert" : "ferme")")
      if !surLaPage() {
        note("la page de connexion n'est plus la : je rouvre l'appli")
        app.terminate()
        dors(1)
        ouvrir()
        allerSeConnecter()
        dors(3)
      }
      if clavier, let champ = lire().first(where: { $0.genre == "champ" }) {
        faire("champ") { ou(champ.point).tap() }
        if app.keyboards.count > 0 { app.typeText("a") }
      }
      if !toucher(["with \(qui)", "avec \(qui)"], 8) { continue }
      dors(1.5)
      reponseConnexion(continuer: continuer)
      dors(continuer ? 8 : 2)
      photo("fenetre-\(qui)-\(i)")
      note("apres « \(qui) », etat \(app.state.rawValue), a l'ecran : " + lire().filter { $0.genre != "texte" }.prefix(10).map { $0.nom }.joined(separator: " · "))
      if !surLaPage() { fermerFenetre() }
      encoreLa("retour de \(qui)")
      photo("retour-\(qui)-\(i)")
      note("retour de \(qui) : \(surLaPage() ? "la page de connexion est la" : "la page de connexion n'est PAS la")")
    }
    note("connexion : \(fermetures) fermeture(s)")
  }

  // 2. La fenetre « avis », et chaque choix de son ajout d'image.
  func testAvis() {
    continueAfterFailure = true
    note("##### avis")
    ouvrir()
    toucher(["bibliothèque", "livres", "library"], 10)
    dors(3)
    for tour in 0..<3 {
      if !toucher(["Votre avis"], 10) { break }
      dors(1)
      if !toucher(["Ajouter une capture"], 8) { break }
      dors(1.2)
      photo("menu-image")
      let choix = lire().filter { $0.genre == "bouton" || $0.genre == "cellule" }.map { $0.nom }
      note("menu : " + choix.suffix(8).joined(separator: " · "))
      let noms = tour == 0 ? ["Photo Library", "Photothèque"] : tour == 1 ? ["Take Photo", "Prendre"] : ["Choose File", "Choisir"]
      toucher(noms, 5)
      dors(3)
      photo("apres-\(tour)")
      annuler()
      encoreLa("choix \(tour)")
      app.terminate()
      dors(1)
      ouvrir()
      toucher(["bibliothèque", "livres", "library"], 6)
    }
    note("avis : \(fermetures) fermeture(s)")
  }

  // 3. Le doigt pose sur chaque image, puis « Enregistrer dans Photos ».
  func testImages() {
    continueAfterFailure = true
    note("##### images")
    ouvrir()
    for page in 0..<3 {
      if page == 1 { toucher(["Sign in to sync", "Connectez-vous", "Se connecter"], 6) }
      if page == 2 {
        app.terminate()
        ouvrir()
        toucher(["30 séances", "pas le temps"], 6)
      }
      dors(2)
      for c in lire().filter({ $0.genre == "image" }).prefix(4) {
        faire("doigt sur l'image « \(c.nom) »") { ou(c.point).press(forDuration: 1.4) }
        photo("image")
        let garder = ["Save to Photos", "Add to Photos", "Enregistrer dans", "Ajouter à Photos", "Save Image"]
        if let e = lire().first(where: { c in garder.contains { c.nom.contains($0) } }) {
          note("touche « \(e.nom) »")
          faire(e.nom) { ou(e.point).tap() }
          dors(2)
          photo("image-enregistree")
          if alerte() { dors(1) }
          encoreLa(e.nom)
        }
      }
    }
    note("images : \(fermetures) fermeture(s)")
  }

  // 4. « Importer des livres » : la fenetre Fichiers annulee, puis un EPUB et un PDF poses sur le
  // telephone par la recette. C'est ce que notre note propose a Apple d'essayer.
  func testImporter() {
    continueAfterFailure = true
    note("##### importer")
    ouvrir()
    toucher(["bibliothèque", "livres", "library"], 10)
    dors(3)
    for (tour, fichier) in ["", "essai-livre", "essai-pdf"].enumerated() {
      if !toucher(["Import Books", "Importer des livres"], 10) { break }
      dors(1)
      toucher(["From Local File", "Depuis un fichier"], 4)
      dors(3)
      photo("fichiers-\(tour)")
      note("fichiers : " + lire().filter { $0.genre != "texte" }.suffix(14).map { $0.nom }.joined(separator: " · "))
      if fichier.isEmpty {
        annuler()
      } else {
        if trouver([fichier], 3) == nil { toucher(["On My iPhone", "Sur mon iPhone"], 4) }
        toucher([fichier], 6)
        toucher(["Open", "Ouvrir"], 3)
        dors(7)
      }
      photo("importe-\(tour)")
      encoreLa("importer \(tour)")
      note("apres l'import, a l'ecran : " + lire().filter { $0.genre != "texte" }.prefix(14).map { $0.nom }.joined(separator: " · "))
      if tour > 0 {
        app.terminate()
        dors(1)
        ouvrir()
        toucher(["bibliothèque", "livres", "library"], 6)
        dors(2)
      }
    }
    note("importer : \(fermetures) fermeture(s)")
  }

  // 5. La voix qui continue telephone verrouille : l'autre essai que notre note demande.
  // La premiere seance du mois, lue a voix haute, depuis la carte en haut de la bibliotheque.
  func ecouterLaSeance() {
    toucher(["30 séances", "pas le temps"], 10)
    dors(2)
    if trouver(["première séance", "Écouter,"], 2) == nil { toucher(["pas le temps"], 3) }
    dors(1)
    toucher(["première séance", "Écouter,"], 8)
    dors(14)
    photo("voix")
    note("la voix : " + lire().filter { $0.genre != "texte" }.prefix(10).map { $0.nom }.joined(separator: " · "))
  }

  func testVerrou() {
    continueAfterFailure = true
    note("##### voix et verrou")
    ouvrir()
    ecouterLaSeance()
    let verrou = NSSelectorFromString("pressLockButton")
    guard XCUIDevice.shared.responds(to: verrou) else { note("pas de bouton de verrouillage ici"); return }
    for tour in 0..<2 {
      XCUIDevice.shared.perform(verrou)
      dors(35)
      note("verrouille 35 s, etat \(app.state.rawValue) (1 = fermee)")
      if app.state == .notRunning { encoreLa("verrouille") }
      XCUIDevice.shared.perform(verrou)
      dors(1.5)
      photo("ecran-verrouille-\(tour)")
      let bas = sb.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.99))
      bas.press(forDuration: 0.05, thenDragTo: sb.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.3)))
      dors(3)
      photo("deverrouille-\(tour)")
      encoreLa("deverrouille")
      dors(5)
    }
    note("verrou : \(fermetures) fermeture(s)")
  }

  // 6. Au hasard, le moins essaye d'abord.
  func testFouiner() {
    continueAfterFailure = true
    note("##### au hasard, \(Int(duree)) s")
    ouvrir()
    let fin = Date().addingTimeInterval(duree)
    var pas = 0
    var vides = 0
    while Date() < fin {
      pas += 1
      if !encoreLa("rien") { continue }
      if app.state != .runningForeground {
        note("une autre appli est passee devant, apres « \(derniers.last ?? "")»")
        app.activate()
        dors(2)
        continue
      }
      if alerte() { continue }
      let tout = lire().filter { c in c.genre != "texte" && !interdits.contains(where: { c.nom.contains($0) }) }
      if tout.isEmpty {
        vides += 1
        if vides >= 3 {
          vides = 0
          note("ecran sans rien a toucher, apres « \(derniers.last ?? "") »")
          photo("vide")
          faire("rouverte") {
            app.terminate()
            dors(1)
            app.launch()
            dors(4)
          }
        } else { dors(1.5) }
        continue
      }
      vides = 0
      let de = Int.random(in: 0..<100)
      let cle: (Cible) -> String = { c in c.genre + "|" + c.nom.replacingOccurrences(of: "[0-9]+", with: "#", options: .regularExpression) }
      if de < 74 {
        let mini = tout.map { essais[cle($0)] ?? 0 }.min() ?? 0
        let c = tout.filter { (essais[cle($0)] ?? 0) <= mini + (de < 60 ? 0 : 2) }.randomElement()!
        essais[cle(c), default: 0] += 1
        faire(c.nom) { ou(c.point).tap() }
        if c.genre == "champ" && app.keyboards.count > 0 && de % 3 == 0 { app.typeText("essai") }
      } else if de < 82 {
        let c = (tout.filter { $0.genre == "image" } + tout).randomElement()!
        faire("doigt sur « \(c.nom) »") { ou(c.point).press(forDuration: 1.3) }
      } else if de < 91 {
        let f = app.frame
        let a = CGPoint(x: f.midX, y: f.height * (de % 2 == 0 ? 0.72 : 0.35))
        let b = CGPoint(x: f.midX, y: f.height * (de % 2 == 0 ? 0.30 : 0.75))
        faire("defile") { ou(a).press(forDuration: 0.05, thenDragTo: ou(b)) }
      } else if de < 94 {
        faire("accueil puis retour") {
          XCUIDevice.shared.press(.home)
          dors(2)
          app.activate()
          dors(1)
        }
      } else if de < 97 {
        faire("telephone couche") {
          XCUIDevice.shared.orientation = .landscapeLeft
          dors(1.5)
          XCUIDevice.shared.orientation = .portrait
          dors(1)
        }
      } else {
        faire("rouverte") {
          app.terminate()
          dors(1)
          app.launch()
          dors(4)
        }
      }
      if pas % 25 == 0 { note("pas \(pas), dernier « \(derniers.last ?? "") »"); photo("pas-\(pas)") }
    }
    note("au hasard : \(pas) pas, \(essais.count) boutons differents, \(fermetures) fermeture(s)")
  }
}
