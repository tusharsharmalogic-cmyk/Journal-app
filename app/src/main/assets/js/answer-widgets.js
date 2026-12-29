// A question is either a plain string (text answer) or an object {text, type, ..., subs:[...]}
function qObj(q) { return (q && typeof q === 'object') ? q : { text: String(q == null ? '' : q), type: 'text' }; }
function qText(q) { return (q && typeof q === 'object') ? String(q.text || '') : String(q == null ? '' : q); }
function _qfNum(v, dflt) { const n = parseFloat(v); return isNaN(n) ? dflt : n; }
function cqTypeLabel(t) { if (t === 'note') return 'Note'; const x = CQ_TYPES.find(c => c.v === t); return x ? x.label : 'Text'; }

// Builds one answer widget. Returns { el, get(), set(raw), text(), focus() }
//   get()  -> raw value (used to restore drafts)
//   text() -> readable string that is saved in the entry (e.g. "2.5 hrs", "Low", "Phone, Sleep")
function buildQField(spec, opts) {
  opts = opts || {};
  const onChange = opts.onChange || function () {};
  const type = spec.type || 'text';
  const unit = String(spec.unit || '').trim();
  const root = document.createElement('div');
  const f = { el: root, focus: function () {} };

  // ---------- BRAIN DUMP TASKS / PROGRESS (Brain Dump se live fetch) ----------
  // bdtasks    : chuni hui category ke tasks dikhata hai (subah ka plan). Entry save hote waqt task ke naam answer me jate hain.
  // bdprogress : kitne tasks complete hue (X/Y) + kaun kaun se. Entry save hote waqt ka latest status answer me jata hai.
  if (type === 'bdtasks' || type === 'bdprogress') {
    const isProg = type === 'bdprogress';
    root.style.cssText = 'background:var(--surface2);border:1px solid var(--border);border-radius:10px;padding:10px 12px;';
    const head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;';
    const title = document.createElement('span');
    title.style.cssText = 'font-size:0.8rem;font-weight:700;color:var(--accent);';
    const body = document.createElement('div');
    const tap = function (el, fn) {
      el.style.cursor = 'pointer';
      el.setAttribute('role', 'checkbox');
      el.addEventListener('click', function () { fn(); paint(); onChange(); });
    };
    const paint = function () {
      const d = bdQuestionData(spec);
      title.textContent = (isProg ? '✅ ' : '🧠 ') + d.label + ' · ' + d.scopeLabel;
      body.innerHTML = '';
      if (!d.total) {
        const em = document.createElement('div');
        em.style.cssText = 'font-size:0.82rem;color:var(--text2);';
        em.textContent = 'Koi task nahi mila.';
        body.appendChild(em);
        return;
      }
      if (isProg) {
        const pct = Math.round(d.doneN * 100 / d.total);
        const sm = document.createElement('div');
        sm.style.cssText = 'font-size:1rem;font-weight:700;margin-bottom:6px;';
        sm.textContent = d.doneN + ' / ' + d.total + ' complete (' + pct + '%)';
        const bar = document.createElement('div');
        bar.style.cssText = 'height:6px;border-radius:4px;background:var(--border);overflow:hidden;margin-bottom:8px;';
        const fill = document.createElement('div');
        fill.style.cssText = 'height:100%;width:' + pct + '%;background:var(--success);';
        bar.appendChild(fill);
        body.appendChild(sm); body.appendChild(bar);
      }
      d.tasks.forEach(function (t) {
        if (isProg) {
          const card = document.createElement('div');
          card.style.cssText = 'padding:6px 0;border-top:1px solid var(--border);';
          const row = document.createElement('div');
          row.style.cssText = 'font-size:0.88rem;line-height:1.5;word-break:break-word;' +
            (t.done ? 'text-decoration:line-through;color:var(--text2);' : '');
          row.textContent = (t.done ? '☑ ' : '☐ ') + t.text + (t.other ? ' (dusre time done)' : '');
          row.setAttribute('aria-checked', t.done);
          tap(row, () => toggleBDItem(t.id));
          card.appendChild(row);
          if (t.deadline) {
            const dl = document.createElement('div');
            dl.style.cssText = 'font-size:0.72rem;color:var(--accent2);margin-top:2px;';
            dl.textContent = '⏰ ' + bdFmt(t.deadline);
            card.appendChild(dl);
          }
          const subs = t.subtasks || [];
          if (subs.length) {
            const sd = subs.filter(s => s.done).length;
            const spct = Math.round(sd * 100 / subs.length);
            const head = document.createElement('div');
            head.style.cssText = 'font-size:0.72rem;color:var(--text2);display:flex;justify-content:space-between;margin-top:4px;';
            head.innerHTML = '<span>Subtasks ' + sd + '/' + subs.length + '</span><span>' + spct + '%</span>';
            card.appendChild(head);
            const sbar = document.createElement('div');
            sbar.style.cssText = 'height:4px;border-radius:3px;background:var(--border);overflow:hidden;margin-top:2px;';
            const sfill = document.createElement('div');
            sfill.style.cssText = 'height:100%;width:' + spct + '%;background:var(--success);';
            sbar.appendChild(sfill);
            card.appendChild(sbar);
            const sList = document.createElement('div');
            sList.style.cssText = 'margin-top:3px;font-size:0.78rem;line-height:1.4;';
            subs.forEach(s => {
              const srow = document.createElement('div');
              srow.style.cssText = (s.done ? 'text-decoration:line-through;color:var(--text2);' : '');
              srow.textContent = (s.done ? '☑ ' : '☐ ') + s.text + (s.other ? ' (dusre time done)' : '');
              srow.style.padding = '5px 0 5px 12px';
              srow.setAttribute('aria-checked', s.done);
              tap(srow, () => bdToggleSub(t.id, s.id));
              sList.appendChild(srow);
            });
            card.appendChild(sList);
          }
          body.appendChild(card);
        } else {
          const row = document.createElement('div');
          row.style.cssText = 'font-size:0.88rem;line-height:1.5;padding:2px 0;word-break:break-word;' +
            (t.done ? 'text-decoration:line-through;color:var(--text2);' : '');
          row.textContent = (t.done ? '☑ ' : '☐ ') + t.text;
          row.setAttribute('aria-checked', t.done);
          tap(row, () => toggleBDItem(t.id));
          body.appendChild(row);
          (t.subtasks || []).forEach(s => {
            const srow = document.createElement('div');
            srow.style.cssText = 'font-size:0.8rem;line-height:1.4;padding:5px 0 5px 22px;word-break:break-word;' +
              (s.done ? 'text-decoration:line-through;color:var(--text2);' : '');
            srow.textContent = (s.done ? '☑ ' : '☐ ') + s.text;
            srow.setAttribute('aria-checked', s.done);
            tap(srow, () => bdToggleSub(t.id, s.id));
            body.appendChild(srow);
          });
        }
      });
    };
    const rb = cqMkBtn('🔄 Refresh', paint);
    head.appendChild(title); head.appendChild(rb);
    root.appendChild(head); root.appendChild(body);
    f.get = function () { return ''; };
    f.set = function () {};
    f.text = function () { return bdQuestionText(spec, type); };
    paint();
    bdLiveRegister(root, paint);
    return f;
  }

  // ---------- SCREEN TIME (per app) ----------
  if (type === 'screentime') {
    root.style.cssText = 'background:var(--surface2);border:1px solid var(--border);border-radius:10px;padding:10px 12px;';
    const cur = stQSpec(spec);
    const body = document.createElement('div');
    const paint = function () {
      const d = stQData(cur);
      body.innerHTML = '';
      const line = function (left, right, bold) {
        const r = document.createElement('div');
        r.style.cssText = 'display:flex;justify-content:space-between;gap:10px;font-size:0.82rem;padding:3px 0;' + (bold ? 'font-weight:700;' : '');
        const a = document.createElement('span'), b = document.createElement('span');
        a.textContent = left; b.textContent = right;
        r.appendChild(a); r.appendChild(b); body.appendChild(r);
      };
      if (d.error) {
        line('📱 ' + d.error, '');
        if (d.noAccess) body.appendChild(cqMkBtn('Allow', stGrant));
        return;
      }
      line('📱 ' + stQLabel(cur), stFmt(d.total), true);
      d.apps.forEach(a => line(a.name, stFmt(a.sec)));
    };
    root.appendChild(body);
    root.appendChild(cqMkBtn('🔄 Refresh', paint));
    f.get = function () { return ''; };
    f.set = function () {};
    f.text = function () { return stQText(cur); };
    paint();
    return f;
  }

  // ---------- NUMBER ----------
  if (type === 'number') {
    const min = _qfNum(spec.min, null), max = _qfNum(spec.max, null);
    const stepRaw = _qfNum(spec.step, 1);
    const step = stepRaw > 0 ? stepRaw : 1;
    root.className = 'qf-num-row';
    root.innerHTML =
      '<button type="button" class="qf-step-btn" aria-label="Decrease">−</button>' +
      '<input type="number" inputmode="decimal" step="any" placeholder="0">' +
      '<button type="button" class="qf-step-btn" aria-label="Increase">+</button>' +
      (unit ? '<span class="qf-unit">' + _qfEsc(unit) + '</span>' : '');
    const inp = root.querySelector('input');
    const btns = root.querySelectorAll('.qf-step-btn');
    const clamp = v => {
      if (min !== null && v < min) v = min;
      if (max !== null && v > max) v = max;
      return Math.round(v * 1000) / 1000;
    };
    inp.addEventListener('input', () => onChange());
    inp.addEventListener('change', () => {
      if (inp.value !== '') { const v = parseFloat(inp.value); if (!isNaN(v)) inp.value = clamp(v); }
      onChange();
    });
    const bump = d => {
      let v = parseFloat(inp.value);
      if (isNaN(v)) v = (min !== null) ? min : (d > 0 ? step : 0);
      else v = v + d * step;
      inp.value = clamp(v);
      onChange();
    };
    btns[0].addEventListener('click', () => bump(-1));
    btns[1].addEventListener('click', () => bump(1));
    f.get = () => inp.value;
    f.set = r => { inp.value = (r === null || r === undefined) ? '' : String(r); };
    f.text = () => { const v = inp.value.trim(); return v === '' ? '' : v + (unit ? ' ' + unit : ''); };
    return f;
  }

  // ---------- SLIDER ----------
  if (type === 'slider') {
    const min = _qfNum(spec.min, 0);
    let max = _qfNum(spec.max, 10);
    if (max <= min) max = min + 10;
    const stepRaw = _qfNum(spec.step, 1);
    const step = stepRaw > 0 ? stepRaw : 1;
    root.innerHTML =
      '<div class="qf-slider-head"><span class="qf-slider-val unset">Drag to set</span>' +
      '<button type="button" class="qf-clear" style="display:none">Clear</button></div>' +
      '<div class="qf-slider-wrap"><input type="range" class="qf-slider unset"></div>' +
      '<div class="qf-slider-scale"><span>' + min + '</span><span>' + max + '</span></div>';
    const inp = root.querySelector('input');
    const val = root.querySelector('.qf-slider-val');
    const clr = root.querySelector('.qf-clear');
    inp.min = min; inp.max = max; inp.step = step; inp.value = min;
    let raw = '';
    const fmt = v => v + (unit ? ' ' + unit : ' / ' + max);
    const show = () => {
      if (raw === '') {
        val.textContent = 'Drag to set'; val.classList.add('unset'); inp.classList.add('unset'); clr.style.display = 'none';
      } else {
        val.textContent = fmt(raw); val.classList.remove('unset'); inp.classList.remove('unset'); clr.style.display = '';
      }
    };
    const mark = () => { raw = inp.value; show(); onChange(); };
    inp.addEventListener('input', mark);
    inp.addEventListener('change', mark);
    // Guard: sirf drag (tap + slide) se value badle. Sirf tap karne se value change nahi hogi,
    // aur vertical scroll karte waqt bhi slider nahi hilega.
    const wrapEl = root.querySelector('.qf-slider-wrap');
    let pdown = false, dragging = false, sx = 0, sy = 0, baseX = 0, baseVal = 0;
    wrapEl.addEventListener('pointerdown', e => {
      pdown = true; dragging = false;
      sx = baseX = e.clientX; sy = e.clientY;
      baseVal = parseFloat(inp.value);
    });
    wrapEl.addEventListener('pointermove', e => {
      if (!pdown) return;
      if (!dragging) {
        const dx = Math.abs(e.clientX - sx), dy = Math.abs(e.clientY - sy);
        if (dx > 8 && dx > dy) {
          dragging = true; baseX = e.clientX; baseVal = parseFloat(inp.value);
          try { wrapEl.setPointerCapture(e.pointerId); } catch (_) {}
        } else return;
      }
      const w = Math.max(1, inp.getBoundingClientRect().width - 16);
      let v = baseVal + ((e.clientX - baseX) / w) * (max - min);
      v = Math.min(max, Math.max(min, v));
      inp.value = v;      // browser step ke hisab se snap kar deta hai
      mark();
    });
    const endDrag = () => { pdown = false; dragging = false; };
    wrapEl.addEventListener('pointerup', endDrag);
    wrapEl.addEventListener('pointercancel', endDrag);
    clr.addEventListener('click', () => { raw = ''; inp.value = min; show(); onChange(); });
    f.get = () => raw;
    f.set = r => {
      if (r === '' || r === null || r === undefined || isNaN(parseFloat(r))) { raw = ''; inp.value = min; }
      else { inp.value = r; raw = inp.value; }
      show();
    };
    f.text = () => raw === '' ? '' : (raw + (unit ? ' ' + unit : '') + (spec.showMax ? ' (out of ' + max + ')' : ''));
    show();
    return f;
  }

  // ---------- GROUP (ek question me kai fields; repeat + nested combo support) ----------
  // Save format (ek line, AI-friendly):  {Exercise: Push-ups; Reps: 20; Sets: 3}
  // Repeat rows:                         #1 {Exercise: Push-ups; Reps: 20; Sets: 3} #2 {Exercise: Pull-ups; Reps: 10; Sets: 4}
  if (type === 'group') {
    const fields = (Array.isArray(spec.fields) ? spec.fields : []).filter(fs => fs);
    const repeat = !!spec.repeat;
    const mkRow = function () {
      const rowEl = document.createElement('div');
      rowEl.className = 'qf-group';
      const parts = fields.map(fs => {
        const cell = document.createElement('div');
        const gl = document.createElement('span');
        gl.className = 'qf-gl';
        gl.textContent = fs.label || '';
        cell.appendChild(gl);
        const w = buildQField(fs, { onChange: onChange, textHeight: 60 });
        cell.appendChild(w.el);
        rowEl.appendChild(cell);
        return { spec: fs, w: w };
      });
      return {
        el: rowEl,
        get: () => parts.map(p => p.w.get()),
        set: r => parts.forEach((p, j) => p.w.set(Array.isArray(r) ? r[j] : undefined)),
        text: () => {
          const t = parts.map(p => {
            const v = p.w.text();
            return v ? (String(p.spec.label || '').replace(/[:：]\s*$/, '') + ': ' + v) : '';
          }).filter(Boolean).join('; ');
          return t ? '{' + t + '}' : '';
        }
      };
    };
    if (!repeat) {
      const row = mkRow();
      root.appendChild(row.el);
      f.get = row.get; f.set = row.set; f.text = row.text;
      return f;
    }
    // repeat mode: rows + "+ Add another"
    const rowsBox = document.createElement('div');
    rowsBox.style.cssText = 'display:flex;flex-direction:column;gap:12px;';
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'btn btn-ghost btn-sm';
    addBtn.style.cssText = 'margin-top:10px;align-self:flex-start;';
    addBtn.textContent = '+ Add another';
    root.appendChild(rowsBox);
    root.appendChild(addBtn);
    let rows = [];
    const renumber = () => rows.forEach((r, k) => {
      r.num.textContent = '#' + (k + 1);
      r.del.style.display = rows.length > 1 ? '' : 'none';
    });
    const addRow = function (silent) {
      const row = mkRow();
      const card = document.createElement('div');
      card.style.cssText = 'border:1px solid var(--border);border-radius:10px;padding:10px;background:var(--surface2);';
      const hd = document.createElement('div');
      hd.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;';
      const num = document.createElement('span');
      num.style.cssText = 'font-size:0.8rem;font-weight:700;color:var(--accent);';
      const del = cqMkBtn('✕', function () {
        rows = rows.filter(x => x !== item);
        card.remove(); renumber(); onChange();
      });
      hd.appendChild(num); hd.appendChild(del);
      card.appendChild(hd); card.appendChild(row.el);
      rowsBox.appendChild(card);
      const item = { row: row, card: card, num: num, del: del };
      rows.push(item); renumber();
      if (!silent) onChange();
      return item;
    };
    addBtn.addEventListener('click', () => addRow());
    addRow(true);
    f.get = () => rows.map(r => r.row.get());
    f.set = r => {
      const arr = Array.isArray(r) && r.length ? r : [undefined];
      rows.forEach(x => x.card.remove()); rows = [];
      arr.forEach(v => addRow(true).row.set(v));
    };
    f.text = () => rows.map((r, k) => { const t = r.row.text(); return t ? '#' + (k + 1) + ' ' + t : ''; }).filter(Boolean).join(' ');
    return f;
  }

  // ---------- CHOICE / MULTI / YES-NO ----------
  if (type === 'choice' || type === 'multi' || type === 'yesno') {
    const options = (type === 'yesno') ? ['Yes', 'No'] : (spec.options || []).map(String).filter(o => o.trim());
    const multi = type === 'multi';
    root.className = 'qf-chips';
    let sel = multi ? [] : '';
    const chips = options.map(o => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'qf-chip'; b.textContent = o;
      root.appendChild(b);
      return b;
    });
    const paint = () => chips.forEach((b, i) => b.classList.toggle('on', multi ? sel.includes(options[i]) : sel === options[i]));
    chips.forEach((b, i) => b.addEventListener('click', () => {
      const o = options[i];
      if (multi) sel = sel.includes(o) ? sel.filter(x => x !== o) : sel.concat(o);
      else sel = (sel === o) ? '' : o;     // tap the selected one again to un-select
      paint(); onChange();
    }));
    f.get = () => multi ? sel.slice() : sel;
    f.set = r => {
      if (multi) {
        const arr = Array.isArray(r) ? r : (typeof r === 'string' && r ? r.split(', ') : []);
        sel = arr.filter(x => options.includes(x));
      } else {
        sel = (typeof r === 'string' && options.includes(r)) ? r : '';
      }
      paint();
    };
    f.text = () => multi ? options.filter(o => sel.includes(o)).join(', ') : sel;
    return f;
  }

  // ---------- TEXT ----------
  const ta = document.createElement('textarea');
  if (opts.textId) ta.id = opts.textId;
  ta.placeholder = opts.placeholder || 'Write your answer here…';
  ta.style.cssText = 'min-height:' + (opts.textHeight || 90) + 'px;width:100%;';
  ta.addEventListener('input', () => onChange());
  root.appendChild(ta);
  f.get = () => ta.value;
  f.set = r => { ta.value = (typeof r === 'string') ? r : ''; };
  f.text = () => ta.value.trim();
  f.focus = () => ta.focus();
  return f;
}

