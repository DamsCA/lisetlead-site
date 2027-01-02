package com.readest.native_bridge

import android.app.ActivityManager
import android.app.AlarmManager
import android.app.Notification
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.core.app.AlarmManagerCompat
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * The daily reading reminder of Lis et Lead, kept by the phone itself: no
 * server and no push service. The page works out the next days
 * (libs/ouiread/rappel.ts) and hands them over; here they are stored, set as
 * alarms, and shown when their time comes.
 *
 * Times are the phone's own clock (2026-12-23T19:00), so a reader who travels
 * is still reminded at that hour once the alarms are set again.
 */
internal object ReadingReminders {
    const val ACTION_FIRE = "com.readest.native_bridge.READING_REMINDER"

    /** The intent of a tap on one of our notifications. */
    fun isTap(intent: Intent) = intent.hasExtra(EXTRA_OPENED) || intent.hasExtra(EXTRA_LINK)

    const val EXTRA_OPENED = "com.readest.native_bridge.READING_REMINDER_OPENED"

    /** The page a notification we sent leads to. */
    const val EXTRA_LINK = "com.readest.native_bridge.PUSH_LINK"

    private const val TAG = "ReadingReminders"
    private const val PREFS = "readest_reading_reminders_v1"
    private const val PREF_ENABLED = "enabled"
    private const val PREF_REMINDERS = "reminders"

    /** The day of the last reminder that was shown, or passed over. */
    private const val PREF_HANDLED_DAY = "handled_day"

    /** The day the phone last showed one, which may be later: it was off at that time. */
    private const val PREF_SHOWN_DAY = "shown_day"

    private const val CHANNEL = "rappels"
    private const val NOTIFICATION_ID = 1900

    /** Those we send (PushMessages.kt): a kind of their own in the phone's settings. */
    private const val CHANNEL_SENT = "nouvelles"
    private const val SENT_ID = 1901
    private const val MAX_REMINDERS = 7
    private const val WINDOW_MS = 10 * 60_000L

    /** A phone switched on again late in the evening still reminds, but never at night. */
    private const val LATE_MS = 4 * 3_600_000L

    private class Reminder(
        val time: Long,
        val title: String,
        val body: String,
        /** Shown even while the app is in use: the end of a free trial. */
        val always: Boolean,
        /** Of no use from then on: the trial is over. */
        val latest: Long
    )

    @Volatile
    private var opened = false

    fun markOpened() {
        opened = true
    }

    /** Whether the app was just opened from a reminder. Said once. */
    fun takeOpened(): Boolean {
        val was = opened
        opened = false
        return was
    }

    @Volatile
    private var sentLink: String? = null

    fun markSentOpened(link: String) {
        sentLink = link
    }

    /** The page of the one we sent that was just tapped. Said once. */
    fun takeSentLink(): String? {
        val was = sentLink
        sentLink = null
        return was
    }

    private fun prefs(context: Context) =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun isEnabled(context: Context): Boolean = prefs(context).getBoolean(PREF_ENABLED, false)

    /** Whether the phone lets the reminder through: the app, and its own channel. */
    fun isAllowed(context: Context): Boolean {
        val manager = NotificationManagerCompat.from(context)
        if (!manager.areNotificationsEnabled()) return false
        return isAllowed(manager, CHANNEL)
    }

    private fun isAllowed(manager: NotificationManagerCompat, kind: String): Boolean {
        val channel = manager.getNotificationChannelCompat(kind) ?: return true
        return channel.importance != NotificationManagerCompat.IMPORTANCE_NONE
    }

    /** Replaces everything planned so far. The app is open: yesterday's notification goes too. */
    fun set(context: Context, enabled: Boolean, reminders: List<ReadingReminderArgs>) {
        val list = JSONArray()
        reminders.take(MAX_REMINDERS).forEach {
            list.put(
                JSONObject().put("at", it.at).put("title", it.title).put("body", it.body)
                    .put("always", it.always).put("until", it.until)
            )
        }
        prefs(context).edit()
            .putBoolean(PREF_ENABLED, enabled)
            .putString(PREF_REMINDERS, list.toString())
            .apply()
        NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
        schedule(context)
    }

    /**
     * Sets the alarms again from what is stored. Two for each reminder: the
     * first is on time (within ten minutes) but waits while the phone sleeps
     * deeply (Doze), the second gets through Doze but may be an hour late. The
     * first one to fire shows it, the other finds the day handled.
     */
    fun schedule(context: Context) {
        val alarms = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        for (code in 0 until MAX_REMINDERS * 2) {
            alarmIntent(context, code, PendingIntent.FLAG_NO_CREATE)?.let { alarms.cancel(it) }
        }
        if (!isEnabled(context)) return
        remaining(context).forEachIndexed { i, reminder ->
            val onTime = alarmIntent(context, i * 2, 0)!!
            val throughDoze = alarmIntent(context, i * 2 + 1, 0)!!
            alarms.setWindow(AlarmManager.RTC_WAKEUP, reminder.time, WINDOW_MS, onTime)
            AlarmManagerCompat.setAndAllowWhileIdle(
                alarms, AlarmManager.RTC_WAKEUP, reminder.time, throughDoze
            )
        }
    }

    /** Those still to be shown, also one whose time came while the phone was off. */
    private fun remaining(context: Context): List<Reminder> {
        val now = System.currentTimeMillis()
        val handled = prefs(context).getString(PREF_HANDLED_DAY, null)
            // Later than today, the phone's clock was set back since.
            ?.takeIf { it <= dayOf(now) } ?: ""
        return stored(context).filter { it.latest > now && dayOf(it.time) > handled }
    }

