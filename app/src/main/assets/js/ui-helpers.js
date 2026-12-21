// =====================================
//  THEME
// =====================================
function applyTheme() {
  const isDark = state.settings.dark;
  document.body.classList.toggle('dark', isDark);
  const pill = document.getElementById('dark-toggle');
  if (pill) pill.classList.toggle('on', isDark);
  // Redraw analog clock for new theme colors
  if (state.settings.showAnalogClock) {
    setTimeout(drawAnalogClock, 150);
  }
}

function toggleTheme() {
  state.settings.dark = !state.settings.dark;
  applyTheme();
  saveState();
}

function applyQuestionMode() {
  const isOneByOne = !!state.settings.qmodeOneByOne;
  const pill = document.getElementById("qmode-toggle");
  const btnText = document.getElementById("qmode-btn-text");
  const label = document.getElementById("qmode-label");
  if (pill) pill.classList.toggle("on", isOneByOne);
  if (btnText) btnText.textContent = isOneByOne ? "One by One" : "All at Once";
  if (label) label.textContent = isOneByOne ? "📋 Prev/Next Mode" : "📄 Line Mode";
}

async function toggleQuestionMode() {
  // Mode badalne se pehle current answers + question position draft me save karo
  const cat = _currentCat();
  await _saveDraftForCat(cat);
  const savedDraft = _ldGet(_draftCatKey(cat));

  state.settings.qmodeOneByOne = !state.settings.qmodeOneByOne;
  saveState();
  applyQuestionMode();
  renderCustomQuestionsForm();

  // Form naya render hua hai (khali) — draft wapas bhar do taaki autosave usse overwrite na kare
  if (savedDraft) _restoreCQFromDraft(savedDraft);
  showToast(state.settings.qmodeOneByOne ? "📋 One by One mode ON!" : "📄 All questions mode ON!");
}

function applyFontSize() {
  document.querySelectorAll('textarea').forEach(t => t.style.fontSize = state.settings.fontSize);
  const sel = document.getElementById('font-size-sel');
  if (sel) sel.value = state.settings.fontSize;
}

function changeFontSize() {
  state.settings.fontSize = document.getElementById('font-size-sel').value;
  applyFontSize();
  saveState();
}

function changeCQHeight(val) {
  const px = parseInt(val);
  state.settings.cqHeight = px;
  saveState();
  const label = document.getElementById('cq-height-val');
  if (label) label.textContent = px + 'px';
  document.querySelectorAll('[id^="cq-ans-"]').forEach(ta => {
    ta.style.minHeight = px + 'px';
  });
}

function applyCQHeight() {
  const px = state.settings.cqHeight || 90;
  const slider = document.getElementById('cq-height-slider');
  if (slider) slider.value = px;
  const label = document.getElementById('cq-height-val');
  if (label) label.textContent = px + 'px';
  document.querySelectorAll('[id^="cq-ans-"]').forEach(ta => {
    ta.style.minHeight = px + 'px';
  });
}

// =====================================
//  DATA MANAGEMENT
// =====================================
function clearAllData() {
  if (!confirm('⚠️ This will permanently delete ALL entries. Are you sure?')) return;
  if (!confirm('Last chance! Really delete everything?')) return;
  state.entries = [];
  saveState(); refreshPage(); showToast('All entries deleted.');
}

// =====================================
//  MODAL HELPERS
// =====================================
function showModal(id) { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }
document.querySelectorAll('.modal-overlay').forEach(o => {
  o.addEventListener('click', e => { if (e.target === o) closeModal(o.id); });
});

// =====================================
//  TOAST
// =====================================
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2800);
}

// =====================================
//  KEYBOARD SHORTCUTS
// =====================================
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open'));
  }
});

