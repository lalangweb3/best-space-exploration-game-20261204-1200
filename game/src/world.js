// World (M2): one star sector — starfield, sun, 6 planets, 3 anomalies,
// a drifting hazard asteroid field plus the far decorative belt.
import * as THREE from 'three';
import { mulberry32 } from './random.js';

// Six planets: name, position, radius, approach distance, resource + yield.
// Mining yields: ore planets add ORE, Glacies refuels, the rest pay credits.
export const PLANETS = [
  { name: 'Aurelia', kind: 'ore',   resource: 'ORE',          yield: 12, unit: 'ORE',
    position: new THREE.Vector3(55, 0, -55), radius: 9,   approach: 16,
    color: 0x2fae8f, capColor: 0xdff5ec, ring: true },
  { name: 'Ferrum',  kind: 'ore',   resource: 'IRON ORE',     yield: 10, unit: 'ORE',
    position: new THREE.Vector3(-70, 0, -40), radius: 7,   approach: 14,
    color: 0xb4552d, capColor: 0xe8a06a, ring: false },
  { name: 'Glacies', kind: 'fuel',  resource: 'ICE FUEL',     yield: 30, unit: 'FUEL',
    position: new THREE.Vector3(-20, 0, 90), radius: 8,   approach: 15,
    color: 0x9fd4e8, capColor: 0xffffff, ring: false },
  { name: 'Viridis', kind: 'credit', resource: 'BIO-CRYSTAL', yield: 15, unit: 'CR',
    position: new THREE.Vector3(95, 0, -10), radius: 6.5, approach: 13,
    color: 0x39c26a, capColor: 0xbff5cf, ring: false },
  { name: 'Aurum',   kind: 'credit', resource: 'GOLD',        yield: 20, unit: 'CR',
    position: new THREE.Vector3(-90, 0, 30), radius: 7.5, approach: 14,
    color: 0xd9a520, capColor: 0xffe9a8, ring: true },
  { name: 'Umbra',   kind: 'credit', resource: 'DARK MATTER', yield: 30, unit: 'CR',
    position: new THREE.Vector3(10, 0, -95), radius: 5.5, approach: 12,
    color: 0x6a4fd0, capColor: 0xc9b8ff, ring: false },
];
export const PLANET = PLANETS[0]; // M1 compat: the first planet is Aurelia.

// Scannable anomalies: bonus credits when scanned in range.
export const ANOMALIES = [
  { name: 'Derelict Freighter', kind: 'wreck',   bonus: 10,
    position: new THREE.Vector3(-40, 0, 10), scanRange: 20 },
  { name: 'Mysterious Signal',  kind: 'signal', bonus: 10,
    position: new THREE.Vector3(30, 0, 75),  scanRange: 20 },
  { name: 'Ancient Beacon',     kind: 'beacon', bonus: 10,
    position: new THREE.Vector3(85, 0, 45),  scanRange: 20 },
];

export const MISSION = { planets: 6, creditTarget: 100 };

