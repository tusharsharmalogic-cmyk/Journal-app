package com.tushar.journal

import android.content.Context
import org.json.JSONArray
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

    // My Tasks tile me chuna hua filter ("" = main filter)
    fun tileFilter(c: Context): String = prefs(c).getString("tile_filter", "") ?: ""

    fun setTileFilter(c: Context, id: String) {
        prefs(c).edit().putString("tile_filter", id).apply()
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

    // Tile se badle naam/priority/date aur naye subtask: {id: {..., subs: [], at}}
    @Synchronized
    fun edits(c: Context): String = prefs(c).getString("edits", "{}") ?: "{}"

    private fun change(c: Context, id: Long, block: (JSONObject) -> Unit): Boolean {
        val iso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        iso.timeZone = TimeZone.getTimeZone("UTC")
        val all = JSONObject(edits(c))
        val e = all.optJSONObject("$id") ?: JSONObject()
        block(e)
        all.put("$id", e.put("at", iso.format(Date())))
        return prefs(c).edit().putString("edits", all.toString()).commit()
    }

    @Synchronized
    fun edit(c: Context, id: Long, patch: JSONObject): Boolean = change(c, id) { e ->
        for (k in patch.keys()) e.put(k, patch.get(k))
    }

    @Synchronized
    fun addSub(c: Context, id: Long, text: String): Boolean = change(c, id) { e ->
        val subs = e.optJSONArray("subs") ?: JSONArray()
        subs.put(JSONObject().put("id", System.currentTimeMillis()).put("text", text).put("done", false))
        e.put("subs", subs)
    }

    // My Tasks tile se badla kram
    @Synchronized
    fun reorder(c: Context, ids: JSONArray): Boolean {
        val iso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        iso.timeZone = TimeZone.getTimeZone("UTC")
        val all = JSONObject(edits(c))
        all.put("order", JSONObject().put("ids", ids).put("at", iso.format(Date())))
        return prefs(c).edit().putString("edits", all.toString()).commit()
    }

    @Synchronized
    fun reorderSubs(c: Context, id: Long, ids: JSONArray): Boolean =
        change(c, id) { it.put("order", ids) }

    // {id: at} -- beech me dobara badla ho to wo rehne do
    @Synchronized
    fun removeEdits(c: Context, json: String) {
        val gone = JSONObject(json)
        val all = JSONObject(edits(c))
        for (id in gone.keys()) {
            if (all.optJSONObject(id)?.optString("at") == gone.getString(id)) all.remove(id)
        }
        prefs(c).edit().putString("edits", all.toString()).commit()
    }

    @Synchronized
    fun dropEdit(c: Context, id: String) {
        val all = JSONObject(edits(c))
        all.remove(id)
        prefs(c).edit().putString("edits", all.toString()).commit()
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
