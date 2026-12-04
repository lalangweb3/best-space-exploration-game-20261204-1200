// Ship: defined survey vessel (dark slate hull, cyan canopy + stripes,
// gold wingtip lights, twin side engines, cyan engine glow) plus its flight
// model — thrust, steering, drag, fuel burn — in the XZ plane.
import * as THREE from 'three';
import { glowTexture } from './world.js';

export const SHIP = {
  start: new THREE.Vector3(0, 0, 0),
  startYaw: -Math.PI / 4, // facing toward Aurelia at (55, -55)
  maxSpeed: 15,
  accel: 11,
  turnRate: 1.9,
  thrustFuelPerSec: 1.5,
  idleFuelPerSec: 0.12, // life support sips fuel even while coasting
};

export function buildShip(scene) {
  const ship = new THREE.Group();
  // M4 palette: dark slate hull + cyan canopy/stripes + gold lights — matches
  // the dark + cyan/gold HUD and planet palette.
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x2b3644, roughness: 0.45, metalness: 0.65 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.6, metalness: 0.5 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x19c2d8, roughness: 0.3, metalness: 0.3, emissive: 0x0a5a66, emissiveIntensity: 0.9,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x0e3a4d, roughness: 0.12, metalness: 0.25,
    emissive: 0x19c2d8, emissiveIntensity: 0.45,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xffc44d, roughness: 0.35, metalness: 0.4,
    emissive: 0xa86f00, emissiveIntensity: 0.8,
  });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 3.4), hullMat);
  ship.add(hull);
  // Cyan spine stripe so the ship reads at chase-cam distance.
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 3.0), accentMat);
  stripe.position.set(0, 0.44, 0.1);
  ship.add(stripe);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.7, 4), accentMat);
  nose.rotation.x = Math.PI / 2;
  nose.rotation.y = Math.PI / 4;
  nose.position.z = -2.5;
  ship.add(nose);
  // M4 cockpit canopy: glossy half-dome on the nose.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), canopyMat);
  canopy.scale.set(1, 0.62, 1.5);
  canopy.rotation.x = -Math.PI / 2.35;
  canopy.position.set(0, 0.38, -1.15);
  ship.add(canopy);
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 1.1), darkMat);
  wingL.position.set(-1.6, 0, 0.9);
  ship.add(wingL);
  const wingR = wingL.clone();
  wingR.position.x = 1.6;
  ship.add(wingR);
  // Gold wingtip lights.
  const tipGeo = new THREE.SphereGeometry(0.13, 8, 8);
  const tipL = new THREE.Mesh(tipGeo, goldMat);
  tipL.position.set(-2.8, 0, 0.9);
  ship.add(tipL);
  const tipR = new THREE.Mesh(tipGeo, goldMat);
  tipR.position.set(2.8, 0, 0.9);
  ship.add(tipR);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.1, 1.0), darkMat);
  fin.position.set(0, 0.7, 1.0);
  ship.add(fin);
  const engine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.55, 0.7, 16),
    new THREE.MeshStandardMaterial({ color: 0x222a33, roughness: 0.4, metalness: 0.7 }),
  );
  engine.rotation.x = Math.PI / 2;
  engine.position.z = 1.9;
  ship.add(engine);
  // Twin side engines for a wider, more defined rear.
  for (const sx of [-0.62, 0.62]) {
    const side = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.26, 0.55, 12),
      new THREE.MeshStandardMaterial({ color: 0x2a3442, roughness: 0.4, metalness: 0.7 }),
    );
    side.rotation.x = Math.PI / 2;
    side.position.set(sx, -0.1, 1.85);
    ship.add(side);
  }
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.34, 1.6, 12),
    new THREE.MeshBasicMaterial({ color: 0x5eeaff, transparent: true, opacity: 0.9 }),
  );
  flame.rotation.x = -Math.PI / 2;
  flame.position.z = 2.9;
  flame.visible = false;
  ship.add(flame);
  // Hot white core inside the cyan flame.
  const flameCore = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 1.0, 10),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }),
  );
  flameCore.rotation.x = -Math.PI / 2;
  flameCore.position.z = 2.8;
  flameCore.visible = false;
  ship.add(flameCore);
  // Additive engine glow sprite — pulses with thrust (see stepShip).
  const engineGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: 0x5eeaff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  engineGlow.scale.setScalar(3.2);
  engineGlow.position.z = 3.1;
  ship.add(engineGlow);
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffc44d }),
  );
  beacon.position.set(0, 0.55, -0.4);
  ship.add(beacon);

  ship.position.copy(SHIP.start);
  ship.rotation.y = SHIP.startYaw;
  ship.scale.setScalar(1.6); // ship must read clearly at chase-cam distance
  scene.add(ship);

  return {
    group: ship,
    flame,
    flameCore,
    engineGlow,
    state: {
      pos: SHIP.start.clone(),
      vel: new THREE.Vector3(),
      yaw: SHIP.startYaw,
      fuel: 100,
      ore: 0,
      credits: 0,
      surveyed: 0,
      thrusting: false,
    },
  };
}