    /**
     * An alarm went off: shows the reminder whose time has come. One a day at most,
     * but for the end of a free trial: that one comes first, and always.
     */
    fun fire(context: Context) {
        if (!isEnabled(context)) return
        val now = System.currentTimeMillis()
        val due = remaining(context).filter { it.time <= now }
        val reminder = due.firstOrNull { it.always } ?: due.lastOrNull() ?: return
        val today = dayOf(now)
        val shownToday = prefs(context).getString(PREF_SHOWN_DAY, null) == today
        prefs(context).edit().putString(PREF_HANDLED_DAY, dayOf(reminder.time)).apply()
        if (!reminder.always && (shownToday || isAppInUse())) {
            Log.d(TAG, "One today already, or the app is in use: no reminder")
            return
        }
        prefs(context).edit().putString(PREF_SHOWN_DAY, today).apply()
        show(context, reminder)
    }

    private fun show(context: Context, reminder: Reminder) {
        NotificationManagerCompat.from(context).createNotificationChannel(
            NotificationChannelCompat
                .Builder(CHANNEL, NotificationManagerCompat.IMPORTANCE_DEFAULT)
                .setName("Rappels de lecture")
                .setDescription("Une fois par jour au plus.")
                .build()
        )
        display(context, CHANNEL, NOTIFICATION_ID, reminder.title, reminder.body) {
            putExtra(EXTRA_OPENED, true)
        }
    }

    /**
     * One we sent (PushMessages.kt). It counts as the day's: this evening's
     * reminder stays away. Nothing for a reader who turned them off or signed out.
     */
    fun showSent(context: Context, title: String, body: String, link: String) {
        if (!isEnabled(context)) return
        NotificationManagerCompat.from(context).createNotificationChannel(
            NotificationChannelCompat
                .Builder(CHANNEL_SENT, NotificationManagerCompat.IMPORTANCE_DEFAULT)
                .setName("Nouvelles de Lis et Lead")
                .build()
        )
        prefs(context).edit()
            .putString(PREF_SHOWN_DAY, dayOf(System.currentTimeMillis())).apply()
        display(context, CHANNEL_SENT, SENT_ID, title, body) { putExtra(EXTRA_LINK, link) }
    }

    private fun display(
        context: Context, kind: String, id: Int, title: String, body: String,
        says: Intent.() -> Unit
    ) {
        val manager = NotificationManagerCompat.from(context)
        if (!manager.areNotificationsEnabled() || !isAllowed(manager, kind)) return
        val activity = context.packageManager.getLaunchIntentForPackage(context.packageName)
            ?.component ?: return
        // Not the launcher's own intent: Android may then only bring the app to
        // the front, without telling it that the notification was tapped.
        val open = Intent(ACTION_FIRE)
            .setComponent(activity)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .apply(says)
        val tap = PendingIntent.getActivity(
            context, id, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(context, kind)
            .setSmallIcon(R.drawable.reading_reminder)
            .setColor(0xFFB8862B.toInt())
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setDefaults(Notification.DEFAULT_ALL)
            // No sound over the reading aloud.
            .setSilent(isAppInUse())
            .setAutoCancel(true)
            .setContentIntent(tap)
            .build()
        try {
            manager.notify(id, notification)
        } catch (e: SecurityException) {
            Log.w(TAG, "The phone refused the notification: ${e.message}")
        }
    }

    /** On screen, or reading aloud: someone who reads needs no reminder. */
    private fun isAppInUse(): Boolean {
        val state = ActivityManager.RunningAppProcessInfo()
        ActivityManager.getMyMemoryState(state)
        return state.importance <=
            ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND_SERVICE
    }

    private fun alarmIntent(context: Context, code: Int, flags: Int): PendingIntent? =
        PendingIntent.getBroadcast(
            context,
            code,
            Intent(context, ReadingReminderReceiver::class.java).setAction(ACTION_FIRE),
            flags or PendingIntent.FLAG_IMMUTABLE
        )

    private fun stored(context: Context): List<Reminder> {
        val clock = SimpleDateFormat("yyyy-MM-dd'T'HH:mm", Locale.US)
        return try {
            val list = JSONArray(prefs(context).getString(PREF_REMINDERS, null) ?: "[]")
            (0 until list.length()).mapNotNull { i ->
                val entry = list.getJSONObject(i)
                val time = clock.parse(entry.getString("at"))?.time ?: return@mapNotNull null
                val until = entry.optString("until").ifEmpty { null }
                Reminder(
                    time,
                    entry.getString("title"),
                    entry.getString("body"),
                    entry.optBoolean("always"),
                    until?.let { clock.parse(it)?.time } ?: (time + LATE_MS)
                )
            }.sortedBy { it.time }
        } catch (e: Exception) {
            Log.w(TAG, "Unreadable reminders: ${e.message}")
            emptyList()
        }
    }

    private fun dayOf(time: Long): String =
        SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(time))
}

/**
 * The reminder's alarms, and the moments when Android forgets them or when they
 * no longer fall at the right time: restart, app update, clock or time zone.
 */
class ReadingReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            ReadingReminders.ACTION_FIRE -> ReadingReminders.fire(context)
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_MY_PACKAGE_REPLACED,
            Intent.ACTION_TIME_CHANGED,
            Intent.ACTION_TIMEZONE_CHANGED -> ReadingReminders.schedule(context)
        }
    }
}
