// =====================================
//  INIT
// =====================================
// =====================================
//  ANALOG CLOCK
// =====================================
let analogClockInterval = null;

function drawAnalogClock() {
  const canvas = document.getElementById('analog-clock-canvas');
  if (!canvas) return;
  if (!state.settings.showAnalogClock) {
    canvas.style.display = 'none';
    canvas.classList.remove('visible');
    return;
  }
  canvas.style.display = 'block';
  canvas.classList.add('visible');
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  const center = size / 2;
  const radius = center - 5;
  // Read theme colors
  const style = getComputedStyle(document.body);
  const bgColor = style.getPropertyValue('--surface').trim() || '#ffffff';
  const borderColor = style.getPropertyValue('--border').trim() || '#ccc';
  const textColor = style.getPropertyValue('--text').trim() || '#2c2420';
  const accentColor = style.getPropertyValue('--accent').trim() || '#c17f4a';

  ctx.clearRect(0, 0, size, size);

  // Clock face
  ctx.beginPath();
  ctx.arc(center, center, radius, 0, 2 * Math.PI);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Hour markers and numbers
  for (let i = 1; i <= 12; i++) {
    const angle = (i * 30 - 90) * Math.PI / 180;
    const outerX = center + Math.cos(angle) * (radius - 2);
    const outerY = center + Math.sin(angle) * (radius - 2);
    const innerX = center + Math.cos(angle) * (radius - 7);
    const innerY = center + Math.sin(angle) * (radius - 7);
    ctx.beginPath();
    ctx.moveTo(innerX, innerY);
    ctx.lineTo(outerX, outerY);
    ctx.strokeStyle = textColor;
    ctx.lineWidth = (i % 3 === 0) ? 2 : 1;
    ctx.stroke();
    // Number
    const numX = center + Math.cos(angle) * (radius - 15);
    const numY = center + Math.sin(angle) * (radius - 15);
    ctx.fillStyle = textColor;
    ctx.font = 'bold 8px ' + style.getPropertyValue('--font-body').trim().replace(/'/g,'') || 'sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(i.toString(), numX, numY);
  }

  const now = new Date();
  const hours = now.getHours() % 12;
  const minutes = now.getMinutes();
  const seconds = now.getSeconds();
  const millis = now.getMilliseconds();

  // Hour hand
  const hourAngle = ((hours + minutes / 60) * 30 - 90) * Math.PI / 180;
  const hourLen = radius * 0.5;
  ctx.beginPath();
  ctx.moveTo(center, center);
  ctx.lineTo(center + Math.cos(hourAngle) * hourLen, center + Math.sin(hourAngle) * hourLen);
  ctx.strokeStyle = textColor;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Minute hand
  const minuteAngle = ((minutes + seconds / 60) * 6 - 90) * Math.PI / 180;
  const minuteLen = radius * 0.7;
  ctx.beginPath();
  ctx.moveTo(center, center);
  ctx.lineTo(center + Math.cos(minuteAngle) * minuteLen, center + Math.sin(minuteAngle) * minuteLen);
  ctx.strokeStyle = textColor;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Second hand
  const secondAngle = ((seconds + millis / 1000) * 6 - 90) * Math.PI / 180;
  const secondLen = radius * 0.78;
  ctx.beginPath();
  ctx.moveTo(center, center);
  ctx.lineTo(center + Math.cos(secondAngle) * secondLen, center + Math.sin(secondAngle) * secondLen);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Center dot
  ctx.beginPath();
  ctx.arc(center, center, 3, 0, 2 * Math.PI);
  ctx.fillStyle = accentColor;
  ctx.fill();
}

function updateAnalogClock() {
  if (state.settings.showAnalogClock) {
    drawAnalogClock();
    if (!analogClockInterval) {
      analogClockInterval = setInterval(drawAnalogClock, 1000);
    }
  } else {
    const canvas = document.getElementById('analog-clock-canvas');
    if (canvas) {
      canvas.style.display = 'none';
      canvas.classList.remove('visible');
    }
    if (analogClockInterval) {
      clearInterval(analogClockInterval);
      analogClockInterval = null;
    }
  }
}

function toggleAnalogClock() {
  state.settings.showAnalogClock = !state.settings.showAnalogClock;
  saveState();
  updateAnalogClock();
  showToast(state.settings.showAnalogClock ? '🕐 Analog clock ON!' : '🕐 Analog clock OFF!');
}

function init() {
  loadState(); // sirf purani localStorage copy yaad rakhta hai (migration); data server se aata hai
  applyTheme();
  applyFontSize();
  applyCQHeight();
  applyQuestionMode();
  renderMoodGrid('mood-grid');
  renderMoodGrid('edit-mood-grid');
  renderMoodPreview();
  renderCategories();
  populateCategorySelect('entry-category');
  populateCategorySelect('edit-category');
  renderCustomQuestionsForm();
  renderSettingsCQ();
  renderSettingsCats();
  startClock();
  startWritingTimer();
  startDraftAutosave();
  updateAnalogClock();
  refreshPage();
  // Flask config + data load (async)
  loadFlaskConfig();
  loadFlaskDataOnStartup();
  loadBDFromFlask();
  loadBDCategoriesFromFlask();
  loadBDPrisFromFlask();
}

async function loadFlaskDataOnStartup() {
  // Entries/settings ab sirf server se aate hain — jab tak load na ho, retry karte raho
  _setLoadBanner('⏳ Server se data load ho raha hai…');
  let tries = 0;
  while (!(await loadStateFromFlask())) {
    tries++;
    _setLoadBanner('⚠️ Server connect nahi ho raha (Termux check karo) — retry ' + tries + '…');
    await _sleep(4000);
  }
  _setLoadBanner('');
  applyTheme();
  applyFontSize();
  applyCQHeight();
  applyQuestionMode();
  renderMoodGrid('mood-grid');
  renderMoodGrid('edit-mood-grid');
  renderMoodPreview();
  renderCategories();
  populateCategorySelect('entry-category');
  populateCategorySelect('edit-category');
  renderCustomQuestionsForm();
  renderSettingsCQ();
  renderSettingsCats();
  await loadDraft();
  refreshPage();
  _startupDone = true;
  syncReminders();
  checkReminder();
  stSync(false);   // Screen Time: app khulte hi pichle 7 din ka data save
}

function showPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const page = document.getElementById('page-' + name);
  if (page) page.classList.add('active');
  const navIdx = ['new-entry','favourites','eras','search','braindump','other','screentime','backup','settings'];
  const navItems = document.querySelectorAll('.nav-item');
  const idx = navIdx.indexOf(name);
  if (idx >= 0 && navItems[idx]) navItems[idx].classList.add('active');
  const titles = {'new-entry':'New Entry','entries':'All Entries','favourites':'⭐ Favourites','eras':'🗓️ Era Timeline','search':'📖 Entries','braindump':'🧠 Thought Capture','other':'🗂️ Other','screentime':'📱 Screen Time','backup':'Backup & Restore','settings':'Settings'};
  document.getElementById('page-title').textContent = titles[name] || name;
  currentPage = name;
  // sync bottom nav
  document.querySelectorAll(".bnav-item").forEach(b => b.classList.remove("active"));
  const bnavEl = document.getElementById("bnav-" + name);
  if (bnavEl) bnavEl.classList.add("active");
  refreshPage();
}

function refreshPage() {
    if (currentPage === 'favourites') renderFavouritesList();
  if (currentPage === 'eras') renderEraCurrentView();
  if (currentPage === 'braindump') renderBDList();
  if (currentPage === 'backup') { renderBackupList(); renderLastBackupTimes(); }
  if (currentPage === 'other') loadOtherList();
  if (currentPage === 'screentime') stOpen();
  if (currentPage === 'search') doSearch();
  if (currentPage === 'settings') renderNotifSettings();
  if (currentPage === 'settings') { renderSettingsCQ(); renderSettingsCats(); renderMoodPreview(); applyCQHeight(); }
  // Refresh analog clock visibility when navigating pages
  if (typeof updateAnalogClock === 'function') updateAnalogClock();
}

