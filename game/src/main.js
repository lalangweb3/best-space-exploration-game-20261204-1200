// ASTRAL HARVEST (M2 gameplay) — bootstrap, input, camera, game loop, shot states.
import * as THREE from 'three';
import { buildWorld, PLANETS, ANOMALIES, MISSION, stepHazards, resetHazards } from './world.js';
import { buildShip, stepShip, syncShip } from './ship.js';
import { createFx } from './fx.js';
import { createHud } from './hud.js';
import { pickSeed } from './random.js';

const params = new URLSearchParams(window.location.search);
const seed = pickSeed(params);
const shot = params.get('shot') || '';
const startFuel = Number.parseFloat(params.get('fuel') || '100');

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
// M4 cross-device: no real-time shadow maps are used anywhere (cheap by design).

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04060e);
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 1200);
// M4: narrow / short screens get a wider FOV + a pulled-back chase cam so the
// ship and the target planet stay readable on a 6-inch phone.
let camDist = 17;
function fitCamera() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.fov = camera.aspect < 1.5 ? 68 : 58;
  camera.updateProjectionMatrix();
  if (window.innerHeight < 500 && camDist === 17) camDist = 20;
}
fitCamera();

const world = buildWorld(scene, seed);
const ship = buildShip(scene);
const fx = createFx(scene); // M4 juice: pooled particles + scan rings
const hud = createHud();

const input = { thrust: false, left: false, right: false, autopilot: false };
let state = 'menu'; // menu | flying | won | failed
let camOrbit = 0; // mouse-drag orbit offset around the ship
let camPos = new THREE.Vector3(0, 8, 20);
let camShake = 0; // seconds of shake left after an asteroid hit
let frozen = false; // ?shot=play holds the ship still for a deterministic shot
let paused = false; // M4 auto-pause (tab switch / blur / P key)
let booted = false; // first frame rendered -> hide the loading bar
let fpsCap = 60; // M4 graphics setting: 60 (Medium) or 30 (Low)
let renderCount = 0; // frames actually rendered (for FPS measurement)
let lastRenderAt = 0;
let renderScale = 1; // M4 graphics setting: 1.0 (Medium) or 0.75 (Low, set once)
function applyRenderScale() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * renderScale);
  renderer.setSize(window.innerWidth, window.innerHeight);
}
let clock = new THREE.Clock();

// Per-planet progress, reset every flight.
let planetState = [];
let anomalyState = [];
let mining = null; // { planet, t, dur } while a mining channel runs
let lastScanAt = 0;
let lastHitAt = {}; // hazard index -> last hit timestamp (per-hit cooldown)
const SCAN_RANGE_BONUS = 20; // scan reaches approach distance + this
const MINE_RANGE_BONUS = 5; // mining needs approach distance + this
const MINE_DURATION = 3; // seconds of channel per mining run
const HIT_FUEL_COST = 6; // fuel lost per asteroid hit
const HIT_COOLDOWN_MS = 1200;

function freshPlanetState() {
  return PLANETS.map((p) => ({ ...p, surveyed: false, scanned: false, mined: false, approached: false }));
}
function freshAnomalyState() {
  return ANOMALIES.map((a) => ({ ...a, scanned: false }));
}

function resetFlight() {
  planetState = freshPlanetState();
  anomalyState = freshAnomalyState();
  mining = null;
  lastScanAt = 0;
  lastHitAt = {};
  camShake = 0;
  resetHazards(world); // M3: asteroids back to spawn positions
  hud.clearLog(); // M3: discovery log starts empty on every flight
  ship.state.pos.set(0, 0, 0);
  ship.state.vel.set(0, 0, 0);
  ship.state.yaw = -Math.PI / 4;
  ship.state.fuel = Number.isFinite(startFuel) ? Math.max(1, Math.min(100, startFuel)) : 100;
  ship.state.ore = 0;
  ship.state.credits = 0;
  ship.state.surveyed = 0;
  input.autopilot = false;
  document.getElementById('autoBtn').classList.remove('on');
  camOrbit = 0;
  hud.setOre(0);
  hud.setCredits(0);
  hud.setFuel(ship.state.fuel);
  hud.setMission(0, 0);
  hud.setMining(null);
  hud.hideEnd();
  hud.hideFail();
}

function launch() {
  resetFlight();
  clearSave(); // fresh flight supersedes any saved snapshot
  document.getElementById('continueBtn').classList.add('hidden');
  state = 'flying';
  hud.fade(); // M4: quick fade transition out of the menu
  hud.hideStart();
  hud.log('Survey launched — scan 6 planets, earn 100 credits.');
  hud.announce('Survey launched. Scan six planets and earn 100 credits.');
}

