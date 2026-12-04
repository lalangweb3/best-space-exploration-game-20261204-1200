// HUD: resource counters, mission tracker, discovery log, overlays, toast.
const $ = (id) => document.getElementById(id);

export function createHud() {
  const logList = $('logList');
  const entries = [];

  function render() {
    logList.innerHTML = entries.map((e) =>
      `<li class="${e.kind}"><b>${e.time}</b> — ${e.text}</li>`).join('');
  }

  return {
    setOre(n) { $('oreValue').textContent = String(n); },
    setCredits(n) { $('creditValue').textContent = String(n); },
    setFuel(n) {
      $('fuelValue').textContent = String(Math.ceil(n));
      $('fuelBar').style.width = `${Math.max(0, Math.min(100, n))}%`;
      $('fuelBar').style.background = n <= 20
        ? 'linear-gradient(90deg, #b73a0e, #ff5a3c)'
        : 'linear-gradient(90deg, #0ea5b7, #5eeaff)';
    },
    setSurveyed(n) { $('missionValue').textContent = `${n} / 6 PLANETS`; },
    setMission(n, credits) {
      $('missionValue').textContent = `${n} / 6 PLANETS`;
      $('missionCredits').textContent = `${credits} / 100 CR`;
    },
    setMining(label, frac) {
      const wrap = $('mineWrap');
      if (frac == null) { wrap.classList.add('hidden'); return; }
      wrap.classList.remove('hidden');
      $('mineLabel').textContent = label;
      $('mineBar').style.width = `${Math.round(frac * 100)}%`;
    },
    flash() {
      const el = $('hitFlash');
      el.style.opacity = '1';
      window.clearTimeout(el._t);
      el._t = window.setTimeout(() => { el.style.opacity = '0'; }, 220);
    },
    // M4: quick black fade on menu → flight → win/fail transitions.
    fade() {
      const el = $('fadeOverlay');
      if (!el) return;
      el.style.opacity = '1';
      window.clearTimeout(el._t);
      el._t = window.setTimeout(() => { el.style.opacity = '0'; }, 320);
    },
    log(text, kind = '') {
      const mins = Math.floor(performance.now() / 60000);
      const secs = Math.floor((performance.now() / 1000) % 60);
      const time = `T+${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      entries.push({ time, text, kind });
      while (entries.length > 5) entries.shift();
      render();
    },
    logCount() { return entries.length; },
    clearLog() { entries.length = 0; render(); },
    toast(text, ms = 2600) {
      const el = $('toast');
      el.textContent = text;
      el.style.opacity = '1';
      window.clearTimeout(el._t);
      el._t = window.setTimeout(() => { el.style.opacity = '0'; }, ms);
    },
    showStart() { $('startOverlay').classList.remove('hidden'); },
    hideStart() { $('startOverlay').classList.add('hidden'); },
    showEnd(tag, desc) {
      $('endTag').textContent = tag;
      $('endDesc').textContent = desc;
      $('endOverlay').classList.remove('hidden');
    },
    hideEnd() { $('endOverlay').classList.add('hidden'); },
    showFail(desc) {
      $('failDesc').textContent = desc;
      $('failOverlay').classList.remove('hidden');
    },
    hideFail() { $('failOverlay').classList.add('hidden'); },
    announce(text) { $('status').textContent = text; },
  };
}
