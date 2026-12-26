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

    fun setCategories(c: Context, json: String) {
        prefs(c).edit().putString("categories", json).apply()
    }

    // App ki categories; app ek baar bhi na khuli ho to default wali
    fun categories(c: Context): List<Pair<String, String>> {
        val saved = prefs(c).getString("categories", null)
            ?: return listOf("video" to "📹 Watch Later", "idea" to "💡 Idea", "kaam" to "✅ Task",
                "padhai" to "📚 Study", "baad" to "⏳ Post-Exam", "other" to "🗂 Other")
        val list = JSONArray(saved)
        return (0 until list.length()).map {
            val o = list.getJSONObject(it)
            o.getString("id") to o.getString("label")
        }
    }

    fun setPriorities(c: Context, json: String) {
        prefs(c).edit().putString("priorities", json).apply()
    }

    // App ki priorities (custom samet)
    fun priorities(c: Context): List<Pair<String, String>> {
        val saved = prefs(c).getString("priorities", null)
            ?: return listOf("low" to "Low", "medium" to "Medium", "high" to "High")
        val list = JSONArray(saved)
        return (0 until list.length()).map {
            val o = list.getJSONObject(it)
            o.getString("id") to o.getString("label")
        }
    }

    fun lastCategory(c: Context): String = prefs(c).getString("last_cat", "kaam") ?: "kaam"

    @Synchronized
    fun add(c: Context, text: String, priority: String, category: Pair<String, String>,
            taskDate: String?, deadline: String?): Boolean {
        val iso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        iso.timeZone = TimeZone.getTimeZone("UTC")
        val now = System.currentTimeMillis()
        val list = JSONArray(all(c))
        list.put(JSONObject().put("id", now).put("text", text)
            .put("priority", priority).put("createdAt", iso.format(Date(now)))
            .put("categoryId", category.first).put("categoryLabel", category.second)
            .put("taskDate", taskDate ?: JSONObject.NULL)
            .put("deadline", deadline ?: JSONObject.NULL))
        return prefs(c).edit().putString(KEY, list.toString())
            .putString("last_cat", category.first).commit()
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
