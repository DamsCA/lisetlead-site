import UIKit
import WebKit

// ESSAI seulement : jusqu'ou va la page dans la vue de l'appli ? La vue est creee comme
// par Tauri (wry : cadre de la fenetre, puis la page demandee, puis nos reglages).
@main
final class App: UIResponder, UIApplicationDelegate, WKScriptMessageHandler {
  var window: UIWindow?
  var web: WKWebView!
  let mode = ProcessInfo.processInfo.environment["MODE"] ?? "rien"
  let sortie = ProcessInfo.processInfo.environment["SORTIE"] ?? "/tmp/bande/x.txt"
  var recit = ""

  func dire(_ t: String) {
    recit += t + "\n"
    try? recit.write(toFile: sortie, atomically: true, encoding: .utf8)
  }

  func application(_ application: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    window = UIWindow(frame: UIScreen.main.bounds)
    let c = UIViewController()
    window!.rootViewController = c
    window!.makeKeyAndVisible()
    let k = WKWebViewConfiguration()
    k.userContentController.add(self, name: "pont")
    web = WKWebView(frame: c.view.bounds, configuration: k)
    web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    c.view.addSubview(web)
    web.loadHTMLString("""
      <!DOCTYPE html><html><head>
      <meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
      <style>html,body{margin:0;background:#c00000}
      #zero{position:fixed;top:0;bottom:0;left:0;right:66%;background:#008000}
      #vh{position:fixed;top:0;left:34%;right:33%;height:100vh;background:#0000c0}
      #dvh{position:fixed;top:0;left:67%;right:0;height:100dvh;background:#c0c000}
      .m{position:fixed;visibility:hidden;width:1px}</style></head><body>
      <div id="zero"></div><div id="vh"></div><div id="dvh"></div>
      <div class="m" id="s" style="height:100svh"></div><div class="m" id="l" style="height:100lvh"></div>
      <div class="m" id="h" style="padding-top:env(safe-area-inset-top)"></div><div class="m" id="b" style="padding-top:env(safe-area-inset-bottom)"></div>
      <script>
      const h=(i)=>Math.round(document.getElementById(i).getBoundingClientRect().height*10)/10;
      const dire=(q)=>webkit.messageHandlers.pont.postMessage(q+' : inset0 '+h('zero')+' | 100vh '+h('vh')+' | 100dvh '+h('dvh')+' | 100svh '+h('s')+' | 100lvh '+h('l')+' | innerHeight '+innerHeight+' | visuel '+Math.round(visualViewport.height)+' | marges '+h('h')+' et '+h('b')+' | ecran '+screen.height);
      dire('chargee'); addEventListener('resize',()=>dire('redimensionnee'));
      setTimeout(()=>dire('1 s'),1000); setTimeout(()=>dire('4 s'),4000);
      </script></body></html>
      """, baseURL: URL(string: "https://essai.invalid/"))
    if mode == "jamais" { web.scrollView.contentInsetAdjustmentBehavior = .never }
    DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [self] in
      if mode.hasPrefix("jamais-tard") { web.scrollView.contentInsetAdjustmentBehavior = .never }
      // Le remede propose : dit tard, puis la vue se remesure.
      if mode.hasSuffix("pose") { web.setNeedsLayout() }
      if mode.hasSuffix("cadre") {
        let f = web.frame
        web.frame = CGRect(x: f.minX, y: f.minY, width: f.width, height: f.height - 1)
        web.frame = f
      }
      dire("appli, 2 s : cadre \(web.frame.height), marges \(web.safeAreaInsets.top) et \(web.safeAreaInsets.bottom), defilement \(web.scrollView.contentInset.top) / \(web.scrollView.adjustedContentInset.top) / \(web.scrollView.adjustedContentInset.bottom)")
    }
    dire("iOS \(UIDevice.current.systemVersion), \(mode)")
    return true
  }
  func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) { dire("\(m.body)") }
}