function checkWin() {
  const s = ship.state;
  if (s.surveyed >= MISSION.planets && s.credits >= MISSION.creditTarget) {
    win();
    return true;
  }
  return false;
}

function win() {
  state = 'won';
  clearSave(); // mission complete — nothing left to resume
  ship.flame.visible = false;
  ship.flameCore.visible = false;
  ship.engineGlow.material.opacity = 0.12;
  fx.winBurst(ship.state.pos); // M4: gold + cyan star burst at the ship
  fx.scanPulse(ship.state.pos, 30, 0xffc44d);
  hud.fade();
  hud.setMining(null);
  hud.log(`All 6 planets surveyed — ${ship.state.credits} credits banked.`, 'gold');
  hud.showEnd('ALL 6 PLANETS SURVEYED',
    `Mission complete: ${ship.state.surveyed} of 6 planets charted, ${ship.state.credits} credits earned, ${ship.state.ore} ORE harvested. Fuel remaining: ${Math.ceil(ship.state.fuel)}.`);
  hud.announce(`Mission complete. Six planets surveyed, ${ship.state.credits} credits earned.`);
}

function fail(reason) {
  // M4 fix: a win achieved in the same frame as fuel exhaustion must stand —
  // the trailing fuel-empty check runs after the survey loop, so without
  // this guard it overwrote a just-earned MISSION COMPLETE with OUT OF FUEL.
  if (state !== 'flying') return;
  state = 'failed';
  ship.flame.visible = false;
  ship.flameCore.visible = false;
  ship.engineGlow.material.opacity = 0;
  hud.fade();
  hud.setMining(null);
  hud.log('Fuel exhausted — the ship drifts in the dark.', 'gold');
  hud.showFail(reason || 'Fuel ran out before the mission was complete. The sector keeps its secrets — for now.');
  hud.announce('Out of fuel. Press R to retry.');
}

function nearestPlanet(maxDist) {
  let best = null;
  let bestD = Infinity;
  for (const p of planetState) {
    const d = ship.state.pos.distanceTo(p.position);
    if (d < maxDist && d < bestD) { best = p; bestD = d; }
  }
  return best ? { planet: best, dist: bestD } : null;
}

function nearestAnomaly(maxDist) {
  let best = null;
  let bestD = Infinity;
  for (const a of anomalyState) {
    if (a.scanned) continue;
    const d = ship.state.pos.distanceTo(a.position);
    if (d < maxDist && d < bestD) { best = a; bestD = d; }
  }
  return best ? { anomaly: best, dist: bestD } : null;
}

function addCredits(n, why) {
  ship.state.credits += n;
  hud.setCredits(ship.state.credits);
  hud.setMission(ship.state.surveyed, ship.state.credits);
  return ship.state.credits;
}

// ---- SCAN: reveal the nearest planet/anomaly in range ----
function doScan() {
  if (state !== 'flying') return;
  const now = performance.now();
  if (now - lastScanAt < 800) return;
  lastScanAt = now;

  // Scan range is per-planet: approach + bonus.
  let target = null;
  let bestD = Infinity;
  for (const p of planetState) {
    const d = ship.state.pos.distanceTo(p.position);
    if (d < p.approach + SCAN_RANGE_BONUS && d < bestD) { target = p; bestD = d; }
  }
  let aTarget = null;
  for (const a of anomalyState) {
    if (a.scanned) continue;
    const d = ship.state.pos.distanceTo(a.position);
    if (d < a.scanRange && d < bestD) { aTarget = a; bestD = d; target = null; }
  }

  if (aTarget) {
    aTarget.scanned = true;
    addCredits(aTarget.bonus, 'anomaly');
    saveProgress(); // M4 auto-save
    fx.scanPulse(aTarget.position, aTarget.scanRange + 6, 0xff7ad9); // M4 scan ring
    hud.log(`Anomaly scanned: ${aTarget.name} — +${aTarget.bonus} CR salvage data.`, 'gold');
    hud.toast(`ANOMALY SCANNED — +${aTarget.bonus} CR`);
    hud.announce(`Anomaly scanned: ${aTarget.name}, plus ${aTarget.bonus} credits.`);
    checkWin();
    return;
  }
  if (target) {
    if (!target.scanned) {
      target.scanned = true;
      addCredits(5, 'scan');
      saveProgress(); // M4 auto-save
      fx.scanPulse(target.position, target.approach + 8); // M4 scan ring
      hud.log(`Scanned ${target.name}: ${target.resource} — yield ${target.yield} ${target.unit}. +5 CR survey data.`, 'gold');
      hud.toast(`${target.name.toUpperCase()} — ${target.resource} ×${target.yield}`);
    } else {
      hud.log(`Scanned ${target.name} again: ${target.resource} — yield ${target.yield} ${target.unit} (already logged).`);
      hud.toast(`${target.name.toUpperCase()} — ${target.resource} ×${target.yield}`);
    }
    hud.announce(`Scanned ${target.name}: ${target.resource}, yield ${target.yield}.`);
    checkWin();
    return;
  }
  hud.toast('NO TARGET IN SCAN RANGE');
  hud.log('Scan: nothing in range — fly closer to a planet or anomaly.');
}

