// Collapsible "Show on days" section (used in main q, sub-q, and child)
function cqDaySection(targetObj, key, appendTo) {
  if (!cqBuilder.open) cqBuilder.open = {};
  const isOpen = !!cqBuilder.open[key];
  const wrap = document.createElement('div');
  wrap.style.marginTop = '6px';
  const hdr = document.createElement('button');
  hdr.type = 'button';
  hdr.className = 'btn btn-ghost btn-sm';
  hdr.style.cssText = 'padding:2px 8px;font-size:0.78rem;';
  if (!Array.isArray(targetObj.days)) targetObj.days = [];
  const cnt = targetObj.days.length;
  const activeLabel = (cnt && cnt < 7) ? ' (' + cnt + ' din)' : ' (khali = roz)';
  hdr.textContent = (isOpen ? '▾ ' : '▸ ') + '📅 Show on days' + activeLabel;
  hdr.addEventListener('click', () => {
    const sy = window.scrollY;
    cqBuilder.open[key] = !cqBuilder.open[key];
    renderSettingsCQCats();
    window.scrollTo(0, sy);
  });
  wrap.appendChild(hdr);
  if (isOpen) {
    const dayWrap = document.createElement('div');
    dayWrap.className = 'day-chips';
    dayWrap.style.marginTop = '6px';
    DAY_NAMES.forEach((nm, d) => {
      const b2 = document.createElement('button');
      b2.type = 'button';
      b2.className = 'day-chip' + (targetObj.days.includes(d) ? ' on' : '');
      b2.textContent = nm;
      b2.addEventListener('click', () => { _toggleDay(targetObj.days, d); b2.classList.toggle('on', targetObj.days.includes(d)); });
      dayWrap.appendChild(b2);
    });
    wrap.appendChild(dayWrap);
  }
  appendTo.appendChild(wrap);
}

