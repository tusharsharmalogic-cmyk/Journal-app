// =====================================
//  THOUGHT CAPTURE (TASKS)
// =====================================

const BD_DEFAULT_CATS = [
  {id:'video', label:'📹 Watch Later'},
  {id:'idea', label:'💡 Idea'},
  {id:'kaam', label:'✅ Task'},
  {id:'padhai', label:'📚 Study'},
  {id:'baad', label:'⏳ Post-Exam'},
  {id:'other', label:'🗂 Other'}
];
const BD_DEFAULT_PRIS = [
  {id:'low', label:'🟢 Low', color:'#27ae60', builtin:true},
  {id:'medium', label:'🟡 Medium', color:'#f39c12', builtin:true},
  {id:'high', label:'🔴 High', color:'#e74c3c', builtin:true}
];

// ---------- helpers ----------
function bdEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
// Local date (IST etc.) — toISOString UTC deta hai, isse raat/subah ka din galat ho jata tha
function bdLocalDate(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function bdAddDays(str, n) {
  const d = new Date(str + 'T00:00:00'); d.setDate(d.getDate() + n); return bdLocalDate(d);
}
function bdDiffDays(a, b) {
  return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
}
function bdFmt(s) {
  const d = new Date(s + 'T00:00:00');
  const o = {day:'numeric', month:'short'};
  if (d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric';
  return d.toLocaleDateString('en-IN', o);
}
// Task ka din-span: [start, end]. Sirf ek date ho to start=end.
function bdSpan(i) {
  const a = i.taskDate || i.deadline, b = i.deadline || i.taskDate;
  if (!a) return null;
  return a <= b ? [a, b] : [b, a];
}
function bdIsUndated(i) { return !i.taskDate && !i.deadline; }

// ---------- Questions se Brain Dump fetch (bdtasks / bdprogress types) ----------
const BD_Q_SCOPES = [
  { v: 'today',        label: 'Sirf aaj ke (date/deadline wale)' },
  { v: 'today_nodate', label: 'Aaj ke + bina date wale' },
  { v: 'all',          label: 'Saare pending tasks' },
  { v: 'custom',       label: '🔍 Custom filter…' }
];
function bdScopeLabel(sc) { const x = BD_Q_SCOPES.find(c => c.v === sc); return x ? x.label : BD_Q_SCOPES[0].label; }
function bdCatLabel(id) {
  if (!id) return 'Saari categories';
  const c = getBDCategories().find(x => x.id === id);
  return c ? c.label : id;
}
function bdNormScope(x) {
  const t = String(x == null ? '' : x).trim().toLowerCase().replace(/[\s+-]+/g, '_');
  if (['today_nodate', 'today_undated', 'today_and_undated', 'today_and_nodate', 'undated'].includes(t)) return 'today_nodate';
  if (['all', 'pending', 'all_pending', 'saare'].includes(t)) return 'all';
  if (t === 'custom') return 'custom';
  return 'today';
}
// AI/JSON se category ka naam ya id aaye to Brain Dump ki asli category id nikalo
function bdResolveCatId(x) {
  const t = String(x == null ? '' : x).trim();
  if (!t || /^(all|any|\*|saari|sab)$/i.test(t)) return '';
  const cats = getBDCategories(), lo = t.toLowerCase();
  const c = cats.find(c => c.id === t) || cats.find(c => String(c.label).toLowerCase() === lo)
       || cats.find(c => String(c.label).toLowerCase().includes(lo) || lo.includes(String(c.id).toLowerCase()));
  return c ? c.id : t;
}
// ---------- Question ka custom filter (Thought Capture jaisa) ----------
function bdQFilter(f) {
  f = f || {};
  const arr = v => Array.isArray(v) ? v.slice() : [];
  return {
    mode: ['today', 'days', 'range', 'all'].includes(f.mode) ? f.mode : 'today',
    days: parseInt(f.days, 10) >= 1 ? Math.min(parseInt(f.days, 10), 3650) : 3,
    from: f.from || '', to: f.to || '', multi: f.multi !== false,
    status: arr(f.status), cats: arr(f.cats), pris: arr(f.pris),
    noDate: !!f.noDate, undated: !!f.undated,
    onlyMulti: !!f.onlyMulti, maxDays: parseInt(f.maxDays, 10) >= 1 ? parseInt(f.maxDays, 10) : '',
    minDays: parseInt(f.minDays, 10) >= 1 ? parseInt(f.minDays, 10) : ''
  };
}
// today/days har din aage badhte hain
function bdQResolve(spec) {
  const f = bdQFilter(spec && spec.bdFilter), today = bdLocalDate();
  if (f.mode === 'today') f.from = f.to = today;
  else if (f.mode === 'days') { f.from = today; f.to = bdAddDays(today, f.days - 1); }
  else if (f.mode === 'all') f.from = f.to = '';
  return f;
}
function bdQFilterText(filter) {
  const f = bdQFilter(filter);
  const out = [f.noDate ? 'No date' : f.mode === 'today' ? 'Today' : f.mode === 'days' ? 'Next ' + f.days + ' days'
    : f.mode === 'all' ? 'All dates' : (f.from ? bdFmt(f.from) : '…') + ' → ' + (f.to ? bdFmt(f.to) : '…')];
  if (f.undated && !f.noDate) out.push('+ no-date');
  if (f.status.length) out.push(f.status.join('/'));
  if (f.pris.length) out.push(f.pris.map(id => (getBDPriorities().find(p => p.id === id) || {label: id}).label).join(', '));
  if (!f.multi) out.push('multi-day off');
  if (f.onlyMulti) out.push('sirf multi-day' + (f.minDays ? ' ≥' + f.minDays + 'd' : '') + (f.maxDays ? ' ≤' + f.maxDays + 'd' : ''));
  return out.join(' · ');
}
function bdSpecCatLabel(o) {
  if (o.bdScope !== 'custom') return bdCatLabel(o.bdCat);
  const cats = bdQFilter(o.bdFilter).cats;
  return cats.length ? cats.map(bdCatLabel).join(', ') : bdCatLabel('');
}
function bdSpecScopeLabel(o) {
  const s = o.bdScope === 'custom' ? bdQFilterText(o.bdFilter) : bdScopeLabel(o.bdScope);
  return o.bdWin ? s + ' · ⏱ ' + bdWinLabel(o) : s;
}
// ---------- time window: sirf is time ke beech complete hue task tick ----------
function bdWinSpec(s) {
  const num = (v, d) => (v === '' || v == null || isNaN(Number(v))) ? d : Math.round(Number(v) * 2) / 2;
  const from = Math.min(23.5, Math.max(0, num(s && s.bdFrom, 6)));
  const to = Math.min(24, Math.max(from + 0.5, num(s && s.bdTo, 12)));
  return {bdWin: true, bdFrom: from, bdTo: to};
}
function bdWinLabel(s) {
  const w = bdWinSpec(s);
  return stHourLabel(w.bdFrom) + ' – ' + stHourLabel(w.bdTo);
}
function bdDoneInWin(i, spec) {
  if (!i.done || !i.doneAt) return false;
  const d = new Date(i.doneAt), w = bdWinSpec(spec), m = d.getHours() * 60 + d.getMinutes();
  return bdLocalDate(d) === bdLocalDate() && m >= w.bdFrom * 60 && m < w.bdTo * 60;
}
function bdWinControls(spec, onChange) {
  const wrap = document.createElement('div');
  wrap.style.marginTop = '8px';
  const paint = () => {
    wrap.innerHTML = '';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-sm ' + (spec.bdWin ? 'btn-primary' : 'btn-outline');
    b.textContent = '⏱ Time window: ' + (spec.bdWin ? 'ON' : 'OFF');
    b.onclick = () => {
      if (spec.bdWin) spec.bdWin = false; else Object.assign(spec, bdWinSpec(spec));
      paint(); onChange();
    };
    wrap.appendChild(b);
    if (!spec.bdWin) return;
    [['bdFrom', 'From', 0, 23.5], ['bdTo', 'To', 0.5, 24]].forEach(([key, label, a, z]) => {
      const d = document.createElement('div');
      d.innerHTML = '<label class="qb-lab2">' + label + '</label>';
      const sel = document.createElement('select');
      sel.style.cssText = 'width:100%;box-sizing:border-box;';
      for (let h = a; h <= z; h += 0.5) {
        const op = document.createElement('option');
        op.value = h; op.textContent = stHourLabel(h) + (h === 24 ? ' (raat)' : '');
        sel.appendChild(op);
      }
      sel.value = spec[key];
      sel.onchange = () => { spec[key] = Number(sel.value); Object.assign(spec, bdWinSpec(spec)); paint(); onChange(); };
      d.appendChild(sel);
      wrap.appendChild(d);
    });
    const d = bdQuestionData(spec);
    const pv = document.createElement('div');
    pv.className = 'qb-preview';
    pv.style.cssText = 'margin-top:8px;font-size:0.82rem;white-space:pre-wrap;word-break:break-word;';
    pv.textContent = ['👁 Aaj ' + bdWinLabel(spec) + ': ' + d.doneN + ' / ' + d.total + ' complete']
      .concat(d.tasks.map(t => [(t.done ? '☑ ' : '☐ ') + t.text + (t.other ? ' (dusre time done)' : '')]
        .concat(t.subtasks.map(s => '    ' + (s.done ? '✓ ' : '○ ') + s.text + (s.other ? ' (dusre time done)' : ''))).join('\n'))).join('\n');
    wrap.appendChild(pv);
  };
  wrap.repaint = paint;
  paint();
  return wrap;
}
function bdOpenQFilter(spec, onSave) {
  const f = bdQFilter(spec.bdFilter || {cats: spec.bdCat ? [spec.bdCat] : []});
  const ov = document.createElement('div');
  ov.className = 'modal-overlay open';
  const box = document.createElement('div');
  box.className = 'modal';
  ov.appendChild(box);
  const el = (tag, parent, text, css) => {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    if (css) e.style.cssText = css;
    parent.appendChild(e);
    return e;
  };
  const paint = () => {
    const y = box.scrollTop;
    box.innerHTML = '';
    el('div', box, '🔍 Filters').className = 'modal-title';
    const group = label => {
      el('div', box, label).className = 'bd-flabel';
      const g = el('div', box); g.className = 'bd-chips';
      return g;
    };
    const chip = (g, on, label, click) => {
      const c = el('span', g, label);
      c.className = 'bd-chip' + (on ? ' on' : '');
      c.onclick = () => { click(); paint(); };
    };
    const toggle = (list, v) => { const k = list.indexOf(v); if (k >= 0) list.splice(k, 1); else list.push(v); };

    const dg = group('📅 Date');
    [['today', '📅 Today'], ['days', '🔢 Next N days'], ['range', '📆 From–To'], ['all', '♾ All dates']]
      .forEach(([v, l]) => chip(dg, f.mode === v, l, () => { f.mode = v; f.noDate = false; }));
    const inputs = el('div', box, '', 'display:flex;gap:10px;margin-top:8px;');
    const input = (key, type) => {
      const i = el('input', inputs, '', 'flex:1;min-width:0;');
      i.type = type; i.value = f[key];
      if (type === 'number') { i.min = 1; i.inputMode = 'numeric'; }
      i.oninput = () => { f[key] = i.value; };
    };
    if (f.mode === 'days') input('days', 'number');
    if (f.mode === 'range') { input('from', 'date'); input('to', 'date'); }
    const mg = el('div', box, '', 'margin-top:8px;'); mg.className = 'bd-chips';
    chip(mg, f.multi, '🔁 Multi-day tasks: ' + (f.multi ? 'ON' : 'OFF'), () => { f.multi = !f.multi; });
    chip(mg, f.onlyMulti, '📆 Sirf multi-day: ' + (f.onlyMulti ? 'ON' : 'OFF'), () => { f.onlyMulti = !f.onlyMulti; });
    if (f.onlyMulti) {
      [['minDays', 'Min din (khali = koi limit nahi)'], ['maxDays', 'Max din (khali = koi limit nahi)']].forEach(([key, label]) => {
        el('div', box, label, 'font-size:0.78rem;color:var(--text2);margin-top:8px;');
        const n = el('input', box, '', 'width:100%;margin-top:4px;');
        n.type = 'number'; n.min = 2; n.inputMode = 'numeric'; n.value = f[key] || '';
        n.oninput = () => { f[key] = n.value; };
      });
    }

    const sg = group('Status');
    chip(sg, f.status.includes('pending'), '⏳ Pending', () => toggle(f.status, 'pending'));
    chip(sg, f.status.includes('done'), '✅ Done', () => toggle(f.status, 'done'));
    const cg = group('Category (multiple select)');
    getBDCategories().forEach(c => chip(cg, f.cats.includes(c.id), c.label, () => toggle(f.cats, c.id)));
    const pg = group('Priority (multiple select)');
    getBDPriorities().forEach(p => chip(pg, f.pris.includes(p.id), p.label, () => toggle(f.pris, p.id)));
    const ug = group('Undated');
    chip(ug, f.undated && !f.noDate, '➕ No date wale bhi', () => { f.undated = !f.undated; f.noDate = false; });
    chip(ug, f.noDate, '📌 Sirf No date', () => { f.noDate = !f.noDate; });

    const bar = el('div', box, '', 'display:flex;gap:8px;flex-wrap:wrap;margin-top:16px;');
    const btn = (label, cls, click) => {
      const b = el('button', bar, label);
      b.type = 'button'; b.className = 'btn btn-sm ' + cls; b.onclick = click;
    };
    btn('✓ Apply', 'btn-primary', () => {
      if (f.mode === 'range' && f.from && f.to && f.from > f.to) f.to = f.from;
      spec.bdFilter = bdQFilter(f);
      ov.remove();
      onSave();
    });
    btn('✕ Clear', 'btn-ghost', () => { Object.assign(f, bdQFilter({mode: 'all', undated: true})); paint(); });
    btn('Cancel', 'btn-ghost', () => ov.remove());
    box.scrollTop = y;
  };
  document.body.appendChild(ov);
  paint();
}

// Aaj ke liye tasks: done wale tab count hote hain jab wo AAJ complete hue (doneAt), purane wale nahi
function bdQuestionData(spec) {
  const today = bdLocalDate();
  const catId = (spec && spec.bdCat) || '';
  const scope = (spec && spec.bdScope) || 'today';
  const cf = scope === 'custom' ? bdQResolve(spec) : null;
  const tasks = getBDItems().filter(i => {
    if (cf) {
      if (!bdMatchBase(i, cf) || !bdMatchStatus(i, cf)) return false;
      if (cf.noDate && !bdIsUndated(i)) return false;
      if (i.done && i.doneAt) return bdLocalDate(new Date(i.doneAt)) === today;
      if (i.archived) return false;
      if (cf.noDate) return true;
      return bdIsUndated(i) ? cf.undated : bdMatchDate(i, cf);
    }
    if (catId && i.categoryId !== catId) return false;
    const sp = bdSpan(i);
    if (i.done) {
      if (i.doneAt) return bdLocalDate(new Date(i.doneAt)) === today;
      return !!sp && sp[0] <= today && today <= sp[1];
    }
    if (i.archived) return false;
    if (scope === 'all') return true;
    if (!sp) return scope === 'today_nodate';
    return sp[0] <= today && today <= sp[1] && bdActiveIn(i, today, today);
  }).map(i => spec && spec.bdWin ? Object.assign({}, i, {done: bdDoneInWin(i, spec), other: i.done && !bdDoneInWin(i, spec),
      subtasks: (i.subtasks || []).map(s => Object.assign({}, s, {done: bdDoneInWin(s, spec), other: !!s.done && !bdDoneInWin(s, spec)}))}) : i)
    .sort((a, b) => (!!a.done - !!b.done) || (bdPriRank(a.priority) - bdPriRank(b.priority)))
    .map(i => ({
      id: i.id,
      other: !!i.other,
      text: String(i.text || '').replace(/\s+/g, ' ').trim(),
      done: !!i.done,
      deadline: i.deadline || null,
      taskDate: i.taskDate || null,
      category: i.categoryLabel || '',
      priority: (getBDPriorities().find(p => p.id === i.priority) || {label: i.priority || ''}).label,
      subtasks: (i.subtasks || []).map(s => ({
        id: s.id,
        text: String(s.text || '').replace(/\s+/g, ' ').trim(),
        done: !!s.done,
        other: !!s.other
      }))
    }));
  return {
    label: bdSpecCatLabel(spec || {}), scopeLabel: bdSpecScopeLabel(spec || {}), tasks: tasks,
    total: tasks.length, doneN: tasks.filter(t => t.done).length
  };
}
function bdQuestionText(spec, type) {
  const d = bdQuestionData(spec);
  if (!d.total) return '';
  const fmtT = function (t) {
    let s = t.text;
    if (t.deadline) s += ' [due ' + bdFmt(t.deadline) + ']';
    if (t.taskDate) s += ' [date ' + bdFmt(t.taskDate) + ']';
    if (t.priority) s += ' [priority ' + t.priority + ']';
    if (t.category) s += ' [category ' + t.category + ']';
    const subs = t.subtasks || [];
    if (subs.length) {
      const sd = subs.filter(x => x.done).length;
      const spct = Math.round(sd * 100 / subs.length);
      s += ' {subtasks ' + sd + '/' + subs.length + ' ' + spct + '%: ' +
        subs.map(x => (x.done ? '✓ ' : '✗ ') + x.text + (x.other ? ' (dusre time done)' : '')).join(', ') + '}';
    }
    return s;
  };
  const done = d.tasks.filter(t => t.done).map(fmtT);
  const pend = d.tasks.filter(t => !t.done && !t.other).map(fmtT);
  if (type === 'bdprogress' && spec.bdWin) {
    const other = d.tasks.filter(t => t.other).map(fmtT);
    return 'Brain dump [' + d.label + '] ' + bdWinLabel(spec) + ' ke beech ' + d.doneN + '/' + d.total + ' complete. Done: ' +
      (done.length ? done.join('; ') : 'none') + '.' + (other.length ? ' Dusre time done: ' + other.join('; ') + '.' : '') +
      ' Pending: ' + (pend.length ? pend.join('; ') : 'none') + '.';
  }
  if (type === 'bdprogress') {
    return 'Brain dump [' + d.label + '] ' + d.doneN + '/' + d.total + ' complete. Done: ' +
      (done.length ? done.join('; ') : 'none') + '. Pending: ' + (pend.length ? pend.join('; ') : 'none') + '.';
  }
  return 'Brain dump [' + d.label + '] ' + d.total + ' task(s): ' +
    d.tasks.map(t => fmtT(t) + (t.done ? ' (done)' : '')).join('; ');
}
// Brain Dump badalte hi form me dikh rahe widgets refresh ho jayein
function bdLiveRegister(root, fn) {
  const arr = (window._bdLive = window._bdLive || []);
  arr.push({ root: root, fn: fn, seen: false });
  if (arr.length > 60) arr.shift();
  if (!window._bdLiveBound) {
    window._bdLiveBound = true;
    document.addEventListener('bd-items-changed', function () {
      const a = window._bdLive || [];
      for (let k = a.length - 1; k >= 0; k--) {
        const w = a[k];
        if (w.root.isConnected) { w.seen = true; try { w.fn(); } catch (e) {} }
        else if (w.seen) a.splice(k, 1);
      }
    });
  }
}

// ---------- categories ----------
function getBDCategories() {
  try {
    const v = JSON.parse(localStorage.getItem('bd_categories') || 'null');
    return Array.isArray(v) ? v : BD_DEFAULT_CATS;
  } catch { return BD_DEFAULT_CATS; }
}
function saveBDCategoriesLocal(cats) {
  localStorage.setItem('bd_categories', JSON.stringify(cats));
  bdSendCatsToNative();
}
// Quick Task popup ko app wali categories do
function bdSendCatsToNative() {
  try { window.Android.setQuickCategories(JSON.stringify(getBDCategories())); } catch (e) {}
  bdSendPrisToNative();
}

// ---------- priorities (custom add kar sakte ho) ----------
function getBDPriorities() {
  let list = null;
  try { list = JSON.parse(localStorage.getItem('bd_priorities') || 'null'); } catch {}
  if (!Array.isArray(list)) list = [];
  BD_DEFAULT_PRIS.forEach(d => { if (!list.some(p => p.id === d.id)) list.push({...d}); });
  return list;
}
function saveBDPrisLocal(list) { localStorage.setItem('bd_priorities', JSON.stringify(list)); bdSendPrisToNative(); }
function bdSendPrisToNative() {
  try { window.Android.setQuickPriorities(JSON.stringify(getBDPriorities())); } catch (e) {}
}
function bdPri(id) {
  return getBDPriorities().find(p => p.id === id) || {id, label: id || '—', color: '#999'};
}
function bdPriRank(id) { return ({high:0, medium:1, low:3})[id] ?? 2; }

async function saveBDPrisToFlask(list) {
  try {
    await fetch('http://localhost:5001/braindump_priorities', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({priorities: list})
    });
  } catch(e) {}
}
async function loadBDPrisFromFlask() {
  try {
    const res = await fetch('http://localhost:5001/braindump_priorities');
    if (!res.ok) return;
    const data = await res.json();
    if (data.priorities && data.priorities.length > 0) {
      saveBDPrisLocal(data.priorities);
      if (typeof currentPage !== 'undefined' && currentPage === 'braindump') renderBDList();
    }
  } catch(e) {}
}

// ---------- items storage ----------
function getBDItems() {
  try { return bdApplyTicks(JSON.parse(localStorage.getItem('braindump_items') || '[]')); } catch { return []; }
}
function bdReadTicks() {
  try { return JSON.parse(window.Android.getTaskTicks()); } catch (e) { return {}; }
}
function bdReadEdits() {
  try { return JSON.parse(window.Android.getTaskEdits()); } catch (e) { return {}; }
}
// Tile se badle naam/priority/date aur naye subtask
function bdApplyEdits(items) {
  const edits = bdReadEdits();
  // ids wale aapas me us kram me, baaki apni jagah
  const sortByIds = (list, ids) => {
    const byId = new Map(list.map(x => [x.id, x]));
    const wanted = ids.filter(id => byId.has(id)), set = new Set(wanted);
    let k = 0;
    list.forEach((x, n) => { if (set.has(x.id)) list[n] = byId.get(wanted[k++]); });
  };
  if (edits.order) sortByIds(items, edits.order.ids);
  items.forEach(i => {
    const e = edits[i.id];
    if (!e) return;
    ['text', 'priority', 'taskDate', 'deadline'].forEach(k => { if (k in e) i[k] = e[k]; });
    (e.subs || []).forEach(s => {
      i.subtasks = i.subtasks || [];
      if (i.subtasks.some(x => x.id === s.id)) return;
      i.subtasks.push({...s});
      i.done = false; delete i.doneAt;
    });
    if (e.order) sortByIds(i.subtasks || [], e.order);
  });
  return items;
}
function bdDropEdit(id) {
  try { window.Android.dropTaskEdit(String(id)); } catch (e) {}
}
// Server par save ho gaye to pending edits hata do
function bdClearEdits(edits) {
  const ids = Object.keys(edits);
  if (ids.length) window.Android.removeTaskEdits(JSON.stringify(Object.fromEntries(ids.map(id => [id, edits[id].at]))));
}
function bdApplyTicks(items) {
  bdApplyEdits(items);
  bdRollRepeat(items);
  const ticks = bdReadTicks();
  items.forEach(i => {
    const subs = i.subtasks || [];
    const events = [];
    if (ticks[i.id]) events.push({k: ticks[i.id], s: null});
    subs.forEach(s => { const k = ticks[i.id + ':' + s.id]; if (k) events.push({k, s}); });
    // repeat task: pichhli baari ke tick nayi par mat lagao
    if (i.after) for (let n = events.length - 1; n >= 0; n--) if (bdLocalDate(new Date(events[n].k.at)) <= i.after) events.splice(n, 1);
    if (!events.length) return;
    events.sort((x, y) => x.k.at.localeCompare(y.k.at));
    events.forEach(({k, s}) => {
      if (s) { bdMarkSub(s, k.done, k.at, true); i.done = subs.every(x => x.done); }
      else {
        // tick ke baad add hue subtask adhure hi rehte hain
        if (k.done) subs.filter(x => x.id <= Date.parse(k.at) + 1000).forEach(x => bdMarkSub(x, true, k.at));
        else if (subs.length && subs.every(x => x.done)) subs.forEach(x => bdMarkSub(x, false));
        i.done = k.done && subs.every(x => x.done);
      }
      if (i.done) i.doneAt = k.at; else delete i.doneAt;
    });
    if (i.done && i.archiveType === 'auto') { i.archived = false; delete i.archiveType; delete i.archivedAt; delete i.archiveDate; }
  });
  return items;
}
// App me khud badla to tile wala purana tick hata do
function bdDropTick(id) {
  try { window.Android.dropTaskTick(String(id)); } catch (e) {}
}
// Tile ki list ke liye tasks aur filter ki copy
function bdSendSnapshot(items) {
  try {
    window.Android.setTaskSnapshot(JSON.stringify({filter: bdF, saved: bdSavedFilters(), items: items.filter(i => !i.archived)}));
  } catch (e) {}
}
function saveBDItems(items) {
  localStorage.setItem('braindump_items', JSON.stringify(items));
  bdSendSnapshot(items);
  saveBDToFlask(items);
  try { document.dispatchEvent(new Event('bd-items-changed')); } catch (e) {}
}
async function saveBDToFlask(items) {
  // load/sync ke beech purana data server par mat bhejo, wo khud aakhir me save karta hai
  if (bdSyncing) { bdQueueTail.then(() => saveBDToFlask(getBDItems())); return; }
  const edits = bdReadEdits();
  try {
    const res = await fetch('http://localhost:5001/braindump', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({items})
    });
    if (res.ok && bdServerLoaded) bdClearEdits(edits);
  } catch(e) { /* Flask nahi mila toh ignore */ }
}
// ---------- Quick Settings tile se aaye tasks ----------
let bdServerLoaded = false;
let bdSyncing = false;
let bdQueueTail = Promise.resolve();

