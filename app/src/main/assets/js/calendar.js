// =====================================
//  CALENDAR (month / week)
// =====================================
let calView = 'month';
let calSel = null; // chuna hua din (YYYY-MM-DD)

const CAL_DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
function calDate(s) { const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
function calWeekStart(s) { return bdAddDays(s, -((calDate(s).getDay() + 6) % 7)); }
function calMoodIcon(m) { const t = String(m || '').trim().split(' ')[0]; return t.length > 4 ? t.slice(0, 2) : t; }

function calNav(dir) {
  if (calView === 'week') calSel = bdAddDays(calSel, 7 * dir);
  else {
    const d = calDate(calSel);
    calSel = bdLocalDate(new Date(d.getFullYear(), d.getMonth() + dir, 1));
  }
  renderCalendar();
}
function calToday() { calSel = bdLocalDate(); renderCalendar(); }
function calSetView(v) { calView = v; renderCalendar(); }
function calPick(day) { calSel = day; renderCalendar(); }

function calEntriesByDay() {
  const map = {};
  state.entries.forEach(e => {
    const k = bdLocalDate(new Date(e.date));
    (map[k] = map[k] || []).push(e);
  });
  return map;
}
// manual archive wale task calendar me nahi; missed (auto archive) dikhte hain
function calTasks() {
  return getBDItems().filter(i => i.archiveType !== 'manual' && bdSpan(i))
    .map(i => ({i, a: bdSpan(i)[0], b: bdSpan(i)[1]}))
    .sort((x, y) => x.a.localeCompare(y.a) || y.b.localeCompare(x.b) || bdPriRank(x.i.priority) - bdPriRank(y.i.priority));
}

function calWeekHTML(start, month, tasks, byDay, maxLanes) {
  const days = [0, 1, 2, 3, 4, 5, 6].map(n => bdAddDays(start, n));
  const today = bdLocalDate(), lanes = [], more = [0, 0, 0, 0, 0, 0, 0];
  let bars = '';
  tasks.filter(t => t.a <= days[6] && t.b >= days[0]).forEach(t => {
    const s = t.a < days[0] ? 0 : days.indexOf(t.a), e = t.b > days[6] ? 6 : days.indexOf(t.b);
    let l = lanes.findIndex(end => end < s);
    if (l < 0) l = lanes.length;
    lanes[l] = e;
    if (l >= maxLanes) { for (let c = s; c <= e; c++) more[c]++; return; }
    bars += `<div class="cal-bar${t.i.done ? ' done' : ''}${t.a < days[0] ? ' from-prev' : ''}${t.b > days[6] ? ' to-next' : ''}"
      style="grid-column:${s + 1}/${e + 2};grid-row:${l + 1};background:${bdPri(t.i.priority).color};">${bdEsc(t.i.text)}</div>`;
  });
  const heads = days.map(d => {
    const list = byDay[d] || [];
    const moods = list.map(x => calMoodIcon(x.mood)).filter(Boolean);
    const out = month !== null && calDate(d).getMonth() !== month;
    return `<div class="cal-cell${out ? ' out' : ''}${d === today ? ' today' : ''}${d === calSel ? ' sel' : ''}" onclick="calPick('${d}')">
      <div class="cal-mood">${bdEsc(moods.slice(0, 2).join(''))}${moods.length > 2 ? '+' : ''}</div>
      <div class="cal-num">${calDate(d).getDate()}</div>
      <div class="cal-count">${list.length ? '📝' + list.length : ''}</div>
    </div>`;
  }).join('');
  const extra = more.some(n => n) ? `<div class="cal-lanes">${more.map((n, c) => n ? `<div class="cal-more" style="grid-column:${c + 1};" onclick="calPick('${days[c]}')">+${n}</div>` : '').join('')}</div>` : '';
  return `<div class="cal-week"><div class="cal-row">${heads}</div><div class="cal-lanes">${bars}</div>${extra}</div>`;
}

function calDayHTML(day, tasks, byDay) {
  const today = bdLocalDate();
  const entries = (byDay[day] || []).slice().sort((a, b) => new Date(a.date) - new Date(b.date));
  const list = tasks.filter(t => t.a <= day && t.b >= day);
  const eHTML = entries.map(e => `<div class="cal-item" onclick="openDetail('${e.id}')">
      <span>${bdEsc(calMoodIcon(e.mood) || '📝')}</span>
      <div><b>${e.starred ? '⭐ ' : ''}${bdEsc(e.title || 'Untitled')}</b>
      <small>${new Date(e.date).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'})}${e.category ? ' · ' + bdEsc(e.category) : ''}${e.mood ? ' · ' + bdEsc(e.mood) : ''}</small></div>
    </div>`).join('');
  const tHTML = list.map(({i, a, b}) => {
    const p = bdPri(i.priority), subs = i.subtasks || [];
    const status = i.done ? '✅ Done' : b < today ? '⏳ Missed' : '🕒 Pending';
    return `<div class="cal-item" style="border-left:4px solid ${p.color};">
      <div><b style="${i.done ? 'text-decoration:line-through;' : ''}">${bdEsc(i.text)}</b>
      <small>${status} · ${bdEsc(p.label)}${a !== b ? ' · ' + bdFmt(a) + ' → ' + bdFmt(b) : ''}${subs.length ? ' · Subtasks ' + subs.filter(s => s.done).length + '/' + subs.length : ''}</small></div>
    </div>`;
  }).join('');
  const name = calDate(day).toLocaleDateString('en-US', {weekday: 'short', day: 'numeric', month: 'short'});
  return `<div class="bd-flabel">📅 ${name}${day === today ? ' · Today' : ''} — ${entries.length} entry, ${list.length} task</div>
    ${eHTML}${tHTML}${!eHTML && !tHTML ? '<div class="cal-empty">Is din kuch nahi.</div>' : ''}`;
}

function renderCalendar() {
  const box = document.getElementById('cal-root');
  if (!box) return;
  if (!calSel) calSel = bdLocalDate();
  const sel = calDate(calSel), tasks = calTasks(), byDay = calEntriesByDay();
  let title, grid = '', detail = '';
  if (calView === 'month') {
    const month = sel.getMonth();
    const last = bdLocalDate(new Date(sel.getFullYear(), month + 1, 0));
    title = sel.toLocaleDateString('en-US', {month: 'long', year: 'numeric'});
    for (let w = calWeekStart(bdLocalDate(new Date(sel.getFullYear(), month, 1))); w <= last; w = bdAddDays(w, 7))
      grid += calWeekHTML(w, month, tasks, byDay, 3);
    detail = calDayHTML(calSel, tasks, byDay);
  } else {
    const start = calWeekStart(calSel);
    title = bdFmt(start) + ' – ' + bdFmt(bdAddDays(start, 6)) + ' ' + bdAddDays(start, 6).slice(0, 4);
    grid = calWeekHTML(start, null, tasks, byDay, 50);
    detail = [0, 1, 2, 3, 4, 5, 6].map(n => calDayHTML(bdAddDays(start, n), tasks, byDay)).join('');
  }
  const tab = (v, label) => `<button class="btn btn-sm ${calView === v ? 'btn-primary' : 'btn-outline'}" onclick="calSetView('${v}')">${label}</button>`;
  box.innerHTML = `
    <div class="cal-bar-top">${tab('month', 'Month')}${tab('week', 'Week')}<span style="flex:1;"></span>
      <button class="btn btn-ghost btn-sm" onclick="calToday()">Today</button></div>
    <div class="cal-bar-top">
      <button class="btn btn-outline btn-sm" onclick="calNav(-1)">◀</button>
      <div class="cal-title">${title}</div>
      <button class="btn btn-outline btn-sm" onclick="calNav(1)">▶</button></div>
    <div class="cal-row cal-dow">${CAL_DOW.map(d => `<div>${d}</div>`).join('')}</div>
    ${grid}
    <div class="cal-legend">${getBDPriorities().map(p => `<span><i style="background:${p.color};"></i>${bdEsc(p.label)}</span>`).join('')}</div>
    ${detail}`;
}
