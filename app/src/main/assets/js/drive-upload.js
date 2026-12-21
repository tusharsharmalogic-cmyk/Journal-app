// =====================================
//  DRIVE UPLOAD WITH PROGRESS
// =====================================
let driveUploadedFiles = []; // Drive pe existing files ki list

async function uploadAllToDrive() {
  if (!state.entries.length) { showToast('⚠️ Koi entry nahi!'); return; }
  const entriesToUpload = state.entries; // sab upload karo
  await runDriveUpload(entriesToUpload);
}

async function uploadSelectedToDrive() {
  const ids = getSelectedIds();
  if (!ids.length) { showToast('⚠️ Pehle entries select karo niche se!'); return; }
  const selected = state.entries.filter(e => ids.includes(e.id));
  await runDriveUpload(selected);
}

async function runDriveUpload(entries) {
  if (!entries.length) return;

  const wrap = document.getElementById('upload-progress-wrap');
  const bar = document.getElementById('upload-progress-bar');
  const label = document.getElementById('upload-progress-label');
  const countEl = document.getElementById('upload-progress-count');
  const currentEl = document.getElementById('upload-current-entry');
  const summaryEl = document.getElementById('upload-result-summary');

  wrap.style.display = '';
  summaryEl.style.display = 'none';
  bar.style.width = '0%';
  label.textContent = 'Uploading...';

  let success = 0, failed = 0;
  const failedEntries = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const pct = Math.round(((i) / entries.length) * 100);
    bar.style.width = pct + '%';
    countEl.textContent = `${i} / ${entries.length}`;
    currentEl.textContent = `📝 "${entry.title || 'Untitled'}" upload ho raha hai...`;

    try {
      const r = await fetch(`${FLASK_API}/upload_entry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entry })
      });
      const d = await r.json();
      if (d.status === 'success') {
        success++;
        if (!driveUploadedFiles.includes(d.filename)) driveUploadedFiles.push(d.filename);
        markDriveUploaded(entry.id);
      } else {
        failed++;
        failedEntries.push(entry.title || 'Untitled');
      }
    } catch {
      failed++;
      failedEntries.push(entry.title || 'Untitled');
    }
  }

  // 100% complete
  bar.style.width = '100%';
  countEl.textContent = `${entries.length} / ${entries.length}`;
  currentEl.textContent = '';
  label.textContent = failed === 0 ? '✅ Upload complete!' : `⚠️ ${failed} fail hua`;

  // Summary
  summaryEl.style.display = '';
  if (failed === 0) {
    summaryEl.style.cssText = 'display:block;padding:10px 14px;border-radius:10px;background:#e8f5e9;border:1px solid #a5d6a7;font-size:0.82rem;color:#2e7d32;';
    summaryEl.innerHTML = `✅ <b>${success} entries</b> successfully Google Drive pe upload ho gayi!`;
  } else {
    summaryEl.style.cssText = 'display:block;padding:10px 14px;border-radius:10px;background:#fff3e0;border:1px solid #ffcc80;font-size:0.82rem;color:#e65100;';
    summaryEl.innerHTML = `⚠️ <b>${success} success</b>, <b>${failed} fail</b><br><span style="font-size:0.75rem;">Failed: ${failedEntries.slice(0,3).join(', ')}${failedEntries.length>3?' ...':''}</span>`;
  }

  renderBackupList();
  setTimeout(() => { wrap.style.display = 'none'; }, 3000);
}

