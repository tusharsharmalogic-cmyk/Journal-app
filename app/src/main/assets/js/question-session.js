// =====================================
//  QUESTIONS SESSION
// =====================================
let qTimers = {};       // { index: { seconds, interval, started, done } }
let qSessionActive = false;

function initQuestionsPage() {
  const qs = state.settings.customQuestions;
  const noQ = document.getElementById('q-no-questions');
  const container = document.getElementById('q-cards-container');
  const saveRow = document.getElementById('q-save-row');
  const summary = document.getElementById('q-session-summary');
  if (!container) return;

  if (!qs || qs.length === 0) {
    if (noQ) noQ.style.display = 'block';
    container.innerHTML = '';
    if (saveRow) saveRow.style.display = 'none';
    return;
  }
  if (noQ) noQ.style.display = 'none';

  // If session already rendered, don't re-render
  if (qSessionActive) return;

  // Reset
  qTimers = {};
  if (summary) { summary.style.display = 'none'; summary.innerHTML = ''; }
  container.innerHTML = '';
  if (saveRow) saveRow.style.display = 'none';

  qs.forEach((q, i) => {
    qTimers[i] = { seconds: 0, interval: null, started: false, done: false };
    const card = document.createElement('div');
    card.className = 'q-session-card';
    card.id = 'q-card-' + i;
    card.innerHTML = `
      <div class="q-session-header">
        <div class="q-number">${i+1}</div>
        <div class="q-text">${q}</div>
        <div class="q-timer-badge" id="q-badge-${i}">
          <div class="q-timer-dot"></div>
          <span id="q-time-${i}">00:00</span>
        </div>
      </div>
      <textarea
        id="q-ans-${i}"
        placeholder="Yahan apna jawab likhein…"
        style="min-height:90px;width:100%;"
        onfocus="startQTimer(${i})"
        onblur="pauseQTimer(${i})"
        oninput="onQInput(${i})"
      ></textarea>
      <div class="q-controls">
        <button class="btn btn-outline btn-sm" onclick="toggleQTimer(${i})" id="q-btn-${i}">▶ Start Timer</button>
        <button class="btn btn-ghost btn-sm" onclick="resetQTimer(${i})">↺ Reset</button>
        <span class="q-status-line" id="q-status-${i}">Timer shuru nahi hua</span>
      </div>
    `;
    container.appendChild(card);
  });

  if (saveRow) saveRow.style.display = 'flex';
  qSessionActive = true;
}

function startNewSession() {
  qSessionActive = false;
  // Stop all running timers
  Object.values(qTimers).forEach(t => { if (t.interval) clearInterval(t.interval); });
  qTimers = {};
  initQuestionsPage();
}

function resetSession() {
  if (!confirm('Saari answers aur timers reset ho jaayenge?')) return;
  qSessionActive = false;
  Object.values(qTimers).forEach(t => { if (t.interval) clearInterval(t.interval); });
  qTimers = {};
  initQuestionsPage();
}

function startQTimer(i) {
  const t = qTimers[i];
  if (!t || t.done) return;
  if (t.interval) return; // already running
  t.started = true;
  t.interval = setInterval(() => {
    t.seconds++;
    updateQTimerDisplay(i);
  }, 1000);
  updateQBadge(i, 'running');
  document.getElementById('q-card-' + i)?.classList.add('active-q');
  const btn = document.getElementById('q-btn-' + i);
  if (btn) btn.textContent = '⏸ Pause';
  const status = document.getElementById('q-status-' + i);
  if (status) status.textContent = 'Likh rahe ho… timer chal raha hai ⏱';
}

function pauseQTimer(i) {
  const t = qTimers[i];
  if (!t || !t.interval) return;
  clearInterval(t.interval);
  t.interval = null;
  updateQBadge(i, t.done ? 'done' : 'paused');
  document.getElementById('q-card-' + i)?.classList.remove('active-q');
  const btn = document.getElementById('q-btn-' + i);
  if (btn) btn.textContent = '▶ Resume';
  const status = document.getElementById('q-status-' + i);
  if (status) status.textContent = 'Paused — ' + formatTime(t.seconds) + ' likha';
}

function toggleQTimer(i) {
  const t = qTimers[i];
  if (!t) return;
  if (t.interval) {
    pauseQTimer(i);
  } else {
    startQTimer(i);
    // also focus the textarea
    document.getElementById('q-ans-' + i)?.focus();
  }
}

