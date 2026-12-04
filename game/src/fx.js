// FX (M4): pooled particle juice — thrust trail, mining sparks, asteroid
// explosion, scan pulse ring, mission-complete star burst. All procedural,
// zero network, one shared Points geometry/material reused every frame.
import * as THREE from 'three';

const MAX = 600; // hard particle cap — keeps low-end phones smooth

export function createFx(scene) {
  const pos = new Float32Array(MAX * 3);
  const col = new Float32Array(MAX * 3);
  const baseCol = new Float32Array(MAX * 3); // spawn colour, faded by life
  const vel = new Float32Array(MAX * 3);
  const life = new Float32Array(MAX); // seconds left (0 = dead)
  const maxLife = new Float32Array(MAX);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.9, vertexColors: true, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  let cursor = 0;
  let alive = 0;
  let thrustAcc = 0;
  let sparkAcc = 0;

  // Reused expanding rings (scan pulse) — 3 rings, never re-allocated.
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.96, 1, 64),
      new THREE.MeshBasicMaterial({
        color: 0x5eeaff, transparent: true, opacity: 0,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.visible = false;
    scene.add(ring);
    rings.push({ mesh: ring, t: 0, dur: 1, maxR: 20, active: false });
  }
  let ringCursor = 0;

  function spawn(p, v, color, ttl) {
    const i = cursor;
    cursor = (cursor + 1) % MAX;
    if (life[i] <= 0) alive++;
    pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
    vel[i * 3] = v.x; vel[i * 3 + 1] = v.y; vel[i * 3 + 2] = v.z;
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
    baseCol[i * 3] = color.r; baseCol[i * 3 + 1] = color.g; baseCol[i * 3 + 2] = color.b;
    life[i] = ttl;
    maxLife[i] = ttl;
  }

  const tmpV = new THREE.Vector3();
  const cyan = new THREE.Color(0x5eeaff);
  const gold = new THREE.Color(0xffc44d);
  const white = new THREE.Color(0xffffff);
  const ember = new THREE.Color(0xff7a3c);
  const magenta = new THREE.Color(0xff7ad9);

  function burst(center, count, colorA, colorB, speed, ttl, up = 0) {
    const c = new THREE.Color();
    for (let n = 0; n < count; n++) {
      tmpV.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.6, Math.random() - 0.5)
        .normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      tmpV.y += up;
      c.copy(colorA).lerp(colorB, Math.random());
      spawn(center, tmpV, c, ttl * (0.6 + Math.random() * 0.7));
    }
  }

  return {
    get alive() { return alive; },
    // Cyan thrust trail behind the ship, called every frame while thrusting.
    thrust(shipPos, shipYaw, dt) {
      thrustAcc += dt;
      if (thrustAcc < 0.016) return; // ~60/s max
      thrustAcc = 0;
      const back = new THREE.Vector3(Math.sin(shipYaw), 0, Math.cos(shipYaw));
      const p = shipPos.clone().addScaledVector(back, 3.4);
      p.y += (Math.random() - 0.5) * 0.5;
      const v = back.clone().multiplyScalar(6 + Math.random() * 3);
      v.y += (Math.random() - 0.5) * 1.5;
      spawn(p, v, Math.random() < 0.7 ? cyan : white, 0.45 + Math.random() * 0.25);
    },
    // Gold sparks while a mining channel runs, drifting toward the ship.
    miningSparks(shipPos, planetPos, dt) {
      sparkAcc += dt;
      if (sparkAcc < 0.05) return; // ~20/s max
      sparkAcc = 0;
      const p = planetPos.clone().lerp(shipPos, 0.25 + Math.random() * 0.5);
      p.y += (Math.random() - 0.5) * 2;
      tmpV.set((Math.random() - 0.5) * 2, 1 + Math.random() * 2, (Math.random() - 0.5) * 2);
      spawn(p, tmpV, Math.random() < 0.6 ? gold : white, 0.7);
    },
    explosion(center) { burst(center, 70, ember, gold, 11, 1.1, 1.5); },
    winBurst(center) {
      burst(center, 120, gold, white, 14, 1.6, 2);
      burst(center, 60, cyan, magenta, 9, 1.4, 3);
    },
    scanPulse(center, maxR = 22, colorHex = 0x5eeaff) {
      const r = rings[ringCursor];
      ringCursor = (ringCursor + 1) % rings.length;
      r.mesh.position.copy(center);
      r.mesh.position.y = 0.4;
      r.mesh.material.color.setHex(colorHex);
      r.t = 0; r.dur = 1.1; r.maxR = maxR; r.active = true;
      r.mesh.visible = true;
    },
    update(dt) {
      for (let i = 0; i < MAX; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        if (life[i] <= 0) {
          alive = Math.max(0, alive - 1);
          pos[i * 3 + 1] = 9999; // park dead particles far away
          continue;
        }
        pos[i * 3] += vel[i * 3] * dt;
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        vel[i * 3] *= (1 - 1.6 * dt);
        vel[i * 3 + 1] *= (1 - 1.6 * dt);
        vel[i * 3 + 2] *= (1 - 1.6 * dt);
        // Fade: colour scales linearly from spawn colour to black as life runs out.
        const f = life[i] / maxLife[i];
        col[i * 3] = baseCol[i * 3] * f;
        col[i * 3 + 1] = baseCol[i * 3 + 1] * f;
        col[i * 3 + 2] = baseCol[i * 3 + 2] * f;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
      for (const r of rings) {
        if (!r.active) continue;
        r.t += dt;
        const k = r.t / r.dur;
        if (k >= 1) { r.active = false; r.mesh.visible = false; continue; }
        const s = 1 + k * r.maxR;
        r.mesh.scale.setScalar(s);
        r.mesh.material.opacity = 0.85 * (1 - k);
      }
    },
  };
}
