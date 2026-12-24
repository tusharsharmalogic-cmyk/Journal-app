package com.tushar.journal

import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.Executors
import kotlin.concurrent.thread

/**
 * App ke andar chalne wala chhota server (pehle ye kaam Termux ka j.py karta tha).
 * Wahi localhost:5001 URL aur wahi files, taaki UI aur custom modules bina badle chalein.
 */
object LocalServer {
    private const val PORT = 5001
    private val DIR = File("/storage/emulated/0/Journal")
    private val EXPORT_DIR = File("/storage/emulated/0")
    private const val NO_DRIVE = "Drive upload abhi set nahi hai"

    private var socket: ServerSocket? = null
    private val pool = Executors.newFixedThreadPool(4)

    private class Reply(val code: Int, val body: String, val type: String = "application/json")
    private class HttpError(val code: Int, message: String) : Exception(message)

    @Synchronized
    fun start(): Boolean {
        if (socket?.isClosed == false) return true
        val s = try {
            ServerSocket(PORT, 50, InetAddress.getByName("127.0.0.1"))
        } catch (e: Exception) {
            return false
        }
        socket = s
        thread(isDaemon = true) {
            while (!s.isClosed) {
                try {
                    val c = s.accept()
                    pool.execute { handle(c) }
                } catch (_: Exception) {
                }
            }
        }
        return true
    }

    private fun handle(c: Socket) {
        try {
            c.use {
                it.soTimeout = 15000
                val input = BufferedInputStream(it.getInputStream())
                val first = readLine(input).split(" ")
                if (first.size < 2) return
                val headers = HashMap<String, String>()
                while (true) {
                    val line = readLine(input)
                    if (line.isEmpty()) break
                    val i = line.indexOf(':')
                    if (i > 0) headers[line.substring(0, i).trim().lowercase()] = line.substring(i + 1).trim()
                }
                val bytes = ByteArray(headers["content-length"]?.toIntOrNull() ?: 0)
                var got = 0
                while (got < bytes.size) {
                    val n = input.read(bytes, got, bytes.size - got)
                    if (n < 0) return
                    got += n
                }
                val method = first[0]
                // Sirf app (file:// = "null") aur apne modules; bahar ki websites nahi
                val origin = headers["origin"]
                val allowed = origin == null || origin == "null" || origin.startsWith("file:") ||
                    origin == "http://localhost:$PORT" || origin == "http://127.0.0.1:$PORT"
                val reply = when {
                    !allowed -> Reply(403, "{\"error\":\"forbidden\"}")
                    method == "OPTIONS" -> Reply(204, "")
                    else -> try {
                        route(method, first[1], String(bytes, Charsets.UTF_8))
                    } catch (e: HttpError) {
                        error(e.code, e.message)
                    } catch (e: Exception) {
                        error(500, e.message ?: e.toString())
                    }
                }
                val out = reply.body.toByteArray(Charsets.UTF_8)
                val head = StringBuilder("HTTP/1.1 ${reply.code} OK\r\n")
                    .append("Content-Type: ${reply.type}; charset=utf-8\r\n")
                    .append("Content-Length: ${out.size}\r\n")
                    .append("Cache-Control: no-store\r\n")
                    .append("Connection: close\r\n")
                if (allowed && origin != null) {
                    head.append("Access-Control-Allow-Origin: $origin\r\n")
                        .append("Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS\r\n")
                        .append("Access-Control-Allow-Headers: Content-Type\r\n")
                }
                val os = it.getOutputStream()
                os.write(head.append("\r\n").toString().toByteArray())
                os.write(out)
                os.flush()
            }
        } catch (_: Exception) {
        }
    }

    private fun readLine(input: InputStream): String {
        val b = java.io.ByteArrayOutputStream()
        while (true) {
            val x = input.read()
            if (x < 0 || x == '\n'.code) break
            if (x != '\r'.code) b.write(x)
        }
        return b.toString("UTF-8")
    }

