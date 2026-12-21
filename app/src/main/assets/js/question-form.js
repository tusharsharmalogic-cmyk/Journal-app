// Current question index (One by One mode). All-at-once mode me 0.
function _cqGetIdx() {
  return (state.settings.qmodeOneByOne && document.getElementById('cq-nav-bar')) ? (window._cqCurrentIdx || 0) : 0;
}

// Kisi bhi question par seedha jao (focus/keyboard nahi kholta)
function _cqSetIdx(idx) {
  if (!state.settings.qmodeOneByOne) return;
  const cards = document.querySelectorAll('#cq-answers .q-session-card');
  if (!cards.length || !document.getElementById('cq-nav-bar')) return;
  idx = Math.max(0, Math.min(cards.length - 1, parseInt(idx) || 0));
  cards.forEach((c, i) => { c.style.display = (i === idx) ? 'block' : 'none'; });
  window._cqCurrentIdx = idx;
  updateCQNav(cards.length);
}

function cqNav(dir) {
  const answersDiv = document.getElementById('cq-answers');
  if (!answersDiv) return;
  const cards = answersDiv.querySelectorAll('.q-session-card');
  const total = cards.length;
  if (total === 0) return;

  // Pause current timer
  pauseCQTimer(window._cqCurrentIdx);

  // Hide current
  cards[window._cqCurrentIdx].style.display = 'none';

  // Move index
  window._cqCurrentIdx = Math.max(0, Math.min(total - 1, window._cqCurrentIdx + dir));

  // Show new
  cards[window._cqCurrentIdx].style.display = 'block';
  updateCQNav(total);

  // Position turant draft me save karo taaki app band hone par bhi yaad rahe
  _saveDraftForCat(_currentCat());

  // Focus the text box (only text answers; sliders/buttons don't need the keyboard)
  const fld = cqFields[window._cqCurrentIdx];
  if (fld && fld.focus) setTimeout(() => fld.focus(), 80);
}

function updateCQNav(total) {
  const idx = window._cqCurrentIdx || 0;
  const label = document.getElementById('cq-nav-label');
  const prevBtn = document.getElementById('cq-prev-btn');
  const nextBtn = document.getElementById('cq-next-btn');
  if (label) label.textContent = `Q ${idx + 1} / ${total}`;
  if (prevBtn) prevBtn.disabled = idx === 0;
  if (nextBtn) nextBtn.disabled = idx === total - 1;
  if (prevBtn) prevBtn.style.opacity = idx === 0 ? '0.4' : '1';
  if (nextBtn) nextBtn.style.opacity = idx === total - 1 ? '0.4' : '1';
}

function startCQTimer(i) {
  const t = cqTimers[i];
  if (!t || t.interval) return;
  t.interval = setInterval(() => {
    t.seconds++;
    // update this question's badge
    const el = document.getElementById('cq-time-' + i);
    if (el) {
      const m = String(Math.floor(t.seconds / 60)).padStart(2, '0');
      const s = String(t.seconds % 60).padStart(2, '0');
      el.textContent = m + ':' + s;
    }
    const badge = document.getElementById('cq-badge-' + i);
    if (badge) badge.classList.add('running');
    document.getElementById('cq-card-' + i)?.classList.add('active-q');

    // also update total writing-timer
    const total = Object.values(cqTimers).reduce((s, t) => s + t.seconds, 0);
    const tm = String(Math.floor(total / 60)).padStart(2, '0');
    const ts = String(total % 60).padStart(2, '0');
    const wt = document.getElementById('writing-timer');
    if (wt) wt.textContent = '⏱ ' + tm + ':' + ts;
  }, 1000);
}

function pauseCQTimer(i) {
  const t = cqTimers[i];
  if (!t || !t.interval) return;
  clearInterval(t.interval);
  t.interval = null;
  const badge = document.getElementById('cq-badge-' + i);
  if (badge) { badge.classList.remove('running'); badge.classList.add('done'); }
  document.getElementById('cq-card-' + i)?.classList.remove('active-q');
}

