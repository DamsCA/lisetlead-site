import XCTest

// Le bouton de l'ecran verrouille, avec notre vrai lecteur : dit-il « Pause » pendant que la
// voix lit, arrete-t-il la voix, et la relance-t-il ?
final class Bouton: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.lisetlead.temoin")
  let ecran = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  let dossier = "/tmp/bouton"
  var modes: [String] {
    ((try? String(contentsOfFile: "\(dossier)/modes.txt", encoding: .utf8)) ?? "mois-apres").split(whereSeparator: { $0 == " " || $0 == "\n" }).map(String.init)
  }

  func dors(_ s: Double) { RunLoop.current.run(until: Date(timeIntervalSinceNow: s)) }
  func verrou() { XCUIDevice.shared.perform(NSSelectorFromString("pressLockButton")) }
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
  func note(_ t: String) {
    NSLog("BOUTON === %@", t)
    let f = "\(dossier)/notes.txt", deja = (try? String(contentsOfFile: f, encoding: .utf8)) ?? ""
    try? (deja + "\(Int(Date().timeIntervalSince1970)) \(t)\n").write(toFile: f, atomically: true, encoding: .utf8)
  }
  func ecris(_ nom: String, _ t: String) { try? t.write(toFile: "\(dossier)/\(nom).txt", atomically: true, encoding: .utf8) }
  func photo(_ nom: String) {
    try? "oui".write(toFile: "\(dossier)/photo-\(nom)", atomically: true, encoding: .utf8)
  }
  /// Sur un Mac lent, un appui peut etre pris pour un appui long, et rien ne se verrouille.
  func verrouiller() -> Bool {
    for n in 1...4 {
      verrou()
      let t = Date()
      while etat("lockstate") != 1 && Date().timeIntervalSince(t) < 12 { dors(0.5) }
      if etat("lockstate") == 1 { return true }
      note("appui \(n) sans verrou"); dors(3)
    }
    return false
  }
  func page(_ mode: String) -> [String] {
    ((try? String(contentsOfFile: "\(dossier)/page-\(mode).txt", encoding: .utf8)) ?? "").split(separator: "\n").map(String.init)
  }
  func derniere(_ mode: String) -> String { page(mode).last { $0.contains(" | ") } ?? "rien" }
  func commandes(_ mode: String) -> String { page(mode).filter { $0.contains("commande ") }.map { String($0.dropFirst(13)) }.joined(separator: ", ") }

  /// Le bouton du milieu, tel qu'iOS le dit. L'ecran est rallume s'il le faut.
  func milieu(_ titre: String, _ nom: String, _ secondes: Double) -> String {
    let t = Date()
    var d = "", vu = ""
    repeat {
      if etat("hasBlankedScreen") == 1 { verrou(); dors(2) }
      d = ecran.debugDescription
      // La voix du telephone n'a pas toujours son titre sur la carte : la carte suffit.
      if d.contains(titre) || d.contains("UIA.MediaControls.LockscreenView") {
        vu = d.contains("label: 'Pause'") ? "Pause" : (d.contains("label: 'Lecture'") ? "Lecture" : "ni l'un ni l'autre")
        break
      }
      dors(2)
    } while Date().timeIntervalSince(t) < secondes
    ecris("arbre-\(nom)", d); photo(nom)
    note("\(nom) : \(vu.isEmpty ? "PAS DE CARTE en \(Int(secondes)) s" : "carte en \(Int(Date().timeIntervalSince(t))) s, bouton « \(vu) »")")
    return vu
  }
  func toucher(_ nom: String) -> Bool {
    if etat("hasBlankedScreen") == 1 { verrou(); dors(2) }
    let b = ecran.buttons.matching(NSPredicate(format: "label == %@", nom)).firstMatch
    guard b.waitForExistence(timeout: 10) else { note("pas de bouton \(nom)"); return false }
    b.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
    return true
  }
  /// Le bouton des ecouteurs : « lecture/pause », sans dire lequel.
  func ecouteurs() -> Bool {
    guard let h = dlopen("/System/Library/PrivateFrameworks/MediaRemote.framework/MediaRemote", RTLD_NOW), let f = dlsym(h, "MRMediaRemoteSendCommand") else { return false }
    typealias Envoyer = @convention(c) (UInt32, CFDictionary?) -> Bool
    return unsafeBitCast(f, to: Envoyer.self)(2, nil)
  }

  func testBouton() {
    continueAfterFailure = true
    for mode in modes {
      let titre = "TEMOIN \(mode)"
      try? "oui".write(toFile: "\(dossier)/lancer-\(mode)", atomically: true, encoding: .utf8)
      let fin = Date(timeIntervalSinceNow: 90)
      while !FileManager.default.fileExists(atPath: "\(dossier)/va-\(mode)") && Date() < fin { dors(0.3) }
      let b = app.webViews.buttons["Commencer"].firstMatch
      if !b.waitForExistence(timeout: 60) { note("\(mode) : page absente"); continue }
      b.tap(); dors(10)
      note("\(mode) : \(derniere(mode))")
      guard verrouiller() else { note("\(mode) : ecran PAS verrouille"); continue }
      if mode.contains("bloque") {
        dors(45)
        let e = app.state
        note("\(mode) : 45 s apres le verrou, appli \(e == .notRunning ? "FERMEE PAR iOS" : "toujours la (\(e.rawValue))"), \(derniere(mode))")
        if etat("hasBlankedScreen") == 1 { verrou(); dors(2) }
        XCUIDevice.shared.press(.home); dors(3); app.terminate(); dors(2)
        continue
      }
      dors(16)
      let m = milieu(titre, "\(mode)-1", 45)
      if m == "Pause", toucher("Pause") {
        dors(6); note("\(mode) apres Pause : \(derniere(mode))")
        let long = mode.contains("long")
        _ = milieu(titre, "\(mode)-2", 15); dors(long ? 290 : 40)
        note("\(mode) en pause depuis \(long ? 300 : 50) s : \(derniere(mode))")
        // Le bouton doit encore dire « Lecture », et relancer la voix.
        let n = milieu(titre, "\(mode)-3", 15)
        if !n.isEmpty, toucher(n) {
          dors(8); note("\(mode) apres « \(n) » : \(derniere(mode))")
          _ = milieu(titre, "\(mode)-4", 15)
        }
      }
      // En poche, sans rien regarder : la voix continue-t-elle ?
      note("\(mode) en poche : \(derniere(mode))"); dors(60)
      note("\(mode) apres 60 s : \(derniere(mode))")
      for n in 1...2 {
        let e = ecouteurs(); dors(5)
        note("\(mode) ecouteurs \(n) (envoye \(e)) : \(derniere(mode))")
        if n == 1 { dors(45); note("\(mode) 50 s plus tard : \(derniere(mode))") }
      }
      note("\(mode) commandes recues : \(commandes(mode))")
      if etat("hasBlankedScreen") == 1 { verrou(); dors(2) }
      XCUIDevice.shared.press(.home); dors(3); app.terminate(); dors(2)
    }
  }
}
