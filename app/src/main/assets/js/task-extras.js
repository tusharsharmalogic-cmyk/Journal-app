// Thought Capture extras: exclude days, repeat task, apne naam wale saved filters

// ---------- exclude days ----------
// range ke andar task ka koi aisa din hai jo exclude nahi hua?
function bdActiveIn(i, from, to) {
  const ex = i.excluded || [], sp = bdSpan(i);
  if (!ex.length || !sp) return true;
  let d = from && from > sp[0] ? from : sp[0];
  const end = to && to < sp[1] ? to : sp[1];
  for (; d <= end; d = bdAddDays(d, 1)) if (!ex.includes(d)) return true;
  return false;
}
// deadline tak bache din, exclude wale ghata kar
function bdDaysLeft(i, today) {
  return bdDiffDays(today, i.deadline) - (i.excluded || []).filter(d => d > today && d <= i.deadline).length;
}

// ---------- repeat ----------
function bdNextDate(rep, start, min, excluded) {
  let d = min;
  for (let n = 0; n < 4000; n++, d = bdAddDays(d, 1)) {
    const ok = rep.type === 'weekly' ? rep.days.includes(new Date(d + 'T00:00:00').getDay())
      : bdDiffDays(start, d) % rep.n === 0;
    if (ok && !(excluded || []).includes(d)) return d;
  }
  return null;
}
function bdMoveTo(i, date) {
  const sp = bdSpan(i), len = sp ? bdDiffDays(sp[0], sp[1]) : 0;
  const hadDeadline = !!i.deadline;
  i.taskDate = date;
  i.deadline = hadDeadline ? bdAddDays(date, len) : null;
}
// din beet gaya => agli baari par le jao, dobara pending
function bdRollRepeat(items) {
  const today = bdLocalDate();
  items.forEach(i => {
    const sp = bdSpan(i);
    if (!i.repeat || !sp || sp[1] >= today || i.archiveType === 'manual') return;
    const next = bdNextDate(i.repeat, sp[0], today, i.excluded);
    if (!next) return;
    i.after = sp[1];
    bdMoveTo(i, next);
    i.done = false; delete i.doneAt;
    (i.subtasks || []).forEach(s => { s.done = false; delete s.doneAt; });
    i.archived = false; delete i.archiveType; delete i.archivedAt; delete i.archiveDate;
  });
  return items;
}
const BD_WEEK = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
function bdRepeatLabel(r) {
  if (!r) return '';
  return r.type === 'weekly' ? BD_WEEK.filter(w => r.days.includes(w[0])).map(w => w[1]).join(', ') : 'har ' + r.n + ' din';
}

function bdChip(parent, label, on, click) {
  const c = document.createElement('span');
  c.className = 'bd-chip' + (on ? ' on' : '');
  c.textContent = label;
  c.onclick = click;
  parent.appendChild(c);
}

// ---------- edit modal ----------
let bdExtra = {excluded: [], type: '', days: [], n: 2};

function bdLoadExtras(item) {
  const r = item.repeat || {};
  bdExtra = {excluded: (item.excluded || []).slice(), type: r.type || '', days: (r.days || []).slice(), n: r.n || 2};
  document.getElementById('bd-edit-repeat').value = bdExtra.type;
  document.getElementById('bd-edit-every').value = bdExtra.n;
  document.getElementById('bd-edit-exclude').value = '';
  bdPaintExtras();
}
function bdPaintExtras() {
  bdExtra.type = document.getElementById('bd-edit-repeat').value;
  document.getElementById('bd-edit-every-row').style.display = bdExtra.type === 'every' ? '' : 'none';
  const week = document.getElementById('bd-edit-week');
  week.innerHTML = '';
  if (bdExtra.type === 'weekly') BD_WEEK.forEach(([v, l]) => bdChip(week, l, bdExtra.days.includes(v), () => {
    const k = bdExtra.days.indexOf(v);
    if (k >= 0) bdExtra.days.splice(k, 1); else bdExtra.days.push(v);
    bdPaintExtras();
  }));
  const ex = document.getElementById('bd-edit-excluded');
  ex.innerHTML = '';
  bdExtra.excluded.forEach(d => bdChip(ex, bdFmt(d) + ' ✕', true, () => {
    bdExtra.excluded = bdExtra.excluded.filter(x => x !== d);
    bdPaintExtras();
  }));
}
function bdAddExclude() {
  const d = document.getElementById('bd-edit-exclude').value;
  if (d && !bdExtra.excluded.includes(d)) bdExtra.excluded.push(d);
  bdExtra.excluded.sort();
  document.getElementById('bd-edit-exclude').value = '';
  bdPaintExtras();
}
// false = save roko
function bdSaveExtras(it) {
  if (bdExtra.type === 'weekly' && !bdExtra.days.length) { showToast('⚠️ Repeat ke liye din chuno'); return false; }
  const n = parseInt(document.getElementById('bd-edit-every').value, 10);
  if (bdExtra.type === 'every' && !(n >= 1 && n <= 365)) { showToast('⚠️ 1 se 365 din likho'); return false; }
  it.excluded = bdExtra.excluded.slice();
  if (!bdExtra.type) { delete it.repeat; return true; }
  it.repeat = bdExtra.type === 'weekly' ? {type: 'weekly', days: bdExtra.days.slice()} : {type: 'every', n};
  const today = bdLocalDate(), sp = bdSpan(it), start = sp ? sp[0] : today;
  // chalu (aaj tak failne wali) baari ko mat khiskao
  const running = sp && sp[0] <= today && sp[1] >= today && it.repeat.type === 'every';
  if (!running) {
    const next = bdNextDate(it.repeat, start, start > today ? start : today, it.excluded);
    if (next && (!sp || next !== sp[0])) bdMoveTo(it, next);
  }
  return true;
}

