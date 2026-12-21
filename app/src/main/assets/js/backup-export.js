// =====================================
//  BACKUP & RESTORE
// =====================================
function renderBackupList() {
  const container = document.getElementById('backup-entries-list');
  if (!container) return;
  let entries = state.entries;
  // Apply active date filter if set
  const from = document.getElementById('backup-date-from')?.value;
  const to = document.getElementById('backup-date-to')?.value;
  if (from) entries = entries.filter(e => e.date && e.date >= from);
  if (to) entries = entries.filter(e => e.date && e.date <= to + 'T23:59:59');
  if (entries.length === 0) { container.innerHTML = `<div class="empty-state"><div class="icon">💾</div><p>No entries found for selected range.</p></div>`; return; }
  container.innerHTML = '';
  entries.forEach(e => container.appendChild(makeEntryCard(e, true)));
  updateBackupCount();
  const info = document.getElementById('backup-filter-info');
  if (info) info.textContent = (from || to) ? `Showing ${entries.length} of ${state.entries.length} entries` : `${entries.length} entries total`;
}

// ---- Last backup times ----
function renderLastBackupTimes() {
  const fmt = key => {
    const t = localStorage.getItem(key);
    if (!t) return 'Never';
    return new Date(t).toLocaleString('en-IN', {day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
  };
  const el = id => document.getElementById(id);
  if (el('last-backup-journal')) el('last-backup-journal').textContent = fmt('last_backup_journal');
  if (el('last-backup-eras')) el('last-backup-eras').textContent = fmt('last_backup_eras');
  if (el('last-backup-settings')) el('last-backup-settings').textContent = fmt('last_backup_settings');
  if (el('last-backup-capture')) el('last-backup-capture').textContent = fmt('last_backup_capture');
}

// ---- Date filter for backup entries ----
function applyBackupQuickRange() {
  const val = document.getElementById('backup-quick-range')?.value;
  if (!val || val === 'all') {
    if (val === 'all') {
      document.getElementById('backup-date-from').value = '';
      document.getElementById('backup-date-to').value = '';
    }
    if (!val) return;
  } else {
    const days = parseInt(val);
    const to = new Date();
    const from = new Date(); from.setDate(from.getDate() - days);
    document.getElementById('backup-date-from').value = from.toISOString().slice(0,10);
    document.getElementById('backup-date-to').value = to.toISOString().slice(0,10);
  }
  renderBackupList();
}

function applyBackupDateFilter() { renderBackupList(); }

function clearBackupFilter() {
  document.getElementById('backup-date-from').value = '';
  document.getElementById('backup-date-to').value = '';
  document.getElementById('backup-quick-range').value = '';
  renderBackupList();
}

// ---- Export filtered entries ----
function exportFiltered() {
  const from = document.getElementById('backup-date-from')?.value;
  const to = document.getElementById('backup-date-to')?.value;
  let entries = state.entries;
  if (from) entries = entries.filter(e => e.date && e.date >= from);
  if (to) entries = entries.filter(e => e.date && e.date <= to + 'T23:59:59');
  if (!entries.length) { showToast('⚠️ No entries in selected range!'); return; }
  const slug = 'journal_filtered_' + new Date().toISOString().slice(0,10);
  downloadFile(JSON.stringify(entries, null, 2), slug + '.json', 'application/json');
  localStorage.setItem('last_backup_journal', new Date().toISOString());
  renderLastBackupTimes();
  showToast('✅ Exported ' + entries.length + ' entries!');
}

// ---- Eras backup ----
function exportErasBackup() {
  const eras = state.settings.eras || [];
  downloadFile(JSON.stringify({ eras, exportedAt: new Date().toISOString() }, null, 2), 'eras_backup_' + new Date().toISOString().slice(0,10) + '.json', 'application/json');
  localStorage.setItem('last_backup_eras', new Date().toISOString());
  renderLastBackupTimes();
  showToast('✅ Eras exported!');
}
function importErasBackup(event) {
  const file = event.target.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const data = JSON.parse(e.target.result);
      const eras = data.eras || data;
      if (!Array.isArray(eras)) { showToast('❌ Invalid eras file!'); return; }
      if (!confirm(`Import ${eras.length} eras? This will replace existing eras.`)) return;
      state.settings.eras = eras; saveState();
      renderEraCurrentView();
      showToast('✅ Eras imported!');
    } catch { showToast('❌ Could not read file!'); }
  };
  reader.readAsText(file);
  event.target.value = '';
}

// ---- Settings backup ----
function exportSettingsBackup() {
  const data = { settings: state.settings, exportedAt: new Date().toISOString() };
  downloadFile(JSON.stringify(data, null, 2), 'settings_backup_' + new Date().toISOString().slice(0,10) + '.json', 'application/json');
  localStorage.setItem('last_backup_settings', new Date().toISOString());
  renderLastBackupTimes();
  showToast('✅ Settings exported!');
}
function importSettingsBackup(event) {
  const file = event.target.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const data = JSON.parse(e.target.result);
      const settings = data.settings || data;
      if (!settings || typeof settings !== 'object') { showToast('❌ Invalid settings file!'); return; }
      if (!confirm('Import settings? Current settings will be overwritten.')) return;
      state.settings = { ...state.settings, ...settings };
      saveState(); refreshPage();
      showToast('✅ Settings imported!');
    } catch { showToast('❌ Could not read file!'); }
  };
  reader.readAsText(file);
  event.target.value = '';
}

