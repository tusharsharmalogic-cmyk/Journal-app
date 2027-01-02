// Settings: har N minute screen time ke baad apna message
(function () {
  const $ = id => document.getElementById(id);
  const ready = () => window.Android && window.Android.getScreenBreak;

  function status(b) {
    $('sb-status').textContent = b.on
      ? `ON · har ${b.minutes} min baad · abhi tak ${b.used} min` : 'OFF';
  }
  const forms = [];   // har extra notification ka collect()
  // sab rows ek saath save, taaki likha hua na ude
  function persist(change) {
    const list = forms.map(f => f());
    if (change) change(list);
    window.Android.setScreenBreakExtras(JSON.stringify(list));
    renderExtras(JSON.parse(window.Android.getScreenBreak()).extras);
  }
  function allow() {
    window.Android.requestNotificationPermission();
    if (!window.Android.usageAccessGranted()) {
      showToast('⚠️ Pehle Usage access allow karo');
      window.Android.openUsageAccessSettings();
    }
  }
  function renderExtras(list) {
    const box = $('sb-extras');
    box.innerHTML = '';
    forms.length = 0;
    (list || []).forEach((x, n) => {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'border:1.5px solid var(--border);border-radius:10px;padding:10px 12px;margin-top:10px;';
      const info = document.createElement('div');
      info.style.cssText = 'font-size:0.8rem;font-weight:600;';
      info.textContent = `Notification ${n + 2} · ` + (x.on ? `ON · har ${x.minutes} min · abhi tak ${x.used || 0} min` : 'OFF');
      const field = (label, el) => {
        const l = document.createElement('label');
        l.className = 'form-label'; l.textContent = label; l.style.marginTop = '10px';
        wrap.appendChild(l); wrap.appendChild(el);
        return el;
      };
      wrap.appendChild(info);
      const min = field('Kitne minute baad', document.createElement('input'));
      min.type = 'number'; min.min = 1; min.max = 1440; min.value = x.minutes;
      const msg = field('Notification message', document.createElement('textarea'));
      msg.value = x.message || '';
      let on = !!x.on;
      forms.push(() => ({ id: x.id, on: on, minutes: Math.floor(Number(min.value)) || x.minutes, message: msg.value }));
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;';
      row.appendChild(cqMkBtn('💾 Save & ON', () => {
        const m = Number(min.value);
        if (!(m >= 1 && m <= 1440)) { showToast('⚠️ 1 se 1440 minute ke beech likho'); return; }
        on = true; allow(); persist(); showToast('✅ ON');
      }));
      row.appendChild(cqMkBtn('Off', () => { on = false; persist(); showToast('✅ OFF'); }));
      row.appendChild(cqMkBtn('🗑 Delete', () => persist(l => l.splice(n, 1))));
      wrap.appendChild(row);
      box.appendChild(wrap);
    });
  }
  $('sb-add').onclick = () => {
    if (!ready()) { showToast('⚠️ Ye feature sirf Android app me chalta hai'); return; }
    persist(l => l.push({ id: String(Date.now()), on: false, minutes: 30, message: '' }));
  };

  function load() {
    if (!ready()) return;
    const b = JSON.parse(window.Android.getScreenBreak());
    $('sb-toggle').checked = b.on;
    $('sb-minutes').value = b.minutes;
    $('sb-message').value = b.message;
    $('sb-reset').value = b.reset;
    status(b);
  }
  window.sbSave = function () {
    if (!ready()) { showToast('⚠️ Ye feature sirf Android app me chalta hai'); $('sb-toggle').checked = false; return; }
    const minutes = Math.floor(Number($('sb-minutes').value));
    if (!(minutes >= 1 && minutes <= 1440)) { showToast('⚠️ 1 se 1440 minute ke beech likho'); $('sb-toggle').checked = false; return; }
    const reset = Math.floor(Number($('sb-reset').value));
    if (!(reset >= 0 && reset <= 1440)) { showToast('⚠️ Reset 0 se 1440 minute ke beech likho'); $('sb-toggle').checked = false; return; }
    const on = $('sb-toggle').checked;
    if (on) {
      window.Android.requestNotificationPermission();
      if (!window.Android.usageAccessGranted()) {
        showToast('⚠️ Pehle Usage access allow karo');
        window.Android.openUsageAccessSettings();
      }
    }
    window.Android.setScreenBreak(on, minutes, $('sb-message').value, reset);
    status(JSON.parse(window.Android.getScreenBreak()));
    showToast(on ? '✅ Screen break ON' : '✅ Saved (OFF)');
  };

  load();
  if (ready()) renderExtras(JSON.parse(window.Android.getScreenBreak()).extras);
  // Settings section kholte waqt taaza ginti
  $('sb-section').addEventListener('click', e => {
    if (e.target.tagName === 'H3' && ready()) status(JSON.parse(window.Android.getScreenBreak()));
  });
})();