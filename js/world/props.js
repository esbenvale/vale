import * as THREE from 'three';

// A beach ball the baby can really kick around the playroom.
export function createBall(scene, home) {
  const SPAWN = new THREE.Vector3(4.8, 0.22, -16.2);
  const mesh = new THREE.Group();
  const sph = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 14),
    new THREE.MeshStandardMaterial({ color: 0x4aa3e8, roughness: 0.45 }));
  sph.castShadow = true;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.221, 0.035, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0xffd23f }));
  mesh.add(sph, band);
  scene.add(mesh);

  const pos = SPAWN.clone(), v = new THREE.Vector3();
  let kickCd = 0, still = 0;

  function reset() { pos.copy(SPAWN); v.set(0, 0, 0); still = 0; }

  function update(dt, baby, babySpeed, onKick) {
    kickCd = Math.max(0, kickCd - dt);
    const dx = pos.x - baby.x, dz = pos.z - baby.z, d = Math.hypot(dx, dz);
    if (d < 0.55 && babySpeed > 0.4 && d > 1e-4 && baby.y < 0.2) {
      const s = 2.2 + babySpeed * 1.1;
      v.x = (dx / d) * s;
      v.z = (dz / d) * s;
      if (kickCd <= 0) { kickCd = 0.4; onKick?.(); }
    }
    const travel = Math.hypot(v.x, v.z) * dt;
    const steps = Math.min(6, Math.max(1, Math.ceil(travel / 0.08)));
    for (let step = 0; step < steps; step++) {
      pos.x += (v.x * dt) / steps;
      pos.z += (v.z * dt) / steps;
      const ox = pos.x, oz = pos.z;
      home.resolve(pos, 0.22);
      const dx = pos.x - ox, dz = pos.z - oz;
      if (dx !== 0 || dz !== 0) {
        const l = Math.hypot(dx, dz), nx = dx / l, nz = dz / l, vn = v.x * nx + v.z * nz;
        if (vn < 0) { v.x -= 1.5 * vn * nx; v.z -= 1.5 * vn * nz; }
      }
    }
    const sp = Math.hypot(v.x, v.z);
    const damp = Math.exp(-1.7 * dt);
    v.x *= damp; v.z *= damp;
    if (sp < 0.05) { v.set(0, 0, 0); still += dt; } else still = 0;
    mesh.position.set(pos.x, 0.22 + Math.abs(Math.sin(performance.now() * 0.012)) * Math.min(0.12, sp * 0.05), pos.z);
    mesh.rotation.x += v.z * dt * 4;
    mesh.rotation.z -= v.x * dt * 4;
    // Lost far away for a while? Bring it home.
    if (still > 20 && Math.hypot(pos.x - SPAWN.x, pos.z - SPAWN.z) > 4) reset();
  }

  return { pos, update, reset, mesh };
}
