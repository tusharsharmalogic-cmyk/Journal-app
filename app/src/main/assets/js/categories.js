// =====================================
//  CATEGORIES
// =====================================
function renderCategories() {
  populateCategorySelect('entry-category');
  populateCategorySelect('edit-category');
  populateCategorySelect('filter-cat');
  renderSettingsCats();
}

function populateCategorySelect(id) {
  const sel = document.getElementById(id);
  if (!sel) return;
  const val = sel.value;
  sel.innerHTML = '<option value="">Select category…</option>';
  const _dow = _todayDow();
  const _def = (id === 'entry-category') ? todayDefaultCategory() : '';
  state.settings.categories.forEach(c => {
    // New entry form me sirf aaj ki chalu categories; edit/filter me sab. Jo abhi selected hai wo bhi rakho.
    if (id === 'entry-category' && !catActiveOn(c, _dow) && c !== val) return;
    const opt = document.createElement('option');
    opt.value = c; opt.textContent = (c === _def ? '⭐ ' : '') + c;
    sel.appendChild(opt);
  });
  sel.value = val;
  // new-entry category change par questions update karo
  if (id === 'entry-category') {
    // _prevCat ko dropdown ki current value se initialize karo
    _prevCat = sel.value || '';
    sel.onchange = async () => {
      // onchange fire hone par value already badal chuki hoti hai
      // isliye pehle se capture ki gayi _prevCat use karo
      await _saveDraftForCat(_prevCat);  // purani category ka draft save karo
      renderCustomQuestionsForm();       // naye category ke questions render karo
      const newCat  = _currentCat();
      _prevCat = newCat;                 // next switch ke liye update karo
      const newDraft = await _fetchDraft(newCat);
      if (newDraft) {
        // Title/text/mood/tags bhi restore karo
        const titleEl = document.getElementById('entry-title');
        if (titleEl) titleEl.value = newDraft.title || '';
        const textEl = document.getElementById('entry-text');
        if (textEl) textEl.value = newDraft.text || '';
        if (newDraft.mood) { selectedMood = newDraft.mood; renderMoodGrid('mood-grid'); }
        if (newDraft.tags && newDraft.tags.length) {
          newEntryTags = newDraft.tags;
          renderTagsInWrap('tags-wrap', newEntryTags, 'removeNewTag');
        }
        setTimeout(() => _restoreCQFromDraft(newDraft), 50);
        const ds = document.getElementById('draft-status');
        if (ds) ds.textContent = '📝 Draft restore hua';
      } else {
        // Is category ka koi draft nahi — fields clear karo
        const titleEl = document.getElementById('entry-title');
        if (titleEl) titleEl.value = '';
        const textEl = document.getElementById('entry-text');
        if (textEl) textEl.value = '';
        selectedMood = ''; renderMoodGrid('mood-grid');
        newEntryTags = []; renderTagsInWrap('tags-wrap', newEntryTags, 'removeNewTag');
        const ds = document.getElementById('draft-status');
        if (ds) ds.textContent = '';
      }
    };
  }
}

function renderSettingsCats() {
  const wrap = document.getElementById('settings-cat-list');
  if (!wrap) return;
  wrap.innerHTML = '';
  state.settings.categories.forEach((c, i) => {
    const el = document.createElement('span');
    el.className = 'cat-badge';
    el.innerHTML = c + ' <button onclick="removeCategory(' + i + ')">✕</button>';
    wrap.appendChild(el);
  });
}

function addCategory() {
  const val = document.getElementById('new-cat-input').value.trim();
  if (!val || state.settings.categories.includes(val)) return;
  state.settings.categories.push(val);
  document.getElementById('new-cat-input').value = '';
  saveState(); renderCategories(); renderSettingsCQCats(); showToast('Category added!');
}

function promptAddCategory() {
  const val = prompt('Enter new category name:');
  if (val && val.trim() && !state.settings.categories.includes(val.trim())) {
    state.settings.categories.push(val.trim());
    saveState(); renderCategories(); renderSettingsCQCats(); showToast('Category "' + val.trim() + '" added!');
    document.getElementById('entry-category').value = val.trim();
  }
}

function removeCategory(i) {
  const _rm = state.settings.categories[i];
  if (!confirm('"' + _rm + '" category delete karni hai kya?')) return;
  if (state.settings.categorySchedule) delete state.settings.categorySchedule[_rm];
  state.settings.categories.splice(i, 1);
  saveState(); renderCategories(); renderSettingsCQCats();
}

