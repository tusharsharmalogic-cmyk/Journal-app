package com.tushar.journal

import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.os.Bundle
import android.text.SpannableString
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.text.style.RelativeSizeSpan
import android.view.ViewGroup
import android.widget.Button
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

class TaskListActivity : AppCompatActivity() {

    private val day = SimpleDateFormat("yyyy-MM-dd", Locale.US)

    private fun JSONObject.str(k: String): String = if (isNull(k)) "" else optString(k)

    private fun JSONArray?.strings(): List<String> =
        if (this == null) emptyList() else (0 until length()).map { getString(it) }

    // Tile ke tick task par lagao (app ke bdApplyTicks jaisa)
    private fun applyTicks(item: JSONObject, ticks: JSONObject) {
        val id = item.getLong("id")
        val arr = item.optJSONArray("subtasks") ?: JSONArray()
        val subs = (0 until arr.length()).map { arr.getJSONObject(it) }
        val events = mutableListOf<Pair<JSONObject, JSONObject?>>()
        ticks.optJSONObject("$id")?.let { events.add(it to null) }
        for (s in subs) ticks.optJSONObject("$id:${s.getLong("id")}")?.let { events.add(it to s) }
        for ((tick, s) in events.sortedBy { it.first.getString("at") }) {
            val done = tick.getBoolean("done")
            if (s != null) {
                s.put("done", done)
                item.put("done", subs.all { it.optBoolean("done") })
            } else {
                item.put("done", done)
                if (done || (subs.isNotEmpty() && subs.all { it.optBoolean("done") })) {
                    subs.forEach { it.put("done", done) }
                }
            }
        }
    }

    private fun strike(check: CheckBox, on: Boolean) {
        check.paintFlags = if (on) check.paintFlags or Paint.STRIKE_THRU_TEXT_FLAG
        else check.paintFlags and Paint.STRIKE_THRU_TEXT_FLAG.inv()
        // tag = (title, deadline): sirf main task par set hota hai
        val (title, dead) = check.tag as? Pair<*, *> ?: return
        check.text = withDaysLeft(title as String, dead as String, on)
    }

