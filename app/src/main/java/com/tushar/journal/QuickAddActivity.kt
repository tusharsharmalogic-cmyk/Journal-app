package com.tushar.journal

import android.os.Bundle
import android.text.InputType
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity

class QuickAddActivity : AppCompatActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        title = "Quick Task"
        val pad = (20 * resources.displayMetrics.density).toInt()

        val input = EditText(this).apply {
            id = android.R.id.edit
            hint = "Task likho..."
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE or
                    InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            minLines = 2
        }

        val priorities = listOf("low" to "Low", "medium" to "Medium", "high" to "High")
        val group = RadioGroup(this).apply { orientation = RadioGroup.HORIZONTAL }
        priorities.forEachIndexed { index, p ->
            group.addView(RadioButton(this).apply {
                id = index + 1
                text = p.second
            })
        }
        group.check(2)

        val save = Button(this).apply { text = "Save" }
        save.setOnClickListener {
            val text = input.text.toString().trim()
            val priority = priorities[(group.checkedRadioButtonId - 1).coerceIn(0, 2)].first
            if (text.isEmpty()) {
                input.error = "Kuch likho pehle"
            } else if (QuickTasks.add(applicationContext, text, priority)) {
                Toast.makeText(this, "Task saved", Toast.LENGTH_SHORT).show()
                finish()
            } else {
                Toast.makeText(this, "Save fail hua", Toast.LENGTH_LONG).show()
            }
        }

        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
            addView(input)
            addView(group)
            addView(save)
        }
        setContentView(box)
        window.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE)
        input.requestFocus()
    }
}
