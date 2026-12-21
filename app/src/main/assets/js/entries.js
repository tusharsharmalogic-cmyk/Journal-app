// =====================================
//  ENTRIES LIST
// =====================================
function renderEntriesList() {
  const container = document.getElementById('entries-list-container');
  if (!container) return;

  populateEntriesEraFilter();
  const selectedEraId = document.getElementById('entries-era-filter')?.value || '';

  let entries = state.entries;
  if (selectedEraId) {
    entries = entries.filter(entry => {
      const era = getEraForDate(entry.date);
      return era && era.id === selectedEraId;
    });
  }

  if (entries.length === 0) {
    const msg = selectedEraId ? 'Is era mein koi entry nahi hai.' : 'No entries yet. Start writing!';
    container.innerHTML = `<div class="empty-state"><div class="icon">📖</div><p>${msg}</p></div>`;
    return;
  }
  container.innerHTML = '';
  entries.forEach(entry => {
    container.appendChild(makeEntryCard(entry, false));
  });
}

// Era dropdown ko current eras se refresh karta hai, selection preserve karte hue
function populateEntriesEraFilter() {
  const select = document.getElementById('entries-era-filter');
  if (!select) return;
  const eras = state.settings.eras || [];
  const currentVal = select.value;
  select.innerHTML = '<option value="">All Eras</option>' +
    eras.map(era => `<option value="${era.id}">${era.emoji ? era.emoji + ' ' : ''}${era.name}</option>`).join('');
  if (eras.find(e => e.id === currentVal)) select.value = currentVal;
}

function makeEntryCard(entry, forBackup=false) {
  const card = document.createElement('div');
  card.className = 'entry-card';
  const date = new Date(entry.date).toLocaleString('en-US', { dateStyle:'medium', timeStyle:'short' });
  const tagsHtml = (entry.tags||[]).map(t => `<span class="meta-badge">#${t}</span>`).join('');
  const wt = entry.writingTime ? formatTime(entry.writingTime) : '—';
  card.innerHTML = `
    <div class="entry-card-header">
      ${forBackup ? `<input type="checkbox" class="entry-checkbox backup-checkbox" data-id="${entry.id}">` : ''}
      <div style="flex:1">
        <div class="entry-card-title">${entry.starred ? '⭐ ' : ''}${entry.title || 'Untitled'}</div>
        <div class="entry-card-meta">
          <span class="meta-badge">📅 ${date}</span>
          ${entry.mood ? `<span class="meta-badge mood">${entry.mood}</span>` : ''}
          ${entry.category ? `<span class="meta-badge cat">🗂 ${entry.category}</span>` : ''}
          <span class="meta-badge">📝 ${entry.wordCount||0} words</span>
          <span class="meta-badge">⏱ ${wt}</span>
          ${tagsHtml}
          ${(state.settings.driveUploaded || {})[entry.id]
            ? `<span id="drive-tag-${entry.id}" class="meta-badge" style="background:#e8f5e9;color:#2e7d32;border:1px solid #a5d6a7;">☁️ Uploaded</span>`
            : `<span id="drive-tag-${entry.id}" class="meta-badge" style="background:#fff3e0;color:#e65100;border:1px solid #ffcc80;">📤 Not on Drive</span>`
          }
        </div>
      </div>
      ${!forBackup ? `<button class="star-btn ${entry.starred?'starred':''}" onclick="event.stopPropagation();toggleStar('${entry.id}')" title="Favourite">★</button>` : ''}
    </div>
    <div class="entry-card-preview">${entry.text || (entry.cqAnswers ? Object.values(entry.cqAnswers).find(a=>a) || '' : '')}</div>
    ${!forBackup ? `<div class="entry-card-actions">
      <button class="btn btn-outline btn-sm" onclick="openDetail('${entry.id}')">👁 View</button>
      <button class="btn btn-outline btn-sm" onclick="openEdit('${entry.id}')">✏ Edit</button>
      <button class="btn btn-outline btn-sm" onclick="downloadEntry(getEntry('${entry.id}'),'json')">⬇ JSON</button>
      <button class="btn btn-danger btn-sm" onclick="deleteEntry('${entry.id}')">🗑</button>
    </div>` : ''}
  `;
  if (!forBackup) card.addEventListener('dblclick', () => openDetail(entry.id));
  return card;
}

function formatTime(secs) {
  if (!secs) return '0s';
  if (secs < 60) return secs + 's';
  const m = Math.floor(secs/60); const s = secs%60;
  return m + 'm ' + (s>0?s+'s':'');
}

function getEntry(id) { return state.entries.find(e => e.id === id); }

