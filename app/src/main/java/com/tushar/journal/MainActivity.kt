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
import android.os.Environment
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    companion object {
        private const val FILE_REQ = 1001
        private const val PERM_REQ = 1002
        private const val NOTIF_REQ = 1003
        private const val NOTIF_PERM = "android.permission.POST_NOTIFICATIONS"
        private const val PAGE = "file:///android_asset/journal.html"
        private const val STORAGE_PERM = "android.permission.WRITE_EXTERNAL_STORAGE"
    }

    private var reminderTarget: String? = null
    private var loaded = false
    private var storageDialog: AlertDialog? = null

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
        if (reminderTarget == null || !loaded) return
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
        fun setQuickPriorities(json: String) = QuickTasks.setPriorities(applicationContext, json)

        @JavascriptInterface
        fun getTaskEdits(): String = TaskStore.edits(applicationContext)

        @JavascriptInterface
        fun removeTaskEdits(json: String) = TaskStore.removeEdits(applicationContext, json)

        @JavascriptInterface
        fun dropTaskEdit(id: String) = TaskStore.dropEdit(applicationContext, id)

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
        fun getScreenBreak(): String = ScreenBreak.get(applicationContext)

        @JavascriptInterface
        fun setScreenBreak(on: Boolean, minutes: Int, message: String, reset: Int) =
            ScreenBreak.set(applicationContext, on, minutes, message, reset)

        @JavascriptInterface
        fun setScreenBreakExtras(json: String) = ScreenBreak.setExtras(applicationContext, json)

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
            startServer()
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
        fun getUsageWindow(days: Int, fromMin: Int, toMin: Int): String = try {
            ScreenTime.fetch(applicationContext, days.coerceIn(1, 10), fromMin, toMin)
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
        openPageIfAllowed()
    }

    // /sdcard/Journal me purani files bhi padhni/likhni hain, isliye poora storage access chahiye
    private fun hasStorage(): Boolean =
        if (Build.VERSION.SDK_INT >= 30) Environment.isExternalStorageManager()
        else ContextCompat.checkSelfPermission(this, STORAGE_PERM) == PackageManager.PERMISSION_GRANTED

    private fun askStorage() {
        AlertDialog.Builder(this)
            .setTitle("Storage permission")
            .setMessage("Journal ka data /sdcard/Journal me save hota hai. Agli screen par access Allow karo.")
            .setCancelable(false)
            .setPositiveButton("Allow") { _, _ ->
                if (Build.VERSION.SDK_INT >= 30) {
                    try {
                        startActivity(Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                            Uri.parse("package:$packageName")))
                    } catch (_: Exception) {
                        startActivity(Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION))
                    }
                } else {
                    ActivityCompat.requestPermissions(this, arrayOf(STORAGE_PERM), PERM_REQ)
                }
            }
            .setNegativeButton("Close") { _, _ -> finish() }
            .show()
            .also { storageDialog = it }
    }

    // Permission ke bina page load nahi karte, warna khali data purane data par save ho sakta hai
    private fun openPageIfAllowed() {
        if (loaded) return
        if (!hasStorage()) {
            if (storageDialog?.isShowing != true) askStorage()
            return
        }
        storageDialog?.dismiss()
        startServer()
        loaded = true
        webView.loadUrl(PAGE)
    }

    private fun startServer() {
        if (hasStorage() && !LocalServer.start()) {
            runOnUiThread {
                Toast.makeText(this, "Port 5001 busy hai — purana Termux server band karo", Toast.LENGTH_LONG).show()
            }
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == PERM_REQ) openPageIfAllowed()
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
        ScreenBreak.schedule(applicationContext)
        openPageIfAllowed()
        webView.evaluateJavascript("window.syncQuickTasks&&syncQuickTasks()", null)
    }

    override fun onPause() {
        super.onPause()
        // App background mein jaye to pending drafts device par flush karo
        webView.evaluateJavascript("try{saveDraft();flushDrafts();}catch(e){}", null)
    }
}