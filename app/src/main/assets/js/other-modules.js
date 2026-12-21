// =====================================
//  OTHER MODULES
// =====================================
let otherFileContent = '';
let otherFileOriginalName = '';
let otherSelectedIcon = '🧩';

const OTHER_ICONS = [
  '🧩','📊','💰','📅','✅','🏋️','📚','🎯','💡','🗒️',
  '🔧','🎮','🌐','📈','🧮','🎨','🔐','📦','🌱','⏱️',
  '🎵','🍎','💊','🚗','✈️','🏠','👤','📷','🧠','⚡'
];

function initIconPicker() {
  const grid = document.getElementById('other-icon-grid');
  if (!grid || grid.children.length > 0) return;
  grid.innerHTML = OTHER_ICONS.map(ic => `
    <span onclick="selectOtherIcon('${ic}')"
      style="font-size:1.5rem;padding:6px 8px;border-radius:8px;cursor:pointer;
      background:var(--surface);border:1.5px solid var(--border);
      transition:transform 0.15s,border-color 0.15s;"
      onmouseenter="this.style.transform='scale(1.2)';this.style.borderColor='var(--accent)'"
      onmouseleave="this.style.transform='scale(1)';this.style.borderColor='var(--border)'"
      title="${ic}">${ic}</span>
  `).join('');
}

function toggleIconPicker() {
  initIconPicker();
  const p = document.getElementById('other-icon-picker');
  p.style.display = p.style.display === 'none' ? 'block' : 'none';
}

function selectOtherIcon(ic) {
  otherSelectedIcon = ic;
  document.getElementById('other-icon-preview').textContent = ic;
  document.getElementById('other-icon-picker').style.display = 'none';
}

function otherFileChosen(event) {
  const file = event.target.files[0];
  if (!file) return;
  otherFileOriginalName = file.name.replace(/\.html?$/i, '');
  const fnInput = document.getElementById('other-fname');
  if (!fnInput.value.trim()) fnInput.value = otherFileOriginalName;
  const reader = new FileReader();
  reader.onload = function(e) {
    otherFileContent = e.target.result;
    document.getElementById('other-file-info').textContent = `✅ File loaded: ${file.name} (${(file.size/1024).toFixed(1)} KB)`;
  };
  reader.readAsText(file);
}