// Ek sub-question / condition sub-question ka card. Kisi bhi depth tak apne andar aur condition sub-questions rakh sakta hai.
function cqMkBtn(txt, fn, dis) {
  const bt = document.createElement('button');
  bt.type = 'button'; bt.className = 'btn btn-ghost btn-sm'; bt.textContent = txt;
  bt.style.cssText = 'padding:1px 6px;font-size:0.72rem;';
  if (dis) bt.disabled = true;
  bt.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
  return bt;
}
function cqNewBNote() { return { type: 'note', text: '', days: [], children: [] }; }
function cqRenderNoteCard(node, key, isOpen, depth, container, siblings, idx) {
  node.children = [];
  const card = document.createElement('div');
  card.className = 'qb-sub';
  card.style.marginTop = depth === 0 ? '8px' : '6px';
  if (depth > 0) card.style.marginLeft = Math.min(depth, 3) * 6 + 'px';
  const pill = document.createElement('div');
  pill.style.cssText = 'display:flex;align-items:center;gap:6px;padding:5px 10px;background:var(--surface);border:1px dashed var(--border);border-radius:20px;cursor:pointer;';
  const chev = document.createElement('span');
  chev.style.cssText = 'font-size:0.85rem;color:var(--accent2, var(--accent));';
  chev.textContent = isOpen ? '▾' : '▸';
  pill.appendChild(chev);
  const pl = document.createElement('span');
  pl.style.cssText = 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:0.8rem;';
  const tt = (node.text || '').replace(/\s+/g, ' ').trim();
  pl.textContent = '📝 ' + (tt ? (tt.length > 40 ? tt.slice(0, 40) + '…' : tt) : '(empty note)') + (node.days && node.days.length && node.days.length < 7 ? '  ·  📅' + _daysLabel(node.days) : '');
  pill.appendChild(pl);
  pill.appendChild(cqMkBtn('▲', () => { [siblings[idx - 1], siblings[idx]] = [siblings[idx], siblings[idx - 1]]; renderSettingsCQCats(); }, idx === 0));
  pill.appendChild(cqMkBtn('▼', () => { [siblings[idx + 1], siblings[idx]] = [siblings[idx], siblings[idx + 1]]; renderSettingsCQCats(); }, idx === siblings.length - 1));
  pill.appendChild(cqMkBtn('✕', () => { siblings.splice(idx, 1); renderSettingsCQCats(); }));
  pill.addEventListener('click', () => {
    const sy = window.scrollY;
    cqBuilder.open[key] = !isOpen;
    renderSettingsCQCats();
    window.scrollTo(0, sy);
  });
  card.appendChild(pill);
  if (isOpen) {
    const hint = document.createElement('span');
    hint.className = 'qb-hint';
    hint.style.cssText = 'display:block;margin-top:8px;';
    hint.textContent = 'Ye note Write entry me sirf dikhega (edit nahi hoga) aur entry ke saath save hoga, taaki AI ko is jagah ke baare me jaankari mile.';
    card.appendChild(hint);
    const ta = document.createElement('textarea');
    ta.rows = 3;
    ta.placeholder = 'Note likho (AI ke liye info)…';
    ta.value = node.text || '';
    ta.style.cssText = 'width:100%;box-sizing:border-box;margin-top:6px;';
    ta.addEventListener('input', () => { node.text = ta.value; cqPreview(); });
    card.appendChild(ta);
    cqDaySection(node, key + '-days', card);
  }
  container.appendChild(card);
}
function cqRenderNode(node, parent, path, container, siblings, idx, trail) {
  trail = trail || [];
  const depth = path.length - 1;
  const key = 'n-' + path.join('-');
  const isOpen = !!cqBuilder.open[key];
  const numTxt = path.map(n => n + 1).join('.');
  if (node.type === 'note') { cqRenderNoteCard(node, key, isOpen, depth, container, siblings, idx); return; }
  if (parent && (!node.cond || !cqCondOpOk(parent.type || 'text', node.cond.op))) node.cond = cqDefaultCond(parent);
  if (!Array.isArray(node.children)) node.children = [];

  const card = document.createElement('div');
  card.className = depth === 0 ? 'qb-sub' : 'qb-sub qb-child';
  card.style.marginTop = depth === 0 ? '8px' : '6px';
  if (depth > 0) card.style.marginLeft = Math.min(depth, 3) * 6 + 'px';

  const pill = document.createElement('div');
  pill.style.cssText = 'display:flex;align-items:center;gap:6px;padding:' + (depth === 0 ? '6px' : '5px') + ' 10px;background:' + (depth === 0 ? 'var(--surface)' : 'var(--surface2)') + ';border:1px solid var(--border);border-radius:20px;cursor:pointer;';
  const chev = document.createElement('span');
  chev.style.cssText = 'font-size:0.85rem;color:' + (depth === 0 ? 'var(--accent)' : 'var(--accent2)') + ';';
  chev.textContent = isOpen ? '▾' : '▸';
  pill.appendChild(chev);
  const plab = document.createElement('span');
  plab.style.cssText = 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:' + (depth === 0 ? '0.82rem' : '0.8rem') + ';';
  const kidsN = node.children.length;
  plab.textContent = (depth === 0 ? '' : '↳ ' + numTxt + ' ') + (node.label || (depth === 0 ? '(sub-question ' + (idx + 1) + ')' : '(child ' + numTxt + ')')) + '  ·  ' + cqTypeLabel(node.type || 'text') + (kidsN ? '  ·  ↳' + kidsN : '');
  pill.appendChild(plab);
  pill.appendChild(cqMkBtn('▲', () => { [siblings[idx - 1], siblings[idx]] = [siblings[idx], siblings[idx - 1]]; renderSettingsCQCats(); }, idx === 0));
  pill.appendChild(cqMkBtn('▼', () => { [siblings[idx + 1], siblings[idx]] = [siblings[idx], siblings[idx + 1]]; renderSettingsCQCats(); }, idx === siblings.length - 1));
  pill.appendChild(cqMkBtn('✕', () => { siblings.splice(idx, 1); renderSettingsCQCats(); }));
  pill.addEventListener('click', () => {
    const sy = window.scrollY;
    cqBuilder.open[key] = !isOpen;
    renderSettingsCQCats();
    window.scrollTo(0, sy);
  });
  card.appendChild(pill);

  if (isOpen) {
    if (trail.length) {
      const bc = document.createElement('div');
      bc.className = 'qb-hint';
      bc.style.cssText = 'margin-top:8px;font-style:normal;';
      bc.textContent = 'Under: ' + trail.join(' › ');
      card.appendChild(bc);
    }
    const head = document.createElement('div');
    head.className = 'qb-sub-head';
    head.style.marginTop = '8px';
    const nm = document.createElement('input');
    nm.type = 'text';
    nm.placeholder = depth === 0 ? 'Sub-question name, e.g. Focus hours' : 'Condition sub-question name, e.g. Kitne km?';
    nm.value = node.label || '';
    nm.addEventListener('input', () => { node.label = nm.value; cqPreview(); });
    head.appendChild(nm);
    card.appendChild(head);
    if (parent) card.appendChild(cqCondRow(parent, node));
    card.appendChild(cqTypeRow(node, 'Answer type'));
    // 📅 Is level ke liye bhi weekday filter
    cqDaySection(node, key + '-days', card);
    const addRow = document.createElement('div');
    addRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;';
    const addKid = document.createElement('button');
    addKid.type = 'button';
    addKid.className = 'btn btn-ghost btn-sm';
    addKid.textContent = '↳ + Add condition sub-question';
    addKid.addEventListener('click', () => {
      node.children.push(cqNewBChild(node));
      renderSettingsCQCats();
    });
    addRow.appendChild(addKid);
    const addNt = document.createElement('button');
    addNt.type = 'button';
    addNt.className = 'btn btn-ghost btn-sm';
    addNt.textContent = '📝 + Add note';
    addNt.addEventListener('click', () => {
      const nn = cqNewBNote();
      node.children.push(nn);
      cqBuilder.open['n-' + path.join('-') + '-' + (node.children.length - 1)] = true;
      renderSettingsCQCats();
    });
    addRow.appendChild(addNt);
    card.appendChild(addRow);
  }
  container.appendChild(card);
  // Condition sub-questions parent ke neeche, same width me (nesting se chaudai kam nahi hoti)
  if (isOpen) node.children.forEach((c, k) => cqRenderNode(c, node, path.concat(k), container, node.children, k, trail.concat(node.label || ('#' + numTxt))));
}

