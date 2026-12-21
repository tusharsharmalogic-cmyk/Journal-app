// =====================================
//  ERA SYSTEM
// =====================================
const ERA_COLORS_DEFAULT = ['#e74c3c','#e67e22','#f1c40f','#2ecc71','#1abc9c','#3498db','#9b59b6','#e91e63','#00bcd4','#ff5722','#8bc34a','#607d8b'];
function getEraColors() {
  try { return JSON.parse(localStorage.getItem('era_colors') || 'null') || [...ERA_COLORS_DEFAULT]; } catch { return [...ERA_COLORS_DEFAULT]; }
}
function saveEraColors(colors) { localStorage.setItem('era_colors', JSON.stringify(colors)); }
let eraViewYear = new Date().getFullYear();
let eraViewMonth = new Date().getMonth(); // 0-based
let eraStarFilter = 'all';
let newEraColor = getEraColors()[0];
let editingEraId = null;       // agar kisi existing era ko edit kar rahe hain to uski id
let eraShowAllYears = false;   // false = sirf eraViewYear ke eras dikhao, true = sab

function setEraCustomColor(val) { newEraColor = val; }

function addEraCustomColor() {
  const val = document.getElementById('era-custom-color')?.value;
  if (!val) return;
  const colors = getEraColors();
  if (!colors.includes(val)) { colors.push(val); saveEraColors(colors); }
  newEraColor = val;
  renderEraColorPicker();
  showToast('✅ Color added to palette!');
}

function deleteEraColor(color) {
  const colors = getEraColors().filter(c => c !== color);
  if (colors.length === 0) { showToast('⚠️ At least one color required!'); return; }
  saveEraColors(colors);
  if (newEraColor === color) newEraColor = colors[0];
  renderEraColorPicker();
  showToast('🗑 Color removed!');
}

function toggleEraForm() {
  const f = document.getElementById('era-add-form');
  if (!f) return;
  const visible = f.style.display !== 'none';
  if (visible) {
    f.style.display = 'none';
  } else {
    openEraForm(null);
  }
}

// era=null → fresh "New Era" form. era=object → pre-filled "Edit Era" form.
function openEraForm(era) {
  const f = document.getElementById('era-add-form');
  if (!f) return;
  const title = document.getElementById('era-form-title');
  const saveBtn = document.getElementById('era-save-btn');
  if (era) {
    editingEraId = era.id;
    document.getElementById('era-emoji-input').value = era.emoji || '';
    document.getElementById('era-name-input').value = era.name || '';
    document.getElementById('era-start-input').value = era.start || '';
    document.getElementById('era-end-input').value = era.end || '';
    document.getElementById('era-comment-input').value = era.comment || '';
    newEraColor = era.color || getEraColors()[0];
    if (title) title.textContent = '✏️ Edit Era';
    if (saveBtn) saveBtn.textContent = 'Update Era';
  } else {
    editingEraId = null;
    document.getElementById('era-emoji-input').value = '';
    document.getElementById('era-name-input').value = '';
    document.getElementById('era-start-input').value = '';
    document.getElementById('era-end-input').value = '';
    document.getElementById('era-comment-input').value = '';
    newEraColor = getEraColors()[0];
    if (title) title.textContent = 'New Era';
    if (saveBtn) saveBtn.textContent = 'Save Era';
  }
  f.style.display = 'block';
  renderEraColorPicker();
}