// ---- MINE: channel for a few seconds near a planet, then collect its yield ----
function startMining() {
  if (state !== 'flying' || mining) return;
  let target = null;
  let bestD = Infinity;
  for (const p of planetState) {
    if (p.mined) continue;
    const d = ship.state.pos.distanceTo(p.position);
    if (d < p.approach + MINE_RANGE_BONUS && d < bestD) { target = p; bestD = d; }
  }
  if (!target) {
    const near = nearestPlanet(60);
    hud.toast(near ? `${near.planet.name.toUpperCase()} DEPLETED OR TOO FAR — FLY CLOSER` : 'NO PLANET IN MINING RANGE');
    return;
  }
  mining = { planet: target, t: 0, dur: MINE_DURATION };
  hud.setMining(`MINING ${target.name} — ${target.resource}…`, 0);
  hud.log(`Mining started on ${target.name} — hold position…`);
}

function finishMining() {
  const p = mining.planet;
  mining = null;
  hud.setMining(null);
  p.mined = true;
  if (p.kind === 'ore') {
    ship.state.ore += p.yield;
    hud.setOre(ship.state.ore);
    hud.log(`${p.name} mined: +${p.yield} ${p.resource}.`, 'gold');
    hud.toast(`MINED ${p.name.toUpperCase()} — +${p.yield} ORE`);
  } else if (p.kind === 'fuel') {
    ship.state.fuel = Math.min(100, ship.state.fuel + p.yield);
    hud.setFuel(ship.state.fuel);
    hud.log(`${p.name} mined: +${p.yield} FUEL — tanks refilled.`, 'gold');
    hud.toast(`MINED ${p.name.toUpperCase()} — +${p.yield} FUEL`);
  } else {
    addCredits(p.yield, 'mine');
    hud.log(`${p.name} mined: +${p.yield} CR ${p.resource}.`, 'gold');
    hud.toast(`MINED ${p.name.toUpperCase()} — +${p.yield} CR`);
  }
  hud.announce(`Mined ${p.name}, plus ${p.yield} ${p.unit}.`);
  saveProgress(); // M4 auto-save
  checkWin();
}

function cancelMining(reason) {
  if (!mining) return;
  hud.log(`Mining interrupted — ${reason}.`);
  hud.toast('MINING INTERRUPTED');
  mining = null;
  hud.setMining(null);
}

function nearestUnsurveyedPlanet() {
  let best = null;
  let bestD = Infinity;
  for (const p of planetState) {
    if (p.surveyed) continue;
    const d = ship.state.pos.distanceTo(p.position);
    if (d < bestD) { best = p; bestD = d; }
  }
  return best;
}

// Balance fix #2 (5 Des 2026, perintah Yoga): the autopilot now visits
// Glacies FIRST — the fuel planet tops the tanks up early, while the ship
// is still near origin and fuel is high, instead of a late detour from the
// far side of the sector (which cost ~13 fuel just to get there). The
// fuel < 40 detour stays as a safety net in case Glacies is still unmined
// late in the mission. Only the target priority changes; thrust cost, drain,
// yields, asteroid damage and the mission target (6/6 + 100 CR) are untouched.
const FUEL_LOW = 40; // below this fuel, autopilot prioritizes Glacies
let autopilotFuelDetour = false; // true while the autopilot is detouring to Glacies
let autopilotEarlyRefuel = false; // true while the autopilot heads to Glacies first
function autopilotTarget() {
  const glacies = planetState.find((p) => p.kind === 'fuel');
  if (input.autopilot && glacies && !glacies.mined) {
    if (ship.state.fuel >= FUEL_LOW) {
      // Early refuel leg: Glacies first, tanks still high, ship near origin.
      if (!autopilotEarlyRefuel) {
        autopilotEarlyRefuel = true;
        hud.log('Autopilot heading to Glacies first to refuel early.', 'gold');
        hud.toast('REFUEL FIRST — GLACIES');
      }
    } else if (!autopilotFuelDetour) {
      // Safety net: fuel already low — detour to Glacies.
      autopilotFuelDetour = true;
      hud.log(`Fuel low (${Math.ceil(ship.state.fuel)}) — autopilot detouring to Glacies to refuel.`, 'gold');
      hud.toast('LOW FUEL — REFUEL AT GLACIES');
    }
    return glacies;
  }
  autopilotFuelDetour = false;
  autopilotEarlyRefuel = false;
  return nearestUnsurveyedPlanet();
}

