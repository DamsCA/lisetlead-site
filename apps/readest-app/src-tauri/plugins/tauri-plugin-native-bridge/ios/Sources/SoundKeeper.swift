import AVFoundation
import UIKit
import os

private let log = Logger(
  subsystem: Bundle.main.bundleIdentifier ?? "com.lisetlead.app", category: "SoundKeeper")

/// Keeps the app awake behind a locked screen for as long as a voice reads.
///
/// The voice is played by the web view, in a process of its own. iOS is meant to count that
/// sound as the app's. When it does not, it puts the app to sleep half a minute after the
/// screen goes dark, and the voice stops in the middle of a sentence. So, once in the
/// background, the app asks iOS how long it has left: as soon as there is a limit, it plays
/// a silent sound of its own. Without a limit nothing is played, and the buttons of the lock
/// screen stay the web view's.
///
/// Everything here runs on the main thread.
final class SoundKeeper: NSObject {
  static let shared = SoundKeeper()

  /// iOS leaves about thirty seconds: this is soon enough, and cheap.
  private static let interval: TimeInterval = 4
  /// A paused voice can be started again from the lock screen for this long.
  private static let pauseGrace: TimeInterval = 600
  /// UIKit answers with an enormous number when there is no limit.
  private static let noLimit: TimeInterval = 100_000

  private var open = false
  private var pausedAt: Date?
  private var timer: Timer?
  private var player: AVAudioPlayer?

  /// A voice is about to read.
  func begin() {
    pausedAt = nil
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
    if yes, timer != nil { check() }
  }

  /// The voice is over.
  func end() {
    open = false
    pausedAt = nil
    NotificationCenter.default.removeObserver(self)
    rest()
  }

  @objc private func watch() {
    timer?.invalidate()
    // At once: iOS then draws the app for its switcher, and on a busy phone this thread may
    // not run again before the thirty seconds are over.
    check()
    let timer = Timer(timeInterval: Self.interval, repeats: true) { [weak self] _ in self?.check() }
    RunLoop.main.add(timer, forMode: .common)
    self.timer = timer
  }

  @objc private func rest() {
    timer?.invalidate()
    timer = nil
    player?.stop()
    player = nil
  }

  private func check() {
    if let pausedAt = pausedAt, Date().timeIntervalSince(pausedAt) > Self.pauseGrace {
      player?.stop()
      return
    }
    // A call stops our sound too: it is started again once the call is over.
    guard player?.isPlaying != true else { return }
    let left = UIApplication.shared.backgroundTimeRemaining
    guard left < Self.noLimit else { return }
    do {
      let session = AVAudioSession.sharedInstance()
      try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
      try session.setActive(true)
      if player == nil {
        player = try AVAudioPlayer(data: Self.silence, fileTypeHint: AVFileType.wav.rawValue)
        player?.numberOfLoops = -1
      }
      let started = player?.play() ?? false
      log.log("\(Int(left)) s left in the background, silent sound: \(started)")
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