    // ---------- helpers ----------
    private fun json(vararg p: Pair<String, Any?>): Reply {
        val o = JSONObject()
        p.forEach { o.put(it.first, it.second ?: JSONObject.NULL) }
        return Reply(200, o.toString())
    }

    private fun error(code: Int, msg: String?) =
        Reply(code, JSONObject().put("error", msg).put("status", "error").put("msg", msg).toString())

    private fun pretty(v: Any): String = when (v) {
        is JSONObject -> v.toString(2)
        is JSONArray -> v.toString(2)
        else -> v.toString()
    }.replace("\\/", "/")

    private fun read(f: File): Any? =
        if (f.exists()) JSONTokener(f.readText()).nextValue() else null

    // Pehle tmp file, phir rename: beech me app band ho to purani file kharab nahi hoti
    @Synchronized
    private fun write(f: File, text: String) {
        f.parentFile?.mkdirs()
        val tmp = File(f.path + ".tmp")
        FileOutputStream(tmp).use {
            it.write(text.toByteArray(Charsets.UTF_8))
            it.fd.sync()
        }
        if (!tmp.renameTo(f)) throw Exception("Save fail: ${f.name}")
    }

    private fun now(pattern: String = "yyyy-MM-dd'T'HH:mm:ss"): String =
        SimpleDateFormat(pattern, Locale.US).format(Date())

    private fun safe(s: String, extra: String, max: Int = 200): String {
        val out = StringBuilder()
        var i = 0
        var n = 0
        while (i < s.length && n < max) {
            val cp = s.codePointAt(i)
            if (Character.isLetterOrDigit(cp) || extra.indexOf(cp.toChar()) >= 0) out.appendCodePoint(cp)
            else out.append('_')
            i += Character.charCount(cp)
            n++
        }
        return out.toString()
    }

    private fun entryName(e: JSONObject, ext: String): String {
        val slug = safe(e.optString("title", "entry"), "", 40).lowercase()
        val date = e.optString("date", now()).take(10)
        val id = e.optString("id", "unknown").take(8)
        return "${date}_${slug}_$id.$ext".replace("/", "_")
    }

    private fun plainName(name: String): String {
        if (name.isEmpty() || name.contains('/') || name.contains("..")) throw HttpError(400, "Invalid filename")
        return name
    }

    private fun drive() = JSONObject().put("status", "skipped").put("msg", NO_DRIVE)

