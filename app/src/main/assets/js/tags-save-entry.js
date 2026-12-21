// =====================================
//  TAGS
// =====================================
function renderTagsInWrap(wrapId, tags, removeFn) {
  const wrap = document.getElementById(wrapId);
  if (!wrap) return;
  const input = wrap.querySelector('.tags-input');
  // remove old pills
  wrap.querySelectorAll('.tag-pill').forEach(p => p.remove());
  tags.forEach((t, i) => {
    const pill = document.createElement('span');
    pill.className = 'tag-pill';
    pill.innerHTML = '#' + t + `<button onclick="${removeFn}(${i})">✕</button>`;
    wrap.insertBefore(pill, input);
  });
}

function handleTagInput(e) {
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault();
    const val = e.target.value.trim().replace(/,/g,'');
    if (val && !newEntryTags.includes(val)) {
      newEntryTags.push(val);
      renderTagsInWrap('tags-wrap', newEntryTags, 'removeNewTag');
      scheduleDraftSave();
    }
    e.target.value = '';
  }
}

function removeNewTag(i) {
  newEntryTags.splice(i, 1);
  renderTagsInWrap('tags-wrap', newEntryTags, 'removeNewTag');
  scheduleDraftSave();
}

function handleEditTagInput(e) {
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault();
    const val = e.target.value.trim().replace(/,/g,'');
    if (val && !editTags.includes(val)) {
      editTags.push(val);
      renderTagsInWrap('edit-tags-wrap', editTags, 'removeEditTag');
    }
    e.target.value = '';
  }
}

function removeEditTag(i) {
  editTags.splice(i, 1);
  renderTagsInWrap('edit-tags-wrap', editTags, 'removeEditTag');
}

// =====================================
//  SAVE ENTRY
// =====================================
async function saveEntry() {
  if (!_serverLoaded) { showToast('⏳ Server se data load ho raha hai — thodi der baad Save karo'); return; }
  const title = document.getElementById('entry-title').value.trim();
  if (!title) {
    document.getElementById('entry-title').focus();
    document.getElementById('entry-title').style.borderColor = 'var(--danger)';
    showToast('⚠️ Pehle title likhein!');
    setTimeout(() => { document.getElementById('entry-title').style.borderColor = ''; }, 2000);
    return;
  }
  const category = document.getElementById('entry-category').value;
  const now = new Date();

  // Collect CQ answers + per-question times
  const cqAnswers = {};
  const cqTimes   = {};
  const selectedCat2 = category;
  const cqMap2 = state.settings.categoryQuestions || {};
  const activeQs = getEntryQuestions(selectedCat2);
  activeQs.forEach((q, i) => {
    const key = qText(q);
    cqAnswers[key] = cqGetText(i);
    cqTimes[key]   = cqTimers[i] ? cqTimers[i].seconds : 0;
  });

  // Main text from the text area (not from Q&A - those are stored separately in cqAnswers)
  const text = (document.getElementById('entry-text')?.value || '').trim();

  const totalTime = Object.values(cqTimers).reduce((s, t) => s + t.seconds, 0);
  const allText = text + ' ' + Object.values(cqAnswers).join(' ');
  const wordCount = allText.trim().split(/\s+/).filter(Boolean).length;

  const entry = {
    id: genId(),
    title,
    text,
    mood: selectedMood,
    category,
    tags: [...newEntryTags],
    cqAnswers,
    cqTimes,
    wordCount,
    writingTime: totalTime,
    date: now.toISOString(),
    created: now.getTime()
  };

  state.entries.unshift(entry);
  const saved = await saveState();
  if (!saved) {
    // Server par save nahi hui — entry wapas hatao aur form ka data safe rakho
    state.entries = state.entries.filter(e => e.id !== entry.id);
    showToast('⚠️ Entry save nahi hui (server connect nahi hua). Form me data safe hai — dobara Save karo.');
    return;
  }

  if (state.settings.autoSync !== false) {
    // Auto sync ON — modal nahi, upar progress bar dikhao
    showAutoSyncBar(entry);
  } else {
    // Auto sync OFF — 3 button modal dikhao
    pendingSaveEntry = entry;
    selectedSaveFmt = 'json';
    selectFmt('json');
    showModal('save-local-modal');
  }
  showToast('✅ Entry saved!');
  clearEntry();
}

function confirmClearDraft() {
  if (confirm('Draft clear karna hai kya?')) clearEntry();
}

function clearEntry() {
  _forcedQ = null;
  document.getElementById('entry-title').value = '';
  document.getElementById('entry-text').value = '';
  const cat = document.getElementById('entry-category');
  if (cat) { populateCategorySelect('entry-category'); cat.value = todayDefaultCategory(); _prevCat = cat.value; }
  selectedMood = '';
  newEntryTags = [];
  renderMoodGrid('mood-grid');
  renderTagsInWrap('tags-wrap', newEntryTags, 'removeNewTag');
  // reset total timer display
  timerSeconds = 0; timerStarted = false;
  const wt = document.getElementById('writing-timer');
  if (wt) wt.textContent = '⏱ 00:00';
  // Stop and clear all CQ timers + re-render fresh
  Object.values(cqTimers).forEach(t => { if (t.interval) clearInterval(t.interval); });
  cqTimers = {};
  renderCustomQuestionsForm();
  clearDraft();
}

// =====================================
//  LOCAL SAVE (Save As dialog)
// =====================================
let selectedSaveFmt = 'json';

function selectFmt(fmt) {
  selectedSaveFmt = 'json';
  document.getElementById('local-save-format').value = 'json';
}

async function saveWithDialog(entry, fmt) {
  const slug = (entry.title || 'entry').replace(/[^a-z0-9]/gi,'_').toLowerCase().slice(0,40);
  const filename = slug + '_' + new Date(entry.date).toISOString().slice(0,10) + '.json';
  const fileContent = JSON.stringify(entry, null, 2);

  if (window.showSaveFilePicker) {
    try {
      const fh = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: 'JSON File', accept: { 'application/json': ['.json'] } }]
      });
      const writable = await fh.createWritable();
      await writable.write(fileContent);
      await writable.close();
      showToast('✅ File save ho gayi!');
      return;
    } catch(e) {
      if (e.name === 'AbortError') return;
    }
  }

  downloadFile(fileContent, filename, 'application/json');
  showToast('✅ File download ho rahi hai!');
}

async function confirmLocalSave() {
  const fmt = 'json';
  if (pendingSaveEntry) await saveWithDialog(pendingSaveEntry, fmt);
  pendingSaveEntry = null;
  closeModal('save-local-modal');
}