// load aur sync ek ke baad ek chalein, saath me nahi
function bdQueue(job) {
  bdQueueTail = bdQueueTail.then(async () => {
    bdSyncing = true;
    try { await job(); } finally { bdSyncing = false; }
  }).catch(e => console.error(e));
  return bdQueueTail;
}
function loadBDFromFlask() { return bdQueue(bdDoLoad); }
function syncQuickTasks() { return bdQueue(bdDoSync); }

function bdReadQuickTasks() {
  try { return JSON.parse(window.Android.getQuickTasks()); } catch (e) { return []; }
}

function bdMergeQuick(items, pending) {
  const cats = getBDCategories();
  const cat = cats.find(c => c.id === 'kaam') || cats[0] || {id: '', label: 'Uncategorized'};
  const have = new Set(items.map(i => i.id));
  const fresh = pending.filter(p => !have.has(p.id)).map(p => ({
    id: p.id, text: p.text,
    categoryId: p.categoryId !== undefined ? p.categoryId : cat.id,
    categoryLabel: p.categoryId !== undefined ? p.categoryLabel : cat.label,
    priority: p.priority, done: false,
    taskDate: p.taskDate || null, deadline: p.deadline || null,
    subtasks: [], archived: false,
    createdAt: p.createdAt
  }));
  return fresh.reverse().concat(items);
}

