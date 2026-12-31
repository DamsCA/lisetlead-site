import SwiftUI
import WebKit

// Une appli d'essai qui montre la page d'accueil dans le moteur de Safari, comme à un visiteur tout neuf, sans rien compter
// (la marque « lel-moi » est posée avant la page). Elle note ce que la page reçoit d'un appui du robot (Toucher.swift, testRafale,
// testPerdu et testRetenu), et où cet appui mène, sans y aller.
@main
struct Vide: App { var body: some Scene { WindowGroup { Page().ignoresSafeArea() } } }

struct Page: UIViewControllerRepresentable {
  func makeUIViewController(context: Context) -> Ecran { Ecran() }
  func updateUIViewController(_ e: Ecran, context: Context) {}
}

let RELEVE = """
(function(){
  try{localStorage.setItem('lel-moi','1');}catch(e){}
  var j=window.__j=[],t=function(){return Math.round(performance.now());};
  var etat=function(){var a=document.querySelector('lel-accueil');return a?(/fermee|part/.test(a.className)?'fermee':/attend/.test(a.className)?'attend':'prete'):'sans';};
  var nom=function(e){var c=e.composedPath()[0];if(c&&c.nodeType===3)c=c.parentNode;var b=c&&c.closest?c.closest('a,button'):null;return b?(String(b.className).split(' ')[0]||b.tagName):(c&&c.nodeName)||'?';};
  ['touchend','mousemove','click'].forEach(function(n){document.addEventListener(n,function(e){
    j.push((e.isTrusted?'':'script-')+n+' '+t()+' '+nom(e)+' '+etat());
  },{capture:true,passive:true});});
  var vu=0,f=function(){var s=etat();if(!vu&&s!=='sans'){vu=1;j.push('fenetre '+t());}if(vu&&s==='prete'){j.push('site '+t());return;}requestAnimationFrame(f);};requestAnimationFrame(f);
  window.__etat=etat;
})();
"""

// L'iPhone oublie chaque clic, exprès : seule la réparation de la fenêtre peut faire marcher les boutons.
let PERDRE = """
window.addEventListener('click',function(e){
  if(!e.isTrusted)return;
  window.__j.push('clic oublie '+Math.round(performance.now()));
  e.stopImmediatePropagation();e.preventDefault();
},true);
"""

// Tous les appuis arrêtés au document, comme le fait React pendant que le site se met en route (une demi-seconde sur un bon
// réseau, 3 à 8 s en 4G lente) : la fenêtre doit les entendre avant lui.
let RETENIR = """
['touchstart','touchend','click'].forEach(function(n){document.addEventListener(n,function(e){e.stopPropagation();},true);});
"""

final class Ecran: UIViewController, WKNavigationDelegate {
  var web: WKWebView?
  let journal = UILabel()
  var departs: [String] = []
  let base = ProcessInfo.processInfo.environment["ESSAI_BASE"] ?? "https://lisetlead.com"

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .black
    journal.accessibilityIdentifier = "journal"
    journal.text = "pret"
    journal.textColor = .white
    journal.font = .systemFont(ofSize: 6)
    journal.numberOfLines = 4
    view.addSubview(journal)
    for (i, nom) in ["suivant", "perdu", "retenu", "relever"].enumerated() {
      let b = UIButton(type: .system)
      b.setTitle(nom, for: .normal)
      b.accessibilityIdentifier = nom
      b.tag = i
      b.addTarget(self, action: #selector(fait(_:)), for: .touchUpInside)
      view.addSubview(b)
    }
  }

  override func viewDidLayoutSubviews() {
    super.viewDidLayoutSubviews()
    let h = max(view.safeAreaInsets.top, 20), l = view.bounds.width
    for b in view.subviews.compactMap({ $0 as? UIButton }) { b.frame = CGRect(x: CGFloat(b.tag) * 63, y: h, width: 63, height: 34) }
    journal.frame = CGRect(x: 254, y: h, width: l - 256, height: 34)
    web?.frame = CGRect(x: 0, y: h + 36, width: l, height: view.bounds.height - h - 36 - view.safeAreaInsets.bottom)
  }

  @objc func fait(_ b: UIButton) {
    if b.tag == 3 {
      journal.text = "…"
      web?.evaluateJavaScript("window.__j.join(', ')+' ; etat '+window.__etat()+' ; page '+location.pathname") { r, e in
        self.journal.text = "releve " + ((r as? String) ?? String(describing: e)) + " ; departs " + self.departs.joined(separator: ", ")
      }
      return
    }
    web?.removeFromSuperview()
    let c = WKWebViewConfiguration()
    c.websiteDataStore = .nonPersistent()
    let programmes = b.tag == 1 ? [RELEVE, PERDRE] : b.tag == 2 ? [RELEVE, RETENIR] : [RELEVE]
    departs = []
    for s in programmes { c.userContentController.addUserScript(WKUserScript(source: s, injectionTime: .atDocumentStart, forMainFrameOnly: true)) }
    let w = WKWebView(frame: .zero, configuration: c)
    let v = UIDevice.current.systemVersion
    w.customUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS \(v.replacingOccurrences(of: ".", with: "_")) like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/\(v) Mobile/15E148 Safari/604.1 lel-verif"
    w.navigationDelegate = self
    web = w
    view.addSubview(w)
    view.setNeedsLayout()
    view.layoutIfNeeded()
    journal.text = "ouvre"
    w.load(URLRequest(url: URL(string: base + "/")!))
  }

  // Un départ vers un autre site est noté, puis arrêté. « voulu » : iOS y voit l'appui du lecteur, ce que l'App Store demande.
  func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy {
    let hote = a.request.url?.host ?? "?"
    if a.targetFrame?.isMainFrame == false || hote == URL(string: base)?.host { return .allow }
    let s = NSSelectorFromString("_isUserInitiated")
    let voulu = a.responds(to: s) ? String(describing: a.value(forKey: "_isUserInitiated") ?? "?") : "inconnu"
    departs.append("\(hote) lien \(a.navigationType == .linkActivated) voulu \(voulu)")
    return .cancel
  }
}
