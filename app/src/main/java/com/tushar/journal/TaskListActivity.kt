package com.tushar.journal

import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.view.Window
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.Spinner
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import androidx.appcompat.app.AppCompatActivity

class TaskListActivity : AppCompatActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        supportRequestWindowFeature(Window.FEATURE_NO_TITLE)
        super.onCreate(savedInstanceState)
        val pad = (16 * resources.displayMetrics.density).toInt()
        val list = TaskListView(this, editable = false)
        list.render()

        // App me banaye filters ka drop-down; chuna hua agli baar bhi rahega
        val choices = list.choices()
        val ids = listOf("") + choices.map { it.optString("id") }
        val spinner = Spinner(this)
        spinner.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item,
            listOf("Main filter") + choices.map { it.optString("name") })
        spinner.setSelection(ids.indexOf(TaskStore.tileFilter(applicationContext)).coerceAtLeast(0))
        var picked = spinner.selectedItemPosition
        spinner.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                if (position == picked) return
                picked = position
                TaskStore.setTileFilter(applicationContext, ids[position])
                list.render()
            }
            override fun onNothingSelected(parent: AdapterView<*>?) {}
        }

        val close = Button(this).apply { text = "Close" }
        close.setOnClickListener { finish() }

        val order = Button(this).apply { text = "↕ Reorder" }
        order.setOnClickListener {
            list.reorder = !list.reorder
            order.text = if (list.reorder) "✔ Done" else "↕ Reorder"
            list.render()
        }

        val buttons = LinearLayout(this).apply {
            addView(order, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            addView(close, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        }

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
            addView(spinner)
            addView(ScrollView(context).apply { addView(list.box) },
                LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
            addView(buttons)
        }
        setContentView(root)
        val height = if (list.shown > 7 || choices.isNotEmpty()) (resources.displayMetrics.heightPixels * 0.7).toInt()
        else ViewGroup.LayoutParams.WRAP_CONTENT
        window.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, height)
    }
}