function bdShowItems(items) {
  localStorage.setItem('braindump_items', JSON.stringify(items));
  renderBDList();
  bdSendSnapshot(items);
  try { document.dispatchEvent(new Event('bd-items-changed')); } catch (e) {}
}

// Server par save confirm hone ke baad hi pending list se hatao
async function bdPushItems(items, pending, ticks) {
  const edits = bdReadEdits();
  try {
    const res = await fetch('http://localhost:5001/braindump', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({items})
    });
    if (res.ok && pending.length) window.Android.removeQuickTasks(JSON.stringify(pending.map(p => p.id)));
    if (res.ok) bdClearEdits(edits);
    const ids = Object.keys(ticks);
    if (res.ok && ids.length) window.Android.removeTaskTicks(JSON.stringify(Object.fromEntries(ids.map(id => [id, ticks[id].at]))));
  } catch(e) { /* agli baar phir try hoga */ }
}

async function bdDoLoad() {
  bdSendCatsToNative();
  // Server ka wait kiye bina pehle hi dikha do
  const early = bdReadQuickTasks();
  if (early.length || Object.keys(bdReadTicks()).length || Object.keys(bdReadEdits()).length) bdShowItems(bdApplyTicks(bdMergeQuick(getBDItems(), early)));
  try {
    const res = await fetch('http://localhost:5001/braindump');
    if (!res.ok) return;
    const data = await res.json();
    bdServerLoaded = true;
    const pending = bdReadQuickTasks();
    const fromServer = data.items && data.items.length > 0;
    const ticks = bdReadTicks();
    if (!fromServer && !pending.length && !Object.keys(ticks).length && !Object.keys(bdReadEdits()).length) return;
    const items = bdApplyTicks(bdMergeQuick(fromServer ? data.items : getBDItems(), pending));
    bdShowItems(items);
    await bdPushItems(getBDItems(), pending, ticks);
  } catch(e) { /* offline mode */ }
}

