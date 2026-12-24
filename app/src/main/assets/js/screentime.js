// =====================================
//  SCREEN TIME
// =====================================
const ST = { days: [], date: null, day: null, hour: null, syncing: false, lastSync: 0, dir: '' };

function stFmt(sec) {
  sec = Math.round(sec || 0);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  if (h) return h + 'h ' + m + 'm';
  if (m) return m + 'm';
  return sec + 's';
}
function stDateLabel(ds, long) {
  const [y, m, d] = ds.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', long
    ? { weekday: 'long', day: 'numeric', month: 'long' }
    : { weekday: 'short', day: 'numeric', month: 'short' });
}
function stColor(name) {
  let h = 0; for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return 'hsl(' + h + ',45%,48%)';
}
function stStatus(t) { const el = document.getElementById('st-status'); if (el) el.textContent = t; }

function stGrant() {
  if (window.Android && Android.openUsageAccessSettings) Android.openUsageAccessSettings();
}

async function stSync(manual) {
  const A = window.Android;
  if (!A || !A.getUsageData) { if (manual) showToast('Sirf Android app me chalega'); stStatus('Ye feature sirf Android app me chalta hai'); return; }
  if (ST.syncing) return;
  if (!A.usageAccessGranted()) {
    const p = document.getElementById('st-perm'); if (p) p.style.display = '';
    if (manual) A.openUsageAccessSettings();
    else if (!ST._toldPerm) { ST._toldPerm = true; showToast('Screen Time: Usage access allow karo (Screen Time section me)'); }
    return;
  }
  const p = document.getElementById('st-perm'); if (p) p.style.display = 'none';
  ST.syncing = true; stStatus('⏳ Android se data le raha hu…');
  try {
    await new Promise(r => setTimeout(r, 50));
    const res = JSON.parse(A.getUsageData(7));
    if (!res.ok) throw new Error(res.error || 'fetch fail');
    const r = await fetch(FLASK_API + '/screentime/sync', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ days: res.days })
    });
    const out = await r.json();
    if (!r.ok) throw new Error(out.error || 'save fail');
    ST.lastSync = Date.now();
    stStatus('✅ Synced ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
    if (manual) showToast('Screen time save ho gaya');
  } catch (e) {
    stStatus('⚠️ ' + (e.message || e));
  } finally {
    ST.syncing = false;
  }
  if (currentPage === 'screentime') await stOpen(true);
}

async function stOpen(skipSync) {
  try {
    const r = await fetch(FLASK_API + '/screentime/index');
    const j = await r.json();
    ST.days = j.days || []; ST.dir = j.dir || '';
  } catch (e) { ST.days = []; }
  if (!ST.date || !ST.days.some(d => d.date === ST.date)) {
    ST.date = ST.days.length ? ST.days[ST.days.length - 1].date : null;
    ST.hour = null;
  }
  await stLoadDay();
  stRender();
  if (!skipSync && Date.now() - ST.lastSync > 120000) stSync(false);
}

async function stLoadDay() {
  ST.day = null;
  if (!ST.date) return;
  try {
    const r = await fetch(FLASK_API + '/screentime/day?date=' + encodeURIComponent(ST.date));
    const j = await r.json();
    ST.day = j.day || null;
  } catch (e) {}
}

async function stPick(ds) { ST.date = ds; ST.hour = null; await stLoadDay(); stRender(); }
function stPickHour(h) { ST.hour = (ST.hour === h) ? null : h; stRender(); }

function stRender() {
  const daysEl = document.getElementById('st-days');
  if (!daysEl) return;
  daysEl.innerHTML = ST.days.length
    ? ST.days.map(d => '<button class="st-chip' + (d.date === ST.date ? ' on' : '') + '" onclick="stPick(\'' + d.date + '\')">' + bdEsc(stDateLabel(d.date)) + '</button>').join('')
    : '<span style="font-size:.82rem;color:var(--text2);">Abhi koi data save nahi hua. Sync dabao.</span>';
  const on = daysEl.querySelector('.st-chip.on');
  if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' });

  const day = ST.day;
  const hours = (day && day.hours) || new Array(24).fill(0);
  document.getElementById('st-total').textContent = day ? stFmt(day.total) : '—';
  document.getElementById('st-datelbl').textContent = ST.date ? stDateLabel(ST.date, true) : '';

  const max = Math.max(60, ...hours);
  document.getElementById('st-chart').innerHTML = hours.map((v, h) =>
    '<div class="st-col' + (ST.hour === h ? ' on' : '') + (v ? '' : ' empty') + '" onclick="stPickHour(' + h + ')">' +
    '<div class="st-bar" style="height:' + Math.max(1, Math.round(v / max * 100)) + '%"></div></div>').join('');
  document.getElementById('st-axis').innerHTML = hours.map((_, h) => '<span>' + (h % 6 === 0 ? h : '') + '</span>').join('');

  const apps = day ? Object.entries(day.apps || {}) : [];
  let rows;
  if (ST.hour === null) {
    rows = apps.map(([pkg, a]) => ({ name: a.n, sec: a.t })).filter(x => x.sec > 0);
    document.getElementById('st-listhead').textContent = 'Apps — poora din';
  } else {
    rows = apps.map(([pkg, a]) => ({ name: a.n, sec: (a.h || [])[ST.hour] || 0 })).filter(x => x.sec > 0);
    const h = ST.hour, h2 = (h + 1) % 24;
    const f = x => String(x).padStart(2, '0') + ':00';
    document.getElementById('st-listhead').textContent = 'Apps — ' + f(h) + ' se ' + f(h2) + ' (' + stFmt(hours[h]) + ')';
  }
  rows.sort((a, b) => b.sec - a.sec);
  const top = rows.length ? rows[0].sec : 1;
  document.getElementById('st-apps').innerHTML = rows.length ? rows.map(x =>
    '<div class="st-app"><div class="st-ico" style="background:' + stColor(x.name) + '">' + bdEsc((x.name || '?').trim().charAt(0).toUpperCase()) + '</div>' +
    '<div class="st-app-main"><div class="st-app-top"><b>' + bdEsc(x.name) + '</b><span>' + stFmt(x.sec) + '</span></div>' +
    '<div class="st-track"><div class="st-fill" style="width:' + Math.max(2, Math.round(x.sec / top * 100)) + '%"></div></div></div></div>'
  ).join('') : '<div style="font-size:.85rem;color:var(--text2);padding:8px 0;">Is ghante / din me koi usage nahi.</div>';

  const cur = ST.days.find(d => d.date === ST.date);
  document.getElementById('st-file').textContent = cur ? '💾 ' + (ST.dir ? ST.dir + '/' : '') + cur.file : '';
}

