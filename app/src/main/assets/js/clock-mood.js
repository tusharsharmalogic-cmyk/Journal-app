// =====================================
//  CLOCK
// =====================================
function startClock() {
  function tick() {
    const now = new Date();
    const elDt = document.getElementById('entry-datetime');
    if (elDt) elDt.textContent = '📅 ' + now.toLocaleString('en-US', { dateStyle:'medium', timeStyle:'short' });
    // Raat 12 ke baad din badle to category dropdown + questions refresh
    if (window._lastDow !== undefined && window._lastDow !== now.getDay()) {
      window._lastDow = now.getDay();
      try { populateCategorySelect('entry-category'); renderCustomQuestionsForm(); } catch (e) {}
    }
    window._lastDow = now.getDay();
  }
  tick(); setInterval(tick, 1000);
}

// =====================================
//  WRITING TIMER
// =====================================
function startWritingTimer() {
  // Writing timer is now driven by per-question CQ timers (startCQTimer/pauseCQTimer)
  // This function kept for compatibility
}

function onTextInput() {
  if (!timerStarted) { timerStarted = true; }
}

// =====================================
//  MOOD
// =====================================
let selectedMood = '';
let editSelectedMood = '';

function toggleMoodBar() {
  const body = document.getElementById('mood-body');
  const box = document.getElementById('mood-collapsible');
  if (!body) return;
  const open = body.style.display === 'none';
  body.style.display = open ? 'block' : 'none';
  box.classList.toggle('open', open);
}

function updateMoodBarLabel() {
  const l = document.getElementById('mood-toggle-label');
  if (l) l.textContent = selectedMood ? selectedMood : '😊 Mood';
}

function renderMoodGrid(containerId) {
  const wrap = document.getElementById(containerId);
  if (!wrap) return;
  if (containerId === 'mood-grid') updateMoodBarLabel();
  wrap.innerHTML = '';
  state.settings.moods.forEach(mood => {
    const el = document.createElement('button');
    el.className = 'mood-chip';
    el.textContent = mood;
    const isCurrent = containerId === 'mood-grid' ? selectedMood === mood : editSelectedMood === mood;
    if (isCurrent) el.classList.add('selected');
    el.onclick = () => {
      if (containerId === 'mood-grid') {
        selectedMood = mood;
        scheduleDraftSave();
      } else {
        editSelectedMood = mood;
      }
      renderMoodGrid(containerId);
    };
    wrap.appendChild(el);
  });
}

function renderMoodPreview() {
  const wrap = document.getElementById('settings-mood-preview');
  if (!wrap) return;
  wrap.innerHTML = '';
  state.settings.moods.forEach((mood, i) => {
    const el = document.createElement('span');
    el.className = 'mood-chip';
    el.innerHTML = mood + ' <button onclick="removeMood(' + i + ')" style="background:none;border:none;cursor:pointer;color:var(--text2);margin-left:4px;font-size:0.8rem;">✕</button>';
    wrap.appendChild(el);
  });
}

function addMood() {
  const val = document.getElementById('new-mood-input').value.trim();
  if (!val) return;
  state.settings.moods.push(val);
  document.getElementById('new-mood-input').value = '';
  saveState(); renderMoodPreview(); renderMoodGrid('mood-grid'); renderMoodGrid('edit-mood-grid');
  showToast('Mood added!');
}
function removeMood(i) {
  state.settings.moods.splice(i, 1);
  saveState(); renderMoodPreview(); renderMoodGrid('mood-grid'); renderMoodGrid('edit-mood-grid');
}