function renderEraColorPicker() {
  const wrap = document.getElementById('era-color-picker');
  if (!wrap) return;
  const colors = getEraColors();
  wrap.innerHTML = '';
  colors.forEach(c => {
    const container = document.createElement('div');
    container.style.cssText = 'position:relative;display:inline-block;';
    const el = document.createElement('div');
    el.className = 'era-color-opt' + (c === newEraColor ? ' selected' : '');
    el.style.background = c;
    el.onclick = () => { newEraColor = c; document.getElementById('era-custom-color').value = c; renderEraColorPicker(); };
    el.title = c;
    // Delete button (small x on hover)
    const del = document.createElement('button');
    del.textContent = '×';
    del.style.cssText = 'position:absolute;top:-5px;right:-5px;width:14px;height:14px;border-radius:50%;background:#e74c3c;color:white;border:none;cursor:pointer;font-size:9px;line-height:1;padding:0;display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity 0.15s;';
    del.onclick = (e) => { e.stopPropagation(); deleteEraColor(c); };
    container.addEventListener('mouseenter', () => del.style.opacity = '1');
    container.addEventListener('mouseleave', () => del.style.opacity = '0');
    container.appendChild(el);
    container.appendChild(del);
    wrap.appendChild(container);
  });
}

function flaskSaveEras() {
  fetch(`${FLASK_API}/eras`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eras: state.settings.eras || [] })
  }).catch(() => {});
}

function saveEra() {
  const emoji = document.getElementById('era-emoji-input')?.value.trim();
  const name = document.getElementById('era-name-input')?.value.trim();
  const start = document.getElementById('era-start-input')?.value;
  const end = document.getElementById('era-end-input')?.value;
  const comment = document.getElementById('era-comment-input')?.value.trim();
  if (!name || !start) { showToast('⚠️ Name aur start date zaroori hai!'); return; }
  if (!state.settings.eras) state.settings.eras = [];

  const wasEditing = !!editingEraId;
  if (wasEditing) {
    const era = state.settings.eras.find(e => e.id === editingEraId);
    if (era) {
      era.name = name; era.start = start; era.end = end || null;
      era.color = newEraColor; era.comment = comment || ''; era.emoji = emoji || '';
    }
    editingEraId = null;
  } else {
    state.settings.eras.push({ id: genId(), name, start, end: end || null, color: newEraColor, comment: comment || '', emoji: emoji || '', milestones: [] });
  }

  saveState();
  flaskSaveEras();
  document.getElementById('era-emoji-input').value = '';
  document.getElementById('era-name-input').value = '';
  document.getElementById('era-start-input').value = '';
  document.getElementById('era-end-input').value = '';
  document.getElementById('era-comment-input').value = '';
  toggleEraForm();
  renderEraCurrentView();
  showToast(wasEditing ? '✅ Era update ho gaya!' : '✅ Era save ho gaya!');
}

function deleteEra(id) {
  if (!confirm('Yeh era delete kar dein?')) return;
  state.settings.eras = (state.settings.eras || []).filter(e => e.id !== id);
  saveState();
  flaskSaveEras();
  renderEraCurrentView();
}

function getEraForDate(dateStr) {
  const eras = state.settings.eras || [];
  const d = new Date(dateStr);
  for (const era of eras) {
    const s = new Date(era.start);
    const e = era.end ? new Date(era.end) : new Date('9999-12-31');
    if (d >= s && d <= e) return era;
  }
  return null;
}

function eraMonthNav(dir) {
  eraViewMonth += dir;
  if (eraViewMonth > 11) { eraViewMonth = 0; eraViewYear++; }
  if (eraViewMonth < 0)  { eraViewMonth = 11; eraViewYear--; }
  renderEraCurrentView();
}

function eraGoToday() {
  eraViewYear = new Date().getFullYear();
  eraViewMonth = new Date().getMonth();
  renderEraCurrentView();
}

// Jo bhi view (timeline/grid) abhi active hai usko + legend ko refresh karo
function renderEraCurrentView() {
  renderEraLegend();
  if (eraCurrentView === 'grid') { updateEraMonthLabel(); renderEraGrid(); }
  else renderEraTimeline();
}

// ---- Sirf ek year ke overlapping eras nikalne ke liye ----
function erasOverlappingYear(eras, year) {
  return eras.filter(era => {
    const startYear = era.start ? new Date(era.start).getFullYear() : year;
    const endYear = era.end ? new Date(era.end).getFullYear() : 9999;
    return startYear <= year && year <= endYear;
  });
}

