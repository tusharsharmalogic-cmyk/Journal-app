package com.tushar.journal

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Process
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

/**
 * Android ke UsageStatsManager se per-day, per-hour, per-app screen usage nikalta hai.
 * Android khud sirf ~7 din ka event data rakhta hai.
 */
object ScreenTime {

    fun hasAccess(ctx: Context): Boolean {
        val ops = ctx.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = if (Build.VERSION.SDK_INT >= 29) {
            ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
        } else {
            @Suppress("DEPRECATION")
            ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
        }
        if (mode == AppOpsManager.MODE_DEFAULT) {
            return ctx.checkCallingOrSelfPermission("android.permission.PACKAGE_USAGE_STATS") ==
                PackageManager.PERMISSION_GRANTED
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    // UsageEvents.Event types (int literals taaki minSdk 24 par bhi compile ho)
    private const val RESUMED = 1          // ACTIVITY_RESUMED / MOVE_TO_FOREGROUND
    private const val PAUSED = 2           // ACTIVITY_PAUSED / MOVE_TO_BACKGROUND
    private const val STOPPED = 23         // ACTIVITY_STOPPED
    private const val SCREEN_OFF = 16      // SCREEN_NON_INTERACTIVE
    private const val KEYGUARD_SHOWN = 17

    private class Open(var start: Long) { val classes = HashSet<String>() }

    // fromMin/toMin = har din ka time window (minute me); default poora din
    fun fetch(ctx: Context, days: Int, fromMin: Int = 0, toMin: Int = 1440): String {
        if (!hasAccess(ctx)) {
            return JSONObject().put("ok", false).put("error", "no_access").toString()
        }
        val usm = ctx.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val pm = ctx.packageManager
        val now = System.currentTimeMillis()

        val cal = Calendar.getInstance()
        cal.timeInMillis = now
        cal.set(Calendar.HOUR_OF_DAY, 0); cal.set(Calendar.MINUTE, 0)
        cal.set(Calendar.SECOND, 0); cal.set(Calendar.MILLISECOND, 0)
        cal.add(Calendar.DAY_OF_YEAR, -(days - 1))
        val rangeStart = cal.timeInMillis

        val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.US)

        // launcher / systemui ko screen-time me nahi ginte (Digital Wellbeing bhi nahi ginta)
        val skip = HashSet<String>()
        skip.add("com.android.systemui")
        try {
            val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
            pm.queryIntentActivities(home, 0).forEach { skip.add(it.activityInfo.packageName) }
        } catch (_: Exception) {}

        // dayKey -> pkg -> millis[24]
        val data = LinkedHashMap<String, HashMap<String, LongArray>>()
        val dc = Calendar.getInstance()
        for (i in 0 until days) {
            dc.timeInMillis = rangeStart
            dc.add(Calendar.DAY_OF_YEAR, i)
            data[fmt.format(dc.time)] = HashMap()
        }

        val c = Calendar.getInstance()
        fun addSession(pkg: String, s0: Long, e0: Long) {
            if (pkg in skip) return
            var t = maxOf(s0, rangeStart)
            val e = minOf(e0, now)
            while (t < e) {
                c.timeInMillis = t
                c.set(Calendar.HOUR_OF_DAY, 0); c.set(Calendar.MINUTE, 0)
                c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0)
                val midnight = c.timeInMillis
                c.timeInMillis = t
                val hour = c.get(Calendar.HOUR_OF_DAY)
                val key = fmt.format(c.time)
                c.set(Calendar.MINUTE, 0); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0)
                c.add(Calendar.HOUR_OF_DAY, 1)
                val next = minOf(c.timeInMillis, e)
                val used = minOf(next, midnight + toMin * 60000L) - maxOf(t, midnight + fromMin * 60000L)
                if (used > 0) {
                    val arr = data[key]?.getOrPut(pkg) { LongArray(24) }
                    if (arr != null) arr[hour] += used
                }
                t = next
            }
        }

        val open = HashMap<String, Open>()
        fun closeClass(pkg: String, cls: String, ts: Long) {
            val o = open[pkg] ?: return
            o.classes.remove(cls)
            if (o.classes.isEmpty()) {
                addSession(pkg, o.start, ts)
                open.remove(pkg)
            }
        }

        val events = usm.queryEvents(rangeStart, now)
        val ev = UsageEvents.Event()
        while (events.hasNextEvent()) {
            events.getNextEvent(ev)
            val pkg = ev.packageName ?: continue
            when (ev.eventType) {
                RESUMED -> {
                    val o = open.getOrPut(pkg) { Open(ev.timeStamp) }
                    o.classes.add(ev.className ?: "")
                }
                PAUSED, STOPPED -> closeClass(pkg, ev.className ?: "", ev.timeStamp)
                SCREEN_OFF, KEYGUARD_SHOWN -> {
                    val ts = ev.timeStamp
                    open.entries.toList().forEach { (p, o) -> addSession(p, o.start, ts) }
                    open.clear()
                }
            }
        }
        open.entries.toList().forEach { (p, o) -> addSession(p, o.start, now) }

        val labels = HashMap<String, String>()
        fun label(pkg: String): String = labels.getOrPut(pkg) {
            try {
                pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
            } catch (_: Exception) { pkg }
        }

        val outDays = JSONObject()
        for ((day, apps) in data) {
            val hours = LongArray(24)
            val appsJson = JSONObject()
            val sorted = apps.entries.sortedByDescending { it.value.sum() }
            var total = 0L
            for ((pkg, arr) in sorted) {
                val secs = IntArray(24) { (arr[it] / 1000).toInt() }
                val t = secs.sum()
                if (t < 1) continue
                for (h in 0 until 24) hours[h] += secs[h].toLong()
                total += t
                val a = JSONObject()
                a.put("n", label(pkg))
                a.put("t", t)
                a.put("h", JSONArray(secs.toList()))
                appsJson.put(pkg, a)
            }
            val d = JSONObject()
            d.put("total", total)
            d.put("hours", JSONArray(hours.toList()))
            d.put("apps", appsJson)
            outDays.put(day, d)
        }
        return JSONObject().put("ok", true).put("generated", now).put("days", outDays).toString()
    }
}
