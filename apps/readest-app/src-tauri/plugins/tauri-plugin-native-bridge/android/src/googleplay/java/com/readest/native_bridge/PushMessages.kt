package com.readest.native_bridge

import android.content.Context
import android.util.Log
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONObject

/**
 * The notifications Lis et Lead sends itself, through Google (Firebase Cloud
 * Messaging; api/notifications/envoyer on the site). The page asks for this
 * phone's address once the reader has accepted notifications, and gives it to
 * the server. Nothing is asked of Google before that (auto-init is off in the
 * manifest). The iPhone half is PushMessages.swift.
 */
internal object PushMessages {
    private const val TAG = "PushMessages"

    /** This phone's address, or null when Google gives none. */
    fun token(context: Context, done: (String?) -> Unit) {
        try {
            if (FirebaseApp.getApps(context).isEmpty()) return done(null)
            FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
                if (!task.isSuccessful) Log.w(TAG, "No address: ${task.exception?.message}")
                done(if (task.isSuccessful) task.result else null)
            }
        } catch (e: Exception) {
            Log.w(TAG, "No address: ${e.message}")
            done(null)
        }
    }
}

/** What the server sends is data only (libs/ouiread/pushnatif.ts): shown here, app closed or not. */
class PushMessagesService : FirebaseMessagingService() {
    override fun onMessageReceived(message: RemoteMessage) {
        val title = message.data["title"] ?: return
        val body = message.data["message"] ?: return
        val link = try {
            JSONObject(message.data["body"] ?: "{}").optString("lien")
        } catch (e: Exception) {
            ""
        }
        ReadingReminders.showSent(applicationContext, title, body, link.ifEmpty { "/library" })
    }

    // A new address is given to the server by the page, at the next opening.
    override fun onNewToken(token: String) = Unit
}