function renderSettingsCQ() {
  const list = document.getElementById('settings-cq-list');
  if (!list) return;
  list.innerHTML = '';
  if (state.settings.customQuestions.length === 0) {
    list.innerHTML = '<p style="font-size:0.82rem;color:var(--text2);">No global questions yet.</p>';
  } else {
    let dragSrcIdx = null;
    state.settings.customQuestions.forEach((q, i) => {
      const div = document.createElement('div');
      div.className = 'cq-list-item';
      div.draggable = true;
      div.dataset.idx = i;
      div.style.cssText = 'cursor:grab;';
      div.innerHTML =
        '<div style="display:flex;flex-direction:column;gap:2px;margin-right:4px;">' +
        '<button class="btn btn-ghost" style="padding:1px 6px;font-size:0.75rem;line-height:1;" onclick="moveCQ(' + i + ',-1)" ' + (i===0?'disabled':'') + '>▲</button>' +
        '<button class="btn btn-ghost" style="padding:1px 6px;font-size:0.75rem;line-height:1;" onclick="moveCQ(' + i + ',1)" ' + (i===state.settings.customQuestions.length-1?'disabled':'') + '>▼</button>' +
        '</div>' +
        '<span style="white-space:pre-wrap;word-break:break-word;flex:1;font-size:0.85rem;">' + (i+1) + '. ' + q + '</span>' +
        '<button class="btn btn-ghost btn-sm" style="flex-shrink:0;" onclick="removeCQ(' + i + ')">✕</button>';
      div.addEventListener('dragstart', function(e) {
        dragSrcIdx = i;
        setTimeout(() => { div.style.opacity = '0.4'; }, 0);
      });
      div.addEventListener('dragend', function() { div.style.opacity = '1'; list.querySelectorAll('.cq-list-item').forEach(d => d.style.borderTop = ''); });
      div.addEventListener('dragover', function(e) { e.preventDefault(); list.querySelectorAll('.cq-list-item').forEach(d => d.style.borderTop = ''); div.style.borderTop = '2px solid var(--accent)'; });
      div.addEventListener('drop', function(e) {
        e.preventDefault();
        if (dragSrcIdx === null || dragSrcIdx === i) return;
        const qs = state.settings.customQuestions;
        const [moved] = qs.splice(dragSrcIdx, 1);
        qs.splice(i, 0, moved);
        dragSrcIdx = null;
        saveState(); renderSettingsCQ(); renderCustomQuestionsForm();
      });
      list.appendChild(div);
    });
  }
  activeCQCat = null;
  renderSettingsCQCats();
}

let activeCQCat = null; // currently selected category tab in settings
let _cqScrollToIdx = null; // edit+save ke baad is card pe scroll karo
let cqBuilderPreviewMode = false; // builder ke saath preview toggle