// Steer the ship one frame. Returns events for the HUD/log to consume.
// targetPos: where the autopilot steers (nearest unsurveyed planet, or null).
export function stepShip(ship, input, dt, targetPos) {
  const s = ship.state;
  const events = [];
  const hasFuel = s.fuel > 0;

  let steer = 0;
  if (input.left) steer += 1;
  if (input.right) steer -= 1;
  let thrust = input.thrust && hasFuel;

  if (input.autopilot && hasFuel && targetPos) {
    // Autopilot: turn toward the target, thrust while roughly aligned.
    const toTarget = new THREE.Vector3().subVectors(targetPos, s.pos);
    toTarget.y = 0;
    const targetYaw = Math.atan2(-toTarget.x, -toTarget.z);
    let diff = targetYaw - s.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    steer = Math.abs(diff) > 0.05 ? Math.sign(diff) : 0;
    thrust = Math.abs(diff) < 0.6;
  }

  s.yaw += steer * SHIP.turnRate * dt;
  if (thrust) {
    const fwd = new THREE.Vector3(-Math.sin(s.yaw), 0, -Math.cos(s.yaw));
    s.vel.addScaledVector(fwd, SHIP.accel * dt);
    s.fuel = Math.max(0, s.fuel - SHIP.thrustFuelPerSec * dt);
    if (s.fuel <= 0) events.push('fuel-empty');
  }
  // Idle drain: life support sips fuel even while coasting.
  if (hasFuel) {
    s.fuel = Math.max(0, s.fuel - SHIP.idleFuelPerSec * dt);
    if (s.fuel <= 0) events.push('fuel-empty');
  }
  // Gentle drag so the ship settles instead of sliding forever.
  s.vel.multiplyScalar(Math.max(0, 1 - 0.45 * dt));
  if (s.vel.length() > SHIP.maxSpeed) s.vel.setLength(SHIP.maxSpeed);
  s.pos.addScaledVector(s.vel, dt);

  ship.flame.visible = thrust;
  ship.flame.scale.setScalar(0.8 + 0.35 * Math.abs(Math.sin(performance.now() / 90)));
  ship.flameCore.visible = thrust;
  ship.flameCore.scale.setScalar(0.8 + 0.35 * Math.abs(Math.sin(performance.now() / 90)));
  // M4 engine glow: bright while thrusting, faint idle ember otherwise.
  ship.engineGlow.material.opacity = thrust
    ? 0.55 + 0.25 * Math.abs(Math.sin(performance.now() / 90))
    : 0.12;
  ship.engineGlow.scale.setScalar(thrust ? 3.6 : 2.4);
  s.thrusting = thrust;
  return events;
}

// Keep the visible mesh on the simulated state. Called every frame, also for
// frozen/posed shots where stepShip does not run.
export function syncShip(ship) {
  ship.group.position.copy(ship.state.pos);
  ship.group.rotation.y = ship.state.yaw;
}
