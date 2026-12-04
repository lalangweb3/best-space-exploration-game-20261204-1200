// ASTRAL HARVEST (M1 greybox) — bootstrap, input, camera, game loop, shot states.
import * as THREE from 'three';
import { buildWorld, PLANET } from './world.js';
import { buildShip, stepShip, syncShip } from './ship.js';
import { createHud } from './hud.js';
import { pickSeed } from './random.js';

const params = new URLSearchParams(window.location.search);
const seed = pickSeed(params);
const shot = params.get('shot') || '';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04060e);
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 1200);

const world = buildWorld(scene, seed);
const ship = buildShip(scene);
const hud = createHud();

const input = { thrust: false, left: false, right: false, autopilot: false };
let state = 'menu'; // menu | flying | won | failed
let camOrbit = 0; // mouse-drag orbit offset around the ship
let camDist = 17;
let camPos = new THREE.Vector3(0, 8, 20);
let approached = false; // "Approaching Aurelia" logged once
let frozen = false; // ?shot=play holds the ship still for a deterministic shot
let clock = new THREE.Clock();

function resetFlight() {
  ship.state.pos.set(0, 0, 0);
  ship.state.vel.set(0, 0, 0);
  ship.state.yaw = -Math.PI / 4;
  ship.state.fuel = 100;
  ship.state.ore = 0;
  ship.state.surveyed = 0;
  camOrbit = 0;
  approached = false;
  hud.setOre(0);
  hud.setFuel(100);
  hud.setSurveyed(0);
  hud.hideEnd();
  hud.hideFail();
}

function launch() {
  resetFlight();
  state = 'flying';
  hud.hideStart();
  hud.log('Survey launched — heading for planet Aurelia.');
  hud.announce('Survey launched. Fly to planet Aurelia.');
}

function win() {
  state = 'won';
  ship.flame.visible = false;
  ship.state.ore += PLANET.ore;
  ship.state.surveyed = 1;
  hud.setOre(ship.state.ore);
  hud.setSurveyed(1);
  hud.log(`Planet ${PLANET.name} surveyed — +${PLANET.ore} ORE harvested.`, 'gold');
  hud.log('Survey log updated: 1 of 6 planets charted.', 'gold');
  hud.showEnd(`+${PLANET.ore} ORE harvested from ${PLANET.name}. Survey log updated: 1 of 6 planets charted. Fuel remaining: ${Math.ceil(ship.state.fuel)}.`);
  hud.announce(`Mission complete. Planet ${PLANET.name} surveyed, ${PLANET.ore} ore harvested.`);
}

function fail() {
  state = 'failed';
  ship.flame.visible = false;
  hud.log('Fuel exhausted — the ship drifts, Aurelia unreached.', 'gold');
  hud.showFail('Fuel ran out before Aurelia was reached. The sector keeps its secrets — for now.');
  hud.announce('Out of fuel. Press R to retry.');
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
  if (e.code === 'KeyT' && state === 'flying') {
    input.autopilot = !input.autopilot;
    hud.toast(input.autopilot ? 'AUTOPILOT ON — steering to Aurelia' : 'AUTOPILOT OFF');
    if (input.autopilot) hud.log('Autopilot engaged — steering to Aurelia.');
  }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; syncKeys(); });
function syncKeys() {
  input.thrust = !!(keys.KeyW || keys.ArrowUp || keys.KeyS || keys.ArrowDown);
  input.left = !!(keys.KeyA || keys.ArrowLeft);
  input.right = !!(keys.KeyD || keys.ArrowRight);
  // S / Down brakes: reverse thrust is handled as thrust with the ship's yaw;
  // forward thrust is the M1 core loop, so S simply cuts thrust here.
  if (keys.KeyS || keys.ArrowDown) input.thrust = false;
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

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- deterministic screenshot states (?shot=start|play|end&seed=1) ----
function applyShot() {
  hud.log('Sector charted — 6 planets, fuel 100. Awaiting launch.');
  if (shot === 'play') {
    // Mid-flight: close to Aurelia, thrusting, log already telling the story.
    // Frozen pose: the ship holds still so the shot is deterministic.
    state = 'flying';
    frozen = true;
    hud.hideStart();
    ship.state.pos.set(38, 0, -38);
    ship.state.vel.set(0, 0, 0);
    ship.state.yaw = -Math.PI / 4;
    ship.state.fuel = 82;
    ship.flame.visible = true;
    approached = true;
    hud.setFuel(82);
    hud.log('Survey launched — heading for planet Aurelia.');
    hud.log('Approaching Aurelia — ore signature strong, ring in range.');
  } else if (shot === 'end') {
    state = 'won';
    hud.hideStart();
    ship.state.pos.set(47, 0, -47);
    ship.state.yaw = -Math.PI / 4;
    ship.state.fuel = 71;
    ship.state.ore = PLANET.ore;
    ship.state.surveyed = 1;
    hud.setFuel(71);
    hud.setOre(PLANET.ore);
    hud.setSurveyed(1);
    hud.log('Survey launched — heading for planet Aurelia.');
    hud.log('Approaching Aurelia — ore signature strong, ring in range.');
    hud.log(`Planet ${PLANET.name} surveyed — +${PLANET.ore} ORE harvested.`, 'gold');
    hud.showEnd(`+${PLANET.ore} ORE harvested from ${PLANET.name}. Survey log updated: 1 of 6 planets charted. Fuel remaining: 71.`);
  }
  // 'start' (or none): menu overlay stays up, ship parked at origin.
}
applyShot();

// ---- main loop ----
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (state === 'flying' && !frozen) {
    const events = stepShip(ship, input, dt, PLANET.position);
    const dist = ship.state.pos.distanceTo(PLANET.position);
    if (!approached && dist < PLANET.approach + 14) {
      approached = true;
      hud.log('Approaching Aurelia — ore signature strong, ring in range.');
      hud.toast('APPROACHING AURELIA');
    }
    if (dist < PLANET.approach) { win(); }
    else if (events.includes('fuel-empty') && ship.state.fuel <= 0) { fail(); }
    hud.setFuel(ship.state.fuel);
  }
  syncShip(ship);

  // Chase camera: behind the ship, mouse orbit + wheel zoom, smoothed.
  const yaw = ship.state.yaw + camOrbit;
  const behind = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const target = ship.state.pos.clone()
    .addScaledVector(behind, camDist)
    .add(new THREE.Vector3(0, 7.5, 0));
  camPos.lerp(target, 1 - Math.pow(0.001, dt));
  camera.position.copy(camPos);
  const fwd = new THREE.Vector3(-Math.sin(ship.state.yaw), 0, -Math.cos(ship.state.yaw));
  const look = ship.state.pos.clone().addScaledVector(fwd, 7);
  if (state === 'menu') {
    // Title screen: shift the aim point right so the ship sits left of the
    // title block instead of hiding behind the LAUNCH button.
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
    look.addScaledVector(right, 9);
  }
  camera.lookAt(look);

  world.belt.rotation.y += dt * 0.004;
  renderer.render(scene, camera);
}
animate();