// ---- Capture backup ----
function exportCaptureBackup() {
  const items = getBDItems();
  const cats = getBDCategories();
  const data = { items, categories: cats, priorities: getBDPriorities(), exportedAt: new Date().toISOString() };
  downloadFile(JSON.stringify(data, null, 2), 'capture_backup_' + new Date().toISOString().slice(0,10) + '.json', 'application/json');
  localStorage.setItem('last_backup_capture', new Date().toISOString());
  renderLastBackupTimes();
  showToast('✅ Capture backup exported!');
}
function importCaptureBackup(event) {
  const file = event.target.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const data = JSON.parse(e.target.result);
      const items = data.items || data;
      const cats = data.categories;
      if (!Array.isArray(items)) { showToast('❌ Invalid capture file!'); return; }
      if (!confirm(`Import ${items.length} capture items? This will replace existing items.`)) return;
      saveBDItems(items);
      if (cats && Array.isArray(cats)) saveBDCategoriesLocal(cats);
      if (data.priorities && Array.isArray(data.priorities)) saveBDPrisLocal(data.priorities);
      renderBDList();
      showToast('✅ Capture data imported!');
    } catch { showToast('❌ Could not read file!'); }
  };
  reader.readAsText(file);
  event.target.value = '';
}


function updateBackupCount() {
  const checked = document.querySelectorAll('.backup-checkbox:checked').length;
  document.getElementById('backup-selected-count').textContent = checked ? checked + ' selected' : '';
}

document.addEventListener('change', e => { if (e.target.classList.contains('backup-checkbox')) updateBackupCount(); });

function selectAllBackup() { document.querySelectorAll('.backup-checkbox').forEach(c => c.checked=true); updateBackupCount(); }
function deselectAllBackup() { document.querySelectorAll('.backup-checkbox').forEach(c => c.checked=false); updateBackupCount(); }

function getSelectedIds() {
  return [...document.querySelectorAll('.backup-checkbox:checked')].map(c => c.dataset.id);
}

// =====================================
//  EXPORT / IMPORT
// =====================================
function entryToTxt(entry) {
  const date = new Date(entry.date).toLocaleString('en-US', { dateStyle:'full', timeStyle:'medium' });
  let out = `TITLE: ${entry.title || 'Untitled'}\n`;
  out += `DATE: ${date}\n`;
  out += `DATE_ISO: ${entry.date || new Date().toISOString()}\n`;
  out += `MOOD: ${entry.mood || 'Not set'}\n`;
  out += `CATEGORY: ${entry.category || 'None'}\n`;
  out += `TAGS: ${(entry.tags||[]).map(t=>'#'+t).join(' ') || 'None'}\n`;
  out += `WORDS: ${entry.wordCount || 0}\n`;
  out += `WRITING TIME: ${formatTime(entry.writingTime||0)}\n`;
  if (entry.cqAnswers && Object.keys(entry.cqAnswers).length > 0) {
    out += '\n--- CUSTOM QUESTIONS ---\n';
    out += 'FORMAT GUIDE: "X: answer -> (Y [if X = answer]: answer | Z: answer)" = Y and Z are follow-up questions of X; the [if ...] part is the condition on X that made Y appear. "{Field: value; Field: value}" = one combined answer with several fields. "#1 {...} #2 {...}" = the same combined answer repeated (rows). "[Note: ...]" = a fixed note the user wrote for you (the AI) about that exact question/block; it is context, not an answer. A slider/number value is just the number the person entered; "(out of N)" appears only for rating scales and then N is the scale maximum.\n';
    for (const [q, a] of Object.entries(entry.cqAnswers)) {
      if (a) out += `Q: ${q}\nA: ${a}\n`;
    }
  }
  out += '\n--- ENTRY ---\n';
  out += (entry.text || '') + '\n';
  out += '\n' + '='.repeat(60) + '\n';
  return out;
}

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

function downloadEntry(entry, fmt) {
  if (!entry) return;
  const slug = (entry.title || 'entry').replace(/[^a-z0-9]/gi,'_').toLowerCase().slice(0,40);
  downloadFile(JSON.stringify(entry, null, 2), slug+'.json', 'application/json');
}

function exportAll(fmt) {
  const slug = 'journal_all_' + new Date().toISOString().slice(0,10);
  downloadFile(JSON.stringify(state.entries, null, 2), slug+'.json', 'application/json');
  localStorage.setItem('last_backup_journal', new Date().toISOString());
  renderLastBackupTimes();
  showToast('✅ Exported ' + state.entries.length + ' entries!');
}

