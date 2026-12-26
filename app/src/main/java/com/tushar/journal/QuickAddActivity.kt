package com.tushar.journal

import android.app.DatePickerDialog
import android.os.Bundle
import android.text.InputType
import android.view.View
import android.view.inputmethod.InputMethodManager
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import java.util.Calendar
import java.util.Locale

class QuickAddActivity : AppCompatActivity() {

    private var taskDate: String? = null
    private var deadline: String? = null
    private var count = 0

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        title = "Quick Task"
        // Sirf Close (ya back) se band ho, bahar tap se nahi
        setFinishOnTouchOutside(false)
        val pad = (20 * resources.displayMetrics.density).toInt()

        val input = EditText(this).apply {
            id = android.R.id.edit
            hint = "Task likho..."
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE or
                    InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            minLines = 2
        }

        val saved = QuickTasks.categories(applicationContext)
        val categories = if (saved.isEmpty()) listOf("" to "Uncategorized") else saved
        val spinner = Spinner(this)
        spinner.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item,
            categories.map { it.second })
        val last = QuickTasks.lastCategory(applicationContext)
        spinner.setSelection(categories.indexOfFirst { it.first == last }.coerceAtLeast(0))

        val priorities = QuickTasks.priorities(applicationContext)
        val prioritySpinner = Spinner(this)
        prioritySpinner.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item,
            priorities.map { it.second })
        prioritySpinner.setSelection(priorities.indexOfFirst { it.first == "medium" }.coerceAtLeast(0))

        // Niche app ke filter wali list, collapsible bar me (default band)
        val list = TaskListView(this, editable = true)
        list.box.visibility = View.GONE
        val bar = Button(this).apply { isAllCaps = false }
        var heading = ""
        fun label() {
            val arrow = if (list.box.visibility == View.VISIBLE) "▾" else "▸"
            bar.text = "$arrow $heading (${list.shown})"
        }
        fun refresh() {
            heading = list.render()
            label()
        }
        list.onChange = { label() }
        bar.setOnClickListener {
            val open = list.box.visibility != View.VISIBLE
            list.box.visibility = if (open) View.VISIBLE else View.GONE
            // Band se kholte waqt keyboard hata do
            if (open) getSystemService(InputMethodManager::class.java)
                .hideSoftInputFromWindow(input.windowToken, 0)
            label()
        }

        val status = TextView(this)

        val save = Button(this).apply { text = "Save" }
        save.setOnClickListener {
            val text = input.text.toString().trim()
            val priority = priorities[prioritySpinner.selectedItemPosition.coerceAtLeast(0)].first
            val category = categories[spinner.selectedItemPosition.coerceAtLeast(0)]
            if (text.isEmpty()) {
                input.error = "Kuch likho pehle"
            } else if (QuickTasks.add(applicationContext, text, priority, category, taskDate, deadline)) {
                count++
                refresh()
                status.text = "✅ $count task saved"
                input.text.clear()
                input.requestFocus()
            } else {
                Toast.makeText(this, "Save fail hua", Toast.LENGTH_LONG).show()
            }
        }

        val close = Button(this).apply { text = "Close" }
        close.setOnClickListener { finish() }

        val buttons = LinearLayout(this).apply {
            addView(close, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            addView(save, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        }

        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
            addView(input)
            addView(spinner)
            addView(prioritySpinner)
            addView(dateRow("📅 Task Date") { taskDate = it })
            addView(dateRow("⏰ Deadline") { deadline = it })
            addView(status)
            addView(buttons)
            addView(bar)
            addView(list.box)
        }
        refresh()
        setContentView(ScrollView(this).apply { addView(box) })
        window.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        window.setSoftInputMode(
            WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE or
                    WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
        )
        input.requestFocus()
    }

    private fun dateRow(label: String, onPick: (String?) -> Unit): LinearLayout {
        val pick = Button(this).apply { text = label }
        val clear = Button(this).apply { text = "✕" }
        pick.setOnClickListener {
            val now = Calendar.getInstance()
            val dialog = DatePickerDialog(this, { _, y, m, d ->
                val date = String.format(Locale.US, "%04d-%02d-%02d", y, m + 1, d)
                onPick(date)
                pick.text = "$label: $date"
            }, now.get(Calendar.YEAR), now.get(Calendar.MONTH), now.get(Calendar.DAY_OF_MONTH))
            // Purani date wala task turant archive ho jata, isliye aaj se pehle nahi
            dialog.datePicker.minDate = System.currentTimeMillis() - 1000
            dialog.show()
        }
        clear.setOnClickListener {
            onPick(null)
            pick.text = label
        }
        return LinearLayout(this).apply {
            addView(pick, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            addView(clear)
        }
    }
}
