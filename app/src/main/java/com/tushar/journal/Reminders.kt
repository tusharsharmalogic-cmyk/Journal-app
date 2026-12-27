package com.tushar.journal

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar

/** Main questions ke reminders: AlarmManager se schedule, SharedPreferences me yaad. */
object Reminders {
    private const val PREFS = "reminders"
    private const val LIST = "list"
    private const val CHANNEL = "question_reminders"
    const val EXTRA_ID = "reminder_id"
    const val EXTRA_CAT = "reminder_cat"
    const val EXTRA_Q = "reminder_q"

    private fun load(c: Context): List<JSONObject> = try {
        val a = JSONArray(c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(LIST, "[]"))
        (0 until a.length()).map { a.getJSONObject(it) }
    } catch (_: Exception) { emptyList() }

    fun sync(c: Context, json: String) {
        try { JSONArray(json) } catch (_: Exception) { return }
        load(c).forEach { cancel(c, it.getString("id")) }
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(LIST, json).apply()
        rescheduleAll(c)
    }

    fun rescheduleAll(c: Context) = load(c).forEach { schedule(c, it) }

    private fun alarmIntent(c: Context, id: String): PendingIntent {
        val i = Intent(c, ReminderReceiver::class.java)
            .setData(Uri.parse("journal://alarm/" + Uri.encode(id)))
            .putExtra(EXTRA_ID, id)
        return PendingIntent.getBroadcast(c, 0, i,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    private fun cancel(c: Context, id: String) {
        c.getSystemService(AlarmManager::class.java).cancel(alarmIntent(c, id))
    }

    private fun nextTime(r: JSONObject): Long? {
        val days = r.getJSONArray("days")
        val set = (0 until days.length()).map { days.getInt(it) }.toSet()
        val now = System.currentTimeMillis()
        for (add in 0..7) {
            val cal = Calendar.getInstance()
            cal.add(Calendar.DAY_OF_YEAR, add)
            cal.set(Calendar.HOUR_OF_DAY, r.getInt("hour"))
            cal.set(Calendar.MINUTE, r.getInt("minute"))
            cal.set(Calendar.SECOND, 0)
            cal.set(Calendar.MILLISECOND, 0)
            // JS: 0 = Sunday; Calendar: 1 = Sunday
            if (cal.timeInMillis > now && (cal.get(Calendar.DAY_OF_WEEK) - 1) in set) return cal.timeInMillis
        }
        return null
    }

    private fun schedule(c: Context, r: JSONObject) {
        val at = nextTime(r) ?: return
        val am = c.getSystemService(AlarmManager::class.java)
        val pi = alarmIntent(c, r.getString("id"))
        if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
        } else {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
        }
    }

    fun fire(c: Context, id: String) {
        val r = load(c).firstOrNull { it.getString("id") == id } ?: return
        show(c, r)
        schedule(c, r) // agla din
    }

    fun show(c: Context, r: JSONObject) {
        val nm = NotificationManagerCompat.from(c)
        if (!nm.areNotificationsEnabled()) return
        if (Build.VERSION.SDK_INT >= 26) {
            c.getSystemService(NotificationManager::class.java).createNotificationChannel(
                NotificationChannel(CHANNEL, "Question reminders", NotificationManager.IMPORTANCE_HIGH))
        }
        val id = r.getString("id")
        val open = Intent(c, MainActivity::class.java)
            .setData(Uri.parse("journal://open/" + Uri.encode(id)))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(EXTRA_CAT, r.getString("cat"))
            .putExtra(EXTRA_Q, r.getString("q"))
        val tap = PendingIntent.getActivity(c, 0, open,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val n = NotificationCompat.Builder(c, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle(r.getString("title"))
            .setContentText(r.getString("body"))
            .setStyle(NotificationCompat.BigTextStyle().bigText(r.getString("body")))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setContentIntent(tap)
            .setAutoCancel(true)
            .build()
        try { nm.notify(id, 1, n) } catch (_: SecurityException) {}
    }
}

class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Reminders.fire(context, intent.getStringExtra(Reminders.EXTRA_ID) ?: return)
    }
}

/** Phone restart / app update / time change ke baad alarms dobara lagao. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Reminders.rescheduleAll(context)
        ScreenBreak.schedule(context)
    }
}