// ---------- saved filters ----------
function bdSavedFilters() {
  try { return JSON.parse(localStorage.getItem('bd_saved_filters') || '[]'); } catch (e) { return []; }
}
function bdStoreFilters(list) {
  localStorage.setItem('bd_saved_filters', JSON.stringify(list));
  bdSendSnapshot(getBDItems());
  bdRenderSaved();
}
function bdChangeFilter(id, change) {
  const list = bdSavedFilters(), x = list.find(f => f.id === id);
  if (!x) return;
  change(x);
  bdStoreFilters(list);
}
function bdNewFilter() {
  const name = (prompt('Filter ka naam:') || '').trim();
  if (!name) return;
  const spec = {bdFilter: {mode: 'today'}};
  bdOpenQFilter(spec, () => bdStoreFilters(bdSavedFilters().concat(
    {id: 'f' + Date.now(), name, filter: spec.bdFilter, tile: true, days: [0, 1, 2, 3, 4, 5, 6]})));
}
function bdRenderSaved() {
  const box = document.getElementById('bd-saved-list');
  if (!box) return;
  box.innerHTML = '';
  bdSavedFilters().forEach(x => {
    const card = document.createElement('div');
    card.style.cssText = 'border-top:1px solid var(--border);padding:10px 0;';
    const title = document.createElement('div');
    title.style.cssText = 'font-weight:700;';
    title.textContent = x.name;
    const info = document.createElement('div');
    info.style.cssText = 'font-size:0.78rem;color:var(--text2);margin:2px 0 8px;';
    const cats = x.filter.cats.map(bdCatLabel).join(', ');
    info.textContent = bdQFilterText(x.filter) + (cats ? ' · ' + cats : '');
    const chips = document.createElement('div');
    chips.className = 'bd-chips';
    bdChip(chips, '✎ Naam', false, () => {
      const name = (prompt('Naya naam:', x.name) || '').trim();
      if (name) bdChangeFilter(x.id, f => { f.name = name; });
    });
    bdChip(chips, '🔍 Filter badlo', false, () => {
      const spec = {bdFilter: x.filter};
      bdOpenQFilter(spec, () => bdChangeFilter(x.id, f => { f.filter = spec.bdFilter; }));
    });
    bdChip(chips, '🗑 Delete', false, () => {
      if (confirm(`"${x.name}" filter delete karna hai?`)) bdStoreFilters(bdSavedFilters().filter(f => f.id !== x.id));
    });
    bdChip(chips, 'My Tasks tile me: ' + (x.tile ? 'ON' : 'OFF'), x.tile, () => bdChangeFilter(x.id, f => { f.tile = !f.tile; }));
    card.append(title, info, chips);
    if (x.tile) {
      const days = document.createElement('div');
      days.className = 'bd-chips';
      days.style.marginTop = '8px';
      BD_WEEK.forEach(([v, l]) => bdChip(days, l, x.days.includes(v), () => bdChangeFilter(x.id, f => {
        f.days = f.days.includes(v) ? f.days.filter(d => d !== v) : f.days.concat(v);
      })));
      card.appendChild(days);
    }
    box.appendChild(card);
  });
}
bdRenderSaved();