// ---------- Question type: screen time (per app, chune hue time window ka) ----------
const ST_Q_DAYS = [['today', 'Aaj'], ['yesterday', 'Kal']];
// h ghante me, aadha ghanta = .5
function stHourLabel(h) {
  const x = Math.floor(h);
  return (x % 12 || 12) + (h % 1 ? ':30' : '') + (x % 24 < 12 ? ' AM' : ' PM');
}
function stQSpec(s) {
  const num = (v, d) => (v === '' || v == null || isNaN(Number(v))) ? d : Math.round(Number(v) * 2) / 2;
  const from = Math.min(23.5, Math.max(0, num(s && s.stFrom, 0)));
  const to = Math.min(24, Math.max(from + 0.5, num(s && s.stTo, 24)));
  return { stDay: s && s.stDay === 'yesterday' ? 'yesterday' : 'today', stFrom: from, stTo: to };
}
function stQLabel(s) {
  const q = stQSpec(s);
  return (q.stDay === 'today' ? 'Aaj' : 'Kal') + ', ' + stHourLabel(q.stFrom) + ' – ' + stHourLabel(q.stTo);
}
function stQData(s) {
  const q = stQSpec(s), A = window.Android;
  if (!A || !A.getUsageWindow) return { error: 'Sirf Android app me chalega' };
  if (!A.usageAccessGranted()) return { error: 'Usage access allow karo', noAccess: true };
  try {
    const res = JSON.parse(A.getUsageWindow(q.stDay === 'today' ? 1 : 2, q.stFrom * 60, q.stTo * 60));
    if (!res.ok) return { error: res.error || 'Data nahi mila' };
    const date = new Date();
    if (q.stDay === 'yesterday') date.setDate(date.getDate() - 1);
    const day = res.days[bdLocalDate(date)] || { apps: {} };
    const apps = Object.values(day.apps || {})
      .map(a => ({ name: a.n, sec: a.t }))
      .filter(a => a.sec > 0).sort((a, b) => b.sec - a.sec);
    return { date: date, apps: apps, total: apps.reduce((x, a) => x + a.sec, 0) };
  } catch (e) { return { error: e.message || String(e) }; }
}
function stQText(s) {
  const d = stQData(s);
  if (d.error || !d.apps.length) return '';
  const big = d.apps.filter(a => a.sec >= 60);
  const rest = d.apps.filter(a => a.sec < 60).reduce((x, a) => x + a.sec, 0);
  const list = big.map(a => a.name + ' ' + stFmt(a.sec));
  if (rest) list.push('Others ' + stFmt(rest));
  return 'Screen time [' + bdFmt(bdLocalDate(d.date)) + ', ' + stHourLabel(stQSpec(s).stFrom) + ' – ' +
    stHourLabel(stQSpec(s).stTo) + '] total ' + stFmt(d.total) + '. Apps: ' + list.join('; ') + '.';
}
// Day / From / To ke dropdown (sirf question builder me)
function stQControls(target, onChange) {
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin:6px 0;';
  const hours = (a, b) => Array.from({ length: (b - a) * 2 + 1 }, (_, i) => [a + i / 2, stHourLabel(a + i / 2) + (a + i / 2 === 24 ? ' (raat)' : '')]);
  const sels = {};
  [['stDay', 'Din', ST_Q_DAYS], ['stFrom', 'From', hours(0, 23.5)], ['stTo', 'To', hours(0.5, 24)]].forEach(([key, label, opts]) => {
    const box = document.createElement('label');
    box.style.cssText = 'flex:1;min-width:90px;font-size:0.72rem;color:var(--text2);';
    box.textContent = label;
    const sel = document.createElement('select');
    sel.style.cssText = 'width:100%;';
    opts.forEach(([v, l]) => { const o = document.createElement('option'); o.value = v; o.textContent = l; sel.appendChild(o); });
    sel.value = stQSpec(target)[key];
    sel.addEventListener('change', () => {
      target[key] = key === 'stDay' ? sel.value : Number(sel.value);
      const q = stQSpec(target);
      Object.assign(target, q);
      Object.keys(sels).forEach(k => { sels[k].value = q[k]; });
      onChange();
    });
    sels[key] = sel;
    box.appendChild(sel);
    row.appendChild(box);
  });
  return row;
}

// Settings se wapas aane par (permission dene ke baad) ya app resume par dobara sync
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && typeof _startupDone !== 'undefined' && _startupDone &&
      Date.now() - ST.lastSync > 300000) stSync(false);
});