// One question = one widget (or several, if it has sub-questions)
// Sub-question par weekday filter (days) aur condition wale child sub-questions yahin handle hote hain.
function _colMap() { try { return JSON.parse(localStorage.getItem('cq_collapsed') || '{}') || {}; } catch (e) { return {}; } }
function _colSave(key, on) {
  if (!key) return;
  const m = _colMap();
  if (on) m[key] = 1; else delete m[key];
  try { localStorage.setItem('cq_collapsed', JSON.stringify(m)); } catch (e) {}
}

function buildQuestionWidget(qo, i, onChange, wopts) {
  wopts = wopts || {};
  const subs = Array.isArray(qo.subs) ? qo.subs : [];
  if (subs.length === 0) {
    return buildQField(qo, { onChange: onChange, textId: 'cq-ans-' + i, textHeight: (state.settings.cqHeight || 90) });
  }
  const wrap = document.createElement('div');
  wrap.className = 'qf-wrap';
  const dow = _todayDow();
  const chg = function () { refresh(); onChange(); };
  // Sirf notes hain (koi asli sub-question nahi) -> question ka apna field + notes
  const realSubs = subs.filter(s => s && s.type !== 'note');
  const mainFld = realSubs.length === 0
    ? buildQField(qo, { onChange: chg, textId: 'cq-ans-' + i, textHeight: (state.settings.cqHeight || 90) })
    : null;
  const noteStr = (n) => '[Note: ' + String(n.spec.text || '').replace(/\s+/g, ' ').trim() + ']';

  // Recursive: har sub-question ke children, un children ke bhi children ... (koi limit nahi)
  const allNodes = [];
  function mk(spec, path, parent, container) {
    const depth = path.length - 1;
    if (spec.type === 'note') {
      // Read-only note: dikhta hai, edit nahi hota, entry ke saath save hota hai
      const nb = document.createElement('div');
      nb.className = 'qf-note';
      if (depth > 0) nb.style.display = 'none';
      const ic = document.createElement('span');
      ic.textContent = '📝';
      const tx = document.createElement('span');
      tx.textContent = spec.text || '';
      nb.appendChild(ic); nb.appendChild(tx);
      container.appendChild(nb);
      return { spec: spec, fld: null, box: nb, hidden: depth > 0, parent: parent, kids: [], isNote: true,
               collapsed: false, paintSum: function () {}, setCollapsed: function () {} };
    }
    const box = document.createElement('div');
    box.className = depth === 0 ? 'qf-sub' : 'qf-child';
    if (depth > 0) box.style.display = 'none';

    // Header: tap karke collapse/expand; collapse hone par answer ka summary dikhta hai
    const head = document.createElement('div');
    head.className = 'qf-head';
    const chev = document.createElement('span');
    chev.className = 'qf-chev';
    chev.textContent = '▾';
    const lab = document.createElement('span');
    lab.className = 'qf-label';
    lab.textContent = spec.label || ('Part ' + path.map(n => n + 1).join('.'));
    const sum = document.createElement('span');
    sum.className = 'qf-sum';
    sum.style.display = 'none';
    head.appendChild(chev); head.appendChild(lab); head.appendChild(sum);
    box.appendChild(head);

    const body = document.createElement('div');
    body.className = 'qf-body';
    box.appendChild(body);

    const tid = depth === 0 ? ('cqs-' + i + '-' + path[0]) : ('cqc-' + i + '-' + path.join('-'));
    const fld = buildQField(spec, { onChange: chg, textId: tid, textHeight: 60 });
    body.appendChild(fld.el);
    container.appendChild(box);
    const node = { spec: spec, fld: fld, box: box, hidden: depth > 0, parent: parent, kids: [], collapsed: false, sum: sum, chev: chev, body: body };
    node.setCollapsed = function (c) {
      node.collapsed = !!c;
      body.style.display = node.collapsed ? 'none' : '';
      chev.textContent = node.collapsed ? '▸' : '▾';
      node.paintSum();
    };
    node.paintSum = function () {
      if (!node.collapsed) { sum.style.display = 'none'; return; }
      const t = (fld.text() || '').replace(/\s+/g, ' ');
      sum.textContent = t || 'khali';
      sum.className = 'qf-sum' + (t ? '' : ' empty');
      sum.style.display = '';
    };
    node.key = wopts.storeKey ? wopts.storeKey + '|' + (parent ? parent.key : '') + '/' + (spec.label || path[depth]) : '';
    head.addEventListener('click', () => { node.setCollapsed(!node.collapsed); _colSave(node.key, node.collapsed); });
    if (node.key && _colMap()[node.key]) node.setCollapsed(true);
    allNodes.push(node);
    (Array.isArray(spec.children) ? spec.children : []).forEach((c, k) => {
      node.kids.push(mk(c, path.concat(k), node, body));
    });
    return node;
  }
  const tools = document.createElement('div');
  tools.className = 'qf-tools';
  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.className = 'btn btn-ghost btn-sm';
  allBtn.style.cssText = 'padding:2px 8px;font-size:0.75rem;';
  allBtn.textContent = '⊟ Collapse all';
  let allCollapsed = false;
  allBtn.addEventListener('click', () => {
    allCollapsed = !allCollapsed;
    allNodes.forEach(n => { n.setCollapsed(allCollapsed); _colSave(n.key, n.collapsed); });
    allBtn.textContent = allCollapsed ? '⊞ Expand all' : '⊟ Collapse all';
  });
  tools.appendChild(allBtn);
  const roots = subs.map((s, j) => mk(s, [j], null, wrap));
  if (allNodes.length) wrap.insertBefore(tools, wrap.firstChild);
  const foldable = allNodes.filter(n => !n.isNote);
  if (foldable.length && foldable.every(n => n.collapsed)) { allCollapsed = true; allBtn.textContent = '⊞ Expand all'; }
  if (mainFld) wrap.appendChild(mainFld.el);

  // Flat order = level by level (BFS) -> purane drafts (sub, phir child) ke saath compatible
  const flat = [];
  let level = roots;
  while (level.length) {
    level.forEach(n => { if (!n.isNote) flat.push(n.fld); });
    level = level.reduce((a, n) => a.concat(n.kids), []);
  }

  function upd(n, parentHidden) {
    const days = Array.isArray(n.spec.days) ? n.spec.days : [];
    const dayHide = !wopts.noDayFilter && days.length > 0 && !days.includes(dow);
    const condFail = (n.parent && !n.isNote) ? !cqCondMet(n.spec.cond, n.parent.spec, n.parent.fld) : false;
    n.hidden = parentHidden || dayHide || condFail;
    n.box.style.display = n.hidden ? 'none' : '';
    if (n.collapsed) n.paintSum();
    n.kids.forEach(k => upd(k, n.hidden));
  }
  function refresh() { roots.forEach(n => upd(n, false)); }
  refresh();

  return {
    el: wrap,
    get: () => mainFld ? mainFld.get() : flat.map(x => x.get()),
    set: r => { if (mainFld) mainFld.set(r); else if (Array.isArray(r)) flat.forEach((x, j) => x.set(r[j])); refresh(); },
    // hidden (day ya condition poori na hone wale, aur unke saare neeche wale) sub-questions save nahi hote
    text: () => {
      // Hierarchy saaf rakhta hai:  Label: answer -> (follow-up: answer | follow-up: answer)
      // Notes [Note: ...] sirf tab save hote hain jab usi question me koi asli answer ho.
      const lbl = (sp) => String(sp.label || '').replace(/[:：]\s*$/, '');
      if (mainFld) {
        const t = mainFld.text();
        if (!t) return '';
        return [t].concat(roots.filter(n => !n.hidden).map(noteStr)).join(' | ');
      }
      const walk = (n) => {
        if (n.hidden) return { s: '', real: false };
        if (n.isNote) return { s: noteStr(n), real: false };
        const t = n.fld.text();
        const kids = n.kids.map(walk).filter(r => r.s);
        const real = !!t || kids.some(r => r.real);
        if (!real) return { s: '', real: false };
        let cs = '';
        if (n.parent && n.spec.cond) {
          const c = n.spec.cond, pl = lbl(n.parent.spec), v = c.value;
          const sym = { eq: '=', gt: '>', gte: '>=', lt: '<', lte: '<=' };
          cs = c.op === 'filled' ? ' [if ' + pl + ' is answered]'
             : c.op === 'has' ? ' [if ' + pl + ' includes ' + v + ']'
             : ' [if ' + pl + ' ' + (sym[c.op] || '=') + ' ' + v + ']';
        }
        let s = lbl(n.spec) + cs + ': ' + (t || '(no answer)');
        if (kids.length) s += ' -> (' + kids.map(r => r.s).join(' | ') + ')';
        return { s: s, real: true };
      };
      const res = roots.map(walk).filter(r => r.s);
      if (!res.some(r => r.real)) return '';
      return res.map(r => r.s).join(' | ');
    },
    focus: function () {}
  };
}

