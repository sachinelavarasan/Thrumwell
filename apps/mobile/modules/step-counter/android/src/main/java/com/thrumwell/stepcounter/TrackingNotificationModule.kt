package com.thrumwell.stepcounter

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Ends the channel id expo-location gives the service of our tracking task (`LIVE_TRACK_TASK` in task.ts). */
private const val CHANNEL_SUFFIX = ":thrumwell-live-track"

/**
 * Android requires a notification while GPS runs in the background, and
 * expo-location's has fixed text. This replaces its text with the live
 * numbers, so there is no need for a second notification.
 */
class TrackingNotificationModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ThrumwellTrackingNotification")

    Function("update") { title: String, body: String -> update(title, body) }
  }

  private fun update(title: String, body: String): Boolean {
    val context = appContext.reactContext?.applicationContext ?: return false
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return false
    // Only ever changes one that is showing: after the service stops there is nothing to bring back.
    val current = manager.activeNotifications.firstOrNull {
      it.notification.channelId?.endsWith(CHANNEL_SUFFIX) == true
    } ?: return false

    val open = Intent(Intent.ACTION_VIEW, Uri.parse("thrumwell://track"))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    val tap = PendingIntent.getActivity(
      context,
      1,
      open,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val updated = Notification.Builder.recoverBuilder(context, current.notification)
      .setContentTitle(title)
      .setContentText(body)
      .setContentIntent(tap)
      .setOnlyAlertOnce(true)
      .setOngoing(true)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .build()
    manager.notify(current.tag, current.id, updated)
    return true
  }
}
