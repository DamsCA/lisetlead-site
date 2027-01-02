package com.readest.native_bridge

import android.content.Context

/** Without Google's services, nobody can send this phone a notification. */
internal object PushMessages {
    fun token(@Suppress("UNUSED_PARAMETER") context: Context, done: (String?) -> Unit) = done(null)
}
