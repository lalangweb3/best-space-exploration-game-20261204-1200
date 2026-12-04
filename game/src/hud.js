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
    setFuel(n) {
      $('fuelValue').textContent = String(Math.ceil(n));
      $('fuelBar').style.width = `${Math.max(0, Math.min(100, n))}%`;
    },
    setSurveyed(n) { $('missionValue').textContent = `${n} / 6 PLANETS`; },
    log(text, kind = '') {
      const mins = Math.floor(performance.now() / 60000);
      const secs = Math.floor((performance.now() / 1000) % 60);
      const time = `T+${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      entries.push({ time, text, kind });
      while (entries.length > 5) entries.shift();
      render();
    },
    logCount() { return entries.length; },
    toast(text, ms = 2600) {
      const el = $('toast');
      el.textContent = text;
      el.style.opacity = '1';
      window.clearTimeout(el._t);
      el._t = window.setTimeout(() => { el.style.opacity = '0'; }, ms);
    },
    showStart() { $('startOverlay').classList.remove('hidden'); },
    hideStart() { $('startOverlay').classList.add('hidden'); },
    showEnd(desc) {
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
