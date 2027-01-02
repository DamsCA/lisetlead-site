import UIKit
import UserNotifications

/// The notifications Lis et Lead sends itself, through Apple (api/notifications/envoyer
/// on the site). The page asks for this iPhone's address (`pushToken`) once the reader
/// has accepted notifications, and gives it to the server; iOS shows what arrives,
/// even when the app is closed. The Android half is PushMessages.kt.
final class PushMessages {
  static let shared = PushMessages()

  /// Apple answers in a second or so, or not at all without a network.
  private static let patience: TimeInterval = 15

  // Main thread only.
  private var token: String?
  private var waiting: [(String?) -> Void] = []

  private let lock = NSLock()
  private var link: String?

  /// This iPhone's address for Apple, or nil when Apple gives none.
  func askToken(_ completion: @escaping (String?) -> Void) {
    DispatchQueue.main.async {
      if let token = self.token { return completion(token) }
      self.waiting.append(completion)
      UIApplication.shared.registerForRemoteNotifications()
      DispatchQueue.main.asyncAfter(deadline: .now() + PushMessages.patience) { self.answer() }
    }
  }

  /// Apple's answer, heard by the app's delegate (NativeBridgePlugin).
  func registered(_ data: Data) {
    DispatchQueue.main.async {
      self.token = data.map { String(format: "%02x", $0) }.joined()
      self.answer()
    }
  }

  func refused() {
    DispatchQueue.main.async { self.answer() }
  }

  private func answer() {
    let all = waiting
    waiting = []
    all.forEach { $0(token) }
  }

  /// One was tapped: the page it leads to, kept until the page asks.
  func tapped(_ userInfo: [AnyHashable: Any]) {
    let data = userInfo["body"] as? [String: Any]
    lock.lock()
    defer { lock.unlock() }
    link = data?["lien"] as? String ?? "/library"
  }

  /// Said once.
  func takeLink() -> String? {
    lock.lock()
    defer { lock.unlock() }
    let was = link
    link = nil
    return was
  }
}