function toggleAutopilot() {
  if (state !== 'flying') return;
  input.autopilot = !input.autopilot;
  document.getElementById('autoBtn').classList.toggle('on', input.autopilot);
  if (input.autopilot) {
    const t = autopilotTarget();
    hud.toast(t ? `AUTOPILOT ON — steering to ${t.name}` : 'AUTOPILOT ON — all planets surveyed');
    hud.log(t ? `Autopilot engaged — steering to ${t.name}.` : 'Autopilot engaged — all planets surveyed.');
  } else {
    hud.toast('AUTOPILOT OFF');
  }
}

// ---- input: keyboard + mouse ----
const keys = {};
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys[e.code] = true;
  syncKeys();
  if (e.code === 'Enter' || e.code === 'Space') {
    if (state === 'menu') launch();
  }
  if (e.code === 'KeyR' && state !== 'menu') { launch(); }
  if (e.code === 'KeyP' && state === 'flying') { setPaused(!paused); }
  if (e.code === 'KeyT') { toggleAutopilot(); }
  if (e.code === 'KeyE') { doScan(); }
  if (e.code === 'KeyF') { startMining(); }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; syncKeys(); });
function syncKeys() {
  input.thrust = !!(keys.KeyW || keys.ArrowUp) || touch.thrust;
  input.left = !!(keys.KeyA || keys.ArrowLeft) || touch.left;
  input.right = !!(keys.KeyD || keys.ArrowRight) || touch.right;
  // S / Down brakes: cut thrust.
  if (keys.KeyS || keys.ArrowDown || touch.brake) input.thrust = false;
}

let dragging = false;
let lastX = 0;
canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; });
window.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  camOrbit += (e.clientX - lastX) * 0.005;
  lastX = e.clientX;
});
window.addEventListener('pointerup', () => { dragging = false; });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  camDist = Math.max(10, Math.min(28, camDist + Math.sign(e.deltaY) * 2));
}, { passive: false });

document.getElementById('launchBtn').addEventListener('click', launch);
document.getElementById('againBtn').addEventListener('click', launch);
document.getElementById('retryBtn').addEventListener('click', launch);

// ---- touch controls: virtual joystick + SCAN / MINE / AUTO buttons ----
const touch = { thrust: false, left: false, right: false, brake: false, active: false, id: null };
// M4 control scheme: joystick (default) or 4-way D-pad, persisted so the
// choice survives reloads. ?control=dpad overrides for testing/shots.
const CONTROL_KEY = 'astral-control';
let controlScheme = 'joystick';
try {
  const saved = window.localStorage.getItem(CONTROL_KEY);
  if (saved === 'dpad' || saved === 'joystick') controlScheme = saved;
} catch { /* storage unavailable (e.g. file://) — fall back to joystick */ }
if (params.get('control') === 'dpad' || params.get('control') === 'joystick') {
  controlScheme = params.get('control');
}
function applyControlScheme(scheme) {
  controlScheme = scheme === 'dpad' ? 'dpad' : 'joystick';
  document.body.classList.toggle('dpad', controlScheme === 'dpad');
  const btn = document.getElementById('controlToggle');
  if (btn) btn.textContent = controlScheme === 'dpad' ? 'KONTROL: PANAH (D-PAD)' : 'KONTROL: JOYSTICK';
  try { window.localStorage.setItem(CONTROL_KEY, controlScheme); } catch { /* ignore */ }
}
document.getElementById('controlToggle').addEventListener('click', (e) => {
  e.stopPropagation();
  applyControlScheme(controlScheme === 'dpad' ? 'joystick' : 'dpad');
});
applyControlScheme(controlScheme);

