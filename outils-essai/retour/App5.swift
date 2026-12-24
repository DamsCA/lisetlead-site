import AVFoundation
import UIKit
import WebKit

// ESSAI seulement : notre vrai lecteur (page-avant.js, page-apres.js) et notre vrai gardien
// (SoundKeeper.swift), sans le reste de l'appli. Chaque mot de la page est date et ecrit.
@main
final class App: UIResponder, UIApplicationDelegate, WKScriptMessageHandler, AVSpeechSynthesizerDelegate {
  let parleur = AVSpeechSynthesizer()
  var window: UIWindow?
  var web: WKWebView?
  let mode = Carnet.mode
  let pont = Pont()
  func dire(_ t: String) { Carnet.seul.dire(t) }

  func application(_ application: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    window = UIWindow(frame: UIScreen.main.bounds)
    let c = UIViewController()
    c.view.backgroundColor = .white
    window!.rootViewController = c
    window!.makeKeyAndVisible()
    let k = WKWebViewConfiguration()
    k.allowsInlineMediaPlayback = true
    // L'appli laisse la page jouer seule ; Safari veut un geste.
    k.mediaTypesRequiringUserActionForPlayback = mode.hasSuffix("safari") ? .all : []
    k.userContentController.add(self, name: "pont")
    web = WKWebView(frame: c.view.bounds, configuration: k)
    c.view.addSubview(web!)
    let quoi = mode.contains("siteapres") ? "page-apres" : mode.contains("site") ? "page-site" : mode.contains("avant") ? "page-avant" : "page-apres"
    let js = try! String(contentsOf: Bundle.main.url(forResource: quoi, withExtension: "js")!, encoding: .utf8)
    web!.loadHTMLString("""
      <!DOCTYPE html><html lang="fr"><meta name="viewport" content="width=device-width"><title>temoin</title>
      <body style="font:24px sans-serif;padding:80px 20px"><button id="go" style="font-size:32px;padding:30px">Commencer</button><br><br><button id="stop" style="font-size:32px;padding:30px">Arreter</button>
      <p id="etat">attente</p><script>window.MODE='\(mode)';</script><script>\(js.replacingOccurrences(of: "</script", with: "<\\/script"))</script></body></html>
      """, baseURL: URL(string: "https://essai.invalid/"))
    dire("lance, \(quoi)")
    // Les boutons de l'ecran verrouille arrivent a la page par le meme chemin : navigator.mediaSession.
    for c in ["pause", "play"] {
      CFNotificationCenterAddObserver(CFNotificationCenterGetDarwinNotifyCenter(), Unmanaged.passUnretained(self).toOpaque(), { _, qui, nom, _, _ in
        guard let qui, let nom else { return }
        let appli = Unmanaged<App>.fromOpaque(qui).takeUnretainedValue()
        let c = (nom.rawValue as String).components(separatedBy: ".").last!
        DispatchQueue.main.async { appli.web?.evaluateJavaScript("commander('\(c)')") }
      }, "com.lisetlead.temoin.\(c)" as CFString, nil, .deliverImmediately)
    }
    if mode.contains("sansjouer") { Pont.tairelAppli() }
    Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { [self] _ in dire("appli : \(reste())") }
    return true
  }
  func speechSynthesizer(_ s: AVSpeechSynthesizer, didStart u: AVSpeechUtterance) { dire("voix commence") }
  func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) {
    dire("voix finit")
    web?.evaluateJavaScript("finPhrase()")
  }
  func reste() -> String {
    let r = UIApplication.shared.backgroundTimeRemaining
    return r > 100_000 ? "sans limite" : "\(Int(r)) s restantes"
  }
  func applicationDidEnterBackground(_ a: UIApplication) { dire("appli : arriere-plan, \(reste())") }
  func applicationWillEnterForeground(_ a: UIApplication) { dire("appli : premier plan") }

  func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) {
    let t = "\(m.body)"
    dire(t)
    if t == "page prete" { web?.evaluateJavaScript("document.getElementById('go').click()"); return }
    // Comme NativeTTSPlugin.swift : une phrase a la fois, et la pause est un arret.
    if t.hasPrefix("voix dis ") {
      let u = AVSpeechUtterance(string: String(t.dropFirst(9)))
      u.voice = AVSpeechSynthesisVoice(language: "fr-FR"); u.preUtteranceDelay = 0.1
      parleur.delegate = self; parleur.speak(u); return
    }
    if t == "voix tais" { parleur.stopSpeaking(at: .immediate); return }
    guard !mode.contains("sansgarde"), t.hasPrefix("garde "), let d = try? JSONSerialization.jsonObject(with: Data(t.dropFirst(6).utf8)) as? [String: Bool] else { return }
    pont.garder(d, web)
  }
}