// ---- Saare eras ke saare milestones ko date -> [{era, milestone}] map mein badalta hai ----
function buildMilestoneMap() {
  const map = {};
  (state.settings.eras || []).forEach(era => {
    (era.milestones || []).forEach(m => {
      if (!m.date) return;
      if (!map[m.date]) map[m.date] = [];
      map[m.date].push({ era, milestone: m });
    });
  });
  return map;
}

function toggleEraYearView() {
  eraShowAllYears = !eraShowAllYears;
  renderEraLegend();
}

// Legend ko alag se render karta hai — timeline aur grid dono views isi ko use karte hain
function renderEraLegend() {
  const legend = document.getElementById('era-legend');
  if (!legend) return;
  const allEras = state.settings.eras || [];
  const eras = eraShowAllYears ? allEras : erasOverlappingYear(allEras, eraViewYear);

  if (allEras.length === 0) {
    legend.innerHTML = '<span style="font-size:0.8rem;color:var(--text2);">Koi era nahi hai abhi. "+ New Era" se banao.</span>';
  } else if (eras.length === 0) {
    legend.innerHTML = `<span style="font-size:0.8rem;color:var(--text2);">${eraViewYear} mein koi era nahi hai. "View All" try karo.</span>`;
  } else {
    legend.innerHTML = eras.map(era => `
      <div class="era-legend-chip" style="background:${era.color}22;color:${era.color};border-color:${era.color}44;cursor:pointer;" onclick="viewEra('${era.id}')" title="Is era par jaane ke liye click karo">
        <div style="width:8px;height:8px;border-radius:50%;background:${era.color};flex-shrink:0;"></div>
        ${era.emoji ? era.emoji + ' ' : ''}${era.name}
        <button onclick="event.stopPropagation();deleteEra('${era.id}')" style="background:none;border:none;cursor:pointer;color:${era.color};font-size:0.75rem;padding:0 0 0 4px;line-height:1;">✕</button>
      </div>
    `).join('');
  }

  const toggleBtn = document.getElementById('era-year-toggle-btn');
  if (toggleBtn) toggleBtn.textContent = eraShowAllYears ? `Sirf ${eraViewYear}` : 'View All';
  const yearLabel = document.getElementById('era-legend-year-label');
  if (yearLabel) yearLabel.textContent = eraShowAllYears ? 'Saare Eras' : `${eraViewYear} ke Eras`;
}

// Era par click karne par uske start month/year pe navigate karo + detail modal dikhao
function viewEra(id) {
  const era = (state.settings.eras || []).find(e => e.id === id);
  if (!era) return;
  const startDate = new Date(era.start);
  if (!isNaN(startDate)) {
    eraViewYear = startDate.getFullYear();
    eraViewMonth = startDate.getMonth();
  }
  renderEraCurrentView();
  showEraDetailModal(era);
}

function eraFmtDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  return isNaN(dt) ? d : dt.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

