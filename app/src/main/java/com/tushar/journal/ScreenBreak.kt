package com.tushar.journal

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONObject

/** Har N minute screen time ke baad apna message (jaise eye rest). */
object ScreenBreak {
    private const val CHANNEL = "screen_break"
    private const val SCREEN_ON = 15  // SCREEN_INTERACTIVE
    private const val SCREEN_OFF = 16 // SCREEN_NON_INTERACTIVE
    const val DEFAULT_MSG = "Aankhon ko aaram do 👀 20 second door dekho"

    private fun prefs(c: Context) = c.getSharedPreferences("screen_break", Context.MODE_PRIVATE)

    fun get(c: Context): String {
        val p = prefs(c)
        val on = p.getBoolean("on", false)
        return JSONObject()
            .put("on", on)
            .put("minutes", p.getInt("minutes", 20))
            .put("reset", p.getInt("reset", 5))
            .put("message", p.getString("message", DEFAULT_MSG))
            .put("used", if (on && ScreenTime.hasAccess(c)) used(c) / 60000 else 0)
            .toString()
    }

    fun set(c: Context, on: Boolean, minutes: Int, message: String, reset: Int) {
        val p = prefs(c)
        val m = minutes.coerceIn(1, 1440)
        // naya on hua ya minute badle to ginti zero se
        val restart = on && (!p.getBoolean("on", false) || p.getInt("minutes", 20) != m)
        val e = p.edit().putBoolean("on", on).putInt("minutes", m)
            .putInt("reset", reset.coerceIn(0, 1440))
            .putString("message", message.trim().ifEmpty { DEFAULT_MSG })
        if (restart) e.putLong("since", System.currentTimeMillis())
        e.commit()
        schedule(c)
    }

    // "since" ke baad screen kitni der on rahi (ms)
    private fun used(c: Context): Long {
        val now = System.currentTimeMillis()
        val since = minOf(prefs(c).getLong("since", now), now)
        val usm = c.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val events = usm.queryEvents(since - 12 * 3600000L, now)
        val ev = UsageEvents.Event()
        var start: Long? = null
        var seen = false
        var total = 0L
        // itni der screen band rahi to ginti zero se (0 = kabhi nahi)
        val reset = prefs(c).getInt("reset", 5) * 60000L
        var offAt: Long? = null
        while (events.hasNextEvent()) {
            events.getNextEvent(ev)
            when (ev.eventType) {
                SCREEN_ON -> {
                    val off = offAt
                    if (reset > 0 && off != null && ev.timeStamp - off >= reset) total = 0L
                    offAt = null
                    start = ev.timeStamp
                    seen = true
                }
                SCREEN_OFF -> {
                    offAt = ev.timeStamp
                    val from = start ?: if (seen) null else since
                    if (from != null) total += maxOf(0L, ev.timeStamp - maxOf(from, since))
                    start = null
                    seen = true
                }
            }
        }
        val off = offAt
        if (reset > 0 && off != null && now - off >= reset) total = 0L
        val from = start
        if (from != null) total += now - maxOf(from, since)
        else if (!seen && c.getSystemService(PowerManager::class.java).isInteractive) total += now - since
        return total
    }

    private fun alarmIntent(c: Context): PendingIntent = PendingIntent.getBroadcast(
        c, 0, Intent(c, ScreenBreakReceiver::class.java),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    // RTC: phone ko jagata nahi, screen on hone par chalta hai
    private fun alarmIn(c: Context, ms: Long) {
        val am = c.getSystemService(AlarmManager::class.java)
        val at = System.currentTimeMillis() + maxOf(ms, 5000L)
        if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC, at, alarmIntent(c))
        } else {
            am.setAndAllowWhileIdle(AlarmManager.RTC, at, alarmIntent(c))
        }
    }

    fun schedule(c: Context) {
        val p = prefs(c)
        if (!p.getBoolean("on", false)) {
            c.getSystemService(AlarmManager::class.java).cancel(alarmIntent(c))
            return
        }
        val limit = p.getInt("minutes", 20) * 60000L
        alarmIn(c, if (ScreenTime.hasAccess(c)) limit - used(c) else limit)
    }

    fun check(c: Context) {
        val p = prefs(c)
        if (!p.getBoolean("on", false)) return
        val limit = p.getInt("minutes", 20) * 60000L
        // Usage access hat gaya ho to baad me dobara dekho
        if (!ScreenTime.hasAccess(c)) return alarmIn(c, limit)
        if (used(c) >= limit - 5000L) {
            notify(c, p.getString("message", DEFAULT_MSG) ?: DEFAULT_MSG)
            p.edit().putLong("since", System.currentTimeMillis()).commit()
        }
        schedule(c)
    }

    private fun notify(c: Context, message: String) {
        val nm = NotificationManagerCompat.from(c)
        if (!nm.areNotificationsEnabled()) return
        if (Build.VERSION.SDK_INT >= 26) {
            c.getSystemService(NotificationManager::class.java).createNotificationChannel(
                NotificationChannel(CHANNEL, "Screen break", NotificationManager.IMPORTANCE_HIGH))
        }
        val tap = PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val n = NotificationCompat.Builder(c, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle("⏱ Screen break")
            .setContentText(message)
            .setStyle(NotificationCompat.BigTextStyle().bigText(message))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setContentIntent(tap)
            .setAutoCancel(true)
            .build()
        try { nm.notify("screen_break", 2, n) } catch (_: SecurityException) {}
    }
}

class ScreenBreakReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        ScreenBreak.check(context)
    }
}