function cqRenderBuilder(parent) {
  if (!cqBuilder) { cqBuilder = { editIdx: null, q: cqNewBQ() }; cqBuilderPreviewMode = false; }
  if (!cqBuilder.open) cqBuilder.open = {};
  const b = cqBuilder, q = b.q;
  const editing = b.editIdx !== null;
  const box = document.createElement('div');
  box.id = 'qb-box';
  box.className = 'qb-box';

  // ── Preview mode: builder ki jagah sirf preview, upar "Back to edit" button ──
  //    (cqBuilder.q memory me hi rehta hai, isliye back karne par koi change wipe nahi hota)
  if (cqBuilderPreviewMode && editing) {
    const topBar = document.createElement('div');
    topBar.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:10px;';
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn btn-outline btn-sm qb-toggle-btn';
    backBtn.textContent = '← Back to edit';
    backBtn.addEventListener('click', () => { cqBuilderPreviewMode = false; renderSettingsCQCats(); });
    topBar.appendChild(backBtn);
    const tt = document.createElement('div');
    tt.style.cssText = 'font-size:0.82rem;font-weight:700;color:var(--text2);';
    tt.textContent = '👁 Preview — question #' + (b.editIdx + 1);
    topBar.appendChild(tt);
    box.appendChild(topBar);
    const pvBox2 = document.createElement('div');
    pvBox2.id = 'qb-preview';
    pvBox2.className = 'qb-preview';
    box.appendChild(pvBox2);
    cqPreviewEl = pvBox2;
    parent.appendChild(box);
    cqPreview();
    return;
  }

  // ── Edit mode: upar chota "Preview" toggle button ──
  const editTop = document.createElement('div');
  editTop.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;';
  const titleEl = document.createElement('div');
  titleEl.className = 'qb-title';
  titleEl.style.margin = '0';
  titleEl.textContent = editing ? '✏️ Edit question #' + (b.editIdx + 1) : '➕ Add a question';
  editTop.appendChild(titleEl);
  if (editing) {
    const pvBtn = document.createElement('button');
    pvBtn.type = 'button';
    pvBtn.className = 'btn btn-outline btn-sm qb-toggle-btn';
    pvBtn.textContent = '👁 Preview';
    pvBtn.addEventListener('click', () => { cqBuilderPreviewMode = true; renderSettingsCQCats(); });
    editTop.appendChild(pvBtn);
  }
  box.appendChild(editTop);
  const qLab = document.createElement('label');
  qLab.className = 'qb-lab';
  qLab.style.marginTop = '6px';
  qLab.textContent = 'Question';
  box.appendChild(qLab);

  const ta = document.createElement('textarea');
  ta.rows = 2;
  ta.placeholder = 'Type the question… (Enter = new line)';
  ta.style.cssText = 'min-height:unset;resize:vertical;line-height:1.5;';
  ta.value = q.text;
  ta.addEventListener('input', () => { q.text = ta.value; cqPreview(); });
  box.appendChild(ta);

  // 📅 Kin dino ye question dikhe (collapsible)
  cqDaySection(q, 'main', box);

  if (q.subs.filter(s => s.type !== 'note').length === 0) {
    box.appendChild(cqTypeRow(q, 'Answer type'));
  } else {
    const note = document.createElement('div');
    note.className = 'qb-hint';
    note.style.marginTop = '10px';
    note.textContent = 'This question has sub-questions, so each sub-question has its own answer type.';
    box.appendChild(note);
  }

  const sec = document.createElement('div');
  sec.className = 'qb-sec';
  sec.innerHTML = 'Sub-questions <span>(optional: several fields inside this one question)</span>';
  box.appendChild(sec);

  q.subs.forEach((s, j) => cqRenderNode(s, null, [j], box, q.subs, j));

  const addSub = document.createElement('button');
  addSub.type = 'button';
  addSub.className = 'btn btn-outline btn-sm';
  addSub.textContent = '+ Add sub-question';
  addSub.addEventListener('click', () => { q.subs.push(cqNewBSub()); renderSettingsCQCats(); });
  box.appendChild(addSub);
  const addNoteQ = document.createElement('button');
  addNoteQ.type = 'button';
  addNoteQ.className = 'btn btn-outline btn-sm';
  addNoteQ.style.marginLeft = '8px';
  addNoteQ.textContent = '📝 + Add note';
  addNoteQ.addEventListener('click', () => {
    q.subs.push(cqNewBNote());
    cqBuilder.open['n-' + (q.subs.length - 1)] = true;
    renderSettingsCQCats();
  });
  box.appendChild(addNoteQ);

  // (Preview ab upar ke "👁 Preview" button se dikhta hai, neeche inline nahi)
  cqPreviewEl = null;

  const act = document.createElement('div');
  act.className = 'qb-actions';
  const save = document.createElement('button');
  save.type = 'button';
  save.className = 'btn btn-primary';
  save.textContent = editing ? 'Save changes' : '+ Add question';
  save.addEventListener('click', cqBuilderSave);
  act.appendChild(save);
  if (editing) {
    const cn = document.createElement('button');
    cn.type = 'button'; cn.className = 'btn btn-outline'; cn.textContent = 'Cancel';
    cn.addEventListener('click', cqBuilderCancel);
    act.appendChild(cn);
  }
  box.appendChild(act);

  parent.appendChild(box);
  cqPreview();
}

