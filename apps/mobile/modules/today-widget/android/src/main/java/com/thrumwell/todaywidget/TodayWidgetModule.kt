package com.thrumwell.todaywidget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class TodayWidgetModule : Module() {
  private val context: Context?
    get() = appContext.reactContext?.applicationContext

  override fun definition() = ModuleDefinition {
    Name("ThrumwellTodayWidget")

    /** Keeps what the widget shows and redraws it. */
    Function("save") { snapshot: String -> context?.let { TodayWidget.save(it, snapshot) } }

    /** Whether this home screen lets an app offer its widget. */
    Function("canAdd") { context?.let { AppWidgetManager.getInstance(it)?.isRequestPinAppWidgetSupported } ?: false }

    /** Shows the system's "add to home screen" prompt. */
    Function("add") {
      context?.let { AppWidgetManager.getInstance(it)?.requestPinAppWidget(ComponentName(it, TodayWidget::class.java), null, null) } ?: false
    }
  }
}
