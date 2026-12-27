# <img src="icon.svg" width="32" alt="DayStack icon"> DayStack

📥 **Download:** [Latest release](https://github.com/tusharsharmalogic-cmyk/Journal-app/releases/latest)

Ek **offline-first Android journal** jo pehle Termux + Flask server par chalta tha, ab ek **single standalone APK** hai.
Poora UI ek WebView me load hota hai (`file:///android_asset/journal.html`) aur data `/sdcard/Journal/` me JSON files ke roop me save hota hai — koi internet ya account zaroori nahi.

> Kotlin + WebView (HTML/CSS/JS) · minSdk 24 · targetSdk 33 · AGP 8.2.2 · Kotlin 1.9.22

---

## ✨ Features

### ✏️ New Entry
- Category + Title (title zaruri), collapsible **Mood** picker
- **Per-category custom questions** — har category ke apne sawaal
- **One-by-one mode** ya **All-at-once** mode (Settings se toggle)
- Har sawaal ka apna timer + total writing time
- Answer box ki height slider se adjustable
- Draft auto-save (app background jaye to bhi flush hota hai)
- Save karte hi `entries.json` + har entry ki alag `.json` / `.txt` file `/sdcard/Journal/` me

### 📅 Calendar
- Google Calendar jaisa month view
- Light/Dark theme ke saath khud adjust hota hai
- Din pe tap karo → us din ki entries
- Category schedule: har category ke liye fix din (e.g. Work sirf Mon–Fri)

### 📖 Entries
- Full-text search (title, text, tags)
- Filters: mood, category, date range, ⭐ starred only
- Filtered entries ko bulk download (JSON)
- Entry detail modal → Edit / Favourite / Export / Delete
- Tags input, subtask time tracking

### 🧠 Thought Capture (Brain Dump)
- Har thought/task ka **Task Date** + **Deadline**
- Custom categories aur priorities (color ke saath)
- Smart filters: date range, next-N-days, min/max days, status, category, priority, undated
- **Smart Sort** — aaj ke hisaab se sabse relevant tasks upar
- Completion breakdown (analysis)
- Done + hidden / Archive sections
- Task ko edit / complete / archive karo

### 📱 Screen Time
- Android `UsageStatsManager` se real usage data
- Har app ka daily total, ghante-wise bar chart
- Bar pe tap karo → us hour ke apps
- **Screen Break Reminder** (neeche Settings me)
- 7-din ke blocks me JSON save (`/sdcard/Journal/screentime/`)
- Usage access permission Settings se ek baar allow karna hota hai

### 🗂️ Other Apps (Custom HTML modules)
- Apne chhote HTML apps add karo (`/sdcard/Journal/modules/`)
- Icon picker, rename, delete, last-opened tracking
- Har module ko ek simple key-value store milta hai (`/sdcard/Journal/kv_store/<app>/<key>.json`)

### 💾 Backup & Restore
- Settings backup (JSON export/import)
- Thought Capture backup (JSON export/import)
- Multiple entries ek saath import
- Entries select karke `/sdcard/` me export
- Google Drive upload ka hook (abhi disabled — neeche dekho)

### ⚙️ Settings
- 🔔 Question **reminders** — AlarmManager se exact notification (boot/time change par reschedule)
- ⏱ **Screen Break Reminder** — ON/OFF, set kiye screen-time minute ke baad apna custom message (jaise eye rest)
  - Sirf screen on ka time gina jata hai
  - "Break se reset": screen itne minute band rahe to ginti 0 se (default 5, `0` = reset nahi)
  - Usage access + notification permission chahiye; battery saver notification me der kar sakta hai
- 🔐 **App Lock** — PIN + backup PIN (forgot PIN recovery)
- 🎨 Dark theme, answer box height, question mode
- 💬 Custom questions per category — AI se generate/edit karne ke liye ready-made prompts copy karo, JSON paste karo
- 🗂️ Categories, 😊 Moods manage karo
- 📁 Local save path, auto-sync toggle
- 🗑️ Clear all entries

### 🔔 Quick Settings Tiles
- **Quick Task** — task add karo (custom priorities samet). Niche collapsible list (default band) app ke filter ke hisaab se: ✎ se naam/priority/date/deadline badlo, ＋ se subtask add karo, tick karo
- **My Tasks** — filter wali list, tick karke complete karo; **↕ Reorder** se task aur subtask upar-niche karo
- App band ho to bhi SharedPreferences me pending rehte hain, app khulte hi sync

---

## 🏗️ Architecture

```
┌──────────────────────────────────────────────┐
│  MainActivity (Kotlin)                       │
│  └─ WebView → file:///android_asset/journal.html
│       │                                      │
│       ├─ window.Android  (JS bridge)         │
│       └─ fetch('http://localhost:5001/...')  │
│                                              │
│  LocalServer (Kotlin)  → 127.0.0.1:5001      │
│  Reminders / QuickTasks / TaskStore          │
│  ScreenTime (UsageStats) / ScreenBreak       │
└──────────────────────────────────────────────┘
                     │
                     ▼
        /storage/emulated/0/Journal/
```

- **UI**: HTML + CSS + vanilla JS (`app/src/main/assets/`)
- **Backend**: `LocalServer.kt` — app ke andar hi ek chhota HTTP server (127.0.0.1:5001). Pehle ye kaam Termux ka Flask server karta tha, ab Kotlin me port kiya gaya hai. Wahi URL, wahi JSON routes.
- **Bridge**: `window.Android` — notifications, storage permission, screen time, quick tasks, server start.
- **Storage**: plain JSON files, koi database nahi. Atomic writes (`.tmp` + rename) taaki app band ho to file corrupt na ho.

---

## 📂 Project Structure

```
Journal_app/
├── app/
│   ├── build.gradle                    # app module config, signing config
│   └── src/main/
│       ├── AndroidManifest.xml
│       ├── java/com/tushar/journal/
│       │   ├── MainActivity.kt         # WebView host + JS bridge
│       │   ├── LocalServer.kt          # in-app HTTP server (port 5001)
│       │   ├── Reminders.kt            # AlarmManager + notifications
│       │   ├── ScreenTime.kt           # UsageStatsManager wrapper
│       │   ├── QuickTasks.kt           # QS tile pending tasks
│       │   ├── TaskStore.kt            # task snapshot + ticks/edits
│       │   ├── ScreenBreak.kt          # screen break reminder
│       │   ├── QuickAddTile.kt         # dono QS tiles
│       │   ├── QuickAddActivity.kt     # Quick Task popup
│       │   ├── TaskListActivity.kt     # My Tasks popup
│       │   └── TaskListView.kt         # dono popup ki task list
│       ├── assets/
│       │   ├── journal.html            # single-page UI
│       │   ├── css/                    # 12 stylesheets
│       │   └── js/                     # 30+ modules
│       └── res/                        # icons, themes
├── .github/workflows/build.yml         # CI: APK build + release
├── build.gradle                        # root gradle (AGP + Kotlin plugins)
├── settings.gradle
├── icon.svg                            # app icon (SVG)
└── gradle.properties
```

### JS modules (assets/js)

| File | Kaam |
|---|---|
| `state.js` | Global state + settings defaults |
| `server-api.js` | `fetch` wrapper, server auto-start + retry |
| `storage.js` | Entries/settings load-save |
| `drafts.js` | Draft auto-save + flush |
| `entries.js`, `search.js`, `stats.js` | Entry list, filters, stats |
| `calendar.js` | Month view |
| `tasks.js`, `day-schedule.js` | Thought Capture (brain dump) |
| `reminders.js` | Reminder UI + sync |
| `question-*.js`, `answer-widgets.js` | Custom questions: builder, form, session, import, editor |
| `clock-mood.js`, `categories.js`, `favourites.js` | Misc UI pieces |
| `screentime.js` | Screen Time page |
| `screen-break.js` | Screen Break Reminder settings |
| `other-modules.js` | Custom HTML module manager |
| `backup-export.js`, `rclone.js`, `drive-upload.js` | Backup / Drive hooks |
| `lock.js`, `lock-settings.js` | App Lock (PIN) |
| `init.js`, `app-start.js`, `ui-helpers.js`, `settings-collapse.js` | Bootstrapping + helpers |

---

## 💾 Data Files

Sab kuch `/storage/emulated/0/Journal/` me:

| File | Content |
|---|---|
| `entries.json` | Saari entries ka array |
| `settings.json` | UI settings |
| `draft.json` | Current draft |
| `braindump.json` | Saare thoughts/tasks |
| `braindump_categories.json` / `braindump_priorities.json` | Task categories + priorities |
| `<date>_<slug>_<id>.json` / `.txt` | Per-entry export |
| `journal_all_<timestamp>.json` | Bulk export |
| `screentime/screentime_<start>_to_<end>.json` | 7-din usage blocks |
| `screentime/meta.json` | Block anchor date |
| `modules/*.html` + `modules_meta.json` | Custom HTML apps |
| `kv_store/<app>/<key>.json` | Per-module key-value store |

---

## 🚀 Build

### GitHub Actions (recommended)

`.github/workflows/build.yml` push par debug APK build karta hai.

Repo secrets me add karo:
- `KEYSTORE_B64` — `journal.p12` ka base64
- `KEYSTORE_PASSWORD` — hex string (filter ho ke keystore password ban jaata hai)

Build ke baad **Artifacts** me `Journal-debug-apk` milega.

### Release

`v` se shuru hone wala tag push karne par APK apne aap **Releases** me `DayStack-<tag>.apk` naam se aa jaati hai.

1. `app/build.gradle` me `versionCode` aur `versionName` badhao, commit aur push karo.
2. Tag push karo:

```bash
git tag v2.1
git push origin v2.1
```

### Local (Termux / Linux)

```bash
cd /sdcard/Journal_app
export KEYSTORE_PASSWORD=<hex-keystore-password>
gradle assembleDebug
# APK: app/build/outputs/apk/debug/app-debug.apk
```

Zaroorat: JDK 17, Android SDK (platform 34, build-tools), Gradle 8.5+.

> Note: signing config optional hai — `journal.p12` na ho ya `KEYSTORE_PASSWORD` na ho to bina signing ke build hoga.

---

## 🔐 Permissions

| Permission | Kyun |
|---|---|
| `MANAGE_EXTERNAL_STORAGE` | `/sdcard/Journal/` me files padhna/likhna (API 30+) |
| `WRITE_EXTERNAL_STORAGE` (≤ API 29) | wahi kaam purane Android par |
| `POST_NOTIFICATIONS` | Reminder + screen break notifications (API 33+) |
| `SCHEDULE_EXACT_ALARM` / `USE_EXACT_ALARM` | Reminder / screen break exact time par |
| `RECEIVE_BOOT_COMPLETED` | Reboot ke baad reminders reschedule |
| `PACKAGE_USAGE_STATS` | Screen Time + Screen Break (Settings me manually allow karna hota hai) |
| `QUERY_ALL_PACKAGES` | Usage data me app ka naam dikhane ke liye |
| `INTERNET` | localhost server + fonts/CDN |

Pehli baar app kholne par storage permission maangi jaati hai — ye skip nahi ho sakti, kyunki data wahin save hota hai.

---

## ⚠️ Known limitations

- **Google Drive upload** abhi disabled hai (`LocalServer.drive()` hamesha `NO_DRIVE` return karta hai). Files local save hoti hain, Drive sync TODO hai.
- **Port 5001** — agar Termux me koi purana Flask server chal raha ho to app ka server start nahi hoga. Use band karo.
- Screen Time ke liye **Usage access** Settings se manually allow karna padega.
- Internet se Google Fonts aur JSZip load hote hain — offline first load par wo missing honge (UI phir bhi kaam karta hai, bas default font aayega).
- `stats.js` abhi UI me wired nahi hai (page comment out hai).

---

## 🧑‍💻 Development notes

- UI edit karne ke liye `assets/` me direct change karo — build me automatically package ho jaata hai.
- Naya API route chahiye to `LocalServer.kt` ke `route()` me add karo, phir `server-api.js` se call karo.
- Sabhi writes atomic hain (`.tmp` + rename) — crash-safe.
- Local server sirf `127.0.0.1` pe bind karta hai aur `Origin` header check karta hai, taaki bahar ki websites data na padh sakein.
- App ka naam DayStack hai, par package name (`com.tushar.journal`) aur data folder (`/sdcard/Journal/`) purane hi hain, taaki update par data bana rahe.

---

## 📄 License

Personal project. Koi license declared nahi hai — code sirf reference ke liye.