function addCatCQ(cat) {
  const input = document.getElementById('new-cat-cq-input');
  const val = input ? input.value.trim() : '';
  if (!val) return;
  if (!state.settings.categoryQuestions) state.settings.categoryQuestions = {};
  if (!state.settings.categoryQuestions[cat]) state.settings.categoryQuestions[cat] = [];
  state.settings.categoryQuestions[cat].push(val);
  if (input) { input.value = ''; input.style.height = 'auto'; }
  saveState();
  renderSettingsCQCats();
  showToast(`✅ Question added to "${cat}"!`);
}

function removeCatCQ(cat, i) {
  if (!state.settings.categoryQuestions?.[cat]) return;
  state.settings.categoryQuestions[cat].splice(i, 1);
  saveState();
  renderSettingsCQCats();
  // If currently writing entry with this category, refresh questions form
  const curCat = document.getElementById('entry-category')?.value;
  if (curCat === cat) renderCustomQuestionsForm();
}

function addCustomQuestion() {
  const el = document.getElementById('new-cq-input');
  const val = el.value.trim();
  if (!val) return;
  state.settings.customQuestions.push(val);
  el.value = '';
  el.style.height = 'auto';
  saveState(); renderSettingsCQ(); renderCustomQuestionsForm(); showToast('Question added!');
}



function moveCQ(i, dir) {
  const qs = state.settings.customQuestions;
  const j = i + dir;
  if (j < 0 || j >= qs.length) return;
  [qs[i], qs[j]] = [qs[j], qs[i]];
  saveState(); renderSettingsCQ(); renderCustomQuestionsForm();
}

function moveCatCQ(cat, i, dir) {
  const qs = state.settings.categoryQuestions?.[cat];
  if (!qs) return;
  const j = i + dir;
  if (j < 0 || j >= qs.length) return;
  [qs[i], qs[j]] = [qs[j], qs[i]];
  saveState(); renderSettingsCQCats();
}

function removeCQ(i) {
  state.settings.customQuestions.splice(i, 1);
  saveState(); renderSettingsCQ(); renderCustomQuestionsForm();
}

