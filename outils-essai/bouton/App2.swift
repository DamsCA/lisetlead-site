import AVFoundation
import UIKit
import WebKit

// ESSAI seulement : notre vrai lecteur (page-avant.js, page-apres.js) et notre vrai gardien
// (SoundKeeper.swift), sans le reste de l'appli. Chaque mot de la page est date et ecrit.
@main
final class App: UIResponder, UIApplicationDelegate, WKScriptMessageHandler {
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
  func reste() -> String {
    let r = UIApplication.shared.backgroundTimeRemaining
    return r > 100_000 ? "sans limite" : "\(Int(r)) s restantes"
  }
  func applicationDidEnterBackground(_ a: UIApplication) { dire("appli : arriere-plan, \(reste())") }
  func applicationWillEnterForeground(_ a: UIApplication) { dire("appli : premier plan") }

  func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) {
    let t = "\(m.body)"
    dire(t)
    // Comme use_background_audio, dans NativeBridgePlugin.swift.
    guard t.hasPrefix("garde "), let d = try? JSONSerialization.jsonObject(with: Data(t.dropFirst(6).utf8)) as? [String: Bool] else { return }
    let s = AVAudioSession.sharedInstance()
    if d["enabled"] == true, let lit = d["reading"] { SoundKeeper.shared.reading(lit); return }
    if d["enabled"] == true {
      SoundKeeper.shared.begin()
      // Un script qui ne finit pas : WebKit garde la page eveillee tant qu'il court.
      if mode.hasSuffix("appel") || mode.hasSuffix("seul") {
        web?.callAsyncJavaScript("return await new Promise(() => {})", arguments: [:], in: nil, in: .page) { [self] r in dire("appel fini \(r)") }
      }
      try? s.setCategory(.playback, mode: .default, options: [.mixWithOthers]); try? s.setActive(true)
    } else {
      SoundKeeper.shared.end(); try? s.setActive(false)
    }
  }
}
