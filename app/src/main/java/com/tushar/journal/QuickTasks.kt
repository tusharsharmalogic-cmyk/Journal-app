package com.tushar.journal

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

// Quick Settings se add hue tasks, jab tak server par save confirm na ho tab tak yahan rehte hain
object QuickTasks {
    private const val PREFS = "quick_tasks"
    private const val KEY = "pending"

    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    @Synchronized
    fun all(c: Context): String = prefs(c).getString(KEY, "[]") ?: "[]"

    @Synchronized
    fun add(c: Context, text: String, priority: String): Boolean {
        val iso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        iso.timeZone = TimeZone.getTimeZone("UTC")
        val now = System.currentTimeMillis()
        val list = JSONArray(all(c))
        list.put(JSONObject().put("id", now).put("text", text)
            .put("priority", priority).put("createdAt", iso.format(Date(now))))
        return prefs(c).edit().putString(KEY, list.toString()).commit()
    }

    @Synchronized
    fun remove(c: Context, idsJson: String) {
        val ids = JSONArray(idsJson)
        val gone = (0 until ids.length()).map { ids.getLong(it) }.toSet()
        val old = JSONArray(all(c))
        val keep = JSONArray()
        for (i in 0 until old.length()) {
            val o = old.getJSONObject(i)
            if (o.getLong("id") !in gone) keep.put(o)
        }
        prefs(c).edit().putString(KEY, keep.toString()).commit()
    }
}