function renderSettingsCQCats() {
  const tabsEl = document.getElementById('settings-cq-cat-tabs');
  const panelEl = document.getElementById('settings-cq-panel');
  if (!tabsEl || !panelEl) return;

  const cats = state.settings.categories;
  if (!state.settings.categoryQuestions) state.settings.categoryQuestions = {};

  // First time — pick first category
  if (!activeCQCat || !cats.includes(activeCQCat)) {
    activeCQCat = cats[0] || null;
  }

  cqImportRefreshLabel();

  // Render tabs
  tabsEl.innerHTML = '';
  cats.forEach(cat => {
    const qCount = (state.settings.categoryQuestions[cat] || []).length;
    const btn = document.createElement('button');
    btn.className = 'btn btn-outline btn-sm';
    btn.style.cssText = activeCQCat === cat
      ? 'background:var(--accent);color:white;border-color:var(--accent);'
      : '';
    btn.innerHTML = `${cat} <span style="font-size:0.72rem;opacity:0.8;">(${qCount})</span>`;
    btn.onclick = () => { activeCQCat = cat; cqBuilder = null; cqBuilderPreviewMode = false; renderSettingsCQCats(); };
    tabsEl.appendChild(btn);
  });

  // Render panel for active category
  panelEl.innerHTML = '';
  if (!activeCQCat) return;

  const qs = state.settings.categoryQuestions[activeCQCat] || [];

  const panelDiv = document.createElement('div');
  panelDiv.style.cssText = 'background:var(--surface2);border:1px solid var(--border);border-radius:12px;padding:14px 16px;';
  panelDiv.innerHTML = `<div style="font-size:0.82rem;font-weight:700;color:var(--accent);margin-bottom:10px;">📂 ${activeCQCat} — Questions</div>`;

  // 📅 Category ke din + ⭐ default din
  const sched = _ensureSched(activeCQCat);
  const sbox = document.createElement('div');
  sbox.className = 'sched-box';
  sbox.innerHTML = '<div class="sched-lab" style="margin-top:0;">📅 Ye category in dino dikhao <span style="text-transform:none;font-weight:400;">(kuch select nahi = roz)</span></div>';
  const row1 = document.createElement('div');
  row1.className = 'day-chips';
  DAY_NAMES.forEach((nm, d) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'day-chip' + (sched.days.includes(d) ? ' on' : '');
    b.textContent = nm;
    b.addEventListener('click', () => {
      _toggleDay(sched.days, d);
      // Agar ye din ab band ho gaya to uska default bhi hata do
      if (sched.days.length && !sched.days.includes(d)) sched.defaultDays = sched.defaultDays.filter(x => x !== d);
      saveState(); renderSettingsCQCats(); populateCategorySelect('entry-category');
    });
    row1.appendChild(b);
  });
  sbox.appendChild(row1);
  const lab2 = document.createElement('div');
  lab2.className = 'sched-lab';
  lab2.innerHTML = '⭐ Default for this day <span style="text-transform:none;font-weight:400;">(Write Entry kholte hi ye category pehle se chuni milegi)</span>';
  sbox.appendChild(lab2);
  const row2 = document.createElement('div');
  row2.className = 'day-chips';
  DAY_NAMES.forEach((nm, d) => {
    const b = document.createElement('button');
    b.type = 'button';
    const enabled = !sched.days.length || sched.days.includes(d);
    const on = (sched.defaultDays || []).includes(d);
    b.className = 'day-chip star' + (on ? ' on' : '');
    b.textContent = (on ? '⭐ ' : '') + nm;
    b.disabled = !enabled;
    b.addEventListener('click', () => {
      if (on) {
        sched.defaultDays = sched.defaultDays.filter(x => x !== d);
      } else {
        // Ek din ki sirf ek default category: baki categories se ye din hata do
        Object.keys(state.settings.categorySchedule).forEach(c => {
          const o = state.settings.categorySchedule[c];
          if (o && o.defaultDays) o.defaultDays = o.defaultDays.filter(x => x !== d);
        });
        sched.defaultDays.push(d); sched.defaultDays.sort((a, b2) => a - b2);
      }
      saveState(); renderSettingsCQCats(); populateCategorySelect('entry-category');
    });
    row2.appendChild(b);
  });
  sbox.appendChild(row2);
  panelDiv.appendChild(sbox);

  if (qs.length === 0) {
    const emptyP = document.createElement('p');
    emptyP.style.cssText = 'font-size:0.82rem;color:var(--text2);margin-bottom:10px;';
    emptyP.textContent = 'Is category ke liye koi question nahi.';
    panelDiv.appendChild(emptyP);
  } else {
    let dragSrcCatIdx = null;
    const hwrap = document.createElement('div');
    hwrap.className = 'cq-hscroll';
    hwrap.id = 'cq-hscroll';
    qs.forEach((q, i) => {
      const row = document.createElement('div');
      row.className = 'cq-list-item';
      row.id = 'cq-qcard-' + i;
      row.draggable = true;
      row.style.cssText = 'cursor:grab;';
      row.innerHTML =
        '<div class="cq-card-head">' +
        '<div style="display:flex;flex-direction:column;gap:2px;margin-right:2px;">' +
        '<button class="btn btn-ghost" style="padding:0 5px;font-size:0.7rem;line-height:1;" onclick="moveCatCQ(\'' + activeCQCat + '\',' + i + ',-1)" ' + (i===0?'disabled':'') + '>◀</button>' +
        '<button class="btn btn-ghost" style="padding:0 5px;font-size:0.7rem;line-height:1;" onclick="moveCatCQ(\'' + activeCQCat + '\',' + i + ',1)" ' + (i===qs.length-1?'disabled':'') + '>▶</button>' +
        '</div>' +
        '<div style="flex:1;min-width:0;font-weight:700;color:var(--accent);font-size:0.76rem;">#' + (i+1) + '</div>' +
        '</div>' +
        '<div class="cq-card-body"><span style="white-space:pre-wrap;word-break:break-word;">' + _qfEsc(qText(q)) + '</span>' +
        (cqMetaLine(q) ? '<div class="cq-row-meta">' + _qfEsc(cqMetaLine(q)) + '</div>' : '') + '</div>' +
        '<div class="cq-card-actions">' +
        '<button class="btn btn-ghost" onclick="cqEdit(' + i + ')">✏ Edit</button>' +
        '<button class="btn btn-ghost" onclick="cqDuplicate(' + i + ')">⧉ Copy</button>' +
        ((qObj(q).subs || []).length ? '<button class="btn btn-ghost" onclick="cqApplySubsToAll(' + i + ')">⇉ Subs</button>' : '') +
        '<button class="btn btn-ghost" onclick="removeCatCQ(\'' + activeCQCat + '\',' + i + ')">✕</button>' +
        '</div>';
      row.addEventListener('dragstart', function() {
        dragSrcCatIdx = i;
        setTimeout(() => { row.style.opacity = '0.4'; }, 0);
      });
      row.addEventListener('dragend', function() {
        row.style.opacity = '1';
        hwrap.querySelectorAll('.cq-list-item').forEach(d => { d.style.borderLeft = ''; d.style.borderTop = ''; });
      });
      row.addEventListener('dragover', function(e) {
        e.preventDefault();
        hwrap.querySelectorAll('.cq-list-item').forEach(d => { d.style.borderLeft = ''; d.style.borderTop = ''; });
        row.style.borderLeft = '3px solid var(--accent)';
      });
      row.addEventListener('drop', function(e) {
        e.preventDefault();
        if (dragSrcCatIdx === null || dragSrcCatIdx === i) return;
        const catQs = state.settings.categoryQuestions[activeCQCat];
        const [moved] = catQs.splice(dragSrcCatIdx, 1);
        catQs.splice(i, 0, moved);
        dragSrcCatIdx = null;
        saveState(); renderSettingsCQCats();
      });
      hwrap.appendChild(row);
    });
    panelDiv.appendChild(hwrap);
  }

  cqRenderBuilder(panelDiv);
  panelEl.appendChild(panelDiv);

  // 🔁 Edit+Save ke baad usi question card pe wapas scroll karo
  if (_cqScrollToIdx !== null && _cqScrollToIdx !== undefined) {
    const idxToScroll = _cqScrollToIdx;
    _cqScrollToIdx = null;
    setTimeout(() => {
      const card = document.getElementById('cq-qcard-' + idxToScroll);
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }, 40);
  }
}

