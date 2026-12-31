import SwiftUI
import WebKit

// Une appli d'essai qui montre la page d'accueil dans le moteur de Safari, comme à un visiteur tout neuf, sans rien compter
// (la marque « lel-moi » est posée avant la page). Elle note ce que la page reçoit d'un appui du robot (Toucher.swift, testRafale).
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
  ['mousemove','click'].forEach(function(n){document.addEventListener(n,function(e){
    j.push((e.isTrusted?'':'script-')+n+' '+t()+' '+nom(e)+' '+etat());
    if(n==='click'){var l=e.composedPath().filter(function(x){return x.tagName==='A'&&/apps\\.apple/.test(x.href);})[0];if(l)e.preventDefault();}
  },true);});
  var vu=0,f=function(){var s=etat();if(!vu&&s!=='sans'){vu=1;j.push('fenetre '+t());}if(vu&&s==='prete'){j.push('site '+t());return;}requestAnimationFrame(f);};requestAnimationFrame(f);
  window.__etat=etat;
})();
"""

// Ce que je mettrais dans la fenêtre si un vrai iPhone perd des appuis : le doigt s'est levé sur un bouton et aucun clic n'est venu.
let RATTRAPAGE = """
(function(){
  var doigt=null,clics=0;
  var ou=function(e){var c=e.composedPath()[0];if(c&&c.nodeType===3)c=c.parentNode;return c&&c.closest?c.closest('a,button'):null;};
  document.addEventListener('click',function(){clics++;},true);
  document.addEventListener('touchstart',function(e){var c=ou(e),p=e.changedTouches[0];doigt=c&&e.touches.length===1?{c:c,x:p.clientX,y:p.clientY,q:Date.now()}:null;},{capture:true,passive:true});
  document.addEventListener('touchend',function(e){
    var d=doigt,p=e.changedTouches[0],avant=clics;doigt=null;window.__j.push('leve '+Math.round(performance.now()));
    if(!d||Date.now()-d.q>700||Math.abs(p.clientX-d.x)>12||Math.abs(p.clientY-d.y)>12)return;
    setTimeout(function(){if(clics===avant){window.__j.push('RATTRAPE '+Math.round(performance.now()));d.c.click();}},350);
  },{capture:true,passive:true});
})();
"""

final class Ecran: UIViewController {
  var web: WKWebView?
  let journal = UILabel()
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
    for (i, nom) in ["suivant", "rattrapage", "relever"].enumerated() {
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
    for b in view.subviews.compactMap({ $0 as? UIButton }) { b.frame = CGRect(x: CGFloat(b.tag) * 84, y: h, width: 84, height: 34) }
    journal.frame = CGRect(x: 254, y: h, width: l - 256, height: 34)
    web?.frame = CGRect(x: 0, y: h + 36, width: l, height: view.bounds.height - h - 36 - view.safeAreaInsets.bottom)
  }

  @objc func fait(_ b: UIButton) {
    if b.tag == 2 {
      journal.text = "…"
      web?.evaluateJavaScript("window.__j.join(', ')+' ; etat '+window.__etat()") { r, e in self.journal.text = "releve " + ((r as? String) ?? String(describing: e)) }
      return
    }
    web?.removeFromSuperview()
    let c = WKWebViewConfiguration()
    c.websiteDataStore = .nonPersistent()
    let programmes = b.tag == 1 ? [RELEVE, RATTRAPAGE] : [RELEVE]
    for s in programmes { c.userContentController.addUserScript(WKUserScript(source: s, injectionTime: .atDocumentStart, forMainFrameOnly: true)) }
    let w = WKWebView(frame: .zero, configuration: c)
    let v = UIDevice.current.systemVersion
    w.customUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS \(v.replacingOccurrences(of: ".", with: "_")) like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/\(v) Mobile/15E148 Safari/604.1 lel-verif"
    web = w
    view.addSubview(w)
    view.setNeedsLayout()
    view.layoutIfNeeded()
    journal.text = "ouvre"
    w.load(URLRequest(url: URL(string: base + "/")!))
  }
}
