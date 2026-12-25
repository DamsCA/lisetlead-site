import AVFoundation
import UIKit
import WebKit
import os

private let log = Logger(
  subsystem: Bundle.main.bundleIdentifier ?? "com.lisetlead.app", category: "SoundKeeper")

/// Keeps the app awake behind a locked screen for as long as a voice reads, and through a
/// pause.
///
/// The voice is played by the web view, in a process of its own. A real iPhone counts that
/// sound as the app's. A simulated one does not: it puts the app to sleep half a minute after
/// the screen goes dark, and the voice stops in the middle of a sentence. And neither keeps
/// the app awake once the voice is paused. So the app plays a silent sound of its own, from
/// the second it goes to the background. The buttons of the lock screen stay the web view's.
///
/// It does not ask iOS how long is left: the answer was « no limit » for up to 28 seconds,
/// then « nothing left ». The web view had already set the page aside, and the voice went
/// silent for 20 seconds between two recordings (simulated iPhone, 23 Dec 2026).
///
/// The page must stay awake too. Ten seconds after its last sound, a voice paused or a
/// recording slow to come, the web view puts it to sleep: the lock screen's « play » wakes the
/// app, not the page, and nothing reads (seen on a real iPhone:
/// github.com/bookorbit/bookorbit-ios-support/issues/29). It spares a page that still owes the
/// app the answer to a script, so the page is asked for one that only comes with the end of
/// the voice.
///
/// Both scripts go through the Objective-C calls. The Swift ones made the app need a library,
/// libswiftWebKit, before it could open, and a simulated iPhone on iOS 18.5 does not have it:
/// the app closed at once (25 Dec 2026).
///
/// Everything here runs on the main thread, save for the words to the sound system. It answers
/// when it can, and iOS closes an app whose main thread waits ten seconds while the screen
/// locks (a slow simulated iPhone, 23 Dec 2026).
final class SoundKeeper: NSObject {
  static let shared = SoundKeeper()
  /// One word at a time to the sound system, those of the app's own session included: it is
  /// not closed over a sound that still plays.
  static let sound = DispatchQueue(label: "SoundKeeper", qos: .userInitiated)

  /// A call stops our sound too: it is started again this soon after.
  private static let interval: TimeInterval = 4
  /// A paused voice can be started again from the lock screen for this long.
  private static let pauseGrace: TimeInterval = 600

  private var open = false
  private var pausedAt: Date?
  private var timer: Timer?
  /// Only touched on `sound`.
  private var player: AVAudioPlayer?
  private weak var page: WKWebView?
  private var asked = 0

  /// A voice is about to read.
  func begin(_ page: WKWebView?) {
    pausedAt = nil
    self.page = page
    hold()
    guard !open else { return }
    open = true
    let center = NotificationCenter.default
    center.addObserver(
      self, selector: #selector(watch), name: UIApplication.didEnterBackgroundNotification,
      object: nil)
    center.addObserver(
      self, selector: #selector(rest), name: UIApplication.willEnterForegroundNotification,
      object: nil)
    if UIApplication.shared.applicationState == .background { watch() }
  }

  /// The voice was paused, or reads again.
  func reading(_ yes: Bool) {
    guard open else { return }
    pausedAt = yes ? nil : (pausedAt ?? Date())
    guard yes else { return }
    // Again: a phone that slept through a long pause has dropped the script before.
    hold()
    if timer != nil { check() }
  }

  /// The voice is over.
  func end() {
    open = false
    pausedAt = nil
    NotificationCenter.default.removeObserver(self)
    rest()
    page?.__evaluateJavaScript(
      "globalThis.voiceDone?.splice(0).forEach((done) => done())",
      inFrame: nil, in: .defaultClient
    ) { _, _ in }
  }

  @objc private func watch() {
    timer?.invalidate()
    check()
    let timer = Timer(timeInterval: Self.interval, repeats: true) { [weak self] _ in self?.check() }
    RunLoop.main.add(timer, forMode: .common)
    self.timer = timer
  }

  @objc private func rest() {
    timer?.invalidate()
    timer = nil
    Self.sound.async { [self] in
      player?.stop()
      player = nil
    }
  }

  /// Asks the page for the script that ends with the voice.
  private func hold() {
    asked += 1
    let mine = asked
    page?.__callAsyncJavaScript(
      "await new Promise((done) => (globalThis.voiceDone ??= []).push(done))",
      arguments: [:], inFrame: nil, in: .defaultClient
    ) { [weak self] _, error in
      // The page is gone, and its voice with it.
      if error != nil, let self = self, mine == self.asked { self.end() }
    }
  }

  private func check() {
    let over = pausedAt.map { Date().timeIntervalSince($0) > Self.pauseGrace } ?? false
    Self.sound.async { [self] in
      if over { player?.stop() } else { play() }
    }
  }

  /// On `sound`.
  private func play() {
    guard player?.isPlaying != true else { return }
    do {
      let session = AVAudioSession.sharedInstance()
      // It must mix: the web view interrupts a session that does not, is told of it, and
      // pauses its own voice (same issue).
      try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
      try session.setActive(true)
      if player == nil {
        player = try AVAudioPlayer(data: Self.silence, fileTypeHint: AVFileType.wav.rawValue)
        player?.numberOfLoops = -1
      }
      let started = player?.play() ?? false
      log.log("silent sound: \(started)")
    } catch {
      log.error("silent sound refused: \(error.localizedDescription)")
    }
  }

  /// One second of silence (WAV, 8 kHz, 16 bits, one channel), played over and over.
  private static let silence: Data = {
    let rate: UInt32 = 8000
    let size = rate * 2
    var data = Data("RIFF".utf8)
    func add<T: FixedWidthInteger>(_ value: T) {
      withUnsafeBytes(of: value.littleEndian) { data.append(contentsOf: $0) }
    }
    add(36 + size)
    data.append(contentsOf: "WAVEfmt ".utf8)
    add(UInt32(16))
    add(UInt16(1))  // PCM
    add(UInt16(1))  // one channel
    add(rate)
    add(rate * 2)  // bytes per second
    add(UInt16(2))  // bytes per sample
    add(UInt16(16))  // bits per sample
    data.append(contentsOf: "data".utf8)
    add(size)
    data.append(Data(count: Int(size)))
    return data
  }()
}
