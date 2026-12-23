package com.tushar.journal

import android.graphics.Paint
import android.os.Bundle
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
        } else if (f.str("span") == "week") {
            from = today
            to = day.format(Calendar.getInstance().apply { add(Calendar.DATE, 6) }.time)
        }
        title = "Tasks · " + when {
            noDate -> "No date"
            from.isEmpty() && to.isEmpty() -> "All dates"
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
            val done = ticks.optJSONObject(id.toString())?.optBoolean("done") ?: item.optBoolean("done")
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
            if (!undated) {
                if (noDate) continue
                if (!done && end < today) continue // app ise archive me daalti hai
                if (from.isNotEmpty() && end < from) continue
                if (to.isNotEmpty() && start > to) continue
            }

            val dot = when (item.str("priority")) {
                "high" -> "🔴 "
                "low" -> "🟢 "
                "medium" -> "🟡 "
                else -> "🟣 "
            }
            val check = CheckBox(this).apply {
                text = dot + item.str("text")
                textSize = 17f
                isChecked = done
                setPadding(paddingLeft, pad / 2, 0, pad / 2)
            }
            fun strike(on: Boolean) {
                check.paintFlags = if (on) check.paintFlags or Paint.STRIKE_THRU_TEXT_FLAG
                else check.paintFlags and Paint.STRIKE_THRU_TEXT_FLAG.inv()
            }
            strike(done)
            check.setOnCheckedChangeListener { _, on ->
                if (TaskStore.tick(applicationContext, id, on)) strike(on)
                else Toast.makeText(this, "Save fail hua", Toast.LENGTH_LONG).show()
            }
            box.addView(check)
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
