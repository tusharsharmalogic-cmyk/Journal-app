// =====================================
//  STATISTICS
// =====================================
function renderStats() {
  const entries = state.entries;
  const total = entries.length;
  const totalWords = entries.reduce((s, e) => s + (e.wordCount||0), 0);
  const avgWords = total ? Math.round(totalWords / total) : 0;
  const totalTime = entries.reduce((s, e) => s + (e.writingTime||0), 0);
  const avgTime = total ? Math.round(totalTime / total) : 0;

  document.getElementById('stats-grid').innerHTML = `
    <div class="stat-card"><div class="stat-value">${total}</div><div class="stat-label">Total Entries</div></div>
    <div class="stat-card"><div class="stat-value">${totalWords.toLocaleString()}</div><div class="stat-label">Total Words</div></div>
    <div class="stat-card"><div class="stat-value">${avgWords}</div><div class="stat-label">Avg Words/Entry</div></div>
    <div class="stat-card"><div class="stat-value">${formatTime(avgTime)}</div><div class="stat-label">Avg Writing Time</div></div>
    <div class="stat-card"><div class="stat-value">${formatTime(totalTime)}</div><div class="stat-label">Total Writing Time</div></div>
    <div class="stat-card"><div class="stat-value">${getStreak()}</div><div class="stat-label">Day Streak 🔥</div></div>
  `;

  // Mood chart
  const moodCounts = {};
  entries.forEach(e => { if (e.mood) moodCounts[e.mood] = (moodCounts[e.mood]||0)+1; });
  renderBarChart('mood-chart', moodCounts, total);

  // Category chart
  const catCounts = {};
  entries.forEach(e => { if (e.category) catCounts[e.category] = (catCounts[e.category]||0)+1; });
  renderBarChart('cat-chart', catCounts, total);

  // Activity last 7 days
  const actMap = {};
  for (let i=6; i>=0; i--) {
    const d = new Date(); d.setDate(d.getDate()-i);
    const key = d.toLocaleDateString('en-US', {month:'short', day:'numeric'});
    actMap[key] = 0;
  }
  entries.forEach(e => {
    const d = new Date(e.date);
    const key = d.toLocaleDateString('en-US', {month:'short', day:'numeric'});
    if (actMap.hasOwnProperty(key)) actMap[key]++;
  });
  const maxAct = Math.max(...Object.values(actMap), 1);
  renderBarChart('activity-chart', actMap, maxAct, true);

  // ---- Thought Capture Stats ----
  const bdItems = getBDItems();
  const bdTotal = bdItems.length;
  const bdDone = bdItems.filter(i => i.done).length;
  const bdPending = bdTotal - bdDone;
  const bdHigh = bdItems.filter(i => i.priority === 'high').length;
  const bdGrid = document.getElementById('bd-stats-grid');
  if (bdGrid) {
    bdGrid.innerHTML = `
      <div class="stat-card"><div class="stat-value">${bdTotal}</div><div class="stat-label">Total Captured</div></div>
      <div class="stat-card"><div class="stat-value" style="color:var(--success)">${bdDone}</div><div class="stat-label">Completed</div></div>
      <div class="stat-card"><div class="stat-value" style="color:#f39c12">${bdPending}</div><div class="stat-label">Pending</div></div>
      <div class="stat-card"><div class="stat-value" style="color:#e74c3c">${bdHigh}</div><div class="stat-label">High Priority</div></div>
    `;
  }
  // BD category breakdown
  const bdCatCounts = {};
  bdItems.forEach(i => { const lbl = i.categoryLabel || i.categoryId || 'Other'; bdCatCounts[lbl] = (bdCatCounts[lbl]||0)+1; });
  renderBarChart('bd-cat-chart', bdCatCounts, bdTotal);
}

function renderBarChart(id, data, total, absolute=false) {
  const wrap = document.getElementById(id);
  if (!wrap) return;
  const sorted = Object.entries(data).sort((a,b) => b[1]-a[1]).slice(0,8);
  if (sorted.length === 0) { wrap.innerHTML = '<p style="font-size:0.82rem;color:var(--text2);">No data yet.</p>'; return; }
  const max = absolute ? total : Math.max(...sorted.map(e=>e[1]));
  wrap.innerHTML = sorted.map(([label, val]) => {
    const pct = max ? Math.round((val/max)*100) : 0;
    const disp = absolute ? val : Math.round((val/total)*100) + '%';
    return `<div class="bar-row">
      <div class="bar-label">${label}</div>
      <div class="bar-track"><div class="bar-fill" style="width:${pct}%"><span class="bar-val">${disp}</span></div></div>
    </div>`;
  }).join('');
}

function getStreak() {
  if (!state.entries.length) return 0;
  const days = [...new Set(state.entries.map(e => new Date(e.date).toDateString()))];
  days.sort((a,b) => new Date(b)-new Date(a));
  let streak = 0;
  let check = new Date();
  for (const d of days) {
    const dd = new Date(d);
    const diff = Math.round((check - dd) / 86400000);
    if (diff <= 1) { streak++; check = dd; }
    else break;
  }
  return streak;
}