export function buildWorld(scene, seed) {
  const rng = mulberry32(seed);

  // Deep-space backdrop: 1,400 stars on a far shell, two tones (white / warm).
  const starCount = 1400;
  const pos = new Float32Array(starCount * 3);
  const col = new Float32Array(starCount * 3);
  const warm = new THREE.Color(0xffd9a0);
  const cool = new THREE.Color(0xcfe6ff);
  for (let i = 0; i < starCount; i++) {
    const r = 420 + rng() * 260;
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = Math.abs(r * Math.cos(phi)) * (rng() < 0.5 ? -1 : 1) * 0.6;
    pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    const c = rng() < 0.25 ? warm : cool;
    const b = 0.5 + rng() * 0.5;
    col[i * 3] = c.r * b; col[i * 3 + 1] = c.g * b; col[i * 3 + 2] = c.b * b;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    size: 1.6, vertexColors: true, sizeAttenuation: false, fog: false,
  }));
  scene.add(stars);

  // Sun: bright core + light that warms the whole sector.
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(14, 32, 32),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8 }),
  );
  sun.position.set(-130, 55, -190);
  scene.add(sun);
  const sunGlow = new THREE.Mesh(
    new THREE.SphereGeometry(17, 32, 32),
    new THREE.MeshBasicMaterial({ color: 0xffb84d, transparent: true, opacity: 0.22 }),
  );
  sunGlow.position.copy(sun.position);
  scene.add(sunGlow);
  const sunLight = new THREE.PointLight(0xfff1c4, 2.4, 0, 0);
  sunLight.position.copy(sun.position);
  scene.add(sunLight);
  scene.add(new THREE.AmbientLight(0x33507a, 0.85));
  const dirLight = new THREE.DirectionalLight(0xbfd9ff, 1.0);
  dirLight.position.set(-60, 80, -40);
  scene.add(dirLight);

  // Planets: coloured globe + polar cap + (some) gold ring + faint approach ring
  // that shows exactly how close the ship must fly to survey it.
  const planetGroups = PLANETS.map((p) => {
    const group = new THREE.Group();
    group.position.copy(p.position);
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(p.radius, 48, 48),
      new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.85, metalness: 0.05 }),
    );
    group.add(globe);
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(p.radius * 0.995, 48, 24, 0, Math.PI * 2, 0, 0.55),
      new THREE.MeshStandardMaterial({ color: p.capColor, roughness: 0.9 }),
    );
    group.add(cap);
    if (p.ring) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(p.radius * 1.25, p.radius * 1.55, 64),
        new THREE.MeshBasicMaterial({ color: 0xffc44d, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
      );
      ring.rotation.x = Math.PI / 2.4;
      group.add(ring);
    }
    const approachRing = new THREE.Mesh(
      new THREE.RingGeometry(p.approach - 0.25, p.approach + 0.25, 96),
      new THREE.MeshBasicMaterial({ color: 0xffc44d, transparent: true, opacity: 0.28, side: THREE.DoubleSide }),
    );
    approachRing.rotation.x = Math.PI / 2;
    group.add(approachRing);
    scene.add(group);
    return group;
  });

  // Anomalies: pulsing octahedron beacons (cyan wreck / magenta signal /
  // gold beacon) with a faint scan ring so they read as points of interest.
  const anomalyGroups = ANOMALIES.map((a, i) => {
    const group = new THREE.Group();
    group.position.copy(a.position);
    const tint = [0x5eeaff, 0xff7ad9, 0xffc44d][i];
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.6, 0),
      new THREE.MeshBasicMaterial({ color: tint }),
    );
    group.add(core);
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(2.4, 16, 16),
      new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.18 }),
    );
    group.add(halo);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(a.scanRange - 0.3, a.scanRange + 0.3, 96),
      new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.16, side: THREE.DoubleSide }),
    );
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
    scene.add(group);
    return { group, core, halo, tint };
  });

  // Hazard asteroids: 14 rocks drifting through the flight lanes. They move,
  // so the pilot must watch and dodge them; a hit costs fuel and shakes the ship.
  const hazardGeo = new THREE.DodecahedronGeometry(1, 0);
  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0x9aa0ad, roughness: 0.95, metalness: 0.05,
    emissive: 0x531111, emissiveIntensity: 0.55,
  });
  const hazards = [];
  for (let i = 0; i < 14; i++) {
    const rock = new THREE.Mesh(hazardGeo, hazardMat);
    // Keep the spawn lane (origin -> Aurelia) clear so the opening flight is fair.
    let x, z;
    do {
      x = (rng() - 0.5) * 200;
      z = (rng() - 0.5) * 200;
    } while (Math.abs(x - z) < 18 && x > -10 && x < 70 && z > -70 && z < 10);
    const s = 1.6 + rng() * 1.8;
    rock.scale.set(s, s * (0.6 + rng() * 0.8), s);
    rock.position.set(x, (rng() - 0.5) * 10, z);
    rock.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    scene.add(rock);
    const vel = new THREE.Vector3((rng() - 0.5) * 2.4, 0, (rng() - 0.5) * 2.4);
    hazards.push({
      mesh: rock,
      radius: s * 1.4,
      vel,
      spin: new THREE.Vector3((rng() - 0.5) * 0.6, (rng() - 0.5) * 0.6, (rng() - 0.5) * 0.6),
      // M3: snapshot the spawn state so a restart truly resets the field.
      home: { pos: rock.position.clone(), vel: vel.clone(), rot: rock.rotation.clone() },
    });
  }

  // Far asteroid belt: grey dodecahedrons off the flight lane, slow drift.
  const belt = new THREE.Group();
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x707682, roughness: 1 });
  for (let i = 0; i < 42; i++) {
    const rock = new THREE.Mesh(rockGeo, rockMat);
    const angle = rng() * Math.PI * 2;
    const radius = 110 + rng() * 55;
    rock.position.set(Math.cos(angle) * radius, (rng() - 0.5) * 22, Math.sin(angle) * radius - 30);
    const s = 1.2 + rng() * 2.6;
    rock.scale.set(s, s * (0.6 + rng() * 0.8), s);
    rock.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    belt.add(rock);
  }
  scene.add(belt);

  return { planets: planetGroups, anomalies: anomalyGroups, hazards, belt, sun };
}

// M3: restore every hazard asteroid to its spawn position/velocity.
export function resetHazards(world) {
  for (const h of world.hazards) {
    h.mesh.position.copy(h.home.pos);
    h.vel.copy(h.home.vel);
    h.mesh.rotation.copy(h.home.rot);
  }
}

// Drift the hazard asteroids one frame; bounce off the sector bounds.
export function stepHazards(world, dt) {
  for (const h of world.hazards) {
    h.mesh.position.addScaledVector(h.vel, dt);
    h.mesh.rotation.x += h.spin.x * dt;
    h.mesh.rotation.y += h.spin.y * dt;
    h.mesh.rotation.z += h.spin.z * dt;
    if (Math.abs(h.mesh.position.x) > 110) h.vel.x *= -1;
    if (Math.abs(h.mesh.position.z) > 110) h.vel.z *= -1;
  }
  for (const a of world.anomalies) {
    a.core.rotation.y += dt * 0.8;
    const pulse = 0.14 + 0.07 * Math.sin(performance.now() / 350);
    a.halo.material.opacity = pulse;
  }
}