// App wapas saamne aaye to (band kiye bina) naye quick tasks le aao
async function bdDoSync() {
  bdSendCatsToNative();
  const pending = bdReadQuickTasks();
  const ticks = bdReadTicks();
  if (!pending.length && !Object.keys(ticks).length && !Object.keys(bdReadEdits()).length) return;
  if (!bdServerLoaded) return bdDoLoad();
  const items = bdApplyTicks(bdMergeQuick(getBDItems(), pending));
  bdShowItems(items);
  await bdPushItems(getBDItems(), pending, ticks);
}
async function saveBDCategoriesToFlask(cats) {
  try {
    await fetch('http://localhost:5001/braindump_categories', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({categories: cats})
    });
  } catch(e) {}
}
async function loadBDCategoriesFromFlask() {
  try {
    const res = await fetch('http://localhost:5001/braindump_categories');
    if (!res.ok) return;
    const data = await res.json();
    if (data.categories && data.categories.length > 0) {
      saveBDCategoriesLocal(data.categories);
      renderBDCategorySelect();
      renderBDCategoryManager();
    }
  } catch(e) {}
}

// ---------- collapsible UI state (saved) ----------
const BD_UI_DEFAULT = {add:false, filter:false, nodate:true, analysis:true, archive:false, done:false};
function bdGetUI() {
  try { return Object.assign({}, BD_UI_DEFAULT, JSON.parse(localStorage.getItem('bd_ui') || '{}')); }
  catch { return Object.assign({}, BD_UI_DEFAULT); }
}
function bdToggleUI(k) {
  const u = bdGetUI(); u[k] = !u[k];
  localStorage.setItem('bd_ui', JSON.stringify(u));
  bdApplyUI();
}
function bdApplyUI() {
  const u = bdGetUI();
  [['add','bd-add-box'],['filter','bd-filter-box'],['nodate','bd-nodate-box'],['archive','bd-archive-box'],['analysis','bd-analysis-box'],['done','bd-done-box']].forEach(([k, id]) => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('collapsed', !u[k]);
  });
}

// Header ke button: box kholo aur wahan tak le jao
function bdJump(k) {
  if (!bdGetUI()[k]) bdToggleUI(k);
  const box = document.getElementById('bd-' + k + '-box');
  if (box) box.scrollIntoView({behavior: 'smooth', block: 'start'});
  if (k === 'add') { const i = document.getElementById('bd-input'); if (i) i.focus({preventScroll: true}); }
}

// ---------- category UI ----------
function renderBDCategorySelect() {
  const sel = document.getElementById('bd-category');
  if (!sel) return;
  const saved = localStorage.getItem('bd__last_cat') || '';
  const prevSelected = sel.value || saved;
  const cats = getBDCategories();
  if (!cats.length) {
    sel.innerHTML = '<option value="">— No category —</option>';
    return;
  }
  sel.innerHTML = cats.map(c =>
    `<option value="${bdEsc(c.id)}" ${c.id === prevSelected ? 'selected' : ''}>${bdEsc(c.label)}</option>`
  ).join('');
  if (cats.some(c => c.id === saved)) sel.value = saved;
  if (sel.value) localStorage.setItem('bd__last_cat', sel.value);
}
function renderBDCategoryManager() {
  const container = document.getElementById('bd-cat-list');
  if (!container) return;
  const cats = getBDCategories();
  if (!cats.length) { container.innerHTML = '<span style="font-size:0.8rem;color:var(--text2);">Koi category nahi — neeche se add karo.</span>'; return; }
  container.innerHTML = cats.map(c => `
    <div style="display:flex;align-items:center;gap:6px;background:var(--surface2);padding:5px 10px;border-radius:20px;font-size:0.82rem;">
      <span>${bdEsc(c.label)}</span>
      <button onclick="deleteBDCategory('${c.id}')" style="background:none;border:none;cursor:pointer;color:var(--text2);font-size:1rem;line-height:1;padding:0 2px;" title="Delete">×</button>
    </div>
  `).join('');
}
function addBDCategory() {
  const input = document.getElementById('bd-new-cat-input');
  const val = input.value.trim();
  if (!val) { showToast('⚠️ Please enter something!'); return; }
  const cats = getBDCategories();
  cats.push({id: 'cat_' + Date.now(), label: val});
  saveBDCategoriesLocal(cats);
  saveBDCategoriesToFlask(cats);
  input.value = '';
  renderBDList();
  showToast('✅ Category added successfully!');
}
function deleteBDCategory(id) {
  // Ab default categories bhi delete ho sakti hain
  const cat = getBDCategories().find(c => c.id === id);
  const used = getBDItems().filter(i => i.categoryId === id).length;
  const msg = used
    ? `"${cat ? cat.label : id}" delete karni hai? ${used} task is category ke hain — wo tasks rahenge (label ke saath).`
    : `"${cat ? cat.label : id}" delete karni hai?`;
  if (!confirm(msg)) return;
  const cats = getBDCategories().filter(c => c.id !== id);
  saveBDCategoriesLocal(cats);
  saveBDCategoriesToFlask(cats);
  bdF.cats = bdF.cats.filter(c => c !== id);
  renderBDList();
  showToast('🗑 Category removed!');
}

// ---------- priority UI ----------
function renderBDPrioritySelects() {
  const pris = getBDPriorities();
  const html = pris.map(p => `<option value="${bdEsc(p.id)}">${bdEsc(p.label)}</option>`).join('');
  ['bd-priority', 'bd-edit-priority'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const prev = el.value;
    el.innerHTML = html;
    if (prev && pris.some(p => p.id === prev)) el.value = prev;
  });
  const prioEl = document.getElementById('bd-priority');
  const saved = localStorage.getItem('bd__last_priority');
  if (prioEl && saved && pris.some(p => p.id === saved)) prioEl.value = saved;
}
function bdAddPriority() {
  const inp = document.getElementById('bd-new-pri');
  const name = inp.value.trim();
  if (!name) { showToast('⚠️ Priority ka naam likho!'); return; }
  const list = getBDPriorities();
  if (list.some(p => p.label.toLowerCase().replace(/^\S+\s/, '') === name.toLowerCase())) { showToast('⚠️ Ye priority pehle se hai!'); return; }
  list.push({id: 'pri_' + Date.now(), label: '● ' + name, color: document.getElementById('bd-new-pri-color').value || '#8e44ad'});
  saveBDPrisLocal(list); saveBDPrisToFlask(list);
  inp.value = '';
  renderBDList();
  showToast('✅ Priority added!');
}
function bdDeletePriority(id) {
  const p = getBDPriorities().find(x => x.id === id);
  if (!p || p.builtin) return;
  const used = getBDItems().filter(i => i.priority === id).length;
  if (!confirm(`"${p.label}" delete karni hai?` + (used ? ` ${used} task Medium me chale jayenge.` : ''))) return;
  if (used) {
    const items = getBDItems();
    items.forEach(i => { if (i.priority === id) i.priority = 'medium'; });
    saveBDItems(items);
  }
  const list = getBDPriorities().filter(x => x.id !== id);
  saveBDPrisLocal(list); saveBDPrisToFlask(list);
  bdF.pris = bdF.pris.filter(x => x !== id);
  renderBDList();
}

// ---------- filter state ----------
let bdF = {from: '', to: '', cats: [], pris: [], status: [], noDate: false, autoToday: true, multi: true};
let bdEditId = null;
let bdFocusSub = null;
let bdFocusPx = '';
let bdLastRenderDay = '';
(function () {
  try { Object.assign(bdF, JSON.parse(localStorage.getItem('bd_filter') || '{}')); } catch (e) {}
  if (bdF.autoToday) { const t = bdLocalDate(); bdF.from = t; bdF.to = t; }
})();

function bdMatchBase(i, f = bdF) {
  if (f.cats.length && !f.cats.includes(i.categoryId)) return false;
  if (f.pris.length && !f.pris.includes(i.priority)) return false;
  if (f.onlyMulti) { // task ki total lambai (start se deadline), bache hue din se matlab nahi
    const sp = bdSpan(i), len = sp ? bdDiffDays(sp[0], sp[1]) + 1 : 0;
    if (len < 2 || (f.minDays && len < f.minDays) || (f.maxDays && len > f.maxDays)) return false;
  }
  return true;
}
// Range me wo sab task jinka [taskDate..deadline] span range se overlap kare (1 se shuru, 3 ko due — beech ke din me bhi dikhega)
function bdMatchDate(i, f = bdF) {
  const sp = bdSpan(i); if (!sp) return false;
  if (!bdActiveIn(i, f.from, f.to)) return false;
  if (f.from && sp[1] < f.from) return false;
  if (f.to && sp[0] > f.to) return false;
  // Multi-day off: kai din wala task sirf tab, jab uska aakhri din (deadline) range me ho
  if (f.multi === false && sp[0] !== sp[1] && f.to && sp[1] > f.to) return false;
  return true;
}
function bdMatchStatus(i, f = bdF) {
  if (!f.status.length) return true;
  return f.status.includes(i.done ? 'done' : 'pending');
}
function bdMatchesCurrent(i) {
  if (!bdMatchBase(i) || !bdMatchStatus(i)) return false;
  if (bdIsUndated(i)) return true; // no-date section me hamesha niche dikhta hai
  return !bdF.noDate && bdMatchDate(i);
}