    // ---------- routes ----------
    private fun route(method: String, target: String, body: String): Reply {
        val path = target.substringBefore('?')
        val query = target.substringAfter('?', "")
        val seg = path.trim('/').split('/').map { URLDecoder.decode(it.replace("+", "%2B"), "UTF-8") }
        val req = if (body.isBlank()) JSONObject() else JSONObject(body)
        val post = method == "POST"

        if (path == "/ping") return json("status" to "ok")
        if (seg[0] == "kv") return kv(method, seg, req)
        if (seg[0] == "modules") return modules(method, seg, req)
        if (seg[0] == "screentime") return screenTime(seg.getOrElse(1) { "" }, query, req)

        return when (path) {
            "/config" -> json("status" to "ok", "journal_dir" to DIR.path,
                "rclone_remote" to "", "rclone_enabled" to false)
            "/check_rclone" -> json("available" to false, "remotes" to JSONArray())
            "/drive_status" -> json("status" to "disabled", "files" to JSONArray())
            "/sync" -> json("status" to "skipped", "msg" to NO_DRIVE)

            "/entries" -> store("entries.json", "entries", post, req, JSONArray())
            "/eras" -> store("eras.json", "eras", post, req, JSONArray())
            "/settings" -> store("settings.json", "settings", post, req, JSONObject.NULL)
            "/braindump" -> store("braindump.json", "items", post, req, JSONArray())
            "/braindump_priorities" -> store("braindump_priorities.json", "priorities", post, req, JSONArray())
            "/braindump_categories" -> store("braindump_categories.json", "categories", post, req, defaultCategories())
            "/draft" -> if (post && req.isNull("draft")) {
                File(DIR, "draft.json").delete()
                json("status" to "ok")
            } else store("draft.json", "draft", post, req, JSONObject.NULL)

            "/save" -> {
                val e = req.optJSONObject("entry") ?: throw HttpError(400, "Entry data nahi mila!")
                val fmt = if (req.optString("fmt") == "txt") "txt" else "json"
                val f = File(DIR, entryName(e, fmt))
                write(f, if (fmt == "json") pretty(e) else entryText(e))
                json("status" to "ok", "filepath" to f.path, "filename" to f.name, "rclone" to drive())
            }
            "/save_all" -> {
                val list = req.optJSONArray("entries")
                if (list == null || list.length() == 0) throw HttpError(400, "Entries nahi mili!")
                val f = File(DIR, "journal_all_${now("yyyy-MM-dd_HH-mm")}.json")
                write(f, pretty(list))
                json("status" to "ok", "filepath" to f.path, "filename" to f.name,
                    "count" to list.length(), "rclone" to drive())
            }
            "/upload_entry" -> {
                val e = req.optJSONObject("entry") ?: throw HttpError(400, "Entry nahi mili!")
                val name = entryName(e, "json")
                write(File(DIR, name), pretty(e))
                json("status" to "error", "msg" to NO_DRIVE, "filename" to name, "entry_id" to e.opt("id"))
            }
            "/upload_bulk" -> {
                val list = req.optJSONArray("entries") ?: throw HttpError(400, "Entries nahi mili!")
                val results = JSONArray()
                for (i in 0 until list.length()) {
                    val e = list.getJSONObject(i)
                    val name = entryName(e, "json")
                    write(File(DIR, name), pretty(e))
                    results.put(JSONObject().put("entry_id", e.opt("id")).put("filename", name)
                        .put("status", "error").put("msg", NO_DRIVE))
                }
                json("status" to "ok", "results" to results, "success" to 0, "total" to list.length())
            }
            "/list" -> {
                val files = JSONArray()
                DIR.listFiles().orEmpty()
                    .filter { it.name.endsWith(".json") || it.name.endsWith(".txt") }
                    .sortedByDescending { it.name }
                    .forEach { files.put(fileInfo(it)) }
                json("files" to files, "dir" to DIR.path)
            }
            "/export_entries" -> exportEntries(req)
            "/export_questions" -> {
                val content = req.optString("content")
                if (content.isEmpty()) throw HttpError(400, "Content khali hai!")
                var name = req.optString("filename", "questions.json")
                    .replace(Regex("[^A-Za-z0-9_.-]+"), "_").trim('.', '_').ifEmpty { "questions" }
                if (!name.lowercase().endsWith(".json")) name += ".json"
                val f = File(EXPORT_DIR, name)
                write(f, content)
                json("status" to "ok", "path" to f.path, "filename" to name)
            }
            else -> throw HttpError(404, "Not found")
        }
    }

    private fun store(file: String, key: String, post: Boolean, req: JSONObject, empty: Any): Reply {
        val f = File(DIR, file)
        if (!post) return json("status" to "ok", key to (read(f) ?: empty))
        val v = req.opt(key) ?: throw HttpError(400, "$key nahi mila")
        write(f, pretty(v))
        return json("status" to "ok", "count" to ((v as? JSONArray)?.length() ?: 0), "rclone" to drive())
    }

    private fun defaultCategories() = JSONArray().also { a ->
        listOf("video" to "📹 Video dekhni hai", "idea" to "💡 Idea", "kaam" to "✅ Kaam karna hai",
            "padhai" to "📚 Padhai related", "baad" to "⏳ Exam ke baad", "other" to "🗂 Other")
            .forEach { a.put(JSONObject().put("id", it.first).put("label", it.second)) }
    }

