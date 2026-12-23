package com.tushar.journal

import android.content.Context
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

// App ki task list ki copy + tile se lage tick (server par save hone tak)
object TaskStore {
    private fun prefs(c: Context) = c.getSharedPreferences("quick_tasks", Context.MODE_PRIVATE)

    fun setSnapshot(c: Context, json: String) {
        prefs(c).edit().putString("snapshot", json).apply()
    }

    fun snapshot(c: Context): String? = prefs(c).getString("snapshot", null)

    @Synchronized
    fun ticks(c: Context): String = prefs(c).getString("ticks", "{}") ?: "{}"

    @Synchronized
    fun tick(c: Context, key: String, done: Boolean): Boolean {
        val iso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        iso.timeZone = TimeZone.getTimeZone("UTC")
        val all = JSONObject(ticks(c))
        all.put(key, JSONObject().put("done", done).put("at", iso.format(Date())))
        return prefs(c).edit().putString("ticks", all.toString()).commit()
    }

    // {id: at} -- beech me dobara tick hua ho to wo rehne do
    @Synchronized
    fun removeTicks(c: Context, json: String) {
        val gone = JSONObject(json)
        val all = JSONObject(ticks(c))
        for (id in gone.keys()) {
            if (all.optJSONObject(id)?.optString("at") == gone.getString(id)) all.remove(id)
        }
        prefs(c).edit().putString("ticks", all.toString()).commit()
    }

    @Synchronized
    fun dropTick(c: Context, id: String) {
        val all = JSONObject(ticks(c))
        for (key in all.keys().asSequence().toList()) {
            if (key == id || key.startsWith("$id:")) all.remove(key)
        }
        prefs(c).edit().putString("ticks", all.toString()).commit()
    }
}
