package app.kirafin.notiflistener

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import android.service.notification.NotificationListenerService
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class KirafinNotifListenerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("KirafinNotifListener")

    AsyncFunction("isNotificationAccessEnabled") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      val flat = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners")
      if (flat.isNullOrEmpty()) return@AsyncFunction false
      val expected = ComponentName(context, KirafinNotificationListenerService::class.java).flattenToString()
      flat.split(":").any { entry ->
        val parsed = ComponentName.unflattenFromString(entry)
        parsed?.flattenToString() == expected || entry.contains(context.packageName)
      }
    }

    AsyncFunction("listInstalledApps") {
      val context = appContext.reactContext ?: return@AsyncFunction emptyList<Map<String, Any?>>()
      val packageManager = context.packageManager
      packageManager.getInstalledApplications(PackageManager.GET_META_DATA)
        .asSequence()
        .filter { it.packageName != context.packageName }
        .map { info ->
          mapOf(
            "packageName" to info.packageName,
            "label" to packageManager.getApplicationLabel(info).toString(),
            "isSystem" to ((info.flags and android.content.pm.ApplicationInfo.FLAG_SYSTEM) != 0),
          )
        }
        .sortedBy { (it["label"] as String).lowercase() }
        .toList()
    }

    AsyncFunction("openNotificationAccessSettings") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
      true
    }

    AsyncFunction("setListenerConfig") { enabled: Boolean, mode: String, allowedPackages: List<String> ->
      val context = appContext.reactContext ?: return@AsyncFunction null
      val prefs = context.getSharedPreferences(
        KirafinNotificationListenerService.PREFS_NAME,
        Context.MODE_PRIVATE
      )
      prefs.edit()
        .putBoolean(KirafinNotificationListenerService.KEY_MASTER_ENABLED, enabled)
        .putString(KirafinNotificationListenerService.KEY_CAPTURE_MODE, mode)
        .putStringSet(KirafinNotificationListenerService.KEY_ALLOWED_PACKAGES, allowedPackages.toSet())
        .commit()

      if (enabled && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        try {
          NotificationListenerService.requestRebind(
            ComponentName(context, KirafinNotificationListenerService::class.java)
          )
        } catch (_: Exception) {
        }
      }
      null
    }

    AsyncFunction("drainQueuedNotifications") {
      val context = appContext.reactContext ?: return@AsyncFunction emptyList<Map<String, String>>()
      KirafinNotificationListenerService.drainBufferedEvents(context)
    }
  }
}
