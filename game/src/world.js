// World: one star sector — starfield, sun, planet Aurelia, asteroid belt backdrop.
import * as THREE from 'three';
import { mulberry32 } from './random.js';

export const PLANET = {
  name: 'Aurelia',
  position: new THREE.Vector3(55, 0, -55),
  radius: 9,
  approach: 16, // reach this distance from the centre and the planet counts as surveyed
  ore: 12,
};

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

  // Planet Aurelia: teal-green world with a gold ring and a faint approach ring
  // that shows exactly how close the ship must fly to survey it.
  const planet = new THREE.Group();
  planet.position.copy(PLANET.position);
  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(PLANET.radius, 48, 48),
    new THREE.MeshStandardMaterial({ color: 0x2fae8f, roughness: 0.85, metalness: 0.05 }),
  );
  planet.add(globe);
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(PLANET.radius * 0.995, 48, 24, 0, Math.PI * 2, 0, 0.55),
    new THREE.MeshStandardMaterial({ color: 0xdff5ec, roughness: 0.9 }),
  );
  planet.add(cap);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(PLANET.radius * 1.25, PLANET.radius * 1.55, 64),
    new THREE.MeshBasicMaterial({ color: 0xffc44d, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
  );
  ring.rotation.x = Math.PI / 2.4;
  planet.add(ring);
  const approachRing = new THREE.Mesh(
    new THREE.RingGeometry(PLANET.approach - 0.25, PLANET.approach + 0.25, 96),
    new THREE.MeshBasicMaterial({ color: 0xffc44d, transparent: true, opacity: 0.28, side: THREE.DoubleSide }),
  );
  approachRing.rotation.x = Math.PI / 2;
  planet.add(approachRing);
  scene.add(planet);

  // Asteroid belt: grey dodecahedrons far off the flight lane, slow drift.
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

  return { planet, belt, sun };
}
