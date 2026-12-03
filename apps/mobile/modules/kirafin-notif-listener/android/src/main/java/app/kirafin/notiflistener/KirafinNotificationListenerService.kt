package app.kirafin.notiflistener

import android.app.Notification
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant

class KirafinNotificationListenerService : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return

    val prefs = applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    if (!prefs.getBoolean(KEY_MASTER_ENABLED, false)) {
      return
    }

    val packageName = sbn.packageName?.trim().orEmpty()
    if (packageName.isEmpty()) return

    // Privacy invariant: discard non-matching app notifications in memory without persistence.
    val allowedSet = prefs.getStringSet(KEY_ALLOWED_PACKAGES, emptySet()) ?: emptySet()
    if (!allowedSet.contains(packageName)) {
      return
    }

    val extras = sbn.notification?.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
    val bodyText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
    val body = bigText.ifEmpty { bodyText }
    if (title.isEmpty() && body.isEmpty()) return

    val eventObj = JSONObject().apply {
      put("packageName", packageName)
      put("title", title)
      put("body", body)
      put("receivedAtIso", Instant.ofEpochMilli(sbn.postTime).toString())
    }

    synchronized(LOCK) {
      val rawExisting = prefs.getString(KEY_PENDING_EVENTS, "[]") ?: "[]"
      val queue = try {
        JSONArray(rawExisting)
      } catch (_: Exception) {
        JSONArray()
      }
      queue.put(eventObj)

      val capped = JSONArray()
      val startIdx = maxOf(0, queue.length() - MAX_BUFFERED_EVENTS)
      for (i in startIdx until queue.length()) {
        capped.put(queue.get(i))
      }

      prefs.edit().putString(KEY_PENDING_EVENTS, capped.toString()).apply()
    }
  }

  companion object {
    const val PREFS_NAME = "kirafin_notif_listener_prefs"
    const val KEY_MASTER_ENABLED = "master_enabled"
    const val KEY_CAPTURE_MODE = "capture_mode"
    const val KEY_ALLOWED_PACKAGES = "allowed_packages"
    const val KEY_PENDING_EVENTS = "pending_events_json"
    private const val MAX_BUFFERED_EVENTS = 100
    val LOCK = Any()

    fun drainBufferedEvents(context: Context): List<Map<String, String>> {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val out = mutableListOf<Map<String, String>>()
      synchronized(LOCK) {
        val raw = prefs.getString(KEY_PENDING_EVENTS, "[]") ?: "[]"
        prefs.edit().putString(KEY_PENDING_EVENTS, "[]").apply()
        val array = try {
          JSONArray(raw)
        } catch (_: Exception) {
          JSONArray()
        }
        for (i in 0 until array.length()) {
          val obj = array.optJSONObject(i) ?: continue
          out.add(
            mapOf(
              "packageName" to obj.optString("packageName", ""),
              "title" to obj.optString("title", ""),
              "body" to obj.optString("body", ""),
              "receivedAtIso" to obj.optString("receivedAtIso", "")
            )
          )
        }
      }
      return out
    }
  }
}