// ---- M4 cross-device settings: touch override, graphics, fullscreen ----
// Touch controls: auto (coarse pointers only) / show (always) / hide (never).
let touchMode = 'auto';
try {
  const savedTouch = window.localStorage.getItem('astral-touch');
  if (savedTouch === 'show' || savedTouch === 'hide') touchMode = savedTouch;
} catch { /* ignore */ }
function applyTouchMode(mode) {
  touchMode = mode;
  document.body.classList.toggle('force-touch', mode === 'show');
  document.body.classList.toggle('hide-touch', mode === 'hide');
  const btn = document.getElementById('touchToggle');
  if (btn) btn.textContent = 'KONTROL SENTUH: ' + (mode === 'show' ? 'TAMPIL' : mode === 'hide' ? 'SEMBUNYI' : 'OTOMATIS');
  try { window.localStorage.setItem('astral-touch', mode); } catch { /* ignore */ }
}
document.getElementById('touchToggle').addEventListener('click', (e) => {
  e.stopPropagation();
  applyTouchMode(touchMode === 'auto' ? 'show' : touchMode === 'show' ? 'hide' : 'auto');
});
applyTouchMode(touchMode);

// Graphics: Medium (full visuals, 60 fps cap) / Low (no nebulae, pixelRatio 1, 30 fps cap).
let graphics = 'medium';
try {
  const savedGfx = window.localStorage.getItem('astral-graphics');
  if (savedGfx === 'low' || savedGfx === 'medium') graphics = savedGfx;
} catch { /* ignore */ }
function applyGraphics(mode) {
  graphics = mode === 'low' ? 'low' : 'medium';
  if (graphics === 'low') {
    renderScale = 0.75; // Low renders at 3/4 resolution + no nebulae + 30 fps cap
    world.nebulae.forEach((m) => { m.visible = false; });
    fpsCap = 30;
  } else {
    renderScale = 1;
    world.nebulae.forEach((m) => { m.visible = true; });
    fpsCap = 60;
  }
  applyRenderScale();
  const btn = document.getElementById('graphicsToggle');
  if (btn) btn.textContent = 'GRAFIS: ' + (graphics === 'low' ? 'RENDAH' : 'MEDIUM');
  try { window.localStorage.setItem('astral-graphics', graphics); } catch { /* ignore */ }
}
document.getElementById('graphicsToggle').addEventListener('click', (e) => {
  e.stopPropagation();
  applyGraphics(graphics === 'low' ? 'medium' : 'low');
});
applyGraphics(graphics);

document.getElementById('fullscreenBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  try {
    if (document.fullscreenElement) {
      const p = document.exitFullscreen();
      if (p && p.catch) p.catch(() => { /* fullscreen unavailable — ignore */ });
    } else {
      const p = document.documentElement.requestFullscreen();
      if (p && p.catch) p.catch(() => { /* fullscreen unavailable — ignore */ });
    }
  } catch { /* fullscreen unavailable — ignore */ }
});

// ---- M4 auto-save: snapshot progress on every change + when backgrounded ----
const SAVE_KEY = 'astral-save';
function loadSave() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
function saveProgress() {
  if (state !== 'flying' && state !== 'won') return;
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify({
      ore: ship.state.ore, credits: ship.state.credits, fuel: ship.state.fuel,
      surveyed: ship.state.surveyed,
      surveyedNames: planetState.filter((p) => p.surveyed).map((p) => p.name),
      scannedNames: planetState.filter((p) => p.scanned).map((p) => p.name),
      minedNames: planetState.filter((p) => p.mined).map((p) => p.name),
      anomalyNames: anomalyState.filter((a) => a.scanned).map((a) => a.name),
      at: Date.now(),
    }));
  } catch { /* ignore */ }
}
function clearSave() { try { window.localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ } }
function refreshContinueBtn() {
  const btn = document.getElementById('continueBtn');
  const s = loadSave();
  if (!btn) return;
  if (s && state === 'menu' && (s.surveyed > 0 || s.credits > 0)) {
    btn.textContent = `LANJUTKAN MISI — ${s.surveyed}/6 PLANET · ${s.credits} CR`;
    btn.classList.remove('hidden');
  } else {
    btn.classList.add('hidden');
  }
}
function continueSaved() {
  const s = loadSave();
  if (!s) return;
  resetFlight();
  ship.state.ore = s.ore || 0;
  ship.state.credits = s.credits || 0;
  ship.state.fuel = Math.max(1, Math.min(100, s.fuel ?? 100));
  ship.state.surveyed = s.surveyed || 0;
  for (const p of planetState) {
    p.surveyed = (s.surveyedNames || []).includes(p.name);
    p.scanned = (s.scannedNames || []).includes(p.name);
    p.mined = (s.minedNames || []).includes(p.name);
    p.approached = p.surveyed;
  }
  for (const a of anomalyState) a.scanned = (s.anomalyNames || []).includes(a.name);
  hud.setOre(ship.state.ore);
  hud.setCredits(ship.state.credits);
  hud.setFuel(ship.state.fuel);
  hud.setMission(ship.state.surveyed, ship.state.credits);
  state = 'flying';
  hud.hideStart();
  hud.log(`Misi dilanjutkan — ${ship.state.surveyed}/6 planet, ${ship.state.credits} CR.`);
  hud.announce('Mission resumed.');
  document.getElementById('continueBtn').classList.add('hidden');
}
document.getElementById('continueBtn').addEventListener('click', continueSaved);