    private fun fileInfo(f: File) = JSONObject().put("filename", f.name).put("size", f.length())
        .put("modified", SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).format(Date(f.lastModified())))

    private fun exportEntries(req: JSONObject): Reply {
        val list = req.optJSONArray("entries")
        if (list == null || list.length() == 0) throw HttpError(400, "Entries nahi mili!")
        val used = HashSet<String>()
        val saved = JSONArray()
        for (i in 0 until list.length()) {
            val e = list.getJSONObject(i)
            val base = e.optString("title", "entry").trim()
                .replace(Regex("[\\\\/:*?\"<>|\\r\\n\\t]+"), "_").trim(' ', '.').take(80).ifEmpty { "entry" }
            var name = "$base.json"
            val date = e.optString("date").take(10)
            if (name.lowercase() in used && date.isNotEmpty()) name = "${base}_$date.json"
            var n = 2
            while (name.lowercase() in used) name = "${base}_${n++}.json"
            used.add(name.lowercase())
            write(File(EXPORT_DIR, name), pretty(e))
            saved.put(name)
        }
        return json("status" to "ok", "count" to saved.length(), "files" to saved, "dir" to "/sdcard/")
    }

    private fun entryText(e: JSONObject): String {
        val iso = e.optString("date", now())
        val date = try {
            val p = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US)
            if (iso.endsWith("Z")) p.timeZone = TimeZone.getTimeZone("UTC")
            val out = SimpleDateFormat("EEEE, MMMM dd, yyyy 'at' hh:mm:ss a", Locale.US)
            out.timeZone = p.timeZone
            out.format(p.parse(iso)!!)
        } catch (_: Exception) {
            iso
        }
        fun text(k: String, d: String) = if (e.isNull(k)) d else e.optString(k).ifEmpty { d }
        val tags = e.optJSONArray("tags")
        val secs = e.optInt("writingTime")
        val out = StringBuilder()
            .append("TITLE: ${text("title", "Untitled")}\n")
            .append("DATE: $date\n")
            .append("DATE_ISO: $iso\n")
            .append("MOOD: ${text("mood", "Not set")}\n")
            .append("CATEGORY: ${text("category", "None")}\n")
            .append("TAGS: ")
            .append(if (tags == null || tags.length() == 0) "None"
                else (0 until tags.length()).joinToString(" ") { "#" + tags.getString(it) })
            .append("\nWORDS: ${e.optInt("wordCount")}\n")
            .append("WRITING TIME: %02d:%02d\n".format(Locale.US, secs / 60, secs % 60))
        val cq = e.optJSONObject("cqAnswers")
        if (cq != null && cq.length() > 0) {
            out.append("\n--- CUSTOM QUESTIONS ---\n")
            cq.keys().forEach { q ->
                val a = if (cq.isNull(q)) "" else cq.optString(q)
                if (a.isNotEmpty()) out.append("Q: $q\nA: $a\n")
            }
        }
        out.append("\n--- ENTRY ---\n").append(text("text", "")).append('\n')
        return out.append('\n').append("=".repeat(60)).append('\n').toString()
    }

    // ---------- key-value store (drafts + custom modules) ----------
    private fun kv(method: String, seg: List<String>, req: JSONObject): Reply {
        val app = safe(seg.getOrElse(1) { "" }, "-_")
        val dir = File(DIR, "kv_store/$app")
        if (seg.size < 3) {
            val data = JSONObject()
            dir.listFiles().orEmpty().filter { it.name.endsWith(".json") }.forEach { f ->
                try {
                    val d = read(f) as JSONObject
                    data.put(d.optString("key", f.name.dropLast(5)), d.opt("value"))
                } catch (_: Exception) {
                }
            }
            return json("status" to "ok", "data" to data)
        }
        val key = safe(seg[2], "-_")
        val f = File(dir, "$key.json")
        return when (method) {
            "POST" -> {
                if (!req.has("value")) throw HttpError(400, "value nahi mila!")
                write(f, pretty(JSONObject().put("app", app).put("key", key)
                    .put("value", req.get("value")).put("updated", now())))
                json("status" to "ok")
            }
            "DELETE" -> {
                f.delete()
                json("status" to "ok")
            }
            else -> json("status" to "ok", "value" to (read(f) as JSONObject?)?.opt("value"))
        }
    }

    // ---------- custom HTML modules ----------
    private fun modules(method: String, seg: List<String>, req: JSONObject): Reply {
        val dir = File(DIR, "modules").apply { mkdirs() }
        val metaFile = File(dir, "modules_meta.json")
        fun meta() = read(metaFile) as JSONObject? ?: JSONObject()
        fun htmlName(n: String) =
            safe(if (n.endsWith(".html")) n else "$n.html", "._- ")

        return when (seg.getOrElse(1) { "" }) {
            "list" -> {
                val files = JSONArray()
                dir.listFiles().orEmpty().filter { it.name.endsWith(".html") }.sortedBy { it.name }
                    .forEach { files.put(fileInfo(it).put("name", it.name.dropLast(5))) }
                json("status" to "ok", "files" to files, "dir" to dir.path)
            }
            "save" -> {
                val n = req.optString("filename").trim()
                if (n.isEmpty()) throw HttpError(400, "Filename nahi diya!")
                val f = File(dir, htmlName(n))
                write(f, req.optString("content"))
                json("status" to "ok", "filename" to f.name, "filepath" to f.path, "rclone" to drive())
            }
            "meta" -> if (method == "POST") {
                val key = req.optString("key").trim()
                if (key.isEmpty()) throw HttpError(400, "key nahi diya")
                val m = meta()
                val item = m.optJSONObject(key) ?: JSONObject()
                for (k in listOf("icon", "color", "desc")) if (req.has(k)) item.put(k, req.get(k))
                write(metaFile, m.put(key, item).toString())
                json("status" to "ok")
            } else json("status" to "ok", "meta" to meta())
            "rename" -> {
                val old = plainName(req.optString("old").trim())
                val new = req.optString("new").trim()
                if (new.isEmpty()) throw HttpError(400, "old/new naam chahiye")
                val from = File(dir, if (old.endsWith(".html")) old else "$old.html")
                val to = File(dir, htmlName(new))
                if (!from.exists()) throw HttpError(404, "File nahi mili")
                if (to.exists()) throw HttpError(400, "Yeh naam pehle se exist karta hai")
                if (!from.renameTo(to)) throw Exception("Rename fail")
                val m = meta()
                m.optJSONObject(from.name.dropLast(5))?.let {
                    m.remove(from.name.dropLast(5))
                    write(metaFile, m.put(to.name.dropLast(5), it).toString())
                }
                json("status" to "ok", "new_filename" to to.name)
            }
            "delete" -> {
                val f = File(dir, plainName(req.optString("filename").trim()))
                if (!f.exists()) throw HttpError(404, "File nahi mili!")
                f.delete()
                json("status" to "ok", "deleted" to f.name)
            }
            "file" -> {
                val f = File(dir, plainName(seg.getOrElse(2) { "" }))
                if (!f.exists()) throw HttpError(404, "File not found")
                try {
                    val m = meta()
                    val key = f.name.removeSuffix(".html")
                    val item = m.optJSONObject(key) ?: JSONObject()
                    write(metaFile, m.put(key, item.put("last_opened", now())).toString())
                } catch (_: Exception) {
                }
                Reply(200, f.readText(), "text/html")
            }
            else -> throw HttpError(404, "Not found")
        }
    }

    // ---------- screen time: har 7 din ka ek JSON ----------
    private val dateRe = Regex("\\d{4}-\\d{2}-\\d{2}")
    private val blockRe = Regex("screentime_\\d{4}-\\d{2}-\\d{2}_to_\\d{4}-\\d{2}-\\d{2}\\.json")

    private fun dayNumber(s: String): Long {
        val p = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        p.timeZone = TimeZone.getTimeZone("UTC")
        return p.parse(s)!!.time / 86400000L
    }

    private fun dayString(n: Long): String {
        val p = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        p.timeZone = TimeZone.getTimeZone("UTC")
        return p.format(Date(n * 86400000L))
    }

    private fun blockName(date: String, anchor: String): Pair<String, String> {
        val a = dayNumber(anchor)
        val start = a + Math.floorDiv((dayNumber(date) - a).toInt(), 7) * 7L
        return dayString(start) to dayString(start + 6)
    }

    @Synchronized
    private fun screenTime(action: String, query: String, req: JSONObject): Reply {
        val dir = File(DIR, "screentime").apply { mkdirs() }
        val metaFile = File(dir, "meta.json")
        var anchor = (read(metaFile) as JSONObject?)?.optString("anchor")?.takeIf { dateRe.matches(it) }
        fun file(se: Pair<String, String>) = File(dir, "screentime_${se.first}_to_${se.second}.json")

        return when (action) {
            "sync" -> {
                val days = req.optJSONObject("days") ?: throw HttpError(400, "days nahi mile")
                val valid = days.keys().asSequence()
                    .filter { dateRe.matches(it) && days.optJSONObject(it) != null }.toList().sorted()
                if (valid.isEmpty()) throw HttpError(400, "valid days nahi mile")
                val a = anchor ?: valid.first().also { write(metaFile, JSONObject().put("anchor", it).toString()) }
                val saved = JSONArray()
                var updated = 0
                for ((se, keys) in valid.groupBy { blockName(it, a) }) {
                    val f = file(se)
                    val blk = read(f) as JSONObject?
                        ?: JSONObject().put("start", se.first).put("end", se.second).put("days", JSONObject())
                    val old = blk.getJSONObject("days")
                    var changed = false
                    for (k in keys) {
                        val v = days.getJSONObject(k)
                        val o = old.optJSONObject(k)
                        // purana data kabhi ghatao mat
                        if (o == null || (v.optDouble("total", 0.0) >= o.optDouble("total", 0.0) &&
                                o.toString() != v.toString())) {
                            old.put(k, v)
                            changed = true
                            updated++
                        }
                    }
                    if (changed) {
                        val sorted = JSONObject()
                        old.keys().asSequence().toList().sorted().forEach { sorted.put(it, old.get(it)) }
                        write(f, blk.put("days", sorted).put("updated", now()).toString())
                        saved.put(f.name)
                    }
                }
                json("status" to "ok", "updated_days" to updated, "files" to saved)
            }
            "index" -> {
                val rows = mutableListOf<JSONObject>()
                dir.listFiles().orEmpty().filter { blockRe.matches(it.name) }.forEach { f ->
                    val d = try { (read(f) as JSONObject).optJSONObject("days") } catch (_: Exception) { null }
                    d?.keys()?.forEach { k ->
                        rows.add(JSONObject().put("date", k)
                            .put("total", d.getJSONObject(k).opt("total") ?: 0).put("file", f.name))
                    }
                }
                rows.sortBy { it.getString("date") }
                json("status" to "ok", "days" to JSONArray(rows), "dir" to dir.path)
            }
            "day" -> {
                val date = query.substringAfter("date=", "").substringBefore('&')
                if (!dateRe.matches(date)) throw HttpError(400, "date galat")
                val a = anchor
                val day = if (a == null) null
                else (read(file(blockName(date, a))) as JSONObject?)?.optJSONObject("days")?.optJSONObject(date)
                json("status" to "ok", "day" to day)
            }
            else -> throw HttpError(404, "Not found")
        }
    }
}