function bdToggleF(kind, val) {
  const arr = bdF[kind];
  const idx = arr.indexOf(val);
  if (idx >= 0) arr.splice(idx, 1); else arr.push(val);
  renderBDList();
}
function bdToggleMulti() { bdF.multi = bdF.multi === false; renderBDList(); }
function bdToggleOnlyMulti() { bdF.onlyMulti = !bdF.onlyMulti; renderBDList(); }
function bdDaysLimitChange(key, el) {
  const n = parseInt(el.value, 10);
  bdF[key] = n >= 1 ? n : '';
  renderBDList();
}
function bdToggleNoDate() { bdF.noDate = !bdF.noDate; renderBDList(); }
function bdFilterDateChange() {
  bdF.from = document.getElementById('bd-f-from').value;
  bdF.to = document.getElementById('bd-f-to').value;
  if (bdF.from && bdF.to && bdF.from > bdF.to) bdF.to = bdF.from;
  bdF.autoToday = false;
  bdF.span = '';
  renderBDList();
}
function bdQuickDate(k) {
  const t = bdLocalDate();
  bdF.span = k === 'week' ? 'week' : '';
  if (k === 'today') { bdF.from = bdF.to = t; bdF.autoToday = true; }
  else if (k === 'week') { bdF.from = t; bdF.to = bdAddDays(t, 6); bdF.autoToday = false; }
  else { bdF.from = ''; bdF.to = ''; bdF.autoToday = false; }
  bdF.noDate = false;
  renderBDList();
}
// Custom "next N days": aaj samet N din (3 = aaj + agle 2)
function bdDaysChange() {
  const n = Math.min(parseInt(document.getElementById('bd-f-days').value, 10), 3650);
  if (!(n >= 1)) return;
  const t = bdLocalDate();
  bdF.span = 'days'; bdF.days = n;
  bdF.from = t; bdF.to = bdAddDays(t, n - 1);
  bdF.autoToday = false; bdF.noDate = false;
  renderBDList();
}
function bdClearFilters() {
  bdF.cats = []; bdF.pris = []; bdF.status = []; bdF.noDate = false;
  bdF.from = ''; bdF.to = ''; bdF.autoToday = false; bdF.span = ''; bdF.multi = true; bdF.onlyMulti = false; bdF.maxDays = ''; bdF.minDays = '';
  renderBDList();
  showToast('🧹 Filters clear — saare dated tasks dikh rahe hain');
}
function bdRangeLabel() {
  const t = bdLocalDate();
  if (!bdF.from && !bdF.to) return 'All dates';
  if (bdF.span === 'days') return 'Next ' + bdF.days + (bdF.days === 1 ? ' day' : ' days');
  if (bdF.from === bdF.to) return bdF.from === t ? 'Today' : bdFmt(bdF.from);
  return (bdF.from ? bdFmt(bdF.from) : '…') + ' → ' + (bdF.to ? bdFmt(bdF.to) : '…');
}

function renderBDFilterUI() {
  const fromEl = document.getElementById('bd-f-from'), toEl = document.getElementById('bd-f-to');
  if (fromEl) { fromEl.value = bdF.from; fromEl.disabled = bdF.noDate; }
  if (toEl) { toEl.value = bdF.to; toEl.disabled = bdF.noDate; }
  const daysEl = document.getElementById('bd-f-days');
  if (daysEl) daysEl.value = bdF.span === 'days' ? bdF.days : '';
  const chip = (on, label, click, extra) => `<span class="bd-chip ${on ? 'on' : ''}" onclick="${click}">${label}${extra || ''}</span>`;
  const st = document.getElementById('bd-f-status');
  if (st) st.innerHTML = chip(bdF.status.includes('pending'), '⏳ Pending', "bdToggleF('status','pending')") + chip(bdF.status.includes('done'), '✅ Done', "bdToggleF('status','done')");
  const cs = document.getElementById('bd-f-cats');
  if (cs) {
    const cats = getBDCategories();
    cs.innerHTML = cats.length ? cats.map(c => chip(bdF.cats.includes(c.id), bdEsc(c.label), `bdToggleF('cats','${c.id}')`)).join('') : '<span style="font-size:0.8rem;color:var(--text2);">Koi category nahi</span>';
  }
  const ps = document.getElementById('bd-f-pris');
  if (ps) ps.innerHTML = getBDPriorities().map(p =>
    `<span class="bd-chip ${bdF.pris.includes(p.id) ? 'on' : ''}" style="${bdF.pris.includes(p.id) ? '' : 'color:' + p.color + ';'}" onclick="bdToggleF('pris','${p.id}')">${bdEsc(p.label)}${p.builtin ? '' : `<span class="x" onclick="event.stopPropagation();bdDeletePriority('${p.id}')">✕</span>`}</span>`
  ).join('');
  const md = document.getElementById('bd-f-multi');
  if (md) md.innerHTML = chip(bdF.multi !== false, '🔁 Multi-day tasks: ' + (bdF.multi !== false ? 'ON' : 'OFF'), 'bdToggleMulti()');
  const om = document.getElementById('bd-f-only');
  if (om) om.innerHTML = chip(!!bdF.onlyMulti, '📆 Sirf multi-day: ' + (bdF.onlyMulti ? 'ON' : 'OFF'), 'bdToggleOnlyMulti()');
  const mxRow = document.getElementById('bd-f-max-row'), mx = document.getElementById('bd-f-maxdays');
  if (mxRow) mxRow.style.display = bdF.onlyMulti ? 'flex' : 'none';
  if (mx) mx.value = bdF.maxDays || '';
  const mn = document.getElementById('bd-f-mindays');
  if (mn) mn.value = bdF.minDays || '';
  const nd = document.getElementById('bd-f-nodate');
  if (nd) nd.innerHTML = chip(bdF.noDate, '📌 No date', 'bdToggleNoDate()');

  const badge = document.getElementById('bd-filter-badge');
  if (badge) {
    const n = (bdF.cats.length ? 1 : 0) + (bdF.pris.length ? 1 : 0) + (bdF.status.length ? 1 : 0) + (bdF.onlyMulti ? 1 : 0);
    badge.textContent = (bdF.noDate ? 'No date' : bdRangeLabel()) + (n ? ` · +${n}` : '');
  }
}

// ---------- add / edit ----------
function addBrainDump() {
  const text = document.getElementById('bd-input').value.trim();
  if (!text) { showToast('⚠️ Kuch likho pehle!'); return; }
  const catId = document.getElementById('bd-category').value;
  const cats = getBDCategories();
  const cat = cats.find(c => c.id === catId) || {id: '', label: 'Uncategorized'};
  const priority = document.getElementById('bd-priority').value || 'medium';
  localStorage.setItem('bd__last_cat', catId);
  localStorage.setItem('bd__last_priority', priority);
  const taskDate = document.getElementById('bd-task-date').value || null;
  const deadline = document.getElementById('bd-deadline').value || null;
  const items = getBDItems();
  const item = {
    id: Date.now(), text,
    categoryId: cat.id, categoryLabel: cat.label,
    priority, done: false, taskDate, deadline,
    subtasks: [], archived: false,
    createdAt: new Date().toISOString()
  };
  items.unshift(item);
  saveBDItems(items);
  document.getElementById('bd-input').value = '';
  renderBDList();
  if (!bdMatchesCurrent(item)) showToast('✅ Added — par current filter me nahi dikhega (Filters check karo)');
  else showToast('✅ Added!');
}

function editBDItem(id) {
  const item = getBDItems().find(i => i.id === id);
  if (!item) return;
  bdEditId = id;
  document.getElementById('bd-edit-text').value = item.text;
  const cats = getBDCategories();
  document.getElementById('bd-edit-category').innerHTML = cats.length
    ? cats.map(c => `<option value="${bdEsc(c.id)}" ${c.id === item.categoryId ? 'selected' : ''}>${bdEsc(c.label)}</option>`).join('')
    : '<option value="">— No category —</option>';
  renderBDPrioritySelects();
  document.getElementById('bd-edit-priority').value = item.priority;
  document.getElementById('bd-edit-task-date').value = item.taskDate || '';
  document.getElementById('bd-edit-deadline').value = item.deadline || '';
  bdLoadExtras(item);
  showModal('bd-edit-modal');
}
function saveBDEdit() {
  const id = bdEditId; if (!id) return;
  const items = getBDItems();
  const it = items.find(i => i.id === id); if (!it) return;
  const newText = document.getElementById('bd-edit-text').value.trim();
  if (!newText) { showToast('⚠️ Text cannot be empty!'); return; }
  it.text = newText;
  it.categoryId = document.getElementById('bd-edit-category').value;
  const cat = getBDCategories().find(c => c.id === it.categoryId);
  it.categoryLabel = cat ? cat.label : (it.categoryId ? it.categoryLabel : 'Uncategorized');
  it.priority = document.getElementById('bd-edit-priority').value;
  it.taskDate = document.getElementById('bd-edit-task-date').value || null;
  it.deadline = document.getElementById('bd-edit-deadline').value || null;
  if (!bdSaveExtras(it)) return;
  bdDropEdit(id); saveBDItems(items);
  closeModal('bd-edit-modal');
  renderBDList();
  showToast('✅ Task updated!');
}
function deleteBDItem(id) {
  if (!confirm('Ye task delete karna hai?')) return;
  saveBDItems(getBDItems().filter(i => i.id !== id));
  renderBDList();
  showToast('🗑 Removed!');
}