// ---- M4 auto-pause: tab switch / app switch / phone call / P key ----
function setPaused(v) {
  if (state !== 'flying') { paused = false; return; }
  paused = v;
  document.getElementById('pauseOverlay').classList.toggle('hidden', !v);
  if (v) { saveProgress(); hud.toast('JEDA OTOMATIS — progres tersimpan'); }
}
document.getElementById('resumeBtn').addEventListener('click', () => setPaused(false));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) setPaused(true);
});
window.addEventListener('blur', () => setPaused(true));
if (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) {
  document.body.classList.add('touch');
}
const stick = document.getElementById('stick');
const knob = document.getElementById('stickKnob');
function stickVector(e) {
  const r = stick.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  let dx = (e.clientX - cx) / (r.width / 2);
  let dy = (e.clientY - cy) / (r.height / 2);
  const len = Math.hypot(dx, dy);
  if (len > 1) { dx /= len; dy /= len; }
  return { dx, dy };
}
function applyStick(v) {
  touch.thrust = v.dy < -0.25;
  touch.left = v.dx < -0.3;
  touch.right = v.dx > 0.3;
  knob.style.transform = `translate(${v.dx * 34}px, ${v.dy * 34}px)`;
  syncKeys();
}
stick.addEventListener('pointerdown', (e) => {
  touch.active = true;
  touch.id = e.pointerId;
  try { stick.setPointerCapture(e.pointerId); } catch { /* synthetic/edge pointers */ }
  applyStick(stickVector(e));
});
stick.addEventListener('pointermove', (e) => {
  if (!touch.active || e.pointerId !== touch.id) return;
  applyStick(stickVector(e));
});
function endStick(e) {
  if (e.pointerId !== touch.id) return;
  touch.active = false;
  touch.id = null;
  touch.thrust = false;
  touch.left = false;
  touch.right = false;
  touch.brake = false;
  knob.style.transform = 'translate(0, 0)';
  syncKeys();
}
stick.addEventListener('pointerup', endStick);
stick.addEventListener('pointercancel', endStick);
// M4 D-pad: press-and-hold arrows drive exactly like the joystick
// (up = thrust, down = brake, left/right = steer).
function bindPad(id, on, off) {
  const btn = document.getElementById(id);
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { btn.setPointerCapture(e.pointerId); } catch { /* synthetic/edge pointers */ }
    btn.classList.add('held');
    on();
  });
  const release = (e) => {
    btn.classList.remove('held');
    off();
  };
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', release);
}
bindPad('padUp', () => { touch.thrust = true; syncKeys(); }, () => { touch.thrust = false; syncKeys(); });
bindPad('padDown', () => { touch.brake = true; syncKeys(); }, () => { touch.brake = false; syncKeys(); });
bindPad('padLeft', () => { touch.left = true; syncKeys(); }, () => { touch.left = false; syncKeys(); });
bindPad('padRight', () => { touch.right = true; syncKeys(); }, () => { touch.right = false; syncKeys(); });
document.getElementById('scanBtn').addEventListener('click', doScan);
document.getElementById('mineBtn').addEventListener('click', startMining);
document.getElementById('autoBtn').addEventListener('click', toggleAutopilot);

