// =====================================
//  STATE STORAGE — sirf Flask server (entries.json / settings.json)
//  localStorage me entries/settings ab save NAHI hote (purani 'journal_data' copy sirf ek baar migrate hoti hai).
// =====================================
let _serverLoaded = false;      // server se data load hone ke baad hi save allowed
let _legacyLocal = null;        // purani localStorage copy (one-time migration ke liye)
let _saveChain = Promise.resolve(true);
let _saveRetryTimer = null;

function _sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function _setLoadBanner(msg) {
  let el = document.getElementById('server-load-banner');
  if (!msg) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement('div');
    el.id = 'server-load-banner';
    el.style.cssText = 'position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:9999;background:var(--surface,#fff);color:var(--text,#222);border:1.5px solid var(--accent,#7a5af8);border-radius:12px;padding:8px 16px;font-size:0.82rem;box-shadow:0 4px 16px rgba(0,0,0,.25);max-width:92vw;text-align:center;';
    document.body.appendChild(el);
  }
  el.textContent = msg;
}

// Save ko promise (true/false) milta hai. Server load hone se pehle save block (khali list se entries.json overwrite na ho).
function saveState() {
  if (!_serverLoaded) {
    if (typeof showToast === 'function') showToast('⏳ Server se data load ho raha hai — thodi der baad try karo');
    return Promise.resolve(false);
  }
  syncReminders();
  return flaskSaveState();
}

// Saves ek ke baad ek (order me) chalte hain, taaki purana snapshot naye ko overwrite na kare
function flaskSaveState() {
  _saveChain = _saveChain.then(_doFlaskSave, _doFlaskSave);
  return _saveChain;
}

async function _doFlaskSave() {
  try {
    const r1 = await fetch(`${FLASK_API}/entries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entries: state.entries })
    });
    if (!r1.ok) throw new Error('entries save status ' + r1.status);
    const r2 = await fetch(`${FLASK_API}/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings: state.settings })
    });
    if (!r2.ok) throw new Error('settings save status ' + r2.status);
    // Server abhi zinda hai, to pending drafts bhi device par flush kar do
    flushDrafts();
    return true;
  } catch (e) {
    if (!_saveRetryTimer) {
      if (typeof showToast === 'function') showToast('⚠️ Server par save nahi hua — dobara try kar raha hu…');
      _saveRetryTimer = setTimeout(() => { _saveRetryTimer = null; flaskSaveState(); }, 5000);
    }
    return false;
  }
}

// Purani (alphabetical sort ho chuki) entries ka order category ke question order se theek karo.
// Jo keys category ke questions me nahi milti wo apne relative order me end me rehti hain.
function _fixEntryAnswerOrder(entries) {
  let changed = false;
  const cqMap = (state.settings && state.settings.categoryQuestions) || {};
  (entries || []).forEach(e => {
    const qs = e && cqMap[e.category];
    if (!qs || !qs.length) return;
    const order = qs.map(q => qText(q));
    ['cqAnswers', 'cqTimes'].forEach(field => {
      const obj = e[field];
      if (!obj || typeof obj !== 'object') return;
      const keys = Object.keys(obj);
      const rank = k => { const i = order.indexOf(k); return i === -1 ? order.length : i; };
      const sorted = keys.map((k, i) => ({ k, i })).sort((a, b) => (rank(a.k) - rank(b.k)) || (a.i - b.i)).map(x => x.k);
      if (sorted.every((k, i) => k === keys[i])) return;
      const fixed = {};
      sorted.forEach(k => { fixed[k] = obj[k]; });
      e[field] = fixed;
      changed = true;
    });
  });
  return changed;
}

function _answeredCount(e) {
  return Object.values((e && e.cqAnswers) || {}).filter(a => a && String(a).trim()).length;
}

// Purani localStorage copy ko server ki copy me jodo: jo entry server me nahi hai wo add, aur same id me jiske zyada answers hain wo rakho
function _mergeLegacyEntries(serverList, legacyList) {
  let changed = false, added = false;
  const byId = new Map(serverList.map(e => [e.id, e]));
  legacyList.forEach(le => {
    if (!le || !le.id) return;
    const se = byId.get(le.id);
    if (!se) { serverList.push(le); changed = added = true; }
    else if (_answeredCount(le) > _answeredCount(se)) {
      serverList[serverList.indexOf(se)] = le; changed = true;
    }
  });
  if (added) serverList.sort((a, b) => (Date.parse(b.date) || b.created || 0) - (Date.parse(a.date) || a.created || 0));
  return changed;
}

// true = server se data aa gaya (khali ho tab bhi). false = load nahi hua, save block rahega.
async function loadStateFromFlask() {
  try {
    const [eRes, sRes, erasRes] = await Promise.all([
      fetch(`${FLASK_API}/entries`),
      fetch(`${FLASK_API}/settings`),
      fetch(`${FLASK_API}/eras`)
    ]);
    if (!eRes.ok || !sRes.ok) return false;   // server error — khali state se kuch overwrite nahi karna

    const ed = await eRes.json();
    const sd = await sRes.json();
    state.entries = Array.isArray(ed.entries) ? ed.entries : [];
    if (sd.settings) state.settings = { ...state.settings, ...sd.settings };

    // Eras alag file se load karo (agar settings mein nahi hain)
    if (erasRes.ok) {
      const erd = await erasRes.json();
      if (erd.eras && erd.eras.length > 0) state.settings.eras = erd.eras;
    }

    // One-time migration: purani localStorage copy ko merge karo
    let needSave = false;
    if (_legacyLocal) {
      if (Array.isArray(_legacyLocal.entries) && _mergeLegacyEntries(state.entries, _legacyLocal.entries)) needSave = true;
      if (_legacyLocal.settings && !sd.settings) { state.settings = { ...state.settings, ..._legacyLocal.settings }; needSave = true; }
    }
    if (_fixEntryAnswerOrder(state.entries)) needSave = true;
    _serverLoaded = true;
    if (needSave && !_legacyLocal) await flaskSaveState();   // theek hua order file me bhi likh do
    if (_legacyLocal) {
      if (needSave) await flaskSaveState();
      try {
        localStorage.setItem('journal_data_premigration_backup', localStorage.getItem('journal_data') || '');
        localStorage.removeItem('journal_data');
      } catch (e) {}
      _legacyLocal = null;
    }
    return true;
  } catch (e) {
    return false;
  }
}

// localStorage se ab state load nahi hota — sirf purani copy yaad rakhte hain taaki ek baar server me merge ho sake
function loadState() {
  try {
    const raw = localStorage.getItem('journal_data');
    if (raw) _legacyLocal = JSON.parse(raw);
  } catch (e) {}
}
function genId() { return Date.now().toString(36) + Math.random().toString(36).substr(2,5); }