/// Le carnet de l'essai : une ligne datee, ecrite tout de suite, depuis n'importe quel fil.
final class Carnet {
  static let mode = ProcessInfo.processInfo.environment["MODE"] ?? "mois-apres"
  static let seul = Carnet()
  private let tour = NSLock()
  private let heure = DateFormatter()
  private let fichier: FileHandle?
  init() {
    let f = "/tmp/saut/page-\(Carnet.mode).txt"
    FileManager.default.createFile(atPath: f, contents: nil)
    fichier = FileHandle(forWritingAtPath: f)
    heure.locale = Locale(identifier: "en_US_POSIX"); heure.timeZone = TimeZone(identifier: "UTC"); heure.dateFormat = "HH:mm:ss.SSS"
  }
  func dire(_ t: String) {
    tour.lock(); defer { tour.unlock() }
    fichier?.write("\(heure.string(from: Date())) \(t)\n".data(using: .utf8)!)
  }
}

/// Comme use_background_audio, dans NativeBridgePlugin.swift : sur le fil « ipc » de Tauri.
final class Pont {
  let ipc = DispatchQueue(label: "ipc")

  func garder(_ d: [String: Bool], _ web: WKWebView?) {
    ipc.async { [self] in
      let s = AVAudioSession.sharedInstance()
      if d["enabled"] == true, let lit = d["reading"] {
        DispatchQueue.main.async { [self] in
          SoundKeeper.shared.reading(lit)
        }
        return
      }
      if d["enabled"] == true {
        DispatchQueue.main.async { [self] in
          SoundKeeper.shared.begin(web)
        }
        SoundKeeper.sound.sync {
          try? s.setCategory(.playback, mode: .default, options: [.mixWithOthers])
          try? s.setActive(true)
        }
        Carnet.seul.dire("session de l'appli ouverte")
      } else {
        DispatchQueue.main.sync { [self] in
          SoundKeeper.shared.end()
        }
        SoundKeeper.sound.sync { try? s.setActive(false) }
        Carnet.seul.dire("session de l'appli fermee")
      }
    }
  }

  /// Un systeme du son qui met quatorze secondes a repondre, comme sur l'iPhone simule le
  /// 23 decembre : iOS ferme l'appli si son fil principal attend dix secondes au verrouillage.
  /// Le gardien ouvre la session, mais son propre son muet ne part jamais.
  static func tairelAppli() {
    let a = class_getInstanceMethod(AVAudioPlayer.self, NSSelectorFromString("play"))!
    let b = class_getInstanceMethod(AVAudioPlayer.self, #selector(AVAudioPlayer.playMuet))!
    method_exchangeImplementations(a, b)
  }
  static func ralentirLeSon() {
    let a = class_getInstanceMethod(AVAudioPlayer.self, NSSelectorFromString("play"))!
    let b = class_getInstanceMethod(AVAudioPlayer.self, #selector(AVAudioPlayer.playLent))!
    method_exchangeImplementations(a, b)
    Carnet.seul.dire("son ralenti")
  }
}
extension AVAudioPlayer {
  @objc func playMuet() -> Bool { false }
  @objc func playLent() -> Bool {
    Carnet.seul.dire("son demande sur le fil principal : \(Thread.isMainThread)")
    Thread.sleep(forTimeInterval: 14)
    let oui = playLent()
    Carnet.seul.dire("son parti : \(oui)")
    return oui
  }
}
