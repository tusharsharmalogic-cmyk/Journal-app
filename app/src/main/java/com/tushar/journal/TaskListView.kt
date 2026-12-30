package com.tushar.journal

import android.app.DatePickerDialog
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.text.InputType
import android.text.SpannableString
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.text.style.RelativeSizeSpan
import android.view.ViewGroup
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

// App ke filter wali task list. editable = Quick Task (edit + subtask add), warna My Tasks (reorder)
class TaskListView(private val activity: AppCompatActivity, private val editable: Boolean) {

    var reorder = false
    var onChange: () -> Unit = {}

    val box = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
    var shown = 0
        private set

    private val pad = (16 * activity.resources.displayMetrics.density).toInt()
    private val day = SimpleDateFormat("yyyy-MM-dd", Locale.US)

    private val stamp = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        .apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }

    private fun JSONObject.str(k: String): String = if (isNull(k)) "" else optString(k)

    private fun JSONArray?.strings(): List<String> =
        if (this == null) emptyList() else (0 until length()).map { getString(it) }

    // Tile se hue badlaav (app tak pahunchne se pehle)
    private fun applyEdits(item: JSONObject, edits: JSONObject) {
        val e = edits.optJSONObject("${item.getLong("id")}") ?: return
        for (k in listOf("text", "priority", "taskDate", "deadline")) {
            if (e.has(k)) item.put(k, e.get(k))
        }
        val added = e.optJSONArray("subs") ?: JSONArray()
        val subs = item.optJSONArray("subtasks") ?: JSONArray().also { item.put("subtasks", it) }
        val have = (0 until subs.length()).map { subs.getJSONObject(it).getLong("id") }.toSet()
        for (i in 0 until added.length()) {
            val s = added.getJSONObject(i)
            if (s.getLong("id") !in have) {
                subs.put(JSONObject(s.toString()))
                item.put("done", false)
            }
        }
        val order = e.optJSONArray("order") ?: return
        val sorted = sortByIds((0 until subs.length()).map { subs.getJSONObject(it) }, order)
        item.put("subtasks", JSONArray(sorted))
    }

    // ids wale aapas me us kram me, baaki apni jagah (app ke bdApplyOrder jaisa)
    private fun sortByIds(list: List<JSONObject>, ids: JSONArray): List<JSONObject> {
        val byId = list.associateBy { it.getLong("id") }
        val wanted = (0 until ids.length()).map { ids.getLong(it) }.filter { it in byId }
        val set = wanted.toSet()
        val next = wanted.iterator()
        return list.map { if (it.getLong("id") in set) byId.getValue(next.next()) else it }
    }

    // Tile ke tick task par lagao (app ke bdApplyTicks jaisa)
    private fun applyTicks(item: JSONObject, ticks: JSONObject) {
        val id = item.getLong("id")
        val arr = item.optJSONArray("subtasks") ?: JSONArray()
        val subs = (0 until arr.length()).map { arr.getJSONObject(it) }
        val events = mutableListOf<Pair<JSONObject, JSONObject?>>()
        ticks.optJSONObject("$id")?.let { events.add(it to null) }
        for (s in subs) ticks.optJSONObject("$id:${s.getLong("id")}")?.let { events.add(it to s) }
        val after = item.str("after")
        for ((tick, s) in events.sortedBy { it.first.getString("at") }) {
            if (after.isNotEmpty() && day.format(stamp.parse(tick.getString("at"))!!) <= after) continue
            val done = tick.getBoolean("done")
            if (s != null) {
                s.put("done", done)
                item.put("done", subs.all { it.optBoolean("done") })
            } else {
                // tick ke baad add hue subtask adhure hi rehte hain
                val at = stamp.parse(tick.getString("at"))!!.time + 1000
                if (done || (subs.isNotEmpty() && subs.all { it.optBoolean("done") })) {
                    subs.filter { !done || it.getLong("id") <= at }.forEach { it.put("done", done) }
                }
                item.put("done", done && subs.all { it.optBoolean("done") })
            }
        }
    }

    private fun strike(check: CheckBox, on: Boolean) {
        check.paintFlags = if (on) check.paintFlags or Paint.STRIKE_THRU_TEXT_FLAG
        else check.paintFlags and Paint.STRIKE_THRU_TEXT_FLAG.inv()
        // tag = (title, deadline, exclude din): sirf main task par set hota hai
        val (title, dead, skip) = check.tag as? Triple<*, *, *> ?: return
        @Suppress("UNCHECKED_CAST")
        check.text = withDaysLeft(title as String, dead as String, on, skip as Set<String>)
    }

    // App jaisa badge: "Due Today" / "3d left" (done task par nahi)
    private fun withDaysLeft(title: String, dead: String, done: Boolean, skip: Set<String>): CharSequence {
        if (done || dead.isEmpty()) return title
        val today = day.format(Date())
        if (dead < today) return title
        val left = runCatching {
            Math.round((day.parse(dead)!!.time - day.parse(today)!!.time) / 86400000.0)
        }.getOrNull() ?: return title
        val free = left - skip.count { it > today && it <= dead }
        val badge = if (left == 0L) "⚠️ Due Today" else "⏰ ${free}d left"
        val out = SpannableString("$title  $badge")
        val color = Color.parseColor(if (left == 0L) "#F39C12" else "#27AE60")
        val from = title.length + 2
        out.setSpan(ForegroundColorSpan(color), from, out.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        out.setSpan(RelativeSizeSpan(0.8f), from, out.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        return out
    }

    // Priority label ka emoji, warna default rang
    private fun dot(id: String, pris: List<Pair<String, String>>): String {
        val first = pris.firstOrNull { it.first == id }?.second?.substringBefore(' ') ?: ""
        if (first.isNotEmpty() && !Character.isLetterOrDigit(first.codePointAt(0))) return "$first "
        return when (id) {
            "high" -> "🔴 "
            "low" -> "🟢 "
            "medium" -> "🟡 "
            else -> "🟣 "
        }
    }

    private fun dates(o: JSONObject, k: String): Set<String> = o.optJSONArray(k).strings().toSet()

    private fun shift(date: String, n: Int): String = Calendar.getInstance().let {
        it.time = day.parse(date)!!
        it.add(Calendar.DATE, n)
        day.format(it.time)
    }

    private fun daysBetween(a: String, b: String): Int =
        Math.round((day.parse(b)!!.time - day.parse(a)!!.time) / 86400000.0).toInt()

    // Din beet gaya to repeat task ki agli baari (app ke bdRollRepeat jaisa)
    private fun rollRepeat(item: JSONObject) {
        val rep = item.optJSONObject("repeat") ?: return
        val date = item.str("taskDate")
        val dead = item.str("deadline")
        val a = date.ifEmpty { dead }
        val b = dead.ifEmpty { date }
        if (a.isEmpty()) return
        val start = minOf(a, b)
        val end = maxOf(a, b)
        val today = day.format(Date())
        if (end >= today) return
        val week = rep.optJSONArray("days").strings()
        val every = maxOf(1, rep.optInt("n", 1))
        val skip = dates(item, "excluded")
        var next = today
        for (n in 0 until 4000) {
            val ok = if (rep.optString("type") == "weekly") {
                val cal = Calendar.getInstance().apply { time = day.parse(next)!! }
                "${cal.get(Calendar.DAY_OF_WEEK) - 1}" in week
            } else daysBetween(start, next) % every == 0
            if (ok && next !in skip) {
                item.put("after", end)
                item.put("taskDate", next)
                item.put("deadline", if (dead.isEmpty()) JSONObject.NULL else shift(next, daysBetween(start, end)))
                item.put("done", false)
                val subs = item.optJSONArray("subtasks") ?: return
                for (i in 0 until subs.length()) subs.getJSONObject(i).put("done", false)
                return
            }
            next = shift(next, 1)
        }
    }

    // range me koi aisa din hai jo exclude nahi hua?
    private fun activeIn(item: JSONObject, start: String, end: String, from: String, to: String): Boolean {
        val skip = dates(item, "excluded")
        if (skip.isEmpty()) return true
        var d = if (from > start) from else start
        val last = if (to.isNotEmpty() && to < end) to else end
        while (d <= last) {
            if (d !in skip) return true
            d = shift(d, 1)
        }
        return false
    }

    // App me banaye filters me se jo aaj My Tasks tile me dikhne hain
    fun choices(): List<JSONObject> {
        val saved = JSONObject(TaskStore.snapshot(activity.applicationContext) ?: "{}")
            .optJSONArray("saved") ?: return emptyList()
        val weekday = "${Calendar.getInstance().get(Calendar.DAY_OF_WEEK) - 1}"
        return (0 until saved.length()).map { saved.getJSONObject(it) }
            .filter { it.optBoolean("tile") && weekday in it.optJSONArray("days").strings() }
    }

    // Saved filter ko main filter wale roop me badlo
    private fun tileFilter(): JSONObject? {
        if (editable) return null
        val id = TaskStore.tileFilter(activity.applicationContext)
        val chosen = choices().firstOrNull { it.optString("id") == id } ?: return null
        val f = JSONObject(chosen.getJSONObject("filter").toString())
        when (f.optString("mode")) {
            "today" -> f.put("autoToday", true)
            "days" -> f.put("autoToday", false).put("span", "days")
            "all" -> f.put("autoToday", false).put("from", "").put("to", "")
            else -> f.put("autoToday", false)
        }
        return f.put("name", chosen.optString("name"))
    }

    // Filter ke hisaab se list banao; return = filter ka naam
    fun render(): String {
        box.removeAllViews()
        shown = 0
        val context = activity.applicationContext
        val raw = TaskStore.snapshot(context)
        val snap = JSONObject(raw ?: "{}")
        val f = tileFilter() ?: snap.optJSONObject("filter") ?: JSONObject()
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
        val heading = f.str("name").ifEmpty { "Tasks" } + " · " + when {
            noDate -> "No date"
            from.isEmpty() && to.isEmpty() -> "All dates"
            f.str("span") == "days" -> "Next ${f.optInt("days", 1)} days"
            from == today && to == today -> "Today"
            from == to -> from
            else -> "$from → $to"
        }

        // Tile se add hue (abhi app tak na pahunche) tasks bhi dikhao
        val items = mutableListOf<JSONObject>()
        val quick = JSONArray(QuickTasks.all(context))
        val saved = snap.optJSONArray("items") ?: JSONArray()
        val have = (0 until saved.length()).map { saved.getJSONObject(it).getLong("id") }.toSet()
        for (i in quick.length() - 1 downTo 0) {
            val o = quick.getJSONObject(i)
            if (o.getLong("id") !in have) items.add(o)
        }
        for (i in 0 until saved.length()) items.add(saved.getJSONObject(i))

        val edits = JSONObject(TaskStore.edits(context))
        val ticks = JSONObject(TaskStore.ticks(context))
        val allPris = QuickTasks.priorities(context)
        val order = edits.optJSONObject("order")?.optJSONArray("ids")
        val ordered = if (order == null) items else sortByIds(items, order)
        val allIds = ordered.map { it.getLong("id") }
        val visible = mutableListOf<Pair<JSONObject, String>>()
        for (item in ordered) {
            val id = item.getLong("id")
            applyEdits(item, edits)
            rollRepeat(item)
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
            if (undated && !noDate && !f.optBoolean("undated", true)) continue
            if (!undated) {
                if (noDate) continue
                if (!activeIn(item, start, end, from, to)) continue
                if (!done && end < today) continue // app ise archive me daalti hai
                if (from.isNotEmpty() && end < from) continue
                if (to.isNotEmpty() && start > to) continue
                if (!f.optBoolean("multi", true) && start != end && to.isNotEmpty() && end > to) continue
            }

            visible.add(item to dot(item.str("priority"), allPris))
        }

        shown = visible.size
        val ids = visible.map { it.first.getLong("id") }
        visible.forEachIndexed { i, (item, mark) ->
            val id = ids[i]
            val move: (Int) -> Unit = { step ->
                val next = swapped(allIds, id, ids[i + step])
                if (TaskStore.reorder(activity.applicationContext, next)) render() else failed()
            }
            addRow(item, id, item.optBoolean("done"), item.str("deadline"), mark,
                arrows(i, ids.size, move))
        }

        if (shown == 0) {
            box.addView(TextView(activity).apply {
                text = if (raw == null) "DayStack app ek baar kholo" else "Is filter me koi task nahi"
                setPadding(0, pad, 0, pad)
            })
        }
        onChange()
        return heading
    }

    private fun small(label: String, onClick: () -> Unit) = Button(activity).apply {
        text = label
        minWidth = 0
        minimumWidth = 0
        setOnClickListener { onClick() }
    }

    private fun swapped(all: List<Long>, a: Long, b: Long): JSONArray =
        JSONArray(all.map { if (it == a) b else if (it == b) a else it })

    // Reorder mode me upar/niche ke button
    private fun arrows(i: Int, count: Int, move: (Int) -> Unit): List<Button> =
        if (!reorder) emptyList() else listOf(
            small("▲") { move(-1) }.apply { isEnabled = i > 0 },
            small("▼") { move(1) }.apply { isEnabled = i < count - 1 })

    private fun addRow(item: JSONObject, id: Long, done: Boolean, dead: String, dot: String,
                       moves: List<Button>) {
        val check = CheckBox(activity).apply {
            text = dot + item.str("text")
            tag = Triple(dot + item.str("text"), dead, dates(item, "excluded"))
            textSize = 17f
            setTypeface(typeface, Typeface.BOLD)
            isChecked = done
            setPadding(paddingLeft, pad / 2, 0, pad / 2)
        }
        strike(check, done)
        val size = (44 * activity.resources.displayMetrics.density).toInt()
        box.addView(LinearLayout(activity).apply {
            addView(check, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            if (editable) {
                addView(small("✎") { editDialog(item) }, LinearLayout.LayoutParams(size, size))
                addView(small("＋") { subDialog(id) }, LinearLayout.LayoutParams(size, size))
            }
            moves.forEach { addView(it, LinearLayout.LayoutParams(size, size)) }
        })

        val arr = item.optJSONArray("subtasks") ?: JSONArray()
        val subIds = (0 until arr.length()).map { arr.getJSONObject(it).getLong("id") }
        val subChecks = (0 until arr.length()).map { n ->
            val s = arr.getJSONObject(n)
            val c = CheckBox(activity).apply {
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
            val move: (Int) -> Unit = { step ->
                val next = swapped(subIds, subIds[n], subIds[n + step])
                if (TaskStore.reorderSubs(activity.applicationContext, id, next)) render() else failed()
            }
            box.addView(LinearLayout(activity).apply {
                addView(c, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
                arrows(n, subIds.size, move).forEach { addView(it, LinearLayout.LayoutParams(size, size)) }
            }, lp)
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
            val ok = TaskStore.tick(activity.applicationContext, key, on)
            if (!ok) failed()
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
    }

    private fun failed() = Toast.makeText(activity, "Save fail hua", Toast.LENGTH_LONG).show()

    private fun field(hintText: String, value: String) = EditText(activity).apply {
        hint = hintText
        inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE or
                InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
        setText(value)
    }

    private fun subDialog(id: Long) {
        val input = field("Subtask likho...", "")
        AlertDialog.Builder(activity)
            .setTitle("Sub task add karo")
            .setView(input)
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Add") { _, _ ->
                val text = input.text.toString().trim()
                if (text.isNotEmpty()) {
                    if (TaskStore.addSub(activity.applicationContext, id, text)) render() else failed()
                }
            }
            .show()
    }

    // value[0] = chuni hui date, khali = koi date nahi
    private fun dateRow(label: String, value: Array<String>): LinearLayout {
        fun caption() = if (value[0].isEmpty()) label else "$label: ${value[0]}"
        val pick = Button(activity).apply { text = caption() }
        pick.setOnClickListener {
            val cal = Calendar.getInstance()
            runCatching { day.parse(value[0]) }.getOrNull()?.let { cal.time = it }
            val dialog = DatePickerDialog(activity, { _, y, m, d ->
                value[0] = String.format(Locale.US, "%04d-%02d-%02d", y, m + 1, d)
                pick.text = caption()
            }, cal.get(Calendar.YEAR), cal.get(Calendar.MONTH), cal.get(Calendar.DAY_OF_MONTH))
            dialog.datePicker.minDate = System.currentTimeMillis() - 1000
            dialog.show()
        }
        val clear = small("✕") {
            value[0] = ""
            pick.text = caption()
        }
        return LinearLayout(activity).apply {
            addView(pick, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            addView(clear)
        }
    }

    private fun editDialog(item: JSONObject) {
        val name = field("Task ka naam", item.str("text"))
        val date = arrayOf(item.str("taskDate"))
        val dead = arrayOf(item.str("deadline"))
        val current = item.str("priority")
        var pris = QuickTasks.priorities(activity.applicationContext)
        if (pris.none { it.first == current }) pris = pris + (current to current.ifEmpty { "—" })
        val spinner = Spinner(activity)
        spinner.adapter = ArrayAdapter(activity, android.R.layout.simple_spinner_dropdown_item,
            pris.map { it.second })
        spinner.setSelection(pris.indexOfFirst { it.first == current })

        val form = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, 0, pad, 0)
            addView(name)
            addView(spinner)
            addView(dateRow("📅 Task Date", date))
            addView(dateRow("⏰ Deadline", dead))
        }
        AlertDialog.Builder(activity)
            .setTitle("Task badlo")
            .setView(ScrollView(activity).apply { addView(form) })
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Save") { _, _ ->
                // Sirf jo badla wahi save karo
                val patch = JSONObject()
                val text = name.text.toString().trim()
                if (text.isNotEmpty() && text != item.str("text")) patch.put("text", text)
                val pri = pris[spinner.selectedItemPosition.coerceAtLeast(0)].first
                if (pri != current) patch.put("priority", pri)
                for ((key, value) in listOf("taskDate" to date[0], "deadline" to dead[0])) {
                    if (value != item.str(key)) patch.put(key, value.ifEmpty { JSONObject.NULL })
                }
                if (patch.length() > 0) {
                    if (TaskStore.edit(activity.applicationContext, item.getLong("id"), patch)) render()
                    else failed()
                }
            }
            .show()
    }
}