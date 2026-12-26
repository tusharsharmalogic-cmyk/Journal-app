package com.tushar.journal

import android.os.Bundle
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import androidx.appcompat.app.AppCompatActivity

class TaskListActivity : AppCompatActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pad = (16 * resources.displayMetrics.density).toInt()
        val list = TaskListView(this, editable = false)
        title = list.render()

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
            addView(ScrollView(context).apply { addView(list.box) },
                LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
            addView(buttons)
        }
        setContentView(root)
        val height = if (list.shown > 7) (resources.displayMetrics.heightPixels * 0.7).toInt()
        else ViewGroup.LayoutParams.WRAP_CONTENT
        window.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, height)
    }
}
