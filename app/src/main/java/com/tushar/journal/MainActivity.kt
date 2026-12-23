package com.tushar.journal

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import org.json.JSONObject
import android.os.Bundle
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    companion object {
        private const val TERMUX_PERM = "com.termux.permission.RUN_COMMAND"
        private const val FILE_REQ = 1001
        private const val PERM_REQ = 1002
        private const val NOTIF_REQ = 1003
        private const val NOTIF_PERM = "android.permission.POST_NOTIFICATIONS"
        private const val PAGE = "file:///android_asset/journal.html"
        // Dono files APK ke assets me bundled hain -- Termux me kuch rakhna nahi padta.
        private const val START_ASSET = "start_journal.sh"
        private const val SERVER_ASSET = "j.py"
        private const val TERMUX_BASH = "/data/data/com.termux/files/usr/bin/bash"
        private const val TERMUX_HOME = "/data/data/com.termux/files/home"
    }

    private var reminderTarget: String? = null

    private fun readReminder(i: Intent?) {
        val q = i?.getStringExtra(Reminders.EXTRA_Q) ?: return
        // Recent apps se kholne par purana notification dobara na chale
        if (i.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
        reminderTarget = JSONObject()
            .put("cat", i.getStringExtra(Reminders.EXTRA_CAT) ?: "")
            .put("q", q).toString()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        readReminder(intent)
        if (reminderTarget == null) return
        if (webView.url?.startsWith(PAGE) == true) {
            webView.evaluateJavascript("window.checkReminder&&checkReminder()", null)
        } else {
            webView.loadUrl(PAGE)
        }
    }

    inner class Bridge {
        @JavascriptInterface
        fun setQuickCategories(json: String) = QuickTasks.setCategories(applicationContext, json)

        @JavascriptInterface
        fun setTaskSnapshot(json: String) = TaskStore.setSnapshot(applicationContext, json)

        @JavascriptInterface
        fun getTaskTicks(): String = TaskStore.ticks(applicationContext)

        @JavascriptInterface
        fun removeTaskTicks(json: String) = TaskStore.removeTicks(applicationContext, json)

        @JavascriptInterface
        fun dropTaskTick(id: String) = TaskStore.dropTick(applicationContext, id)

        @JavascriptInterface
        fun getQuickTasks(): String = QuickTasks.all(applicationContext)

        @JavascriptInterface
        fun removeQuickTasks(idsJson: String) = QuickTasks.remove(applicationContext, idsJson)

        @JavascriptInterface
        fun syncReminders(json: String) = Reminders.sync(applicationContext, json)

        @JavascriptInterface
        fun takeReminderTarget(): String {
            val t = reminderTarget ?: ""
            reminderTarget = null
            return t
        }

        @JavascriptInterface
        fun notificationsEnabled(): Boolean =
            NotificationManagerCompat.from(applicationContext).areNotificationsEnabled()

        @JavascriptInterface
        fun requestNotificationPermission() = runOnUiThread {
            if (NotificationManagerCompat.from(this@MainActivity).areNotificationsEnabled()) return@runOnUiThread
            val asked = getPreferences(Context.MODE_PRIVATE).getBoolean("asked_notif", false)
            if (Build.VERSION.SDK_INT >= 33 &&
                (!asked || ActivityCompat.shouldShowRequestPermissionRationale(this@MainActivity, NOTIF_PERM))) {
                getPreferences(Context.MODE_PRIVATE).edit().putBoolean("asked_notif", true).apply()
                ActivityCompat.requestPermissions(this@MainActivity, arrayOf(NOTIF_PERM), NOTIF_REQ)
            } else {
                val i = if (Build.VERSION.SDK_INT >= 26) {
                    Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
                } else {
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))
                }
                startActivity(i)
            }
        }

        @JavascriptInterface
        fun testReminder(json: String) {
            try { Reminders.show(applicationContext, JSONObject(json)) } catch (_: Exception) {}
        }

        @JavascriptInterface
        fun ensureServer() {
            startTermuxServer()
        }

        @JavascriptInterface
        fun usageAccessGranted(): Boolean = ScreenTime.hasAccess(applicationContext)

        @JavascriptInterface
        fun openUsageAccessSettings() = runOnUiThread {
            try {
                startActivity(
                    Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, Uri.parse("package:$packageName"))
                )
            } catch (_: Exception) {
                try { startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) } catch (_: Exception) {}
            }
        }

        @JavascriptInterface
        fun getUsageData(days: Int): String = try {
            ScreenTime.fetch(applicationContext, days.coerceIn(1, 10))
        } catch (e: Exception) {
            JSONObject().put("ok", false).put("error", e.toString()).toString()
        }

        @JavascriptInterface
        fun toast(msg: String) {
            runOnUiThread { Toast.makeText(this@MainActivity, msg, Toast.LENGTH_SHORT).show() }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // RUN_COMMAND runtime permission
        if (ContextCompat.checkSelfPermission(this, TERMUX_PERM) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(TERMUX_PERM), PERM_REQ)
        }

        webView = WebView(this)
        setContentView(webView)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = true
            allowContentAccess = true
            mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            cacheMode = WebSettings.LOAD_DEFAULT
        }

        @Suppress("DEPRECATION")
        webView.settings.allowUniversalAccessFromFileURLs = true

        webView.addJavascriptInterface(Bridge(), "Android")
        webView.webViewClient = WebViewClient()
        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                params: FileChooserParams?
            ): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                return try {
                    startActivityForResult(params!!.createIntent(), FILE_REQ)
                    true
                } catch (e: Exception) {
                    fileCallback = null
                    false
                }
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })

        if (savedInstanceState == null) readReminder(intent)
        webView.loadUrl(PAGE)
    }

    private fun readAsset(name: String): ByteArray? = try {
        assets.open(name).use { it.readBytes() }
    } catch (_: Exception) { null }

    private fun startTermuxServer() {
        val script = readAsset(START_ASSET)?.toString(Charsets.UTF_8)
        val server = readAsset(SERVER_ASSET)
        if (script == null || server == null) {
            runOnUiThread {
                Toast.makeText(this, "App ke assets me server files nahi mili", Toast.LENGTH_LONG).show()
            }
            return
        }
        val serverB64 = Base64.encodeToString(server, Base64.NO_WRAP)
        try {
            val intent = Intent("com.termux.RUN_COMMAND").apply {
                setClassName("com.termux", "com.termux.app.RunCommandService")
                putExtra("com.termux.RUN_COMMAND_PATH", TERMUX_BASH)
                // bash -c "<script>" start_journal <j.py base64>
                // -> script j.py khud bana deti hai (delete kar do to bhi), phir server chalati hai
                putExtra("com.termux.RUN_COMMAND_ARGUMENTS", arrayOf("-c", script, "start_journal", serverB64))
                putExtra("com.termux.RUN_COMMAND_WORKDIR", TERMUX_HOME)
                putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
            }
            if (startService(intent) == null) {
                runOnUiThread {
                    Toast.makeText(this, "Termux nahi mila — pehle Termux install karo", Toast.LENGTH_LONG).show()
                }
            }
        } catch (e: SecurityException) {
            runOnUiThread {
                Toast.makeText(
                    this,
                    "Permission nahi mili: Termux me allow-external-apps=true karo (termux.properties), Termux restart karo, aur app ko 'Run commands in Termux' permission do",
                    Toast.LENGTH_LONG
                ).show()
            }
        } catch (e: Exception) {
            runOnUiThread {
                Toast.makeText(this, "Termux start fail: ${e.message}", Toast.LENGTH_LONG).show()
            }
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == NOTIF_REQ) {
            webView.evaluateJavascript("window.renderNotifSettings&&renderNotifSettings()", null)
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == FILE_REQ) {
            val result = if (resultCode == Activity.RESULT_OK)
                WebChromeClient.FileChooserParams.parseResult(resultCode, data) else null
            fileCallback?.onReceiveValue(result)
            fileCallback = null
        } else {
            @Suppress("DEPRECATION")
            super.onActivityResult(requestCode, resultCode, data)
        }
    }

    override fun onResume() {
        super.onResume()
        webView.evaluateJavascript("window.syncQuickTasks&&syncQuickTasks()", null)
    }

    override fun onPause() {
        super.onPause()
        // App background mein jaye to pending drafts device par flush karo
        webView.evaluateJavascript("try{saveDraft();flushDrafts();}catch(e){}", null)
    }
}