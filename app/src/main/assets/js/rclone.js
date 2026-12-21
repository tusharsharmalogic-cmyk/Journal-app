// =====================================
//  RCLONE ENTRY SYNC
// =====================================
async function rcloneSyncEntry() {
  if (!pendingSaveEntry) return;

  // UI elements
  const progressWrap = document.getElementById('drive-sync-progress-wrap');
  const progressBar  = document.getElementById('drive-sync-progress-bar');
  const progressPct  = document.getElementById('drive-sync-progress-pct');
  const progressLbl  = document.getElementById('drive-sync-progress-label');
  const progressSts  = document.getElementById('drive-sync-progress-status');
  const syncBtn      = document.getElementById('drive-sync-btn');
  const skipBtn      = document.getElementById('save-modal-skip-btn');

  // Show progress, disable buttons
  progressWrap.style.display = '';
  progressBar.style.width = '0%';
  progressPct.textContent = '0%';
  progressLbl.textContent = '☁️ Drive pe upload ho raha hai...';
  progressSts.textContent = `📝 "${pendingSaveEntry.title || 'Entry'}" upload shuru...`;
  if (syncBtn) syncBtn.disabled = true;
  if (skipBtn) skipBtn.disabled = true;

  // Fake smooth progress up to 80% while waiting for server
  let fakePct = 0;
  const fakeInterval = setInterval(() => {
    if (fakePct < 80) {
      fakePct += Math.random() * 8;
      if (fakePct > 80) fakePct = 80;
      progressBar.style.width = fakePct.toFixed(0) + '%';
      progressPct.textContent = fakePct.toFixed(0) + '%';
    }
  }, 300);

  const result = await saveEntryToFlask(pendingSaveEntry, selectedSaveFmt || 'json', true);

  clearInterval(fakeInterval);

  if (result) {
    // Success
    progressBar.style.width = '100%';
    progressPct.textContent = '100%';
    if (result.rclone?.status === 'success') {
      progressLbl.textContent = '✅ Drive pe upload ho gaya!';
      progressSts.textContent = `📁 File: ${result.filename}`;
      markDriveUploaded(pendingSaveEntry.id);
    } else if (result.rclone?.status === 'error') {
      progressLbl.textContent = '⚠️ rclone error!';
      progressSts.textContent = result.rclone.msg || 'Unknown error';
    } else {
      progressLbl.textContent = '✅ File save ho gayi!';
      progressSts.textContent = `📁 ${result.filename}`;
    }
    setTimeout(() => {
      closeModal('save-local-modal');
      pendingSaveEntry = null;
      // Reset progress for next time
      progressWrap.style.display = 'none';
      progressBar.style.width = '0%';
    }, 1800);
  } else {
    // Error
    progressBar.style.width = '100%';
    progressBar.style.background = 'var(--danger)';
    progressLbl.textContent = '❌ Upload fail ho gaya!';
    progressSts.textContent = 'Server se connect nahi hua. Dobara try karo.';
    if (syncBtn) { syncBtn.disabled = false; }
    if (skipBtn) { skipBtn.disabled = false; }
    setTimeout(() => { progressBar.style.background = ''; }, 2000);
  }
}

