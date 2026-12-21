// =====================================
//  FLASK API CONFIG
// =====================================
const FLASK_API = 'http://localhost:5001';

// =====================================
//  ON-DEMAND SERVER — fetch wrapper
//  Flask ke har request se pehle check karta hai server chal raha hai ya nahi.
//  Nahi chal raha to Android bridge se Termux ko start karwata hai aur ready hone tak wait karta hai.
// =====================================
const _origFetch = window.fetch.bind(window);
let _srvLastOk = 0;
let _srvStarting = null;

async function _srvPing() {
  try {
    const r = await _origFetch(FLASK_API + '/ping', { cache: 'no-store' });
    return r.ok;
  } catch (e) { return false; }
}

async function ensureServer() {
  if (Date.now() - _srvLastOk < 30000) return true;
  if (await _srvPing()) { _srvLastOk = Date.now(); return true; }
  if (_srvStarting) return _srvStarting;
  _srvStarting = (async () => {
    try { if (window.Android && window.Android.ensureServer) window.Android.ensureServer(); } catch (e) {}
    for (let i = 0; i < 100; i++) {   // pehli baar pip install me time lag sakta hai (~50s)
      await new Promise(r => setTimeout(r, 500));
      if (await _srvPing()) { _srvLastOk = Date.now(); return true; }
    }
    return false;
  })();
  const ok = await _srvStarting;
  _srvStarting = null;
  return ok;
}

window.fetch = async function (input, init) {
  const url = typeof input === 'string' ? input : ((input && input.url) || '');
  if (url.startsWith(FLASK_API) && !url.endsWith('/ping')) {
    const ok = await ensureServer();
    if (!ok) throw new Error('Journal server start nahi hua. Termux me python install hai? allow-external-apps=true set hai? (log: ~/journal_server.log)');
    const res = await _origFetch(input, init);
    _srvLastOk = Date.now();
    return res;
  }
  return _origFetch(input, init);
};
let flaskConfig = { journal_dir: '/storage/emulated/0/Journal', rclone_remote: 'gdrive:Journal', rclone_enabled: true };

async function loadFlaskConfig() {
  try {
    const r = await fetch(`${FLASK_API}/config`);
    if (r.ok) flaskConfig = await r.json();
    renderFlaskConfigUI();
  } catch {}
}

function renderFlaskConfigUI() {
  const dirEl = document.getElementById('flask-journal-dir');
  const remoteEl = document.getElementById('flask-rclone-remote');
  const toggleEl = document.getElementById('flask-rclone-toggle');
  if (dirEl) dirEl.value = flaskConfig.journal_dir || '';
  if (remoteEl) remoteEl.value = flaskConfig.rclone_remote || '';
  // autoSync state.settings se lo — refresh pe bhi sahi rahe
  if (toggleEl) toggleEl.checked = state.settings.autoSync !== false;
  // Status update
  updateFlaskStatus();
}

async function updateFlaskStatus() {
  const statusEl = document.getElementById('flask-status');
  const rcloneStatusEl = document.getElementById('rclone-status');
  if (!statusEl) return;
  try {
    const r = await fetch(`${FLASK_API}/check_rclone`);
    const d = await r.json();
    if (rcloneStatusEl) {
      if (d.available) {
        rcloneStatusEl.innerHTML = `✅ rclone available · Remotes: ${d.remotes.join(', ') || 'none'}`;
        rcloneStatusEl.className = 'flask-status-badge ok';
      } else {
        rcloneStatusEl.innerHTML = '❌ rclone nahi mila — pkg install rclone';
        rcloneStatusEl.className = 'flask-status-badge err';
      }
    }
    statusEl.innerHTML = '✅ Server connected';
    statusEl.className = 'flask-status-badge ok';
  } catch {
    if (statusEl) { statusEl.innerHTML = '❌ Server nahi mila — python journal_server.py chalao'; statusEl.className = 'flask-status-badge err'; }
  }
}

