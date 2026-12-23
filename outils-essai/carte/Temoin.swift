import AVFoundation
import MediaPlayer
import UIKit
import WebKit

// ESSAI seulement : qui a droit a sa carte sur l'ecran verrouille ? Un son natif, un son
// de page, et le meme son de page avec une seance sonore « melable » comme la notre.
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
final class App: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  let mode = ProcessInfo.processInfo.environment["MODE"] ?? "natif"
  var natif: AVAudioPlayer?
  var web: WKWebView?

  func dire(_ vitesse: Double) {
    MPNowPlayingInfoCenter.default().nowPlayingInfo = [
      MPMediaItemPropertyTitle: "TEMOIN \(mode)", MPMediaItemPropertyArtist: "Temoin",
      MPMediaItemPropertyPlaybackDuration: 500.0, MPNowPlayingInfoPropertyElapsedPlaybackTime: 5.0,
      MPNowPlayingInfoPropertyPlaybackRate: vitesse,
    ]
  }

  func application(_ application: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    window = UIWindow(frame: UIScreen.main.bounds)
    let c = UIViewController()
    c.view.backgroundColor = .white
    window!.rootViewController = c
    window!.makeKeyAndVisible()
    let s = AVAudioSession.sharedInstance()
    if mode.hasPrefix("natif") {
      try? s.setCategory(.playback); try? s.setActive(true)
      natif = try? AVAudioPlayer(data: wav(20, 440, 0.05), fileTypeHint: AVFileType.wav.rawValue)
      natif?.numberOfLoops = -1; natif?.play()
      let k = MPRemoteCommandCenter.shared()
      k.playCommand.addTarget { [self] _ in natif?.play(); dire(1); return .success }
      k.pauseCommand.addTarget { [self] _ in natif?.pause(); dire(0); return .success }
      dire(1)
    }
    if mode.contains("mix") {
      try? s.setCategory(.playback, mode: .default, options: [.mixWithOthers]); try? s.setActive(true)
    }
    if mode.hasPrefix("web") {
      let k = WKWebViewConfiguration()
      k.allowsInlineMediaPlayback = true
      k.mediaTypesRequiringUserActionForPlayback = []
      web = WKWebView(frame: c.view.bounds, configuration: k)
      c.view.addSubview(web!)
      let page = """
        <!DOCTYPE html><title>temoin</title><p>temoin</p><script>
        const son=(s,f,v)=>{const n=s*8000,b=new DataView(new ArrayBuffer(44+n*2)),t=(p,x)=>[...x].forEach((c,i)=>b.setUint8(p+i,c.charCodeAt(0)));
        t(0,'RIFF');b.setUint32(4,36+n*2,true);t(8,'WAVEfmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,1,true);
        b.setUint32(24,8000,true);b.setUint32(28,16000,true);b.setUint16(32,2,true);b.setUint16(34,16,true);t(36,'data');b.setUint32(40,n*2,true);
        for(let i=0;i<n;i++)b.setInt16(44+i*2,v*Math.sin(2*Math.PI*f*i/8000),true);return URL.createObjectURL(new Blob([b.buffer],{type:'audio/wav'}))};
        const muet=document.createElement('audio');muet.loop=true;muet.src=son(60,440,0);muet.play();
        const p=[new Audio(),new Audio()];let i=0;const debut=Date.now(),ms=navigator.mediaSession;
        const suite=()=>{const a=p[i%2];a.src=son(7,300+60*(i%5),1500);a.onended=suite;i++;a.play()};suite();
        for(const x of ['play','pause','seekbackward','seekforward','previoustrack','nexttrack'])ms.setActionHandler(x,()=>{
        if(x=='pause'){p.forEach(a=>a.pause());ms.playbackState='paused'}if(x=='play'){p[(i+1)%2].play();ms.playbackState='playing'}});
        ms.metadata=new MediaMetadata({title:'TEMOIN \(mode)',artist:'Temoin',album:'Essai'});ms.playbackState='playing';
        setInterval(()=>ms.setPositionState({duration:900,position:Math.min(899,(Date.now()-debut)/1000),playbackRate:1}),1000);
        </script>
        """
      web!.loadHTMLString(page, baseURL: URL(string: "https://essai.invalid/"))
    }
    return true
  }

  // Le gardien de SoundKeeper.swift : un son muet a l'appli, une fois l'ecran eteint.
  func applicationDidEnterBackground(_ a: UIApplication) {
    guard mode.contains("gardien"), natif == nil else { return }
    natif = try? AVAudioPlayer(data: wav(1, 440, 0), fileTypeHint: AVFileType.wav.rawValue)
    natif?.numberOfLoops = -1; natif?.play()
  }
}