function exportSelected(fmt) {
  const ids = getSelectedIds();
  if (!ids.length) { showToast('⚠️ No entries selected!'); return; }
  const sel = state.entries.filter(e => ids.includes(e.id));
  const slug = 'journal_selected_' + new Date().toISOString().slice(0,10);
  downloadFile(JSON.stringify(sel, null, 2), slug+'.json', 'application/json');
  localStorage.setItem('last_backup_journal', new Date().toISOString());
  renderLastBackupTimes();
  showToast('✅ Exported ' + sel.length + ' entries!');
}

async function exportZip() {
  if (typeof JSZip === 'undefined') { showToast('⚠️ JSZip not loaded'); return; }
  const ids = getSelectedIds();
  const entries = ids.length ? state.entries.filter(e => ids.includes(e.id)) : state.entries;
  const zip = new JSZip();
  entries.forEach(entry => {
    const slug = (entry.title || 'entry').replace(/[^a-z0-9]/gi,'_').toLowerCase().slice(0,40);
    zip.file(slug + '_' + entry.id + '.json', JSON.stringify(entry, null, 2));
  });
  const blob = await zip.generateAsync({ type: 'blob' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'journal_backup_' + new Date().toISOString().slice(0,10) + '.zip';
  a.click();
  showToast('✅ ZIP created with ' + entries.length + ' entries!');
}

function importFile(event, fmt) {
  const files = Array.from(event.target.files);
  if (!files.length) return;

  let totalImported = 0;
  let filesProcessed = 0;
  const allNew = [];

  files.forEach(file => {
    const reader = new FileReader();
    reader.onload = e => {
      try {
        let imported = [];
        if (fmt === 'json') {
          const data = JSON.parse(e.target.result);
          imported = Array.isArray(data) ? data : [data];
        } else {
          const text = e.target.result;
          // Split multiple entries by separator
          const parts = text.split(/={60,}/);
          parts.forEach(part => {
            if (!part.trim()) return;

            // Helper to extract field value
            const get = (key) => {
              const m = part.match(new RegExp(key + ': (.+)'));
              return m ? m[1].trim() : '';
            };

            // Parse writing time — handles "5m 30s", "45s", "2m", "05:30" formats
            const parseTime = (str) => {
              if (!str || str === '—') return 0;
              // "MM:SS" format
              const colonFmt = str.match(/^(\d+):(\d+)$/);
              if (colonFmt) return parseInt(colonFmt[1]) * 60 + parseInt(colonFmt[2]);
              // "5m 30s" or "5m" or "30s" format
              const mins = str.match(/(\d+)m/);
              const secs = str.match(/(\d+)s/);
              return (mins ? parseInt(mins[1]) * 60 : 0) + (secs ? parseInt(secs[1]) : 0);
            };

            // Parse tags "#tag1 #tag2" → ['tag1', 'tag2']
            const parseTags = (str) => {
              if (!str || str === 'None') return [];
              return str.match(/#(\w+)/g)?.map(t => t.slice(1)) || [];
            };

            // Parse date string back to ISO
            const parseDate = (str) => {
              if (!str) return new Date().toISOString();
              try {
                const d = new Date(str);
                // Agar valid date hai toh use karo
                if (!isNaN(d.getTime())) return d.toISOString();
              } catch {}
              return new Date().toISOString();
            };

            // Parse custom questions section
            const cqAnswers = {};
            const cqSection = part.split('--- CUSTOM QUESTIONS ---')[1]?.split('--- ENTRY ---')[0] || '';
            const cqLines = cqSection.split('\n');
            let currentQ = '';
            cqLines.forEach(line => {
              const qm = line.match(/^Q: (.+)/);
              const am = line.match(/^A: (.+)/);
              if (qm) currentQ = qm[1].trim();
              else if (am && currentQ) { cqAnswers[currentQ] = am[1].trim(); currentQ = ''; }
            });

            const rawText = (part.split('--- ENTRY ---')[1] || '').trim();
            const mood = get('MOOD');
            const category = get('CATEGORY');
            const writingTimeStr = get('WRITING TIME');
            const wordsStr = get('WORDS');
            const dateStr = get('DATE_ISO') || get('DATE');

            const entry = {
              id: genId(),
              title: get('TITLE') || 'Imported Entry',
              date: parseDate(dateStr),
              text: rawText,
              mood: mood === 'Not set' ? '' : mood,
              category: category === 'None' ? '' : category,
              tags: parseTags(get('TAGS')),
              wordCount: parseInt(wordsStr) || rawText.trim().split(/\s+/).filter(Boolean).length,
              writingTime: parseTime(writingTimeStr),
              cqAnswers
            };
            imported.push(entry);
          });
        }
        allNew.push(...imported);
      } catch(err) {
        showToast('❌ ' + file.name + ' read nahi hua!');
      }
      filesProcessed++;
      if (filesProcessed === files.length) {
        // Avoid duplicates by id
        const existingIds = new Set(state.entries.map(e => e.id));
        const newOnes = allNew.filter(e => !existingIds.has(e.id));
        state.entries = [...newOnes, ...state.entries];
        saveState(); refreshPage();
        showToast('✅ ' + newOnes.length + ' entr' + (newOnes.length!==1?'ies':'y') + ' import hui (' + files.length + ' file' + (files.length>1?'s':'') + ')!');
      }
    };
    reader.readAsText(file);
  });
  event.target.value = '';
}