// ---------- done / subtasks ----------
// subtask ka apna done time; pehle se done ho to purana time rehta hai (force = tile ka asli tick)
function bdMarkSub(s, done, at, force) {
  if (!done) delete s.doneAt;
  else if (force || !s.done) s.doneAt = at;
  s.done = done;
}
function toggleBDItem(id) {
  const items = getBDItems();
  const it = items.find(i => i.id === id); if (!it) return;
  it.done = !it.done;
  if (it.done) it.doneAt = new Date().toISOString(); else delete it.doneAt;
  (it.subtasks || []).forEach(s => bdMarkSub(s, it.done, it.doneAt));
  bdDropTick(id); saveBDItems(items); renderBDList();
  if (it.done) showToast('✅ Done!');
}
function bdToggleOpen(id) {
  const items = getBDItems();
  const it = items.find(i => i.id === id); if (!it) return;
  it.open = !it.open; saveBDItems(items); renderBDList();
}
function bdOpenAddSub(id, btn) {
  bdFocusPx = btn && btn.closest('#bd-done-list') ? 'd' : '';
  const items = getBDItems();
  const it = items.find(i => i.id === id); if (!it) return;
  it.open = true; saveBDItems(items); bdFocusSub = id; renderBDList();
}
function bdAddSub(id, el) {
  const inp = el || document.getElementById('bd-sub-in-' + id);
  bdFocusPx = inp && inp.closest('#bd-done-list') ? 'd' : '';
  const text = inp ? inp.value.trim() : '';
  if (!text) { showToast('⚠️ Subtask likho!'); return; }
  const items = getBDItems();
  const it = items.find(i => i.id === id); if (!it) return;
  it.subtasks = it.subtasks || [];
  it.subtasks.push({id: Date.now() + Math.floor(Math.random() * 1000), text, done: false});
  it.open = true;
  it.done = false; // naya adhura subtask aaya => main task ab complete nahi
  delete it.doneAt;
  bdDropTick(id); saveBDItems(items); bdFocusSub = id; renderBDList();
}
function bdToggleSub(id, sid) {
  const items = getBDItems();
  const it = items.find(i => i.id === id); if (!it) return;
  const s = (it.subtasks || []).find(x => x.id === sid); if (!s) return;
  bdMarkSub(s, !s.done, new Date().toISOString());
  it.done = it.subtasks.length > 0 && it.subtasks.every(x => x.done);
  if (it.done) { if (!it.doneAt) it.doneAt = new Date().toISOString(); } else delete it.doneAt;
  bdDropTick(id); saveBDItems(items); renderBDList();
  if (it.done) showToast('🎉 Sab subtasks complete — task done!');
}
function bdDelSub(id, sid) {
  const items = getBDItems();
  const it = items.find(i => i.id === id); if (!it) return;
  it.subtasks = (it.subtasks || []).filter(x => x.id !== sid);
  if (it.subtasks.length) {
    it.done = it.subtasks.every(x => x.done);
    if (it.done) { if (!it.doneAt) it.doneAt = new Date().toISOString(); } else delete it.doneAt;
  }
  bdDropTick(id); bdDropEdit(id); saveBDItems(items); renderBDList();
}

// ---------- archive ----------
function bdAutoArchive(items) {
  // Jo task ka din (aur deadline) beet gaya aur complete nahi hua => kal nahi dikhega, archive ho jayega
  const today = bdLocalDate(); let changed = false;
  items.forEach(i => {
    if (i.archived || i.done) return;
    const sp = bdSpan(i); if (!sp) return;
    if (sp[1] < today) {
      i.archived = true; i.archiveType = 'auto';
      i.archivedAt = new Date().toISOString(); i.archiveDate = sp[1];
      changed = true;
    }
  });
  return changed;
}
function bdArchiveItem(id) {
  const items = getBDItems();
  const it = items.find(i => i.id === id); if (!it) return;
  it.archived = true; it.archiveType = 'manual'; it.archivedAt = new Date().toISOString();
  saveBDItems(items); renderBDList();
  showToast('📦 Archive me bhej diya');
}
function bdUnarchive(id) {
  const items = getBDItems();
  const it = items.find(i => i.id === id); if (!it) return;
  const today = bdLocalDate();
  it.archived = false; delete it.archiveType; delete it.archivedAt; delete it.archiveDate;
  let msg = '♻️ Unarchived!';
  const sp = bdSpan(it);
  if (!it.done && sp && sp[1] < today) {
    // purani date ka task wapas lao to aaj ke liye reschedule (warna turant dobara archive ho jata)
    it.taskDate = today;
    if (it.deadline && it.deadline < today) it.deadline = null;
    msg = '♻️ Unarchived — aaj ke liye reschedule kar diya';
  }
  saveBDItems(items); renderBDList(); showToast(msg);
}

// ---------- smart sort ----------
function bdApplyOrder(ids) {
  const items = getBDItems();
  const set = new Set(ids);
  const positions = [];
  items.forEach((it, idx) => { if (set.has(it.id)) positions.push(idx); });
  const byId = new Map(items.map(i => [i.id, i]));
  positions.forEach((pos, k) => { items[pos] = byId.get(ids[k]); });
  bdDropEdit('order'); saveBDItems(items);
}
function bdSmartSort() {
  const items = getBDItems().filter(i => !i.archived);
  const cmp = (a, b) =>
    (a.done - b.done) ||
    (bdPriRank(a.priority) - bdPriRank(b.priority)) ||
    String((bdSpan(a) || ['9999'])[1]).localeCompare(String((bdSpan(b) || ['9999'])[1])) ||
    String(a.deadline || '9999').localeCompare(String(b.deadline || '9999'));
  const dated = items.filter(i => !bdIsUndated(i) && bdMatchesCurrent(i)).sort(cmp).map(i => i.id);
  const undated = items.filter(i => bdIsUndated(i) && bdMatchesCurrent(i)).sort(cmp).map(i => i.id);
  bdApplyOrder(dated); bdApplyOrder(undated);
  renderBDList();
  showToast('✨ Sorted: pending pehle, phir priority, phir deadline');
}

// ---------- drag to reorder (right side handle, Google Keep jaisa) ----------
let bdDrag = null;
function bdScrollBy(dy) {
  let el = bdDrag && bdDrag.container;
  while (el && el !== document.body) {
    const oy = getComputedStyle(el).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight) { el.scrollTop += dy; return; }
    el = el.parentElement;
  }
  window.scrollBy(0, dy);
}
function bdStartDrag(e, id, sid) {
  e.preventDefault();
  const handle = e.currentTarget;
  const cls = sid ? 'bd-sub' : 'bd-card';
  const card = handle.closest('.' + cls); if (!card) return;
  const container = card.parentElement;
  const r = card.getBoundingClientRect();
  const ph = document.createElement('div');
  ph.className = 'bd-ph'; ph.style.height = r.height + 'px';
  container.insertBefore(ph, card);
  card.classList.add('dragging');
  card.style.width = r.width + 'px'; card.style.left = r.left + 'px'; card.style.top = r.top + 'px';
  bdDrag = {id, sid, cls, card, ph, container, handle, offY: e.clientY - r.top, y: e.clientY, raf: 0};
  try { handle.setPointerCapture(e.pointerId); } catch(_) {}
  handle.addEventListener('pointermove', bdDragMove);
  handle.addEventListener('pointerup', bdDragEnd);
  handle.addEventListener('pointercancel', bdDragEnd);
  bdDragLoop();
}
function bdDragPlace() {
  const d = bdDrag; if (!d) return;
  d.card.style.top = (d.y - d.offY) + 'px';
  const sibs = [...d.container.children].filter(c => c.classList.contains(d.cls) && c !== d.card);
  let target = null;
  for (const s of sibs) {
    const r = s.getBoundingClientRect();
    if (d.y < r.top + r.height / 2) { target = s; break; }
  }
  if (target) { if (d.ph.nextSibling !== target) d.container.insertBefore(d.ph, target); }
  else if (sibs.length) { const last = sibs[sibs.length - 1]; if (last.nextSibling !== d.ph) last.after(d.ph); }
}
function bdDragMove(e) { if (!bdDrag) return; bdDrag.y = e.clientY; bdDragPlace(); }
function bdDragLoop() {
  if (!bdDrag) return;
  const y = bdDrag.y, edge = 90; let dy = 0;
  if (y < edge) dy = -Math.ceil((edge - y) / 5);
  else if (y > window.innerHeight - edge) dy = Math.ceil((y - (window.innerHeight - edge)) / 5);
  if (dy) { bdScrollBy(dy); bdDragPlace(); }
  bdDrag.raf = requestAnimationFrame(bdDragLoop);
}
function bdDragEnd() {
  const d = bdDrag; if (!d) return;
  bdDrag = null;
  cancelAnimationFrame(d.raf);
  d.handle.removeEventListener('pointermove', bdDragMove);
  d.handle.removeEventListener('pointerup', bdDragEnd);
  d.handle.removeEventListener('pointercancel', bdDragEnd);
  const ids = [];
  [...d.container.children].forEach(c => {
    if (c === d.ph) ids.push(d.sid || d.id);
    else if (c !== d.card && c.classList.contains(d.cls)) ids.push(Number(c.dataset.id));
  });
  if (d.sid) bdApplySubOrder(d.id, ids); else bdApplyOrder(ids);
  renderBDList();
}