// =====================================
//  DETAIL VIEW
// =====================================
function openDetail(id) {
  currentDetailId = id;
  const entry = getEntry(id);
  if (!entry) return;
  const date = new Date(entry.date).toLocaleString('en-US', { dateStyle:'full', timeStyle:'medium' });
  const tagsHtml = (entry.tags||[]).map(t => `<span class="meta-badge">#${t}</span>`).join('');
  const wt = entry.writingTime ? formatTime(entry.writingTime) : '—';

  let cqHtml = '';
  if (entry.cqAnswers && Object.keys(entry.cqAnswers).length > 0) {
    cqHtml = `<div class="detail-qa"><h4>Custom Questions</h4>`;
    for (const [q, a] of Object.entries(entry.cqAnswers)) {
      if (a) cqHtml += `<div class="qa-pair"><div class="q">Q: ${q}</div><div class="a">${a}</div></div>`;
    }
    cqHtml += '</div>';
  }

  document.getElementById('detail-modal-content').innerHTML = `
    <h2 class="modal-title" style="padding-right:32px">${entry.title || 'Untitled'}</h2>
    <div class="detail-meta">
      <span class="meta-badge">📅 ${date}</span>
      ${entry.mood ? `<span class="meta-badge mood">${entry.mood}</span>` : ''}
      ${entry.category ? `<span class="meta-badge cat">🗂 ${entry.category}</span>` : ''}
      <span class="meta-badge">📝 ${entry.wordCount||0} words</span>
      <span class="meta-badge">⏱ ${wt}</span>
      ${tagsHtml}
      ${(state.settings.driveUploaded || {})[entry.id]
        ? `<span class="meta-badge" style="background:#e8f5e9;color:#2e7d32;border:1px solid #a5d6a7;">☁️ Uploaded</span>`
        : `<span class="meta-badge" style="background:#fff3e0;color:#e65100;border:1px solid #ffcc80;">📤 Not on Drive</span>`
      }
    </div>
    ${cqHtml}
    ${entry.text ? `<div class="detail-content">${entry.text}</div>` : ''}
  `;
  showModal('detail-modal');
  const starBtn = document.getElementById('detail-star-btn');
  if (starBtn) {
    starBtn.textContent = entry.starred ? '★ Starred' : '☆ Favourite';
    starBtn.style.color = entry.starred ? '#f5c518' : '';
    starBtn.style.borderColor = entry.starred ? '#f5c518' : '';
  }
}

function editCurrentEntry() { if (currentDetailId) { closeModal('detail-modal'); openEdit(currentDetailId); } }

function deleteCurrentEntry() {
  if (currentDetailId && confirm('Delete this entry?')) {
    deleteEntry(currentDetailId);
    closeModal('detail-modal');
  }
}

function exportEntry(fmt) {
  if (currentDetailId) downloadEntry(getEntry(currentDetailId), fmt);
}

// =====================================
//  EDIT ENTRY
// =====================================
function populateEditCQ(entry) {
  const section = document.getElementById('edit-cq-section');
  if (!section) return;
  section.innerHTML = '';
  if (!entry.cqAnswers || Object.keys(entry.cqAnswers).length === 0) return;
  let idx = 0;
  for (const [question, answer] of Object.entries(entry.cqAnswers)) {
    const div = document.createElement('div');
    div.className = 'form-group';
    div.innerHTML = '<label class="form-label">' + question + '</label><textarea id="edit-cq-ans-' + idx.toString() + '" style="min-height:80px;">' + (answer || '') + '</textarea>';
    section.appendChild(div);
    idx++;
  }
}

function openEdit(id) {
  const entry = getEntry(id);
  if (!entry) return;
  currentDetailId = id;
  document.getElementById('edit-title').value = entry.title || '';
  editSelectedMood = entry.mood || '';
  editTags = [...(entry.tags||[])];
  renderMoodGrid('edit-mood-grid');
  renderTagsInWrap('edit-tags-wrap', editTags, 'removeEditTag');
  populateCategorySelect('edit-category');
  document.getElementById('edit-category').value = entry.category || '';
  showModal('edit-modal');
  populateEditCQ(entry);
}

function saveEdit() {
  const entry = getEntry(currentDetailId);
  if (!entry) return;
  entry.title = document.getElementById('edit-title').value.trim();
  entry.mood = editSelectedMood;
  entry.category = document.getElementById('edit-category').value;
  // Capture edited custom questions
  const cqSection = document.getElementById('edit-cq-section');
  if (cqSection) {
    const newCqAnswers = {};
    const groups = cqSection.querySelectorAll('.form-group');
    groups.forEach(group => {
      const question = group.querySelector('.form-label')?.textContent.trim();
      const answer = group.querySelector('textarea')?.value.trim() || '';
      if (question) newCqAnswers[question] = answer;
    });
    entry.cqAnswers = newCqAnswers;
  }
  entry.tags = [...editTags];
  entry.wordCount = entry.text ? entry.text.trim().split(/\s+/).filter(Boolean).length : 0;
  saveState();
  closeModal('edit-modal');
  showToast('✅ Entry updated!');
  refreshPage();
}

// =====================================
//  DELETE
// =====================================
function deleteEntry(id) {
  if (!confirm('Delete this entry? This cannot be undone.')) return;
  state.entries = state.entries.filter(e => e.id !== id);
  saveState(); refreshPage(); showToast('Entry deleted.');
}

