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
  let mode = ProcessInfo.processInfo.environment["MODE"] ?? "mois-apres"
  lazy var journal: FileHandle? = {
    let f = "/tmp/bouton/page-\(mode).txt"
    FileManager.default.createFile(atPath: f, contents: nil)
    return FileHandle(forWritingAtPath: f)
  }()
  let heure: DateFormatter = {
    let d = DateFormatter()
    d.locale = Locale(identifier: "en_US_POSIX"); d.timeZone = TimeZone(identifier: "UTC"); d.dateFormat = "HH:mm:ss.SSS"
    return d
  }()

  func dire(_ t: String) {
    journal?.write("\(heure.string(from: Date())) \(t)\n".data(using: .utf8)!)
  }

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
    let quoi = mode.contains("avant") ? "page-avant" : "page-apres"
    let js = try! String(contentsOf: Bundle.main.url(forResource: quoi, withExtension: "js")!, encoding: .utf8)
    web!.loadHTMLString("""
      <!DOCTYPE html><html lang="fr"><meta name="viewport" content="width=device-width"><title>temoin</title>
      <body style="font:24px sans-serif;padding:80px 20px"><button id="go" style="font-size:32px;padding:30px">Commencer</button><br><br><button id="stop" style="font-size:32px;padding:30px">Arreter</button>
      <p id="etat">attente</p><script>window.MODE='\(mode)';</script><script>\(js.replacingOccurrences(of: "</script", with: "<\\/script"))</script></body></html>
      """, baseURL: URL(string: "https://essai.invalid/"))
    dire("lance, \(quoi)")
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
    if t == "page prete", mode.contains("seul") { web?.evaluateJavaScript("document.getElementById('go').click()"); return }
    // Comme NativeTTSPlugin.swift : une phrase a la fois, et la pause est un arret.
    if t.hasPrefix("voix dis ") {
      let u = AVSpeechUtterance(string: String(t.dropFirst(9)))
      u.voice = AVSpeechSynthesisVoice(language: "fr-FR"); u.preUtteranceDelay = 0.1
      parleur.delegate = self; parleur.speak(u); return
    }
    if t == "voix tais" { parleur.stopSpeaking(at: .immediate); return }
    // Comme use_background_audio, dans NativeBridgePlugin.swift.
    guard t.hasPrefix("garde "), let d = try? JSONSerialization.jsonObject(with: Data(t.dropFirst(6).utf8)) as? [String: Bool] else { return }
    let s = AVAudioSession.sharedInstance()
    if d["enabled"] == true, let lit = d["reading"] { SoundKeeper.shared.reading(lit); return }
    if d["enabled"] == true {
      SoundKeeper.shared.begin(web)
      // Variantes d'essai : la session de l'appli s'ouvre au verrouillage seulement, ou sans
      // melange, ou son type est dit sans l'ouvrir.
      if mode.contains("plustard") { return }
      try? s.setCategory(.playback, mode: .default, options: mode.contains("entiere") ? [] : [.mixWithOthers])
      if mode.contains("typeseul") { return }
      try? s.setActive(true)
      dire("session de l'appli ouverte")
    } else {
      SoundKeeper.shared.end(); try? s.setActive(false)
    }
  }
}