function bdApplySubOrder(id, ids) {
  const items = getBDItems();
  const it = items.find(i => i.id === id); if (!it) return;
  const at = sid => { const k = ids.indexOf(sid); return k < 0 ? ids.length : k; };
  it.subtasks.sort((a, b) => at(a.id) - at(b.id));
  bdDropEdit(id); saveBDItems(items);
}

// ---------- swipe right: upar wale task ka subtask banao ----------
function bdMakeSubtask(childId, parentId) {
  const items = getBDItems();
  const child = items.find(i => i.id === childId), parent = items.find(i => i.id === parentId);
  if (!child || !parent) return;
  if (child.categoryId !== parent.categoryId) { showToast('⚠️ Dono task ek hi category ke hone chahiye'); return; }
  if (!confirm(`"${child.text}" ko "${parent.text}" ka subtask banayein? Subtask ki apni date aur priority nahi hoti.`)) return;
  // Subtask ek hi level ke hote hain, isliye child ke subtasks uske theek baad aate hain
  const moved = [{id: child.id, text: child.text, done: !!child.done, doneAt: child.done ? child.doneAt : undefined}].concat(child.subtasks || []);
  parent.subtasks = (parent.subtasks || []).concat(moved);
  parent.open = true;
  parent.done = !!parent.done && moved.every(s => s.done);
  if (!parent.done) delete parent.doneAt;
  bdDropTick(childId); bdDropTick(parentId);
  try { window.Android.removeQuickTasks(JSON.stringify([childId])); } catch (e) {}
  saveBDItems(items.filter(i => i.id !== childId));
  renderBDList();
  showToast('↳ Subtask ban gaya');
}
(function () {
  let sw = null;
  const reset = () => { if (sw) { sw.card.style.transform = ''; sw = null; } };
  document.addEventListener('pointerdown', e => {
    reset();
    const card = e.target.closest('#bd-list .bd-card, #bd-nodate-list .bd-card');
    if (!card || e.target.closest('input,button,textarea,.bd-handle,.bd-sub')) return;
    sw = {card, x: e.clientX, y: e.clientY, dx: 0};
  });
  document.addEventListener('pointermove', e => {
    if (!sw) return;
    const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
    sw.dx = dx > 0 && dx > Math.abs(dy) * 2 ? dx : 0;
    sw.card.style.transform = sw.dx > 10 ? `translateX(${Math.min(sw.dx, 120)}px)` : '';
  });
  document.addEventListener('pointerup', () => {
    if (!sw) return;
    const {card, dx} = sw;
    reset();
    if (dx < 90) return;
    const above = card.previousElementSibling;
    if (!above || !above.classList.contains('bd-card')) { showToast('⚠️ Upar koi task nahi hai'); return; }
    bdMakeSubtask(Number(card.dataset.id), Number(above.dataset.id));
  });
  document.addEventListener('pointercancel', reset);
})();

// ---------- rendering ----------
function bdCardHTML(item, today, inArchive, px = '') {
  const pri = bdPri(item.priority);
  const subs = item.subtasks || [];
  const subDone = subs.filter(s => s.done).length;
  const pct = subs.length ? Math.round(subDone / subs.length * 100) : null;
  const sp = bdSpan(item);
  const done = !!item.done;

  // date chips
  let dateChip = '';
  if (item.taskDate && item.deadline && item.taskDate !== item.deadline) dateChip = `📅 ${bdFmt(item.taskDate)} → ${bdFmt(item.deadline)}`;
  else if (item.taskDate) dateChip = `📅 ${bdFmt(item.taskDate)}`;
  let dlBadge = '';
  if (item.deadline) {
    if (done || inArchive) dlBadge = `<span class="bd-meta-chip" style="background:var(--surface2);color:var(--text2);">⏰ ${bdFmt(item.deadline)}</span>`;
    else if (item.deadline === today) dlBadge = `<span class="bd-meta-chip" style="background:rgba(243,156,18,0.15);color:#f39c12;border:1px solid #f39c12;font-weight:700;">⚠️ Due Today!</span>`;
    else if (item.deadline > today) dlBadge = `<span class="bd-meta-chip" style="background:rgba(39,174,96,0.12);color:var(--success);border:1px solid var(--success);font-weight:600;">⏰ ${bdDaysLeft(item, today)}d left · ${bdFmt(item.deadline)}</span>`;
  }
  if (item.repeat) dlBadge += `<span class="bd-meta-chip" style="background:var(--surface2);color:var(--text2);">🔁 ${bdRepeatLabel(item.repeat)}</span>`;
  const meta = `
    <div class="bd-meta">
      ${item.categoryLabel ? `<span class="bd-meta-chip" style="background:var(--surface2);color:var(--text2);">${bdEsc(item.categoryLabel)}</span>` : ''}
      <span style="font-size:0.72rem;color:${pri.color};font-weight:600;">${bdEsc(pri.label)}</span>
      ${dateChip ? `<span class="bd-meta-chip" style="background:var(--accent-light);color:var(--accent2);font-weight:600;">${dateChip}</span>` : ''}
      ${dlBadge}
      ${pct !== null ? `<span class="bd-meta-chip" style="background:${pct === 100 ? 'rgba(39,174,96,0.15)' : 'var(--surface2)'};color:${pct === 100 ? 'var(--success)' : 'var(--text)'};font-weight:700;">${pct}%</span>` : ''}
    </div>`;

  if (inArchive) {
    const why = item.archiveType === 'auto'
      ? `⏳ Missed${item.archiveDate ? ' · ' + bdFmt(item.archiveDate) : ''}`
      : '📦 Manually archived';
    return `
    <div class="bd-card" data-id="${item.id}" style="border-left-color:${pri.color};opacity:0.85;">
      <div style="display:flex;align-items:flex-start;gap:10px;">
        <div style="flex:1;min-width:0;">
          <div class="bd-title" style="${done ? 'text-decoration:line-through;color:var(--text2);' : ''}">${bdEsc(item.text)}</div>
          ${meta}
          <div style="font-size:0.72rem;color:var(--text2);margin-top:6px;">${why}</div>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:2px;margin-top:6px;">
        <button class="btn btn-ghost btn-sm" onclick="bdUnarchive(${item.id})">♻️ Unarchive</button>
        <button class="bd-iconbtn" onclick="deleteBDItem(${item.id})" title="Delete">🗑</button>
      </div>
    </div>`;
  }

  const subsHTML = (subs.length || item.open) && item.open ? `
    <div style="margin:8px 0 0 28px;">
      ${subs.map(s => `
        <div class="bd-sub ${s.done ? 'done' : ''}" data-id="${s.id}">
          <input type="checkbox" ${s.done ? 'checked' : ''} onchange="bdToggleSub(${item.id},${s.id})">
          <span style="flex:1;word-break:break-word;">${bdEsc(s.text)}</span>
          <button class="bd-iconbtn" style="padding:0 6px;" onclick="bdDelSub(${item.id},${s.id})" title="Remove">×</button>
          <div class="bd-handle" onpointerdown="bdStartDrag(event,${item.id},${s.id})" title="Drag to rearrange">☰</div>
        </div>`).join('')}
      <div style="display:flex;gap:6px;margin-top:6px;">
        <input type="text" id="bd-sub-in-${px}${item.id}" placeholder="+ Subtask likho" style="flex:1;font-size:0.82rem;padding:6px 10px;"
          onkeydown="if(event.key==='Enter'){bdAddSub(${item.id}, this);}">
        <button class="btn btn-primary btn-sm" onclick="bdAddSub(${item.id}, this.previousElementSibling)">Add</button>
      </div>
    </div>` : '';

  const progHTML = subs.length ? `
    <div style="margin:8px 0 0 28px;cursor:pointer;" onclick="bdToggleOpen(${item.id})">
      <div style="display:flex;justify-content:space-between;font-size:0.74rem;color:var(--text2);">
        <span>${item.open ? '▾' : '▸'} Subtasks ${subDone}/${subs.length}</span><span style="font-weight:700;color:${pct === 100 ? 'var(--success)' : 'var(--text2)'};">${pct}% complete</span>
      </div>
      <div class="bd-prog-track"><div class="bd-prog-fill" style="width:${pct}%;"></div></div>
    </div>` : '';

  return `
  <div class="bd-card" data-id="${item.id}" style="border-left-color:${pri.color};opacity:${done ? '0.65' : '1'};">
    <div style="display:flex;align-items:flex-start;gap:10px;">
      <input type="checkbox" ${done ? 'checked' : ''} onchange="toggleBDItem(${item.id})"
        class="bd-check">
      <div style="flex:1;min-width:0;">
        <div class="bd-title" style="${done ? 'text-decoration:line-through;color:var(--text2);' : ''}">${bdEsc(item.text)}</div>
        ${meta}
      </div>
      ${px ? '' : `<div class="bd-handle" onpointerdown="bdStartDrag(event,${item.id})" title="Press & drag to rearrange">☰</div>`}
    </div>
    ${progHTML}
    ${subsHTML}
    <div class="bd-actions">
      <button class="bd-iconbtn" onclick="bdOpenAddSub(${item.id}, this)" title="Add subtask">➕</button>
      <button class="bd-iconbtn" onclick="editBDItem(${item.id})" title="Edit">✏️</button>
      <button class="bd-iconbtn" onclick="bdArchiveItem(${item.id})" title="Archive">📦</button>
      <button class="bd-iconbtn" onclick="deleteBDItem(${item.id})" title="Delete">🗑</button>
    </div>
  </div>`;
}

