import AVFoundation
import UIKit
import WebKit
import os

// ESSAI seulement : qu'est-ce qui garde une appli eveillee, ecran verrouille ?
let journal = Logger(subsystem: "garde", category: "essai")

func wav(_ secondes: Double, _ hz: Double, _ force: Double) -> Data {
  let n = Int(secondes * 8000)
  var d = Data()
  func l32(_ v: Int) { var x = UInt32(v).littleEndian; d.append(Data(bytes: &x, count: 4)) }
  func l16(_ v: Int) { var x = UInt16(v).littleEndian; d.append(Data(bytes: &x, count: 2)) }
  d.append(contentsOf: Array("RIFF".utf8)); l32(36 + n * 2); d.append(contentsOf: Array("WAVEfmt ".utf8))
  l32(16); l16(1); l16(1); l32(8000); l32(16000); l16(2); l16(16)
  d.append(contentsOf: Array("data".utf8)); l32(n * 2)
  for i in 0..<n {
    var x = Int16(force * 32000 * sin(2 * .pi * hz * Double(i) / 8000)).littleEndian
    d.append(Data(bytes: &x, count: 2))
  }
  return d
}

@main
final class App: UIResponder, UIApplicationDelegate, WKScriptMessageHandler {
  var window: UIWindow?
  let mode = ProcessInfo.processInfo.environment["MODE"] ?? "rien"
  var natif: AVAudioPlayer?
  var web: WKWebView?
  var position = -1.0
  var fond: Date?
  var minuteur: Timer?

  func muet() {
    natif = try? AVAudioPlayer(data: wav(1, 440, 0), fileTypeHint: AVFileType.wav.rawValue)
    natif?.numberOfLoops = -1
    let ok = natif?.play() ?? false
    journal.log("GARDE \(self.mode, privacy: .public) son muet natif lance : \(ok, privacy: .public)")
  }

  func application(_ application: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    window = UIWindow(frame: UIScreen.main.bounds)
    let c = UIViewController()
    c.view.backgroundColor = .white
    window!.rootViewController = c
    window!.makeKeyAndVisible()
    let s = AVAudioSession.sharedInstance()
    if mode.contains("natifseul") {
      try? s.setCategory(.playback); try? s.setActive(true)
      natif = try? AVAudioPlayer(data: wav(2, 440, 0.05), fileTypeHint: AVFileType.wav.rawValue)
      natif?.numberOfLoops = -1; natif?.play()
    }
    if mode.contains("session") {
      try? s.setCategory(.playback, mode: .default, options: [.mixWithOthers]); try? s.setActive(true)
    }
    if mode.contains("muet") { muet() }
    if mode.contains("web") {
      let k = WKWebViewConfiguration()
      k.allowsInlineMediaPlayback = true
      k.mediaTypesRequiringUserActionForPlayback = []
      k.userContentController.add(self, name: "g")
      web = WKWebView(frame: c.view.bounds, configuration: k)
      c.view.addSubview(web!)
      let long = "a.loop=true;a.src=son(60,440);a.play();"
      let voix = """
        const m=new Audio();m.loop=true;m.src=MUET;m.play();
        let i=0;const suite=()=>{a.src=son(7,300+60*(i++%5));a.play();};
        a.onended=()=>setTimeout(suite,400);suite();
        navigator.mediaSession.metadata=new MediaMetadata({title:'Essai'});navigator.mediaSession.playbackState='playing';
        """
      let page = """
        <audio id=a></audio><script>
        const MUET='\(ProcessInfo.processInfo.environment["MUET"] ?? "")';let total=0,dernier=0;
        const son=(s,f)=>{const n=s*8000,b=new DataView(new ArrayBuffer(44+n*2)),t=(p,x)=>[...x].forEach((c,i)=>b.setUint8(p+i,c.charCodeAt(0)));
        t(0,'RIFF');b.setUint32(4,36+n*2,true);t(8,'WAVEfmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,1,true);
        b.setUint32(24,8000,true);b.setUint32(28,16000,true);b.setUint16(32,2,true);b.setUint16(34,16,true);t(36,'data');b.setUint32(40,n*2,true);
        for(let i=0;i<n;i++)b.setInt16(44+i*2,1500*Math.sin(2*Math.PI*f*i/8000),true);return URL.createObjectURL(new Blob([b.buffer],{type:'audio/wav'}))};
        const a=document.getElementById('a');\(mode.contains("webvoix") ? voix : long)
        setInterval(()=>{const c=a.currentTime;total+=c>=dernier?c-dernier:c;dernier=c;webkit.messageHandlers.g.postMessage(total)},500);
        </script>
        """
      web!.loadHTMLString(page, baseURL: URL(string: "https://essai.invalid/"))
    }
    minuteur = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [self] _ in
      guard let f = fond else { return }
      let r = UIApplication.shared.backgroundTimeRemaining
      let depuis = Date().timeIntervalSince(f)
      let reste = r > 100000 ? "sans limite" : String(format: "%.0f s", r)
      journal.log("GARDE \(self.mode, privacy: .public) au fond \(Int(depuis), privacy: .public) s, reste \(reste, privacy: .public), page \(String(format: "%.1f", self.position), privacy: .public) s")
      // Le gardien : iOS ne compte pas ce son comme le notre, l'appli le joue elle-meme.
      if mode.contains("gardien"), natif == nil, depuis > 3, r < 100000 { muet() }
    }
    return true
  }
  func applicationDidEnterBackground(_ a: UIApplication) {
    fond = Date()
    journal.log("GARDE \(self.mode, privacy: .public) au fond, page \(String(format: "%.1f", self.position), privacy: .public) s")
  }
  func applicationWillEnterForeground(_ a: UIApplication) {
    journal.log("GARDE \(self.mode, privacy: .public) revient, page \(String(format: "%.1f", self.position), privacy: .public) s")
    fond = nil
  }
  func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) {
    position = (m.body as? Double) ?? -2
  }
}
