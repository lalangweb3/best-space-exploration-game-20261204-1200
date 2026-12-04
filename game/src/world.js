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

// ---- M4 procedural textures (canvas-generated, zero network) ----
function planetTexture(baseHex, capHex, rng) {
  // 256x128 equirect surface: base colour + darker/lighter noise blotches
  // + soft horizontal bands, so each planet reads as terrain, not flat paint.
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = baseHex;
  g.fillRect(0, 0, 256, 128);
  const base = new THREE.Color(baseHex);
  for (let i = 0; i < 260; i++) {
    const x = rng() * 256, y = rng() * 128, r = 3 + rng() * 16;
    const cc = base.clone();
    if (rng() < 0.5) cc.multiplyScalar(0.55 + rng() * 0.25); else cc.lerp(new THREE.Color(capHex), 0.25 + rng() * 0.4);
    g.fillStyle = `rgba(${(cc.r * 255) | 0},${(cc.g * 255) | 0},${(cc.b * 255) | 0},${0.25 + rng() * 0.45})`;
    g.beginPath(); g.ellipse(x, y, r, r * (0.4 + rng() * 0.6), rng() * Math.PI, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 7; i++) { // soft latitude bands
    const y = rng() * 128, h = 4 + rng() * 10;
    g.fillStyle = `rgba(255,255,255,${0.04 + rng() * 0.05})`;
    g.fillRect(0, y, 256, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function ringTexture(rng) {
  // Radial gold gradient on a square canvas: RingGeometry UVs are planar,
  // so a radial gradient maps to a true radial fade on the ring.
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 52, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,196,77,0)');
  grad.addColorStop(0.35, 'rgba(255,196,77,0.95)');
  grad.addColorStop(0.6, 'rgba(255,170,60,0.55)');
  grad.addColorStop(0.85, 'rgba(255,220,140,0.7)');
  grad.addColorStop(1, 'rgba(255,196,77,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function glowTexture() {
  // Soft radial dot, reused for the sun glow sprite and engine glow.
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.5)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
export { glowTexture };

function nebulaTexture(rng, hue) {
  // One soft cloudy blob; 5 of them at different hues make the backdrop.
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const x = 50 + rng() * 156, y = 50 + rng() * 156, r = 18 + rng() * 46;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `hsla(${hue + (rng() - 0.5) * 36}, 70%, 55%, 0.10)`);
    grad.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  return new THREE.CanvasTexture(c);
}

export function buildWorld(scene, seed) {
  const rng = mulberry32(seed);

  // M4 starfield: three layers so stars vary in size + hue (white / warm gold /
  // cyan / faint pink) instead of one flat tone.
  function starLayer(count, size, rMin, rMax) {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const palette = [0xffffff, 0xffd9a0, 0xcfe6ff, 0x9ff3ff, 0xffc4dd].map((h) => new THREE.Color(h));
    for (let i = 0; i < count; i++) {
      const r = rMin + rng() * (rMax - rMin);
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = Math.abs(r * Math.cos(phi)) * (rng() < 0.5 ? -1 : 1) * 0.6;
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const c = palette[(rng() * palette.length) | 0];
      const b = 0.45 + rng() * 0.55;
      col[i * 3] = c.r * b; col[i * 3 + 1] = c.g * b; col[i * 3 + 2] = c.b * b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    scene.add(new THREE.Points(geo, new THREE.PointsMaterial({
      size, vertexColors: true, sizeAttenuation: false, fog: false,
    })));
  }
  starLayer(1200, 1.3, 420, 680); // faint far stars
  starLayer(260, 2.3, 400, 620);  // mid stars
  starLayer(70, 3.4, 380, 560);   // few bright stars

  // M4 nebulae: 5 huge faint additive blobs far behind the play area.
  const nebulae = [];
  const nebulaHues = [210, 265, 190, 45, 300]; // blue, violet, teal, gold, magenta
  const nebulaGeo = new THREE.PlaneGeometry(280, 280);
  nebulaHues.forEach((hue, i) => {
    const mat = new THREE.MeshBasicMaterial({
      map: nebulaTexture(rng, hue), transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    const m = new THREE.Mesh(nebulaGeo, mat);
    const a = (i / nebulaHues.length) * Math.PI * 2 + 0.5;
    m.position.set(Math.cos(a) * 330, (rng() - 0.5) * 120, Math.sin(a) * 330 - 40);
    m.lookAt(0, 0, 0);
    scene.add(m);
    nebulae.push(m);
  });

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

  // Planets: textured globe (procedural noise surface) + polar cap +
  // additive atmosphere glow + (some) gradient gold ring + faint approach ring
  // that shows exactly how close the ship must fly to survey it.
  const planetGroups = PLANETS.map((p) => {
    const group = new THREE.Group();
    group.position.copy(p.position);
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(p.radius, 48, 48),
      new THREE.MeshStandardMaterial({
        map: planetTexture(`#${p.color.toString(16).padStart(6, '0')}`, `#${p.capColor.toString(16).padStart(6, '0')}`, rng),
        roughness: 0.85, metalness: 0.05,
      }),
    );
    group.add(globe);
    // M4 atmosphere: faint additive shell in the planet's cap colour.
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(p.radius * 1.18, 32, 32),
      new THREE.MeshBasicMaterial({
        color: p.capColor, transparent: true, opacity: 0.10,
        blending: THREE.AdditiveBlending, side: THREE.BackSide, depthWrite: false,
      }),
    );
    group.add(atmo);
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(p.radius * 0.995, 48, 24, 0, Math.PI * 2, 0, 0.55),
      new THREE.MeshStandardMaterial({ color: p.capColor, roughness: 0.9 }),
    );
    group.add(cap);
    if (p.ring) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(p.radius * 1.25, p.radius * 1.55, 64),
        new THREE.MeshBasicMaterial({
          map: ringTexture(rng), transparent: true, opacity: 0.85,
          side: THREE.DoubleSide, depthWrite: false,
        }),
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

  return { planets: planetGroups, anomalies: anomalyGroups, hazards, belt, sun, nebulae };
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
