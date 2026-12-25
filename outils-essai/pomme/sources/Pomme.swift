// La petite appli d'essai : elle demande « Se connecter avec Apple » exactement comme Lis et Lead
// (meme module, meme partie Swift de Tauri avec sa reparation). Rien n'est tape dans la fenetre d'Apple.
import UIKit
import WebKit

func dit(_ t: String) {
  let h = DateFormatter()
  h.dateFormat = "HH:mm:ss.SSS"
  fputs("ESSAI \(h.string(from: Date())) \(t)\n", stderr)
}

@main
class Pomme: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  var secondes = 0

  func application(
    _ application: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    let w = UIWindow(frame: UIScreen.main.bounds)
    let c = UIViewController()
    let page = WKWebView(frame: w.bounds)
    page.loadHTMLString("<body style='font:40px sans-serif;padding:80px 20px'>Essai de la connexion Apple</body>", baseURL: nil)
    c.view = page
    w.rootViewController = c
    w.makeKeyAndVisible()
    window = w
    registerPlugin(name: SRString("sign-in-with-apple"), plugin: initPlugin(), config: SRString("{}"), webview: page)
    onWebviewCreated(webview: page, viewController: c)
    // « ancien » : comme la 1.1.53, hors du fil principal. Sinon comme la 1.1.58.
    let ancien = ProcessInfo.processInfo.arguments.contains("ancien")
    dit("ouverte, iOS \(UIDevice.current.systemVersion), facon \(ancien ? "ancienne" : "nouvelle")")
    Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { _ in
      self.secondes += 1
      let s = self.secondes
      if s % 5 == 0 { dit("vivante, \(s) s ; au-dessus de la page : \(String(describing: c.presentedViewController)) ; fenetres \(application.windows.count) ; etat \(application.applicationState.rawValue)") }
      // Une demande, puis une autre, puis deux presque ensemble, comme quelqu'un qui touche deux fois.
      if s == 5 { self.demander(1, ancien) }
      if s == 40 { self.demander(2, ancien) }
      if s == 75 {
        self.demander(3, ancien)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { self.demander(4, ancien) }
      }
    }
    return true
  }

  func demander(_ n: Int, _ ancien: Bool) {
    dit("demande \(n)")
    let faire = {
      runCommand(
        id: n, name: SRString("sign-in-with-apple"), command: SRString("get_apple_id_credential"),
        data: SRString("{\"scope\":[\"fullName\",\"email\"],\"nonce\":null,\"state\":null}"),
        callback: { id, ok, texte in dit("reponse \(id) : \(ok) \(String(cString: texte).prefix(300))") },
        sendChannelData: { _, _ in })
    }
    // L'appli appelle depuis un fil de Rust ; depuis le fil principal, la partie Swift garde l'ancienne file.
    if ancien { faire() } else { DispatchQueue.global().async(execute: faire) }
  }

  func applicationWillResignActive(_ application: UIApplication) { dit("quelque chose passe devant") }
  func applicationDidBecomeActive(_ application: UIApplication) { dit("devant") }
}
