// Calendar: Month grid, Upcoming tasks, Past entries
let calView = 'month';
let calSel = null; // selected day (YYYY-MM-DD)
let calPastLimit = 40;

function calDate(s) { const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
function calFmt(s, o) { return calDate(s).toLocaleDateString('en-US', o); }
function calMoodIcon(m) { const t = String(m || '').trim().split(' ')[0]; return t.length > 4 ? t.slice(0, 2) : t; }
function calNav(dir) {
  const d = calDate(calSel);
  calSel = bdLocalDate(new Date(d.getFullYear(), d.getMonth() + dir, 1));
  renderCalendar();
}
function calToday() { calSel = bdLocalDate(); renderCalendar(); }
function calSetView(v) { calView = v; renderCalendar(); }
function calPick(day) { calSel = day; renderCalendar(); }
function calMore() { calPastLimit += 40; renderCalendar(); }

function calEntriesByDay() {
  const map = {};
  state.entries.slice().sort((a, b) => new Date(a.date) - new Date(b.date)).forEach(e => {
    const k = bdLocalDate(new Date(e.date));
    (map[k] = map[k] || []).push(e);
  });
  return map;
}
// manually archived tasks are hidden; missed (auto archived) ones stay
function calTasks() {
  return getBDItems().filter(i => i.archiveType !== 'manual' && bdSpan(i))
    .map(i => ({i, a: bdSpan(i)[0], b: bdSpan(i)[1]}))
    .sort((x, y) => x.a.localeCompare(y.a) || bdPriRank(x.i.priority) - bdPriRank(y.i.priority));
}

function calEntryCard(e) {
  const time = new Date(e.date).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'});
  const text = String(e.text || '').slice(0, 90);
  return `<div class="gc-card gc-entry" onclick="openDetail('${e.id}')">
    <b>${bdEsc(calMoodIcon(e.mood))} ${e.starred ? '⭐ ' : ''}${bdEsc(e.title || 'Untitled')}</b>
    <small>${time}${e.category ? ', ' + bdEsc(e.category) : ''}</small>
    ${text ? `<p>${bdEsc(text)}</p>` : ''}</div>`;
}
function calTaskCard({i, a, b}) {
  const p = bdPri(i.priority), subs = i.subtasks || [];
  const info = [i.done ? 'Done' : b < bdLocalDate() ? 'Overdue' : p.label];
  if (a !== b) info.push(bdFmt(a) + ' to ' + bdFmt(b));
  if (subs.length) info.push(subs.filter(s => s.done).length + '/' + subs.length + ' subtasks');
  return `<div class="gc-card gc-task${i.done ? ' done' : ''}" style="background:${p.color};">
    <b>${bdEsc(i.text)}</b><small>${bdEsc(info.join(', '))}</small></div>`;
}
// one agenda row: date on the left, cards on the right
function calRow(day, html) {
  return `<div class="gc-row${day === bdLocalDate() ? ' today' : ''}">
    <div class="gc-date"><span>${calFmt(day, {weekday: 'short'})}</span><b>${calDate(day).getDate()}</b></div>
    <div class="gc-cards">${html}</div></div>`;
}
// groups [day, card] pairs by day, with a heading for each month
function calAgenda(pairs, empty) {
  if (!pairs.length) return `<div class="gc-empty">${empty}</div>`;
  const days = new Map();
  pairs.forEach(([d, h]) => days.set(d, (days.get(d) || '') + h));
  let month = '';
  return [...days].map(([d, h]) => {
    const m = calFmt(d, {month: 'long', year: 'numeric'});
    const head = m !== month ? `<h4>${m}</h4>` : '';
    month = m;
    return head + calRow(d, h);
  }).join('');
}

function calMonthHTML(tasks, byDay) {
  const sel = calDate(calSel), y = sel.getFullYear(), mo = sel.getMonth(), today = bdLocalDate();
  const first = bdLocalDate(new Date(y, mo, 1)), last = bdLocalDate(new Date(y, mo + 1, 0));
  const items = tasks.map(t => ({a: t.a, b: t.b, text: t.i.text, color: bdPri(t.i.priority).color, cls: t.i.done ? ' done' : ''}));
  Object.keys(byDay).forEach(d => byDay[d].forEach(e => items.push({a: d, b: d, text: e.title || 'Untitled', color: '', cls: ' entry'})));
  let html = `<div class="gc-dow">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d => `<span>${d}</span>`).join('')}</div>`;
  for (let w = bdAddDays(first, -((calDate(first).getDay() + 6) % 7)); w <= last; w = bdAddDays(w, 7)) {
    const days = [0,1,2,3,4,5,6].map(n => bdAddDays(w, n)), lanes = [], more = [0,0,0,0,0,0,0];
    let cells = days.map((d, c) => `<div class="gc-cell${calDate(d).getMonth() !== mo ? ' out' : ''}${d === today ? ' today' : ''}${d === calSel ? ' sel' : ''}" style="grid-column:${c + 1};" onclick="calPick('${d}')"><b>${calDate(d).getDate()}</b></div>`).join('');
    items.filter(t => t.a <= days[6] && t.b >= w).sort((x, z) => x.a.localeCompare(z.a) || z.b.localeCompare(x.b)).forEach(t => {
      const s = t.a < w ? 0 : days.indexOf(t.a), e = t.b > days[6] ? 6 : days.indexOf(t.b);
      let l = lanes.findIndex(end => end < s);
      if (l < 0) l = lanes.length;
      lanes[l] = e;
      if (l > 2) { for (let c = s; c <= e; c++) more[c]++; return; }
      cells += `<div class="gc-chip${t.cls}" style="grid-column:${s + 1}/${e + 2};grid-row:${l + 2};${t.color ? 'background:' + t.color : ''}">${bdEsc(t.text)}</div>`;
    });
    cells += more.map((n, c) => n ? `<div class="gc-more" style="grid-column:${c + 1};">+${n}</div>` : '').join('');
    html += `<div class="gc-week">${cells}</div>`;
  }
  const cards = (byDay[calSel] || []).map(calEntryCard).join('') +
    tasks.filter(t => t.a <= calSel && t.b >= calSel).map(calTaskCard).join('');
  return html + calRow(calSel, cards || '<div class="gc-empty">No entries or tasks</div>');
}

function renderCalendar() {
  const box = document.getElementById('cal-root');
  if (!box) return;
  if (!calSel) calSel = bdLocalDate();
  const tasks = calTasks(), byDay = calEntriesByDay(), today = bdLocalDate();
  let body = '';
  if (calView === 'month') body = calMonthHTML(tasks, byDay);
  else if (calView === 'upcoming') {
    const open = tasks.filter(t => !t.i.done);
    const late = open.filter(t => t.b < today);
    const next = open.filter(t => t.b >= today).map(t => [t.a > today ? t.a : today, calTaskCard(t)]).sort((a, b) => a[0].localeCompare(b[0]));
    body = (late.length ? `<details class="gc-late"><summary>Overdue (${late.length})</summary>${late.reverse().map(calTaskCard).join('')}</details>` : '') +
      calAgenda(next, 'No upcoming tasks');
  } else {
    const past = Object.keys(byDay).filter(d => d <= today).sort().reverse()
      .flatMap(d => byDay[d].slice().reverse().map(e => [d, calEntryCard(e)]));
    body = calAgenda(past.slice(0, calPastLimit), 'No entries yet') +
      (past.length > calPastLimit ? '<button class="gc-btn gc-load" onclick="calMore()">Show older entries</button>' : '');
  }
  const tab = (v, label) => `<button class="${calView === v ? 'on' : ''}" onclick="calSetView('${v}')">${label}</button>`;
  box.innerHTML = `<div class="gc">
    ${calView === 'month' ? `<div class="gc-head"><h3>${calFmt(calSel, {month: 'long', year: 'numeric'})}</h3>
      <button class="gc-btn" onclick="calToday()">Today</button>
      <button class="gc-nav" aria-label="Previous month" onclick="calNav(-1)">‹</button>
      <button class="gc-nav" aria-label="Next month" onclick="calNav(1)">›</button></div>` : ''}
    <div class="gc-tabs">${tab('month', 'Month')}${tab('upcoming', 'Upcoming')}${tab('past', 'Past entries')}</div>
    ${body}</div>`;
}