function cqGetText(i) { return cqFields[i] ? cqFields[i].text() : ''; }
function cqGetRaw(i)  { return cqFields[i] ? cqFields[i].get() : ''; }
function cqSetRaw(i, r) { if (cqFields[i]) cqFields[i].set(r); }

let cqTimers = {};

function renderCustomQuestionsForm() {
  const answersDiv = document.getElementById('cq-answers');
  const emptyMsg  = document.getElementById('cq-empty');
  if (!answersDiv) return;

  // Active category ke questions use karo
  const selectedCat = document.getElementById('entry-category')?.value || '';
  const cqMap = state.settings.categoryQuestions || {};

  // Questions: category selected hai to uske aaj ke (day-filter ke baad) questions, warna global customQuestions
  let qs = [];
  if (selectedCat) {
    qs = getEntryQuestions(selectedCat);
  } else {
    // Koi category select nahi — global questions dikhao (legacy)
    qs = state.settings.customQuestions || [];
  }
  const _hiddenToday = !!(selectedCat && qs.length === 0 && (cqMap[selectedCat] || []).length > 0);
  // agar category select hai but uski koi question nahi — empty show karo

  if (!qs || qs.length === 0) {
    answersDiv.innerHTML = '';
    if (emptyMsg) {
      emptyMsg.style.display = 'block';
      emptyMsg.innerHTML = _hiddenToday
        ? `<div style="font-size:2rem;margin-bottom:8px;">📅</div>
           <p style="font-size:0.88rem;color:var(--text2);">"<b>${selectedCat}</b>" ke koi bhi question aaj (${DAY_NAMES[_todayDow()]}) ke liye set nahi hain.</p>
           <button class="btn btn-outline btn-sm" style="margin-top:12px;" onclick="showPage('settings')">⚙ Settings mein days badlein</button>`
        : selectedCat
        ? `<div style="font-size:2rem;margin-bottom:8px;">💬</div>
           <p style="font-size:0.88rem;color:var(--text2);">"<b>${selectedCat}</b>" category ke liye koi custom question set nahi hai.</p>
           <button class="btn btn-outline btn-sm" style="margin-top:12px;" onclick="showPage('settings')">⚙ Settings mein add karein</button>`
        : `<div style="font-size:2rem;margin-bottom:8px;">💬</div>
           <p style="font-size:0.88rem;color:var(--text2);">Pehle category choose karein ya Settings mein questions add karein.</p>
           <button class="btn btn-outline btn-sm" style="margin-top:12px;" onclick="showPage('settings')">⚙ Settings mein add karein</button>`;
    }
    // Stop old timers
    Object.values(cqTimers).forEach(t => { if (t.interval) clearInterval(t.interval); });
    cqTimers = {};
    cqFields = {};
    return;
  }
  if (emptyMsg) emptyMsg.style.display = 'none';

  // Stop any old timers
  Object.values(cqTimers).forEach(t => { if (t.interval) clearInterval(t.interval); });
  cqTimers = {};
  answersDiv.innerHTML = '';

  const isOneByOne = !!state.settings.qmodeOneByOne;

  // Always create all fields (hidden in one-by-one mode) so answers are preserved
  cqFields = {};
  qs.forEach((q, i) => {
    const qo = qObj(q);
    cqTimers[i] = { seconds: 0, interval: null };
    const div = document.createElement('div');
    div.className = 'q-session-card';
    div.id = 'cq-card-' + i;
    div.style.display = isOneByOne ? (i === 0 ? 'block' : 'none') : 'block';
    div.innerHTML = `
      <div class="q-session-header">
        <div class="q-number">${i + 1}</div>
        <div class="q-text">${_qfEsc(qo.text)}</div>
      </div>
      <div class="q-timer-badge" id="cq-badge-${i}" style="margin-bottom:8px;">
        <div class="q-timer-dot"></div>
        <span id="cq-time-${i}">00:00</span>
      </div>
      <div id="cq-field-${i}"></div>
    `;
    const fld = buildQuestionWidget(qo, i, scheduleDraftSave, { storeKey: selectedCat + '|' + qo.text });
    cqFields[i] = fld;
    div.querySelector('#cq-field-' + i).appendChild(fld.el);
    div.addEventListener('focusin', () => startCQTimer(i));
    div.addEventListener('focusout', () => pauseCQTimer(i));
    answersDiv.appendChild(div);
  });

  // Add Prev/Next nav bar if One by One mode is on
  if (isOneByOne && qs.length > 0) {
    window._cqCurrentIdx = 0;
    const nav = document.createElement('div');
    nav.id = 'cq-nav-bar';
    nav.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;background:var(--surface);border:1.5px solid var(--border);border-radius:var(--radius);padding:12px 18px;box-shadow:var(--shadow);';
    nav.innerHTML = `
      <button class="btn btn-outline" id="cq-prev-btn" onclick="cqNav(-1)" style="min-width:90px;">◀ Previous</button>
      <span id="cq-nav-label" style="font-size:0.85rem;font-weight:700;color:var(--accent);font-family:var(--font-mono);">Q 1 / ${qs.length}</span>
      <button class="btn btn-primary" id="cq-next-btn" onclick="cqNav(1)" style="min-width:90px;">Next ▶</button>
    `;
    answersDiv.insertBefore(nav, answersDiv.firstChild);
    updateCQNav(qs.length);
  }
}

