// Settings: har N minute screen time ke baad apna message
(function () {
  const $ = id => document.getElementById(id);
  const ready = () => window.Android && window.Android.getScreenBreak;

  function status(b) {
    $('sb-status').textContent = b.on
      ? `ON · har ${b.minutes} min baad · abhi tak ${b.used} min` : 'OFF';
  }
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
    load();
    showToast(on ? '✅ Screen break ON' : '✅ Saved (OFF)');
  };

  load();
  // Settings section kholte waqt taaza ginti
  $('sb-section').addEventListener('click', e => {
    if (e.target.tagName === 'H3' && ready()) status(JSON.parse(window.Android.getScreenBreak()));
  });
})();