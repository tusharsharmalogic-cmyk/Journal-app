// =====================================
//  SEARCH
// =====================================
function doSearch() {
  const q = (document.getElementById('search-q')?.value || '').toLowerCase();
  const mood = document.getElementById('filter-mood')?.value || '';
  const cat = document.getElementById('filter-cat')?.value || '';
  const from = document.getElementById('filter-date-from')?.value;
  const to = document.getElementById('filter-date-to')?.value;
  const star = document.getElementById('filter-star')?.value || '';

  // Populate filter dropdowns — always refresh moods from settings
  const moodSel = document.getElementById('filter-mood');
  if (moodSel) {
    const curMood = moodSel.value;
    moodSel.innerHTML = '<option value="">All Moods</option>';
    state.settings.moods.forEach(m => { const o = document.createElement('option'); o.value=m; o.textContent=m; moodSel.appendChild(o); });
    moodSel.value = curMood;
  }
  const catSel = document.getElementById('filter-cat');
  if (catSel && catSel.options.length <= 1) {
    state.settings.categories.forEach(c => { const o = document.createElement('option'); o.value=c; o.textContent=c; catSel.appendChild(o); });
  }

  let results = state.entries;
  const needle = q.trim();
  if (needle) results = results.filter(e =>
    [e.title, e.text, e.category, e.mood, ...(e.tags || []), ...Object.values(e.cqAnswers || {})]
      .some(v => String(v || '').toLowerCase().includes(needle))
  );
  if (mood) results = results.filter(e => e.mood === mood);
  if (cat) results = results.filter(e => e.category === cat);
  if (from) results = results.filter(e => new Date(e.date) >= new Date(from));
  if (to) results = results.filter(e => new Date(e.date) <= new Date(to + 'T23:59:59'));

  if (star) results = results.filter(e => e.starred);

  window._searchResults = results;
  const hasFilter = !!(q || mood || cat || from || to || star);
  const dlWrap = document.getElementById('search-download-wrap');
  if (dlWrap) dlWrap.style.display = (hasFilter && results.length > 0) ? 'block' : 'none';

  const container = document.getElementById('search-results');
  if (!container) return;
  if (results.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="icon">🔍</div><p>No entries found matching your filters.</p></div>`;
    return;
  }
  container.innerHTML = `<p style="font-size:0.82rem;color:var(--text2);margin-bottom:12px;">${results.length} result${results.length!==1?'s':''} found</p>`;
  results.forEach(e => container.appendChild(makeEntryCard(e, false)));
}

// Filter lagne ke baad jo entries dikh rahi hain, wo sab alag-alag /sdcard/ me (title ke naam se) save hoti hain
async function downloadFilteredEntries() {
  const list = window._searchResults || [];
  if (!list.length) { showToast('⚠️ Koi entry nahi hai'); return; }
  const btn = document.getElementById('search-download-btn');
  if (btn) btn.disabled = true;
  try {
    const r = await fetch(`${FLASK_API}/export_entries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entries: list })
    });
    const d = await r.json();
    if (d.status === 'ok') showToast('✅ Entry saved');
    else showToast('⚠️ Save error: ' + (d.error || 'unknown'));
  } catch (e) {
    showToast('⚠️ Save fail: ' + (e.message || e));
  }
  if (btn) btn.disabled = false;
}

function clearSearch() {
  document.getElementById('search-q').value = '';
  document.getElementById('filter-mood').value = '';
  document.getElementById('filter-cat').value = '';
  document.getElementById('filter-date-from').value = '';
  document.getElementById('filter-date-to').value = '';
  document.getElementById('filter-star').value = '';
  doSearch();
}

