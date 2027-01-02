// ===== NOTIFICATIONS (sirf main questions) =====
let _startupDone = false, _remBusy = false, _remOpen = '';
function _remKey(cat, q) { return cat + '\u0001' + q; }

// Saare main questions (sub-questions aur notes nahi)
function _mainQuestions() {
  const out = [], map = state.settings.categoryQuestions || {};
  const add = (cat, list) => (list || []).forEach(q => {
    if (q && q.type === 'note') return;
    if (qText(q)) out.push({ cat: cat, q: qText(q), obj: q });
  });
  (state.settings.categories || []).forEach(c => add(c, map[c]));
  add('', state.settings.customQuestions);
  return out;
}
// Default din = question ke din (category ke dino ke andar)
function _remDefaultDays(it) {
  const all = [0, 1, 2, 3, 4, 5, 6];
  const qd = (it.obj && it.obj.days) || [];
  const cd = (it.cat && _catSched(it.cat).days) || [];
  return all.filter(d => (!qd.length || qd.includes(d)) && (!cd.length || cd.includes(d)));
}
function _remPayload(it, r) {
  const t = String(r.time || '09:00').split(':');
  return { id: _remKey(it.cat, it.q), cat: it.cat, q: it.q, hour: +t[0], minute: +t[1],
           days: r.days || _remDefaultDays(it), title: r.title || it.cat || 'DayStack', body: r.body || it.q };
}
function _remSlots(saved) {
  const first = Object.assign({}, saved);
  delete first.more;
  return [first].concat((saved && saved.more) || []);
}
function syncReminders() {
  if (!window.Android || !window.Android.syncReminders) return;
  const rem = state.settings.reminders || {};
  const list = [];
  _mainQuestions().forEach(it => {
    _remSlots(rem[_remKey(it.cat, it.q)]).forEach((r, n) => {
      if (!r.enabled) return;
      const p = _remPayload(it, r);
      if (n) p.id += '\u0001' + n;
      list.push(p);
    });
  });
  window.Android.syncReminders(JSON.stringify(list));
}

