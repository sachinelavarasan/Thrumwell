package com.thrumwell.todaywidget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import java.text.NumberFormat
import java.time.LocalDate
import java.util.Locale
import org.json.JSONException
import org.json.JSONObject

/**
 * Calories left and protein today, with a shortcut to log food.
 *
 * Draws only the small snapshot the app leaves behind (see
 * src/features/background/widget.ts) and never opens the database: the app may
 * not be running, and the account may be locked. The snapshot holds the next
 * days' targets, so a new day starts right without the app.
 */
class TodayWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    val views = draw(context)
    for (id in ids) manager.updateAppWidget(id, views)
  }

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    when (intent.action) {
      Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED -> refresh(context)
    }
  }

  companion object {
    private const val PREFS = "today_widget"
    private const val KEY = "snapshot"

    fun save(context: Context, snapshot: String) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, snapshot).apply()
      refresh(context)
    }

    fun refresh(context: Context) {
      val manager = AppWidgetManager.getInstance(context) ?: return
      val widget = ComponentName(context, TodayWidget::class.java)
      if (manager.getAppWidgetIds(widget).isNotEmpty()) manager.updateAppWidget(widget, draw(context))
    }

    private fun format(n: Int) = NumberFormat.getIntegerInstance(Locale.US).format(n)

    private fun open(context: Context, request: Int, link: String): PendingIntent {
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse(link)).setPackage(context.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      return PendingIntent.getActivity(context, request, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    private fun draw(context: Context): RemoteViews {
      val views = RemoteViews(context.packageName, R.layout.today_widget)
      views.setOnClickPendingIntent(R.id.today_widget_root, open(context, 0, "thrumwell://"))
      views.setOnClickPendingIntent(R.id.today_widget_log, open(context, 1, "thrumwell://food/add"))

      val stored = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
      val snapshot = try {
        stored?.let { JSONObject(it) }
      } catch (_: JSONException) {
        null
      }
      if (snapshot?.optString("state") == "locked") return message(views, "Hidden while this profile has a PIN")

      val today = LocalDate.now().toString()
      // [calories, protein g] per date.
      val target = snapshot?.optJSONObject("targets")?.optJSONArray(today) ?: return message(views, "Open Thrumwell to update")
      // A new day starts empty.
      val sameDay = snapshot.optString("date") == today
      val eaten = if (sameDay) snapshot.optInt("calories") else 0
      val protein = if (sameDay) snapshot.optInt("proteinG") else 0
      val left = target.optInt(0) - eaten
      val proteinTarget = target.optInt(1)

      views.setTextViewText(R.id.today_widget_value, format(Math.abs(left)))
      views.setTextViewText(R.id.today_widget_label, if (left < 0) "kcal over target" else "kcal left")
      views.setTextColor(
        R.id.today_widget_label,
        context.getColor(if (left < 0) R.color.today_widget_warning else R.color.today_widget_lime),
      )
      views.setViewVisibility(R.id.today_widget_value, View.VISIBLE)
      views.setViewVisibility(R.id.today_widget_protein, if (proteinTarget > 0) View.VISIBLE else View.GONE)
      views.setTextViewText(R.id.today_widget_protein_text, "Protein ${format(protein)} of ${format(proteinTarget)} g")
      views.setProgressBar(R.id.today_widget_protein_bar, maxOf(1, proteinTarget), minOf(protein, proteinTarget), false)
      return views
    }

    /** No numbers, just why. */
    private fun message(views: RemoteViews, text: String): RemoteViews {
      views.setViewVisibility(R.id.today_widget_value, View.GONE)
      views.setViewVisibility(R.id.today_widget_protein, View.GONE)
      views.setTextViewText(R.id.today_widget_label, text)
      return views
    }
  }
}