async function saveFlaskConfig() {
  const dir = document.getElementById('flask-journal-dir')?.value.trim();
  const remote = document.getElementById('flask-rclone-remote')?.value.trim();
  const enabled = document.getElementById('flask-rclone-toggle')?.checked;
  try {
    const r = await fetch(`${FLASK_API}/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ journal_dir: dir, rclone_remote: remote, rclone_enabled: enabled })
    });
    const d = await r.json();
    flaskConfig = { journal_dir: d.journal_dir, rclone_remote: d.rclone_remote, rclone_enabled: enabled };
    showToast('✅ Config save ho gaya!');
  } catch {
    showToast('❌ Server se connect nahi hua!');
  }
}

async function saveEntryToFlask(entry, fmt = 'txt', autoSync = true) {
  try {
    const r = await fetch(`${FLASK_API}/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entry, fmt, auto_sync: autoSync })
    });
    const d = await r.json();
    if (d.status === 'ok') {
      let msg = `✅ Local save: ${d.filename}`;
      if (d.rclone?.status === 'success') {
        msg += ' · ☁️ Drive sync!';
        markDriveUploaded(entry.id); // tag update karo
      }
      else if (d.rclone?.status === 'error') msg += ` · ⚠️ rclone: ${d.rclone.msg}`;
      showToast(msg);
      return d;
    } else {
      showToast('⚠️ Save error: ' + (d.error || 'unknown'));
    }
  } catch {
    showToast('⚠️ Flask server nahi mila — sirf LocalStorage mein save hua');
  }
  return null;
}

// Drive pe upload hone par entry ko mark karo
function markDriveUploaded(entryId) {
  if (!state.settings.driveUploaded) state.settings.driveUploaded = {};
  state.settings.driveUploaded[entryId] = true;
  saveState();
  // Card ka tag update karo agar visible hai
  const badge = document.getElementById('drive-tag-' + entryId);
  if (badge) {
    badge.textContent = '☁️ Uploaded';
    badge.style.background = '#e8f5e9';
    badge.style.color = '#2e7d32';
    badge.style.borderColor = '#a5d6a7';
  }
}

// Auto sync progress bar (top mein) dikhao
async function showAutoSyncBar(entry) {
  const wrap   = document.getElementById('autosync-bar-wrap');
  const bar    = document.getElementById('autosync-bar');
  const pct    = document.getElementById('autosync-bar-pct');
  const label  = document.getElementById('autosync-bar-label');
  const status = document.getElementById('autosync-bar-status');

  wrap.style.display = '';
  bar.style.width = '0%';
  bar.style.background = 'linear-gradient(90deg,var(--accent),var(--accent2))';
  pct.textContent = '0%';
  label.textContent = '☁️ Drive pe upload ho raha hai...';
  status.textContent = `📝 "${entry.title || 'Entry'}"`;

  // Fake smooth progress up to 80%
  let fake = 0;
  const fakeInterval = setInterval(() => {
    if (fake < 80) {
      fake += Math.random() * 10;
      if (fake > 80) fake = 80;
      bar.style.width = fake.toFixed(0) + '%';
      pct.textContent = fake.toFixed(0) + '%';
    }
  }, 250);

  const result = await saveEntryToFlask(entry, 'json', true);
  clearInterval(fakeInterval);

  bar.style.width = '100%';
  pct.textContent = '100%';

  if (result?.rclone?.status === 'success') {
    label.textContent = '✅ Drive pe upload ho gaya!';
    status.textContent = `📁 ${result.filename}`;
  } else if (result?.rclone?.status === 'error') {
    bar.style.background = 'var(--danger)';
    label.textContent = '⚠️ rclone error!';
    status.textContent = result.rclone.msg || 'Unknown error';
  } else {
    label.textContent = '✅ File device pe save ho gayi!';
    status.textContent = result?.filename || '';
  }

  setTimeout(() => { wrap.style.display = 'none'; }, 2500);
}

async function manualRcloneSync(filename) {
  showToast('⏳ rclone sync ho raha hai...');
  try {
    const body = filename ? { filename } : {};
    const r = await fetch(`${FLASK_API}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const d = await r.json();
    if (d.status === 'success') showToast('☁️ ' + d.msg);
    else showToast('❌ ' + d.msg);
  } catch {
    showToast('❌ Server se connect nahi hua!');
  }
}

async function flaskSaveAll() {
  if (!state.entries.length) { showToast('⚠️ Koi entry nahi!'); return; }
  showToast('⏳ Sari entries save ho rahi hain...');
  try {
    const r = await fetch(`${FLASK_API}/save_all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entries: state.entries })
    });
    const d = await r.json();
    if (d.status === 'ok') {
      let msg = `✅ ${d.count} entries saved: ${d.filename}`;
      if (d.rclone?.status === 'success') msg += ' · ☁️ Drive!';
      showToast(msg);
    }
  } catch {
    showToast('❌ Server se connect nahi hua!');
  }
}