function showEraDetailModal(era) {
  const wrap = document.getElementById('era-view-modal-content');
  if (!wrap) return;
  const safeComment = (era.comment || '').replace(/</g, '&lt;');
  wrap.innerHTML = `
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;padding-right:24px;">
      <div style="width:16px;height:16px;border-radius:50%;background:${era.color};flex-shrink:0;"></div>
      <h2 class="modal-title" style="margin:0;">${era.emoji ? era.emoji + ' ' : ''}${era.name}</h2>
    </div>
    <div style="font-family:var(--font-mono);font-size:0.85rem;color:var(--text2);margin-bottom:16px;">
      ${eraFmtDate(era.start)} → ${era.end ? eraFmtDate(era.end) : 'Ongoing'}
    </div>
    <div style="font-size:0.75rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--text2);margin-bottom:6px;">Comment</div>
    <div style="background:var(--surface2);border:1px solid var(--border);border-radius:10px;padding:12px 14px;font-size:0.88rem;color:var(--text);white-space:pre-wrap;margin-bottom:18px;min-height:20px;">
      ${safeComment ? safeComment : '<span style="color:var(--text2);font-style:italic;">Koi comment nahi likha gaya.</span>'}
    </div>
    <div style="font-size:0.75rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--text2);margin-bottom:6px;">📌 Milestones</div>
    <div id="era-milestones-list" style="margin-bottom:10px;"></div>
    <div style="display:flex;gap:6px;margin-bottom:18px;flex-wrap:wrap;">
      <input type="date" id="era-milestone-date-input" style="flex:1;min-width:120px;">
      <input type="text" id="era-milestone-note-input" placeholder="Note (e.g. New job start)" style="flex:2;min-width:140px;">
      <button class="btn btn-outline btn-sm" onclick="addEraMilestone('${era.id}')">+ Add</button>
    </div>
    <div style="display:flex;gap:8px;">
      <button class="btn btn-outline btn-sm" onclick="closeModal('era-view-modal');editEraFromModal('${era.id}')">✏️ Edit</button>
      <button class="btn btn-outline btn-sm" onclick="closeModal('era-view-modal');deleteEra('${era.id}')">🗑 Delete</button>
      <button class="btn btn-primary btn-sm" style="margin-left:auto;" onclick="closeModal('era-view-modal')">Close</button>
    </div>
  `;
  renderEraMilestonesList(era);
  showModal('era-view-modal');
}

function renderEraMilestonesList(era) {
  const wrap = document.getElementById('era-milestones-list');
  if (!wrap) return;
  const milestones = (era.milestones || []).slice().sort((a, b) => new Date(a.date) - new Date(b.date));
  if (milestones.length === 0) {
    wrap.innerHTML = '<div style="font-size:0.8rem;color:var(--text2);font-style:italic;">Koi milestone nahi hai abhi.</div>';
    return;
  }
  wrap.innerHTML = milestones.map(m => `
    <div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--border);">
      <span style="font-family:var(--font-mono);font-size:0.72rem;color:var(--text2);white-space:nowrap;">${eraFmtDate(m.date)}</span>
      <span style="flex:1;font-size:0.83rem;color:var(--text);">${(m.note || '').replace(/</g, '&lt;')}</span>
      <button onclick="deleteEraMilestone('${era.id}','${m.id}')" style="background:none;border:none;cursor:pointer;color:var(--text2);font-size:0.8rem;">✕</button>
    </div>
  `).join('');
}

function addEraMilestone(eraId) {
  const era = (state.settings.eras || []).find(e => e.id === eraId);
  if (!era) return;
  const dateInput = document.getElementById('era-milestone-date-input');
  const noteInput = document.getElementById('era-milestone-note-input');
  const date = dateInput?.value;
  const note = noteInput?.value.trim();
  if (!date || !note) { showToast('⚠️ Date aur note dono chahiye!'); return; }
  if (!era.milestones) era.milestones = [];
  era.milestones.push({ id: genId(), date, note });
  saveState();
  flaskSaveEras();
  dateInput.value = '';
  noteInput.value = '';
  renderEraMilestonesList(era);
  renderEraCurrentView();
  showToast('📌 Milestone add ho gaya!');
}

function deleteEraMilestone(eraId, milestoneId) {
  const era = (state.settings.eras || []).find(e => e.id === eraId);
  if (!era) return;
  era.milestones = (era.milestones || []).filter(m => m.id !== milestoneId);
  saveState();
  flaskSaveEras();
  renderEraMilestonesList(era);
  renderEraCurrentView();
}

