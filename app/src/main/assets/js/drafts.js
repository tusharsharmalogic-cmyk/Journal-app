// =====================================
//  DRAFT AUTOSAVE
// =====================================
const DRAFT_KEY = 'journal_draft';
let draftTimer = null;

// ── PER-CATEGORY DRAFT SYSTEM ──
// Har category ka apna alag draft Flask KV store mein save hota hai
// Key: journal_draft / <category_name>  (blank category = __global__)

// Category switch ke liye pichli category track karo
let _prevCat = '';

function _draftCatKey(cat) {
  // Flask KV key safe characters only
  const c = (cat || '__global__').trim();
  return c.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function _currentCat() {
  return document.getElementById('entry-category')?.value || '';
}

// Kisi specific category ka draft save karo (DOM se read karke)
async function _saveDraftForCat(cat) {
  const catKey = _draftCatKey(cat);
  const qs     = getEntryQuestions(cat);

  // Aaj jo questions chhupe hain unke purane draft answers bachaye rakho
  const _prev = _ldGet(catKey) || {};
  const cqAnswers = Object.assign({}, _prev.cqAnswers), cqSeconds = Object.assign({}, _prev.cqSeconds), cqRaw = Object.assign({}, _prev.cqRaw);
  qs.forEach((q, i) => {
    const key = qText(q);
    cqAnswers[key] = cqGetText(i);
    cqRaw[key] = cqGetRaw(i);
    cqSeconds[key] = cqTimers[i] ? cqTimers[i].seconds : 0;
  });

  const draft = {
    category : cat,
    title    : document.getElementById('entry-title')?.value  || '',
    text     : document.getElementById('entry-text')?.value   || '',
    mood     : selectedMood || '',
    tags     : [...newEntryTags],
    cqAnswers,
    cqSeconds,
    cqRaw,
    cqIdx    : _cqGetIdx(),
    savedAt  : Date.now()
  };

  // Draft sirf localStorage mein (server nahi uthega). Server par flush baad mein hoga.
  _ldSet(catKey, draft);
  _ldSet('__last_cat__', cat);
  _ldMark(catKey, 'set');
  _ldMark('__last_cat__', 'set');
}

// ── Local draft store + lazy flush to Flask ──
function _ldGet(k) { try { return JSON.parse(localStorage.getItem('jd_' + k)); } catch (e) { return null; } }
function _ldSet(k, v) { try { localStorage.setItem('jd_' + k, JSON.stringify(v)); } catch (e) {} }
function _ldDel(k) { try { localStorage.removeItem('jd_' + k); } catch (e) {} }
function _ldMark(k, op) {
  try {
    const d = JSON.parse(localStorage.getItem('jd__dirty') || '{}');
    d[k] = op;
    localStorage.setItem('jd__dirty', JSON.stringify(d));
  } catch (e) {}
}

// Pending draft changes ko device (Flask) par bhej do. Entry save, app background, ya manual save par chalta hai.
let _flushingDrafts = false;
async function flushDrafts() {
  if (_flushingDrafts) return;
  let dirty = {};
  try { dirty = JSON.parse(localStorage.getItem('jd__dirty') || '{}'); } catch (e) {}
  const keys = Object.keys(dirty);
  if (!keys.length) return;
  _flushingDrafts = true;
  try {
    for (const k of keys) {
      if (dirty[k] === 'del') {
        await fetch(`${FLASK_API}/kv/journal_draft/${k}`, { method: 'DELETE' });
      } else {
        const v = _ldGet(k);
        if (v === null) continue;
        await fetch(`${FLASK_API}/kv/journal_draft/${k}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ value: v })
        });
      }
      const cur = JSON.parse(localStorage.getItem('jd__dirty') || '{}');
      delete cur[k];
      localStorage.setItem('jd__dirty', JSON.stringify(cur));
    }
  } catch (e) {
    // Server nahi mila — dirty list bachi rahegi, next flush par chalega
  }
  _flushingDrafts = false;
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    try { saveDraft(); } catch (e) {}
    flushDrafts();
  }
});

// Current category ka poora draft object banao DOM se
function _buildDraftObject() {
  const cat = _currentCat();
  let qs = getEntryQuestions(cat);

  // Aaj jo questions chhupe hain unke purane draft answers bachaye rakho
  const _prev = _ldGet(_draftCatKey(cat)) || {};
  const cqAnswers = Object.assign({}, _prev.cqAnswers), cqSeconds = Object.assign({}, _prev.cqSeconds), cqRaw = Object.assign({}, _prev.cqRaw);
  qs.forEach((q, i) => {
    const key = qText(q);
    cqAnswers[key] = cqGetText(i);
    cqRaw[key] = cqGetRaw(i);
    cqSeconds[key] = cqTimers[i] ? cqTimers[i].seconds : 0;
  });

  return {
    category : cat,
    title    : document.getElementById('entry-title')?.value || '',
    text     : document.getElementById('entry-text')?.value  || '',
    mood     : selectedMood || '',
    tags     : [...newEntryTags],
    cqAnswers,
    cqSeconds,
    cqRaw,
    cqIdx    : _cqGetIdx(),
    savedAt  : Date.now()
  };
}

// Draft save — current category ke liye
function saveDraft() {
  const cat = _currentCat();
  _prevCat  = cat; // sync karo
  _saveDraftForCat(cat);
  const ds = document.getElementById('draft-status');
  if (ds) {
    const t = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    ds.textContent = '✓ Draft saved ' + t;
  }
}

// Sirf current category ka draft delete karo
function clearDraft() {
  const catKey = _draftCatKey(_currentCat());
  _ldDel(catKey);
  _ldMark(catKey, 'del');
  const ds = document.getElementById('draft-status');
  if (ds) ds.textContent = '';
}

// Kisi bhi category ka draft Flask se load karo
async function _fetchDraft(cat) {
  const catKey = _draftCatKey(cat);
  // Pehle localStorage (turant, server nahi uthega)
  const local = _ldGet(catKey);
  if (local) return local;
  // Local mein nahi mila to hi device se try karo
  try {
    const r = await fetch(`${FLASK_API}/kv/journal_draft/${catKey}`);
    if (!r.ok) return null;
    const d = await r.json();
    if (d.value) _ldSet(catKey, d.value);
    return d.value || null;
  } catch(e) { return null; }
}

// Page load par — last used category ka draft restore karo
async function loadDraft() {
  // Pehle last used category fetch karo
  let lastCat = _ldGet('__last_cat__') || '';
  if (!lastCat) {
    try {
      const r = await fetch(`${FLASK_API}/kv/journal_draft/__last_cat__`);
      if (r.ok) {
        const d = await r.json();
        lastCat = d.value || '';
        if (lastCat) _ldSet('__last_cat__', lastCat);
      }
    } catch(e) {}
  }

  // Last category ka draft tabhi lo jab wo aaj chalu ho aur usme sach me kuch likha ho; warna aaj ki default category
  if (lastCat && !catActiveOn(lastCat, _todayDow())) lastCat = '';
  if (lastCat) {
    const _d0 = await _fetchDraft(lastCat);
    const _has = _d0 && (_d0.title || _d0.text || Object.values(_d0.cqRaw || _d0.cqAnswers || {}).some(v => v && String(v).trim()));
    if (!_has) lastCat = '';
  }
  if (!lastCat) lastCat = todayDefaultCategory();
  populateCategorySelect('entry-category');
  if (lastCat) {
    const catEl = document.getElementById('entry-category');
    if (catEl) {
      catEl.value = lastCat;
      renderCustomQuestionsForm();
    }
    _prevCat = lastCat;
  }

  const cat   = lastCat || _currentCat();
  const draft = await _fetchDraft(cat);
  if (!draft) return false;

  // 7 din purana draft ignore karo
  if (draft.savedAt && Date.now() - draft.savedAt > 7 * 24 * 3600 * 1000) {
    clearDraft(); return false;
  }

  _applyDraftToUI(draft);
  return true;
}

// Draft ka data UI mein bhar do
function _applyDraftToUI(draft) {
  const titleEl = document.getElementById('entry-title');
  if (titleEl) titleEl.value = draft.title || '';

  const textEl = document.getElementById('entry-text');
  if (textEl) textEl.value = draft.text || '';

  if (draft.mood) { selectedMood = draft.mood; renderMoodGrid('mood-grid'); }

  const catEl = document.getElementById('entry-category');
  if (catEl && draft.category) {
    catEl.value = draft.category;
    renderCustomQuestionsForm();
  }

  if (draft.tags && draft.tags.length) {
    newEntryTags = draft.tags;
    renderTagsInWrap('tags-wrap', newEntryTags, 'removeNewTag');
  }

  setTimeout(() => {
    _restoreCQFromDraft(draft);

    const total = Object.values(cqTimers).reduce((s, t) => s + t.seconds, 0);
    if (total > 0) {
      const tm = String(Math.floor(total / 60)).padStart(2, '0');
      const ts = String(total % 60).padStart(2, '0');
      const wt = document.getElementById('writing-timer');
      if (wt) wt.textContent = '⏱ ' + tm + ':' + ts;
    }

    const ds  = document.getElementById('draft-status');
    const ago = Math.round((Date.now() - draft.savedAt) / 60000);
    if (ds) ds.textContent = '📝 Draft restore hua (' + (ago < 1 ? 'abhi abhi' : ago + ' min pehle') + ')';
  }, 100);
}

// CQ textareas mein draft ke answers bhar do
function _restoreCQFromDraft(draft) {
  const cat   = _currentCat();
  const qs    = getEntryQuestions(cat);

  qs.forEach((q, i) => {
    if (!cqFields[i]) return;
    const key = qText(q);
    const raw = (draft.cqRaw && Object.prototype.hasOwnProperty.call(draft.cqRaw, key)) ? draft.cqRaw[key] : (draft.cqAnswers?.[key] || '');
    cqSetRaw(i, raw);
    const secs = draft.cqSeconds?.[key] || 0;
    if (cqTimers[i] && secs) {
      cqTimers[i].seconds = secs;
      const m = String(Math.floor(secs / 60)).padStart(2, '0');
      const s = String(secs % 60).padStart(2, '0');
      const el2 = document.getElementById('cq-time-' + i);
      if (el2) el2.textContent = m + ':' + s;
      const badge = document.getElementById('cq-badge-' + i);
      if (badge) badge.classList.add('done');
    }
  });
  // One by One mode: jis question par band kiya tha wahi kholo
  if (typeof draft.cqIdx === 'number') _cqSetIdx(draft.cqIdx);
}

// Purana loadDraftFromFlask — ab kaam nahi aata, backward compat ke liye rakha
async function loadDraftFromFlask() { return false; }

function startDraftAutosave() {
  // Save draft every 3 seconds when something changes
  ['entry-title', 'entry-category', 'entry-text'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', scheduleDraftSave);
  });
  // For textareas inside cq-answers, use event delegation
  document.getElementById('cq-answers')?.addEventListener('input', scheduleDraftSave);
  document.getElementById('tags-wrap')?.addEventListener('input', scheduleDraftSave);
}

function scheduleDraftSave() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveDraft, 1500);
}