window.addEventListener('resize', () => {
  fitCamera(); // M4: FOV + chase distance adapt to narrow/short screens
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- deterministic screenshot states (?shot=start|play|end&seed=1) ----
function applyShot() {
  planetState = freshPlanetState();
  anomalyState = freshAnomalyState();
  hud.log('Sector charted — 6 planets, fuel 100. Awaiting launch.');
  if (shot === 'play') {
    // Mid-flight: off the Aurelia lane, facing Aurelia, log already telling
    // the story. Frozen pose: the ship holds still so the shot is deterministic.
    // M4: pose moved off-lane — the old (38,-38) pose put hazard #5
    // (spawned at ~(28,4,-26)) right in front of the chase camera.
    state = 'flying';
    frozen = true;
    hud.hideStart();
    ship.state.pos.set(46, 0, -28);
    ship.state.vel.set(0, 0, 0);
    ship.state.yaw = -0.322; // facing Aurelia from (46,-28)
    ship.state.fuel = 82;
    ship.state.credits = 10;
    ship.state.surveyed = 1;
    planetState[0].surveyed = true;
    planetState[0].scanned = true;
    ship.flame.visible = true;
    hud.setFuel(82);
    hud.setCredits(10);
    hud.setMission(1, 10);
    hud.log('Survey launched — scan 6 planets, earn 100 credits.');
    hud.log('Scanned Aurelia: ORE — yield 12 ORE. +5 CR survey data.', 'gold');
    hud.log('Planet Aurelia surveyed — +5 CR survey data.', 'gold');
  } else if (shot === 'end') {
    state = 'won';
    hud.hideStart();
    ship.state.pos.set(47, 0, -47);
    ship.state.yaw = -Math.PI / 4;
    ship.state.fuel = 71;
    ship.state.ore = 22;
    ship.state.credits = 112;
    ship.state.surveyed = 6;
    for (const p of planetState) { p.surveyed = true; p.scanned = true; p.mined = true; }
    hud.setFuel(71);
    hud.setOre(22);
    hud.setCredits(112);
    hud.setMission(6, 112);
    hud.log('Survey launched — scan 6 planets, earn 100 credits.');
    hud.log('Planet Aurelia surveyed — +5 CR survey data.', 'gold');
    hud.log('All 6 planets surveyed — 112 credits banked.', 'gold');
    hud.showEnd('ALL 6 PLANETS SURVEYED',
      'Mission complete: 6 of 6 planets charted, 112 credits earned, 22 ORE harvested. Fuel remaining: 71.');
  }
  // 'start' (or none): menu overlay stays up, ship parked at origin.
  refreshContinueBtn(); // M4: offer LANJUTKAN MISI when a snapshot exists
}
applyShot();

// Test/debug hook (used by the Playwright suite; harmless in play).
window.__astral = {
  get state() { return state; },
  get ship() { return ship.state; },
  get planets() { return planetState.map((p) => ({ name: p.name, surveyed: p.surveyed, scanned: p.scanned, mined: p.mined })); },
  get anomalies() { return anomalyState.map((a) => ({ name: a.name, scanned: a.scanned })); },
  get hazards() { return world.hazards.map((h) => ({ x: h.mesh.position.x, y: h.mesh.position.y, z: h.mesh.position.z, radius: h.radius })); },
  get mining() { return mining ? { planet: mining.planet.name, t: mining.t } : null; },
  get fxAlive() { return fx.alive; },
  get controlScheme() { return controlScheme; },
  setControlScheme: applyControlScheme,
  get paused() { return paused; },
  pause: () => setPaused(true),
  resume: () => setPaused(false),
  get renders() { return renderCount; },
  get renderScale() { return renderScale; },
  get graphics() { return graphics; },
  setGraphics: applyGraphics,
  saveProgress,
  launch, scan: doScan, mine: startMining, toggleAutopilot,
};

// ---- main loop ----
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const nowMs = performance.now();

  if (state === 'flying' && !frozen && !paused) { // M4: auto-pause freezes sim
    const target = autopilotTarget();
    const targetPos = target ? target.position : null;
    const events = stepShip(ship, input, dt, targetPos);
    if (ship.state.thrusting) fx.thrust(ship.state.pos, ship.state.yaw, dt); // M4 trail

    // Mining channel: hold position, tick progress, cancel if out of range.
    if (mining) {
      ship.state.vel.multiplyScalar(Math.max(0, 1 - 2.5 * dt));
      fx.miningSparks(ship.state.pos, mining.planet.position, dt); // M4 sparks
      const d = ship.state.pos.distanceTo(mining.planet.position);
      if (d > mining.planet.approach + MINE_RANGE_BONUS + 2) {
        cancelMining('drifted out of range');
      } else {
        mining.t += dt;
        hud.setMining(`MINING ${mining.planet.name} — ${mining.planet.resource}…`, mining.t / mining.dur);
        if (mining.t >= mining.dur) finishMining();
      }
    }

    // Survey: flying inside a planet's approach ring charts it (+5 CR).
    for (const p of planetState) {
      const d = ship.state.pos.distanceTo(p.position);
      if (!p.approached && d < p.approach + 14) {
        p.approached = true;
        hud.log(`Approaching ${p.name} — ${p.resource} signature detected.`);
        hud.toast(`APPROACHING ${p.name.toUpperCase()}`);
      }
      if (!p.surveyed && d < p.approach) {
        p.surveyed = true;
        ship.state.surveyed += 1;
        addCredits(5, 'survey');
        saveProgress(); // M4 auto-save
        hud.setMission(ship.state.surveyed, ship.state.credits);
        hud.log(`Planet ${p.name} surveyed — +5 CR survey data.`, 'gold');
        hud.toast(`${p.name.toUpperCase()} SURVEYED — +5 CR`);
        if (checkWin()) break;
        if (ship.state.surveyed >= MISSION.planets && ship.state.credits < MISSION.creditTarget) {
          hud.log(`All planets charted — earn ${MISSION.creditTarget - ship.state.credits} more credits to complete the mission.`, 'gold');
        }
      }
    }

    // Autopilot assists: auto-scan and auto-mine the target planet in range.
    if (input.autopilot && target && state === 'flying') {
      const d = ship.state.pos.distanceTo(target.position);
      if (d < target.approach + SCAN_RANGE_BONUS && !target.scanned) doScan();
      if (d < target.approach + MINE_RANGE_BONUS && !target.mined && !mining) startMining();
    }
    if (input.autopilot && !target && state === 'flying' && ship.state.surveyed >= MISSION.planets) {
      input.autopilot = false;
      document.getElementById('autoBtn').classList.remove('on');
      hud.toast('AUTOPILOT OFF — all planets surveyed');
    }

    // Asteroid hazard: collision costs fuel, shakes the camera, flashes red.
    const now = performance.now();
    world.hazards.forEach((h, i) => {
      if (state !== 'flying') return;
      const d = ship.state.pos.distanceTo(h.mesh.position);
      if (d < h.radius + 2.5) {
        if (now - (lastHitAt[i] || 0) < HIT_COOLDOWN_MS) return;
        lastHitAt[i] = now;
        ship.state.fuel = Math.max(0, ship.state.fuel - HIT_FUEL_COST);
        hud.setFuel(ship.state.fuel);
        hud.flash();
        fx.explosion(ship.state.pos); // M4: particle burst on impact
        camShake = 0.6; // M4: stronger shake with the burst
        const away = new THREE.Vector3().subVectors(ship.state.pos, h.mesh.position).setY(0).normalize();
        ship.state.vel.addScaledVector(away, 6);
        hud.log(`Asteroid impact! Hull holds — fuel -${HIT_FUEL_COST}.`, 'gold');
        hud.toast(`ASTEROID HIT — FUEL -${HIT_FUEL_COST}`);
        if (ship.state.fuel <= 0) fail('An asteroid strike drained the last of the fuel.');
      }
    });

    if (events.includes('fuel-empty') && ship.state.fuel <= 0) { fail(); }
    hud.setFuel(ship.state.fuel);
  }
  syncShip(ship);
  if (!paused) {
    fx.update(dt); // M4: advance particles + scan rings every frame
    // M4: planets turn slowly so the textured surface reads as a living world.
    world.planets.forEach((g, i) => { g.rotation.y += dt * (0.015 + i * 0.004); });
    world.belt.rotation.y += dt * 0.004;
    stepHazards(world, dt);
  }

  // Chase camera: behind the ship, mouse orbit + wheel zoom, smoothed.
  const yaw = ship.state.yaw + camOrbit;
  const behind = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const target = ship.state.pos.clone()
    .addScaledVector(behind, camDist)
    .add(new THREE.Vector3(0, 7.5, 0));
  camPos.lerp(target, 1 - Math.pow(0.001, dt));
  camera.position.copy(camPos);
  if (camShake > 0) {
    camShake -= dt;
    camera.position.x += (Math.random() - 0.5) * 0.9;
    camera.position.y += (Math.random() - 0.5) * 0.9;
  }
  const fwd = new THREE.Vector3(-Math.sin(ship.state.yaw), 0, -Math.cos(ship.state.yaw));
  const look = ship.state.pos.clone().addScaledVector(fwd, 7);
  if (state === 'menu') {
    // Title screen: shift the aim point right so the ship sits left of the
    // title block instead of hiding behind the LAUNCH button.
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
    look.addScaledVector(right, 9);
  }
  camera.lookAt(look);

  // M4: FPS cap (60 Medium / 30 Low) — skip render on frames inside the cap
  // interval; the sim still advances every rAF so physics stays smooth.
  if (nowMs - lastRenderAt >= 1000 / fpsCap - 1) {
    renderer.render(scene, camera);
    renderCount++;
    lastRenderAt = nowMs;
  }
  if (!booted) { // first frame rendered -> hide the loading bar
    booted = true;
    document.getElementById('loadingBar').style.width = '100%';
    window.setTimeout(() => document.getElementById('loading').classList.add('hidden'), 350);
  }
}
animate();