async function uploadOtherFile() {
  const name = document.getElementById('other-fname').value.trim();
  if (!name) { showToast('⚠️ Pehle app ka naam daalo!'); return; }
  if (!otherFileContent) { showToast('⚠️ Pehle HTML file choose karo!'); return; }
  try {
    const r = await fetch(`${FLASK_API}/modules/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: name, content: otherFileContent })
    });
    const d = await r.json();
    if (d.status === 'ok') {
      // Save icon meta
      const key = d.filename.replace(/\.html$/i, '');
      await fetch(`${FLASK_API}/modules/meta`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, icon: otherSelectedIcon })
      });
      showToast(`✅ ${name} save ho gaya!`);
      document.getElementById('other-fname').value = '';
      document.getElementById('other-file-info').textContent = '';
      document.getElementById('other-file-input').value = '';
      document.getElementById('other-icon-preview').textContent = '🧩';
      otherFileContent = '';
      otherFileOriginalName = '';
      otherSelectedIcon = '🧩';
      loadOtherList();
    } else {
      showToast('❌ Error: ' + (d.error || 'unknown'));
    }
  } catch {
    showToast('❌ Flask server se connect nahi hua!');
  }
}

async function loadOtherList() {
  const listDiv = document.getElementById('other-files-list');
  if (!listDiv) return;
  try {
    const [listRes, metaRes] = await Promise.all([
      fetch(`${FLASK_API}/modules/list`),
      fetch(`${FLASK_API}/modules/meta`)
    ]);
    const listData = await listRes.json();
    const metaData = await metaRes.json();
    const meta = metaData.meta || {};

    if (!listData.files || listData.files.length === 0) {
      listDiv.innerHTML = `<div style="text-align:center;padding:30px;color:var(--text2);">
        <div style="font-size:2rem;margin-bottom:8px;">📭</div>
        <div style="font-size:0.85rem;">Koi app nahi. Upar se add karo!</div>
      </div>`;
      return;
    }

    // App icon grid
    listDiv.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:14px;padding:4px;">
      ${listData.files.map(f => {
        const key = f.filename.replace(/\.html$/i, '');
        const m = meta[key] || {};
        const icon = m.icon || '🧩';
        const lastOpened = m.last_opened
          ? new Date(m.last_opened).toLocaleDateString('en-IN',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
          : null;
        return `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;
            background:var(--surface2);border-radius:14px;padding:16px 8px 12px;
            border:1.5px solid var(--border);cursor:pointer;
            transition:transform 0.18s,border-color 0.18s,box-shadow 0.18s;
            position:relative;"
          onclick="openOtherFile('${f.filename}','${f.name}')"
          onmouseenter="this.style.transform='translateY(-3px)';this.style.borderColor='var(--accent)';this.style.boxShadow='var(--shadow-lg)'"
          onmouseleave="this.style.transform='translateY(0)';this.style.borderColor='var(--border)';this.style.boxShadow='none'">

          <!-- options button -->
          <div style="position:absolute;top:6px;right:6px;" onclick="event.stopPropagation()">
            <button class="btn btn-ghost" style="padding:2px 6px;font-size:0.85rem;border-radius:6px;"
              onclick="toggleAppMenu('${key}')" title="Options">⋮</button>
            <div id="appmenu-${key}" style="display:none;position:absolute;right:0;top:24px;
              background:var(--surface);border:1px solid var(--border);border-radius:10px;
              box-shadow:var(--shadow-lg);z-index:200;min-width:120px;overflow:hidden;">
              <button class="btn btn-ghost" style="width:100%;text-align:left;padding:8px 14px;font-size:0.82rem;border-radius:0;"
                onclick="startRenameApp('${key}','${f.name}')">✏️ Rename</button>
              <button class="btn btn-ghost" style="width:100%;text-align:left;padding:8px 14px;font-size:0.82rem;border-radius:0;"
                onclick="changeAppIcon('${key}')">🎨 Icon Badlo</button>
              <button class="btn btn-ghost" style="width:100%;text-align:left;padding:8px 14px;font-size:0.82rem;color:var(--danger);border-radius:0;"
                onclick="deleteOtherFile('${f.filename}')">🗑 Delete</button>
            </div>
          </div>

          <div style="font-size:2.4rem;line-height:1;margin-bottom:2px;">${icon}</div>
          <div style="font-size:0.8rem;font-weight:600;color:var(--text);text-align:center;
            word-break:break-word;line-height:1.3;max-width:90px;">${f.name}</div>
          ${lastOpened ? `<div style="font-size:0.65rem;color:var(--text2);text-align:center;line-height:1.2;">${lastOpened}</div>` : ''}
          <div style="font-size:0.65rem;color:var(--text2);">${(f.size/1024).toFixed(1)} KB</div>
        </div>`;
      }).join('')}
    </div>`;

    // Close menus on outside click
    document.addEventListener('click', closeAllAppMenus, { once: true });
  } catch {
    listDiv.innerHTML = `<div style="text-align:center;padding:20px;color:var(--text2);font-size:0.85rem;">⚠️ Flask server se list nahi mili</div>`;
  }
}

function toggleAppMenu(key) {
  const menu = document.getElementById(`appmenu-${key}`);
  if (!menu) return;
  const wasHidden = menu.style.display === 'none';
  closeAllAppMenus();
  if (wasHidden) {
    menu.style.display = 'block';
    setTimeout(() => document.addEventListener('click', closeAllAppMenus, { once: true }), 10);
  }
}

function closeAllAppMenus() {
  document.querySelectorAll('[id^="appmenu-"]').forEach(m => m.style.display = 'none');
}

function openOtherFile(filename, name) {
  const url = `${FLASK_API}/modules/file/${encodeURIComponent(filename)}`;
  window.open(url, '_blank');
  showToast(`▶ ${name} khul raha hai...`);
  // Refresh list after open (to update last_opened)
  setTimeout(loadOtherList, 1200);
}

function startRenameApp(key, currentName) {
  closeAllAppMenus();
  const newName = prompt(`"${currentName}" ka naya naam:`, currentName);
  if (!newName || newName.trim() === currentName) return;
  renameOtherFile(key, newName.trim());
}

async function renameOtherFile(oldKey, newName) {
  try {
    const r = await fetch(`${FLASK_API}/modules/rename`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ old: oldKey, new: newName })
    });
    const d = await r.json();
    if (d.status === 'ok') {
      showToast(`✅ Rename ho gaya → ${newName}`);
      loadOtherList();
    } else {
      showToast('❌ ' + (d.error || 'Rename fail'));
    }
  } catch {
    showToast('❌ Server se connect nahi hua!');
  }
}

function changeAppIcon(key) {
  closeAllAppMenus();
  // Show a small inline icon picker in a toast-style prompt
  const chosen = prompt(`Naya icon paste karo (koi bhi emoji):\nJaise: 💰 📊 ✅ 🎯 🏋️ 📚`, '🧩');
  if (!chosen) return;
  const icon = chosen.trim().slice(0, 4); // emoji max
  fetch(`${FLASK_API}/modules/meta`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key, icon })
  }).then(() => {
    showToast(`🎨 Icon update ho gaya!`);
    loadOtherList();
  }).catch(() => showToast('❌ Server error'));
}

function reloadOtherViewer() {}
function closeOtherViewer() {}

async function deleteOtherFile(filename) {
  closeAllAppMenus();
  if (!confirm(`"${filename}" delete karna chahte ho?`)) return;
  try {
    const r = await fetch(`${FLASK_API}/modules/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename })
    });
    const d = await r.json();
    if (d.status === 'ok') {
      showToast(`🗑 ${filename} delete ho gaya!`);
      loadOtherList();
    } else {
      showToast('❌ ' + (d.error || 'Delete fail'));
    }
  } catch {
    showToast('❌ Server se connect nahi hua!');
  }
}