function renderNotifSettings() {
  const box = document.getElementById('notif-list');
  const perm = document.getElementById('notif-perm');
  if (!box) return;
  perm.innerHTML = '';
  if (window.Android && window.Android.notificationsEnabled && !window.Android.notificationsEnabled()) {
    const b = cqMkBtn('Notification permission do', () => window.Android.requestNotificationPermission());
    b.style.marginBottom = '10px';
    perm.appendChild(b);
  }
  box.innerHTML = '';
  const rem = state.settings.reminders || {};
  const items = _mainQuestions();
  if (!items.length) { box.textContent = 'Abhi koi question nahi hai.'; return; }
  let lastCat = null;
  items.forEach(it => {
    if (it.cat !== lastCat) {
      lastCat = it.cat;
      const h = document.createElement('h4');
      h.textContent = it.cat || 'Bina category';
      h.style.margin = '12px 0 6px';
      box.appendChild(h);
    }
    const key = _remKey(it.cat, it.q), saved = rem[key] || {};
    const card = document.createElement('div');
    card.style.cssText = 'border:1.5px solid var(--border);border-radius:10px;padding:10px 12px;margin-bottom:8px;';
    const head = document.createElement('div');
    head.style.cursor = 'pointer';
    const name = document.createElement('div');
    name.textContent = it.q;
    name.style.cssText = 'font-size:0.85rem;font-weight:600;';
    const info = document.createElement('div');
    const on = _remSlots(saved).filter(r => r.enabled);
    info.textContent = on.length
      ? '🔔 ' + on.map(r => r.time + ' · ' + (_daysLabel(r.days || _remDefaultDays(it)) || 'Roz')).join(', ')
      : '🔕 Off';
    info.style.cssText = 'font-size:0.75rem;color:var(--text2);';
    head.appendChild(name); head.appendChild(info); card.appendChild(head);
    const body = document.createElement('div');
    body.style.display = _remOpen === key ? '' : 'none';
    head.addEventListener('click', () => {
      _remOpen = body.style.display === 'none' ? key : '';
      body.style.display = _remOpen ? '' : 'none';
    });
    const forms = [];   // har notification ka collect()
    // Sab forms ka likha hua ek saath save, taaki re-render me kuch na ude
    const persist = (change) => {
      if (!_serverLoaded) { showToast('⏳ Data load ho raha hai'); return false; }
      const list = forms.map(f => f());
      if (change) change(list);
      if (!state.settings.reminders) state.settings.reminders = {};
      state.settings.reminders[key] = Object.assign({}, list[0], { more: list.slice(1) });
      saveState(); renderNotifSettings();
      return true;
    };
    const slots = _remSlots(saved);
    slots.forEach((slot, n) => {
      const wrap = document.createElement('div');
      if (n) wrap.style.cssText = 'border-top:1.5px dashed var(--border);margin-top:14px;padding-top:4px;';
      body.appendChild(wrap);
      const field = (label, el) => {
        const l = document.createElement('label');
        l.className = 'form-label'; l.textContent = label; l.style.marginTop = '10px';
        wrap.appendChild(l); wrap.appendChild(el);
        return el;
      };
      const time = field(slots.length > 1 ? 'Time (notification ' + (n + 1) + ')' : 'Time', document.createElement('input'));
      time.type = 'time'; time.value = slot.time || '09:00';
      let days = slot.days ? slot.days.slice() : null;   // null = question ke din
      const chips = field('Din', document.createElement('div'));
      chips.className = 'day-chips';
      const paint = () => {
        chips.innerHTML = '';
        const cur = days || _remDefaultDays(it);
        DAY_NAMES.forEach((dn, d) => {
          const c = document.createElement('button');
          c.type = 'button'; c.textContent = dn;
          c.className = 'day-chip' + (cur.includes(d) ? ' on' : '');
          c.onclick = () => { days = cur.slice(); _toggleDay(days, d); paint(); };
          chips.appendChild(c);
        });
        if (days) chips.appendChild(cqMkBtn('↺ Question ke din', () => { days = null; paint(); }));
      };
      paint();
      const title = field('Notification title', document.createElement('input'));
      title.type = 'text'; title.value = slot.title || ''; title.placeholder = it.cat || 'DayStack';
      const msg = field('Notification message', document.createElement('textarea'));
      msg.value = slot.body || ''; msg.placeholder = it.q;
      let enabled = !!slot.enabled;
      const collect = () => ({ enabled: enabled, time: time.value || '09:00', days: days,
                               title: title.value.trim(), body: msg.value.trim() });
      forms.push(collect);
      const store = on => {
        if (on && days && !days.length) { showToast('⚠️ Kam se kam ek din chuno'); return; }
        const was = enabled;
        enabled = on;
        if (!persist()) { enabled = was; return; }
        if (on && window.Android && window.Android.requestNotificationPermission) window.Android.requestNotificationPermission();
        showToast(on ? '🔔 Reminder set' : '🔕 Reminder off');
      };
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;';
      row.appendChild(cqMkBtn('💾 Save & ON', () => store(true)));
      row.appendChild(cqMkBtn('Off', () => store(false)));
      row.appendChild(cqMkBtn('Test', () => {
        if (!window.Android || !window.Android.testReminder) { showToast('Sirf Android app me chalega'); return; }
        if (!window.Android.notificationsEnabled()) { window.Android.requestNotificationPermission(); return; }
        window.Android.testReminder(JSON.stringify(_remPayload(it, collect())));
      }));
      if (n) row.appendChild(cqMkBtn('🗑 Delete', () => persist(list => list.splice(n, 1))));
      wrap.appendChild(row);
    });
    const add = cqMkBtn('➕ Add another notification', () =>
      persist(list => list.push({ enabled: false, time: '09:00', days: null, title: '', body: '' })));
    add.style.marginTop = '14px';
    body.appendChild(add);
    card.appendChild(body);
    box.appendChild(card);
  });
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && currentPage === 'settings') {
    const p = document.getElementById('notif-perm');
    if (p && window.Android && window.Android.notificationsEnabled && window.Android.notificationsEnabled()) p.innerHTML = '';
  }
});

// Notification tap: data load + PIN unlock ke baad us question par le jao
async function checkReminder() {
  if (_remBusy || !_startupDone || !window.Android || !window.Android.takeReminderTarget) return;
  const raw = window.Android.takeReminderTarget();
  if (!raw) return;
  _remBusy = true;
  try {
    const t = JSON.parse(raw);
    const locked = () => document.getElementById('lock-overlay').style.display === 'flex';
    do { await _sleep(300); } while (document.visibilityState !== 'visible' || locked());
    await gotoQuestion(t.cat, t.q);
  } finally { _remBusy = false; }
  checkReminder();
}
async function gotoQuestion(cat, q) {
  document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open'));
  showPage('new-entry');
  const sel = document.getElementById('entry-category');
  if (cat && !(state.settings.categories || []).includes(cat)) { showToast('⚠️ Ye category ab nahi hai'); return; }
  const find = () => getEntryQuestions(sel.value).findIndex(x => qText(x) === q);
  if (sel.value !== cat) {
    _forcedQ = { cat: cat, q: q };
    if (cat && !Array.from(sel.options).some(o => o.value === cat)) sel.add(new Option(cat, cat));
    sel.value = cat;
    await sel.onchange();   // purani category ka draft save, nayi ka restore
    await _sleep(250);
  } else if (find() < 0) {
    await _saveDraftForCat(cat);   // form badalne se PEHLE likha hua bachao
    _forcedQ = { cat: cat, q: q };
    renderCustomQuestionsForm();
    const d = _ldGet(_draftCatKey(cat));
    if (d) _restoreCQFromDraft(d);
  }
  const i = find();
  if (i < 0) { showToast('⚠️ Ye question ab nahi hai'); return; }
  _cqSetIdx(i);
  const card = document.getElementById('cq-card-' + i);
  if (card) {
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    card.style.outline = '3px solid var(--accent)';
    setTimeout(() => { card.style.outline = ''; }, 2500);
  }
}

