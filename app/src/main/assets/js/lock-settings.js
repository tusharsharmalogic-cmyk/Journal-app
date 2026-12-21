    function lockRefreshUI(){
      var on=_lockEnabled();
      var s=document.getElementById('lock-status-text');
      var b=document.getElementById('lock-toggle-btn');
      var x=document.getElementById('lock-extra');
      if(s)s.textContent=on?'ON — app open par PIN maangega':'OFF';
      if(b)b.textContent=on?'Turn OFF':'Turn ON';
      if(x)x.style.display=on?'block':'none';
    }
    function lockToggle(){ if(_lockEnabled())lockDisable(); else lockSetup(); }
    lockRefreshUI();
