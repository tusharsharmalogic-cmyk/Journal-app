// Settings: har section collapsible, default me sab collapsed
(function () {
  function setup() {
    document.querySelectorAll('#page-settings .settings-section').forEach(sec => {
      if (sec.dataset.ssInit) return;
      const h = sec.querySelector(':scope > h3');
      if (!h) return;
      sec.dataset.ssInit = '1';
      const body = document.createElement('div');
      body.className = 'ss-body';
      while (h.nextSibling) body.appendChild(h.nextSibling);
      sec.appendChild(body);
      h.classList.add('ss-head');
      sec.classList.add('ss-collapsed');
      h.addEventListener('click', () => sec.classList.toggle('ss-collapsed'));
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup);
  else setup();
})();