function editEraFromModal(id) {
  const era = (state.settings.eras || []).find(e => e.id === id);
  if (!era) return;
  openEraForm(era);
  document.getElementById('era-add-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function updateEraMonthLabel() {
  const monthLabel = document.getElementById('era-month-label');
  if (monthLabel) monthLabel.textContent = new Date(eraViewYear, eraViewMonth, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function setEraStarFilter(f) {
  eraStarFilter = f;
  document.getElementById('era-filter-all').classList.toggle('active', f === 'all');
  document.getElementById('era-filter-starred').classList.toggle('active', f === 'starred');
  if (eraCurrentView === 'grid') renderEraGrid();
  else renderEraTimeline();
}

function renderEraTimeline() {
  const eras = state.settings.eras || [];

  // Month label
  updateEraMonthLabel();

  // Legend
  renderEraLegend();

  // Build days of month
  const container = document.getElementById('era-timeline-container');
  if (!container) return;
  container.innerHTML = '';

  const daysInMonth = new Date(eraViewYear, eraViewMonth + 1, 0).getDate();
  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);

  // Build entry map by date
  const entryMap = {};
  state.entries.forEach(entry => {
    const d = entry.date ? entry.date.slice(0, 10) : null;
    if (!d) return;
    if (eraStarFilter === 'starred' && !entry.starred) return;
    if (!entryMap[d]) entryMap[d] = [];
    entryMap[d].push(entry);
  });

  // Build milestone map by date (across all eras)
  const milestoneMap = buildMilestoneMap();

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${eraViewYear}-${String(eraViewMonth + 1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    const era = getEraForDate(dateStr);
    const entries = entryMap[dateStr] || [];
    const dayMilestones = milestoneMap[dateStr] || [];
    const isToday = dateStr === todayStr;
    const dayName = new Date(dateStr).toLocaleDateString('en-US', { weekday: 'short' });

    const row = document.createElement('div');
    row.className = 'era-day-row';

    const dot = document.createElement('div');
    dot.className = 'era-day-dot' + (entries.length > 0 ? ' has-entry' : '');
    row.appendChild(dot);

    const card = document.createElement('div');
    card.className = 'era-day-card';
    if (isToday) card.style.borderColor = 'var(--accent)';
    if (isToday) card.style.boxShadow = '0 0 0 2px var(--accent-light)';

    // Date
    const dateDiv = document.createElement('div');
    dateDiv.className = 'era-day-date';
    dateDiv.innerHTML = `<div style="font-weight:${isToday?'800':'400'};color:${isToday?'var(--accent)':'var(--text2)'};">${day}</div><div style="font-size:0.68rem;">${dayName}</div>`;
    card.appendChild(dateDiv);

    // Era band
    const band = document.createElement('div');
    band.className = 'era-day-era-band';
    band.style.background = era ? era.color : 'var(--border)';
    band.style.opacity = era ? '1' : '0.3';
    band.title = era ? era.name : '';
    if (era) { band.style.cursor = 'pointer'; band.onclick = () => viewEra(era.id); }
    card.appendChild(band);

    // Entries
    const entriesDiv = document.createElement('div');
    entriesDiv.className = 'era-day-entries';
    if (entries.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'era-day-empty';
      empty.textContent = era ? ((era.emoji ? era.emoji + ' ' : '') + era.name) : '—';
      entriesDiv.appendChild(empty);
    } else {
      entries.forEach(e => {
        const t = document.createElement('div');
        t.className = 'era-day-entry-title';
        t.innerHTML = (e.starred ? '<span class="star-inline">★</span>' : '') + (e.title || 'Untitled');
        t.onclick = () => openDetail(e.id);
        entriesDiv.appendChild(t);
      });
    }
    // Milestone pins for this day
    dayMilestones.forEach(({ era: mEra, milestone }) => {
      const pin = document.createElement('div');
      pin.style.cssText = 'font-size:0.76rem;color:var(--accent);cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
      pin.textContent = `📌 ${milestone.note}`;
      pin.title = `${mEra.name}: ${milestone.note}`;
      pin.onclick = () => viewEra(mEra.id);
      entriesDiv.appendChild(pin);
    });
    card.appendChild(entriesDiv);

    // Era badge
    if (era) {
      const badge = document.createElement('div');
      badge.className = 'era-label-badge';
      badge.style.background = era.color + '22';
      badge.style.color = era.color;
      badge.style.cursor = 'pointer';
      badge.textContent = (era.emoji ? era.emoji + ' ' : '') + era.name;
      badge.onclick = () => viewEra(era.id);
      card.appendChild(badge);
    }

    row.appendChild(card);
    container.appendChild(row);
  }
}

// =====================================
//  ERA VIEW TOGGLE
// =====================================
let eraCurrentView = 'timeline'; // 'timeline' or 'grid'

function setEraView(view) {
  eraCurrentView = view;
  document.getElementById('era-timeline-container').style.display = view === 'timeline' ? '' : 'none';
  document.getElementById('era-grid-container').style.display = view === 'grid' ? '' : 'none';
  document.getElementById('era-view-timeline-btn').classList.toggle('active-view-btn', view === 'timeline');
  document.getElementById('era-view-grid-btn').classList.toggle('active-view-btn', view === 'grid');
  renderEraLegend();
  if (view === 'timeline') renderEraTimeline();
  else renderEraGrid();
}

// =====================================
//  ERA GRID VIEW
// =====================================
function renderEraGrid() {
  const container = document.getElementById('era-grid-container');
  if (!container) return;
  container.innerHTML = '';

  const daysInMonth = new Date(eraViewYear, eraViewMonth + 1, 0).getDate();
  const firstDow = new Date(eraViewYear, eraViewMonth, 1).getDay(); // 0=Sun
  const todayStr = new Date().toISOString().slice(0, 10);

  // Build entry map
  const entryMap = {};
  state.entries.forEach(e => {
    const d = e.date ? e.date.slice(0, 10) : null;
    if (!d) return;
    if (eraStarFilter === 'starred' && !e.starred) return;
    if (!entryMap[d]) entryMap[d] = [];
    entryMap[d].push(e);
  });

  // Build milestone map (across all eras)
  const milestoneMap = buildMilestoneMap();

  // Day-of-week headers
  const headerDiv = document.createElement('div');
  headerDiv.className = 'era-grid-header';
  ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].forEach(d => {
    const h = document.createElement('div');
    h.className = 'era-grid-dow';
    h.textContent = d;
    headerDiv.appendChild(h);
  });
  container.appendChild(headerDiv);

  const gridDiv = document.createElement('div');
  gridDiv.className = 'era-grid-wrap';

  // Empty cells before first day
  for (let i = 0; i < firstDow; i++) {
    const empty = document.createElement('div');
    empty.className = 'era-grid-cell empty';
    gridDiv.appendChild(empty);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${eraViewYear}-${String(eraViewMonth+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    const era = getEraForDate(dateStr);
    const entries = entryMap[dateStr] || [];
    const dayMilestones = milestoneMap[dateStr] || [];
    const isToday = dateStr === todayStr;

    const cell = document.createElement('div');
    cell.className = 'era-grid-cell' + (isToday ? ' today' : '');

    // Era background color
    if (era) {
      cell.style.background = era.color + '33';
      cell.style.borderColor = era.color + '66';
    } else {
      cell.style.background = 'var(--surface)';
      cell.style.borderColor = 'var(--border)';
    }

    // Day number (+ era emoji, if set)
    const num = document.createElement('div');
    num.className = 'era-grid-day-num';
    num.innerHTML = era && era.emoji ? `${day} <span style="font-size:0.68rem;">${era.emoji}</span>` : `${day}`;
    num.style.color = isToday ? 'var(--accent)' : (era ? era.color : 'var(--text)');
    cell.appendChild(num);

    // Milestone pin (top-left)
    if (dayMilestones.length > 0) {
      const pin = document.createElement('div');
      pin.style.cssText = 'position:absolute;top:2px;left:3px;font-size:0.6rem;z-index:2;cursor:pointer;';
      pin.textContent = '📌';
      pin.title = dayMilestones.map(dm => `${dm.era.name}: ${dm.milestone.note}`).join('\n');
      pin.onclick = (e) => { e.stopPropagation(); viewEra(dayMilestones[0].era.id); };
      cell.appendChild(pin);
    }

    // Entry dot
    if (entries.length > 0) {
      const dot = document.createElement('div');
      dot.className = 'era-grid-dot';
      dot.style.background = era ? era.color : 'var(--accent)';
      cell.appendChild(dot);
    }

    // Era bar at bottom
    if (era) {
      const bar = document.createElement('div');
      bar.className = 'era-grid-era-bar';
      bar.style.background = era.color;
      bar.style.cursor = 'pointer';
      bar.title = era.name;
      bar.onclick = (e) => { e.stopPropagation(); viewEra(era.id); };
      cell.appendChild(bar);
    }

    // Click: if entries exist open first, else show date toast
    if (entries.length === 1) {
      cell.onclick = () => openDetail(entries[0].id);
    } else if (entries.length > 1) {
      cell.onclick = () => {
        // show mini picker — open first entry for now, toast tells count
        showToast(`${entries.length} entries on this day`);
        openDetail(entries[0].id);
      };
      // badge
      const badge = document.createElement('div');
      badge.style.cssText = 'position:absolute;top:2px;right:3px;font-size:0.6rem;font-weight:800;color:white;background:var(--accent);border-radius:8px;padding:0 4px;line-height:1.4;z-index:2;';
      badge.textContent = entries.length;
      cell.appendChild(badge);
    } else {
      cell.title = era ? era.name : '';
    }

    gridDiv.appendChild(cell);
  }

  container.appendChild(gridDiv);

  // Era legend below grid (year-filtered, same as top legend)
  const allEras = state.settings.eras || [];
  const eras = eraShowAllYears ? allEras : erasOverlappingYear(allEras, eraViewYear);
  if (eras.length > 0) {
    const leg = document.createElement('div');
    leg.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:14px;';
    eras.forEach(era => {
      const chip = document.createElement('div');
      chip.style.cssText = `display:flex;align-items:center;gap:5px;padding:3px 10px;border-radius:12px;font-size:0.72rem;font-weight:700;background:${era.color}22;color:${era.color};cursor:pointer;`;
      chip.innerHTML = `<div style="width:8px;height:8px;border-radius:50%;background:${era.color};"></div>${era.emoji ? era.emoji + ' ' : ''}${era.name}`;
      chip.onclick = () => viewEra(era.id);
      leg.appendChild(chip);
    });
    container.appendChild(leg);
  }
}

// =====================================
//  ERA EXPORT / IMPORT
// =====================================
function exportEras() {
  const eras = state.settings.eras || [];
  if (eras.length === 0) { showToast('⚠️ Koi era nahi hai export karne ke liye!'); return; }
  const data = JSON.stringify({ eras, exportedAt: new Date().toISOString() }, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'my_eras_' + new Date().toISOString().slice(0,10) + '.json';
  a.click();
  URL.revokeObjectURL(a.href);
  showToast('✅ Eras export ho gaye!');
}

function importEras(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const data = JSON.parse(e.target.result);
      const incoming = data.eras || data; // support both formats
      if (!Array.isArray(incoming)) { showToast('❌ Invalid file format!'); return; }
      // Merge: skip duplicates by id
      if (!state.settings.eras) state.settings.eras = [];
      let added = 0;
      incoming.forEach(era => {
        if (!state.settings.eras.find(e => e.id === era.id)) {
          state.settings.eras.push(era);
          added++;
        }
      });
      saveState();
      renderEraCurrentView();
      showToast(`✅ ${added} era(s) import ho gaye!`);
    } catch(err) {
      showToast('❌ File read nahi ho saki!');
    }
  };
  reader.readAsText(file);
  event.target.value = ''; // reset input
}