    // App jaisa badge: "Due Today" / "3d left" (done task par nahi)
    private fun withDaysLeft(title: String, dead: String, done: Boolean): CharSequence {
        if (done || dead.isEmpty()) return title
        val today = day.format(Date())
        if (dead < today) return title
        val left = runCatching {
            Math.round((day.parse(dead)!!.time - day.parse(today)!!.time) / 86400000.0)
        }.getOrNull() ?: return title
        val badge = if (left == 0L) "⚠️ Due Today" else "⏰ ${left}d left"
        val out = SpannableString("$title  $badge")
        val color = Color.parseColor(if (left == 0L) "#F39C12" else "#27AE60")
        val from = title.length + 2
        out.setSpan(ForegroundColorSpan(color), from, out.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        out.setSpan(RelativeSizeSpan(0.8f), from, out.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        return out
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pad = (16 * resources.displayMetrics.density).toInt()
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }

        val raw = TaskStore.snapshot(applicationContext)
        val snap = JSONObject(raw ?: "{}")
        val f = snap.optJSONObject("filter") ?: JSONObject()
        val cats = f.optJSONArray("cats").strings()
        val pris = f.optJSONArray("pris").strings()
        val status = f.optJSONArray("status").strings()
        val noDate = f.optBoolean("noDate")
        val today = day.format(Date())
        var from = f.str("from")
        var to = f.str("to")
        if (f.optBoolean("autoToday", raw == null)) {
            from = today
            to = today
        } else if (f.str("span") == "week" || f.str("span") == "days") {
            val n = if (f.str("span") == "week") 7 else f.optInt("days", 1)
            from = today
            to = day.format(Calendar.getInstance().apply { add(Calendar.DATE, n - 1) }.time)
        }
        title = "Tasks · " + when {
            noDate -> "No date"
            from.isEmpty() && to.isEmpty() -> "All dates"
            f.str("span") == "days" -> "Next ${f.optInt("days", 1)} days"
            from == today && to == today -> "Today"
            from == to -> from
            else -> "$from → $to"
        }

        // Tile se add hue (abhi app tak na pahunche) tasks bhi dikhao
        val items = mutableListOf<JSONObject>()
        val quick = JSONArray(QuickTasks.all(applicationContext))
        val saved = snap.optJSONArray("items") ?: JSONArray()
        val have = (0 until saved.length()).map { saved.getJSONObject(it).getLong("id") }.toSet()
        for (i in quick.length() - 1 downTo 0) {
            val o = quick.getJSONObject(i)
            if (o.getLong("id") !in have) items.add(o)
        }
        for (i in 0 until saved.length()) items.add(saved.getJSONObject(i))

        val ticks = JSONObject(TaskStore.ticks(applicationContext))
        var shown = 0
        for (item in items) {
            val id = item.getLong("id")
            applyTicks(item, ticks)
            val done = item.optBoolean("done")
            val date = item.str("taskDate")
            val dead = item.str("deadline")
            val a = date.ifEmpty { dead }
            val b = dead.ifEmpty { date }
            val start = if (a <= b) a else b
            val end = if (a <= b) b else a
            val undated = a.isEmpty()

            if (cats.isNotEmpty() && item.str("categoryId") !in cats) continue
            if (pris.isNotEmpty() && item.str("priority") !in pris) continue
            if (status.isNotEmpty() && (if (done) "done" else "pending") !in status) continue
            if (f.optBoolean("onlyMulti")) {
                val len = if (undated) 0L else
                    Math.round((day.parse(end)!!.time - day.parse(start)!!.time) / 86400000.0) + 1
                val max = f.optInt("maxDays", 0)
                val min = f.optInt("minDays", 0)
                if (len < 2 || (min > 0 && len < min) || (max > 0 && len > max)) continue
            }
            if (!undated) {
                if (noDate) continue
                if (!done && end < today) continue // app ise archive me daalti hai
                if (from.isNotEmpty() && end < from) continue
                if (to.isNotEmpty() && start > to) continue
                if (!f.optBoolean("multi", true) && start != end && to.isNotEmpty() && end > to) continue
            }

            val dot = when (item.str("priority")) {
                "high" -> "🔴 "
                "low" -> "🟢 "
                "medium" -> "🟡 "
                else -> "🟣 "
            }
            val check = CheckBox(this).apply {
                text = dot + item.str("text")
                tag = Pair(dot + item.str("text"), dead)
                textSize = 17f
                setTypeface(typeface, Typeface.BOLD)
                isChecked = done
                setPadding(paddingLeft, pad / 2, 0, pad / 2)
            }
            strike(check, done)
            box.addView(check)

            val arr = item.optJSONArray("subtasks") ?: JSONArray()
            val subChecks = (0 until arr.length()).map { n ->
                val s = arr.getJSONObject(n)
                val c = CheckBox(this).apply {
                    text = s.str("text")
                    textSize = 14f
                    alpha = 0.85f
                    isChecked = s.optBoolean("done")
                    setPadding(paddingLeft, pad / 4, 0, pad / 4)
                }
                strike(c, c.isChecked)
                val lp = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT)
                lp.marginStart = pad * 2
                box.addView(c, lp)
                s.getLong("id") to c
            }

            // Code se checkbox badalte waqt dobara tick save na ho
            var busy = false
            fun show(c: CheckBox, on: Boolean) {
                busy = true
                c.isChecked = on
                strike(c, on)
                busy = false
            }
            fun save(key: String, on: Boolean): Boolean {
                val ok = TaskStore.tick(applicationContext, key, on)
                if (!ok) Toast.makeText(this, "Save fail hua", Toast.LENGTH_LONG).show()
                return ok
            }
            check.setOnCheckedChangeListener { _, on ->
                if (!busy && save("$id", on)) {
                    strike(check, on)
                    if (on || subChecks.all { it.second.isChecked }) subChecks.forEach { show(it.second, on) }
                }
            }
            for ((sid, c) in subChecks) {
                c.setOnCheckedChangeListener { _, on ->
                    if (!busy && save("$id:$sid", on)) {
                        strike(c, on)
                        show(check, subChecks.all { it.second.isChecked })
                    }
                }
            }
            shown++
        }

        if (shown == 0) {
            box.addView(TextView(this).apply {
                text = if (raw == null) "Journal app ek baar kholo" else "Is filter me koi task nahi"
                setPadding(0, pad, 0, pad)
            })
        }

        val close = Button(this).apply { text = "Close" }
        close.setOnClickListener { finish() }

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
            addView(ScrollView(context).apply { addView(box) },
                LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
            addView(close)
        }
        setContentView(root)
        val height = if (shown > 7) (resources.displayMetrics.heightPixels * 0.7).toInt()
        else ViewGroup.LayoutParams.WRAP_CONTENT
        window.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, height)
    }
}