function renderBDList() {
  if (bdDrag) return;
  const today = bdLocalDate();
  bdLastRenderDay = today;
  if (bdF.autoToday) { bdF.from = today; bdF.to = today; }
  else if (bdF.span === 'week') { bdF.from = today; bdF.to = bdAddDays(today, 6); }
  else if (bdF.span === 'days') { bdF.from = today; bdF.to = bdAddDays(today, bdF.days - 1); }
  localStorage.setItem('bd_filter', JSON.stringify(bdF));

  const items = getBDItems();
  if (bdAutoArchive(items)) saveBDItems(items);
  bdSendSnapshot(items);

  renderBDCategorySelect();
  renderBDCategoryManager();
  renderBDPrioritySelects();
  renderBDFilterUI();
  bdApplyUI();

  const list = document.getElementById('bd-list');
  if (!list) return;

  const live = items.filter(i => !i.archived);
  const archived = items.filter(i => i.archived)
    .sort((a, b) => String(b.archivedAt || '').localeCompare(String(a.archivedAt || '')));
  const dated = bdF.noDate ? [] : live.filter(i => !bdIsUndated(i) && bdMatchDate(i) && bdMatchBase(i) && bdMatchStatus(i));
  const undated = live.filter(i => bdIsUndated(i) && bdMatchBase(i) && bdMatchStatus(i));

  // stats
  const stats = document.getElementById('bd-stats');
  if (stats) {
    const shown = bdF.noDate ? undated : dated;
    const p = shown.filter(i => !i.done).length, d = shown.length - p;
    stats.textContent = `${bdF.noDate ? 'No date' : bdRangeLabel()} · Total: ${shown.length} · Pending: ${p} · Done: ${d}` +
      (!bdF.noDate && undated.length ? ` · 📌 No date: ${undated.length}` : '') + (archived.length ? ` · 📦 ${archived.length}` : '');
  }

  // dated list
  if (bdF.noDate) {
    list.innerHTML = `<div style="text-align:center;padding:18px;color:var(--text2);font-size:0.85rem;">📌 "No date" filter on hai — sirf bina-date wale tasks neeche dikh rahe hain.</div>`;
  } else if (!dated.length) {
    list.innerHTML = `<div style="text-align:center;padding:34px 10px;color:var(--text2);">
      <div style="font-size:2rem;margin-bottom:10px;">🧠</div>
      <div>${bdF.status.includes('done') && !bdF.status.includes('pending') ? 'Nothing completed in this range yet!' : 'Is filter/date range me koi task nahi. 🔥'}</div></div>`;
  } else {
    list.innerHTML = dated.map(i => bdCardHTML(i, today, false)).join('');
  }

  // no-date section
  const ndBox = document.getElementById('bd-nodate-box');
  const ndList = document.getElementById('bd-nodate-list');
  const ndCount = document.getElementById('bd-nodate-count');
  if (ndBox) ndBox.style.display = (undated.length || bdF.noDate) ? '' : 'none';
  if (ndCount) ndCount.textContent = undated.length;
  if (ndList) ndList.innerHTML = undated.length
    ? undated.map(i => bdCardHTML(i, today, false)).join('')
    : '<div style="text-align:center;padding:14px;color:var(--text2);font-size:0.85rem;">Koi no-date task nahi.</div>';

  // archive section
  const arCount = document.getElementById('bd-archive-count');
  const arList = document.getElementById('bd-archive-list');
  if (arCount) arCount.textContent = archived.length;
  if (arList) arList.innerHTML = archived.length
    ? archived.map(i => bdCardHTML(i, today, true)).join('')
    : '<div style="text-align:center;padding:14px;color:var(--text2);font-size:0.85rem;">Archive khali hai.</div>';

  renderBDDone(items, today, new Set(dated.concat(undated).map(i => i.id)));
  renderBDAnalysis(items);

  if (bdFocusSub) {
    const el = document.getElementById('bd-sub-in-' + bdFocusPx + bdFocusSub) || document.getElementById('bd-sub-in-' + bdFocusSub);
    if (el) el.focus();
    bdFocusSub = null;
  }
}

// Saare done tasks + jo upar list me nahi dikh rahe (filter/archive). Date wise, latest upar
function bdDoneDay(i) {
  if (i.done && i.doneAt) return bdLocalDate(new Date(i.doneAt));
  const sp = bdSpan(i); // purane tasks jinme doneAt nahi hai
  return sp ? sp[1] : (i.createdAt ? bdLocalDate(new Date(i.createdAt)) : '');
}
function renderBDDone(items, today, shown) {
  const list = document.getElementById('bd-done-list');
  if (!list) return;
  const rows = items.filter(i => i.done || !shown.has(i.id))
    .map(i => ({i, day: bdDoneDay(i)}))
    .sort((a, b) => b.day.localeCompare(a.day) || String(b.i.doneAt || '').localeCompare(String(a.i.doneAt || '')));
  const count = document.getElementById('bd-done-count');
  if (count) count.textContent = rows.length;
  if (!rows.length) {
    list.innerHTML = '<div style="text-align:center;padding:14px;color:var(--text2);font-size:0.85rem;">Koi task nahi.</div>';
    return;
  }
  const perDay = {};
  rows.forEach(r => perDay[r.day] = (perDay[r.day] || 0) + 1);
  const yest = bdAddDays(today, -1);
  let last = null;
  list.innerHTML = rows.map(({i, day}) => {
    let head = '';
    if (day !== last) {
      last = day;
      const name = !day ? 'Date pata nahi' : day === today ? 'Today · ' + bdFmt(day) : day === yest ? 'Yesterday · ' + bdFmt(day) : bdFmt(day) + ' ' + day.slice(0, 4);
      head = `<div class="bd-flabel" style="border-bottom:1px solid var(--border);padding-bottom:4px;">📅 ${name} (${perDay[day]})</div>`;
    }
    return head + bdCardHTML(i, today, !!i.archived, 'd');
  }).join('');
}

function renderBDAnalysis(items) {
  const box = document.getElementById('bd-analysis-content');
  const title = document.getElementById('bd-analysis-title');
  if (!box) return;
  // Manually archived tasks stats se bahar; auto-archived (missed) tasks "not complete" gine jate hain
  const base = items.filter(i => i.archiveType !== 'manual' && bdMatchBase(i));
  const pool = bdF.noDate
    ? base.filter(bdIsUndated)
    : base.filter(i => !bdIsUndated(i) && bdMatchDate(i));
  const doneCnt = pool.filter(i => i.done).length;
  if (title) title.textContent = `📊 Completion Breakdown — ${bdF.noDate ? '📌 No date tasks' : bdRangeLabel()}`;

  if (!pool.length) {
    box.innerHTML = `<div style="font-size:0.85rem;color:var(--text2);padding:6px 0;">${bdF.noDate ? 'Koi no-date task nahi.' : 'Is date range me koi task nahi.'}</div>`;
    return;
  }

  const row = (label, total, done, fill) => {
    const pct = total ? Math.round(done / total * 100) : 0;
    return `<div style="margin-bottom:12px;">
      <div style="display:flex;justify-content:space-between;gap:8px;font-size:0.8rem;font-weight:700;letter-spacing:0.03em;text-transform:uppercase;">
        <span>${bdEsc(label)}: ${pct}% TASK COMPLETE</span>
        <span style="color:var(--text2);font-weight:500;text-transform:none;white-space:nowrap;">${done}/${total}</span>
      </div>
      <div style="background:var(--surface2);border-radius:6px;height:10px;overflow:hidden;margin-top:5px;">
        <div style="height:100%;width:${pct}%;background:${fill};border-radius:6px;transition:width 0.5s;"></div>
      </div></div>`;
  };
  const head = t => `<p style="font-size:0.74rem;font-weight:700;text-transform:uppercase;letter-spacing:0.07em;color:var(--text2);margin:6px 0 10px;">${t}</p>`;

  // per category
  const catMap = new Map();
  pool.forEach(i => {
    const k = i.categoryId || '';
    if (!catMap.has(k)) {
      const c = getBDCategories().find(x => x.id === k);
      catMap.set(k, {label: c ? c.label : (i.categoryLabel || 'Uncategorized'), total: 0, done: 0});
    }
    const g = catMap.get(k); g.total++; if (i.done) g.done++;
  });
  const catRows = [...catMap.values()].sort((a, b) => b.total - a.total)
    .map(g => row(g.label, g.total, g.done, 'linear-gradient(90deg,var(--success),#52c48a)')).join('');

  // per priority
  const priRows = getBDPriorities().slice().sort((a, b) => bdPriRank(a.id) - bdPriRank(b.id))
    .map(p => {
      const g = pool.filter(i => i.priority === p.id);
      return g.length ? row(p.label, g.length, g.filter(i => i.done).length, p.color) : '';
    }).join('');

  box.innerHTML = `
    <div style="font-size:0.8rem;color:var(--text2);margin-bottom:10px;">Overall: ${doneCnt}/${pool.length} tasks complete</div>
    ${head('Category wise')}${catRows}
    ${head('Priority wise')}${priRows}`;
}

// Din badalne par (raat 12 ke baad) auto-archive + "Today" filter refresh
setInterval(() => {
  try {
    if (bdLocalDate() === bdLastRenderDay) return;
    const it = getBDItems();
    if (bdAutoArchive(it)) saveBDItems(it);
    if (typeof currentPage !== 'undefined' && currentPage === 'braindump') renderBDList();
    else bdLastRenderDay = bdLocalDate();
  } catch (e) {}
}, 60000);

