package com.thrumwell.todaywidget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val LINK_USED = "com.thrumwell.linkUsed"

class TodayWidgetModule : Module() {
  private val context: Context?
    get() = appContext.reactContext?.applicationContext

  override fun definition() = ModuleDefinition {
    Name("ThrumwellTodayWidget")

    /** Keeps what the widget shows and redraws it. */
    Function("save") { snapshot: String -> context?.let { TodayWidget.save(it, snapshot) } }

    /**
     * Uses up the link that opened the app; false if it was used before. Android keeps it with the
     * task and hands it out again when the app restarts or is reopened from recent apps.
     */
    Function("useLink") {
      val intent = appContext.currentActivity?.intent ?: return@Function true
      val old = intent.getBooleanExtra(LINK_USED, false) || (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0
      intent.putExtra(LINK_USED, true)
      !old
    }

    /** Whether this home screen lets an app offer its widget. */
    Function("canAdd") { context?.let { AppWidgetManager.getInstance(it)?.isRequestPinAppWidgetSupported } ?: false }

    /** Shows the system's "add to home screen" prompt. */
    Function("add") {
      context?.let { AppWidgetManager.getInstance(it)?.requestPinAppWidget(ComponentName(it, TodayWidget::class.java), null, null) } ?: false
    }
  }
}