function resetQTimer(i) {
  const t = qTimers[i];
  if (!t) return;
  if (t.interval) clearInterval(t.interval);
  t.seconds = 0; t.interval = null; t.started = false; t.done = false;
  updateQTimerDisplay(i);
  updateQBadge(i, 'idle');
  document.getElementById('q-card-' + i)?.classList.remove('active-q');
  const btn = document.getElementById('q-btn-' + i);
  if (btn) btn.textContent = '▶ Start Timer';
  const status = document.getElementById('q-status-' + i);
  if (status) status.textContent = 'Timer shuru nahi hua';
}

function onQInput(i) {
  const t = qTimers[i];
  if (!t) return;
  if (!t.started && !t.interval) {
    startQTimer(i);
  }
}

function updateQTimerDisplay(i) {
  const t = qTimers[i];
  const el = document.getElementById('q-time-' + i);
  if (el) {
    const m = String(Math.floor(t.seconds / 60)).padStart(2, '0');
    const s = String(t.seconds % 60).padStart(2, '0');
    el.textContent = m + ':' + s;
  }
}

function updateQBadge(i, state_str) {
  const badge = document.getElementById('q-badge-' + i);
  if (!badge) return;
  badge.classList.remove('running', 'done');
  if (state_str === 'running') badge.classList.add('running');
  else if (state_str === 'done') badge.classList.add('done');
}

function saveQuestionSession() {
  const qs = state.settings.customQuestions;
  if (!qs || qs.length === 0) return;

  // Stop all timers
  Object.keys(qTimers).forEach(i => {
    const t = qTimers[i];
    if (t.interval) { clearInterval(t.interval); t.interval = null; }
    t.done = true;
    updateQBadge(i, 'done');
    document.getElementById('q-card-' + i)?.classList.remove('active-q');
    const btn = document.getElementById('q-btn-' + i);
    if (btn) btn.textContent = '✅ Done';
    const status = document.getElementById('q-status-' + i);
    if (status) status.textContent = '✅ Saved — Total time: ' + formatTime(t.seconds);
  });

  const cqAnswers = {};
  const cqTimes = {};
  let totalSecs = 0;
  qs.forEach((q, i) => {
    const ans = document.getElementById('q-ans-' + i)?.value.trim() || '';
    const secs = qTimers[i]?.seconds || 0;
    cqAnswers[q] = ans;
    cqTimes[q] = secs;
    totalSecs += secs;
  });

  const wordCount = Object.values(cqAnswers).join(' ').trim().split(/\s+/).filter(Boolean).length;

  const entry = {
    id: genId(),
    title: 'Q&A Session — ' + new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    text: Object.entries(cqAnswers).map(([q,a]) => 'Q: ' + q + '\nA: ' + (a || '(no answer)')).join('\n\n'),
    mood: '',
    category: 'Q&A Session',
    tags: ['questions', 'reflection'],
    cqAnswers,
    cqTimes,
    wordCount,
    writingTime: totalSecs,
    date: new Date().toISOString(),
    created: Date.now(),
    isQSession: true
  };

  state.entries.unshift(entry);
  saveState();

  // Flask se local + rclone save
  saveEntryToFlask(entry, 'json', true);

  // Show summary
  const summary = document.getElementById('q-session-summary');
  if (summary) {
    let rows = qs.map((q, i) => {
      const secs = qTimers[i]?.seconds || 0;
      const ans = cqAnswers[q];
      return `<div class="summary-row"><span>${q.length > 40 ? q.slice(0,40)+'…' : q}</span><span><b>${formatTime(secs)}</b>${ans ? '' : ' <span style="color:var(--text2);font-size:0.72rem;">(skipped)</span>'}</span></div>`;
    }).join('');
    rows += `<div class="summary-row"><span>Total Time</span><span>${formatTime(totalSecs)}</span></div>`;
    summary.innerHTML = `<h3>✅ Session Saved!</h3>${rows}`;
    summary.style.display = 'block';
    summary.scrollIntoView({ behavior: 'smooth' });
  }

  pendingSaveEntry = entry;
  selectedSaveFmt = 'json';
  selectFmt('json');
  showModal('save-local-modal');
  showToast('✅ Q&A Session save ho gayi!');
}

