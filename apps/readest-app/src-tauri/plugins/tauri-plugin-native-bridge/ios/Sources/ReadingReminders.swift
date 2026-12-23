import Tauri
import UIKit
import UserNotifications

class ReadingReminderArgs: Decodable {
  let at: String
  let title: String
  let body: String
}

class SetReadingRemindersArgs: Decodable {
  let enabled: Bool
  let reminders: [ReadingReminderArgs]
}

/// The daily reading reminder of Lis et Lead, kept by the iPhone itself: no
/// server and no Apple push. The page works out the next days
/// (libs/ouiread/rappel.ts) and hands them over; iOS shows them at their time,
/// on the phone's own clock, even when the app is closed. The Android half is
/// ReadingReminders.kt.
///
/// iOS shows nothing while the app is on screen (`willPresent` is left out):
/// someone who reads needs no reminder.
final class ReadingReminders: NSObject, UNUserNotificationCenterDelegate {
  static let shared = ReadingReminders()

  private static let enabledKey = "readest_reading_reminders_enabled"
  private static let ids = (0..<7).map { "reading-reminder-\($0)" }

  private let lock = NSLock()
  private var opened = false

  /// Called once the web view exists, while the app is still launching: early
  /// enough to hear about the reminder that opened the app.
  func start() {
    UNUserNotificationCenter.current().delegate = self
  }

  var isEnabled: Bool {
    return UserDefaults.standard.bool(forKey: ReadingReminders.enabledKey)
  }

  /// Whether the app was just opened from a reminder. Said once.
  func takeOpened() -> Bool {
    lock.lock()
    defer { lock.unlock() }
    let was = opened
    NSLog("ESSAI-RAPPEL lu enabled=%d opened=%d", isEnabled ? 1 : 0, was ? 1 : 0)
    opened = false
    return was
  }

  func permission(_ completion: @escaping (String) -> Void) {
    UNUserNotificationCenter.current().getNotificationSettings { settings in
      switch settings.authorizationStatus {
      case .notDetermined: completion("prompt")
      case .denied: completion("denied")
      default: completion("granted")
      }
    }
  }

  func requestPermission(_ completion: @escaping (String) -> Void) {
    UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in
      self.permission(completion)
    }
  }

  /// Replaces everything planned so far. The app is open: a reminder still in
  /// the notification centre goes too.
  func set(enabled: Bool, reminders: [ReadingReminderArgs]) {
    UserDefaults.standard.set(enabled, forKey: ReadingReminders.enabledKey)
    let center = UNUserNotificationCenter.current()
    center.removePendingNotificationRequests(withIdentifiers: ReadingReminders.ids)
    center.removeDeliveredNotifications(withIdentifiers: ReadingReminders.ids)
    guard enabled else { return }
    for (id, reminder) in zip(ReadingReminders.ids, reminders) {
      guard let when = ReadingReminders.clockTime(reminder.at) else { continue }
      let content = UNMutableNotificationContent()
      content.title = reminder.title
      content.body = reminder.body
      content.sound = .default
      let trigger = UNCalendarNotificationTrigger(dateMatching: when, repeats: false)
      center.add(UNNotificationRequest(identifier: id, content: content, trigger: trigger))
    }
    center.getPendingNotificationRequests { list in
      let dates = list.map { r in
        "\(r.identifier)=\((r.trigger as? UNCalendarNotificationTrigger)?.nextTriggerDate()?.description ?? "?")"
      }
      NSLog("ESSAI-RAPPEL prevus %d %@", list.count, dates.sorted().joined(separator: " "))
    }
  }

  /// « 2026-12-23T19:00 », with no time zone: iOS then follows the phone's clock.
  private static func clockTime(_ text: String) -> DateComponents? {
    let numbers = text.split(whereSeparator: { "-T:".contains($0) }).compactMap { Int($0) }
    guard numbers.count == 5 else { return nil }
    var when = DateComponents()
    when.calendar = Calendar(identifier: .gregorian)
    when.year = numbers[0]
    when.month = numbers[1]
    when.day = numbers[2]
    when.hour = numbers[3]
    when.minute = numbers[4]
    return when
  }

  func userNotificationCenter(
    _ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
    withCompletionHandler completionHandler: @escaping () -> Void
  ) {
    if ReadingReminders.ids.contains(response.notification.request.identifier),
      response.actionIdentifier == UNNotificationDefaultActionIdentifier
    {
      lock.lock()
      opened = true
      NSLog("ESSAI-RAPPEL touche")
      lock.unlock()
    }
    completionHandler()
  }
}
