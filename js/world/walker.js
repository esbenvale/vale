import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const WALK = 1.7, RUN = 3.4, RADIUS = 0.28;

// Moves the baby from input, handles collisions, and drives the follow camera.
export function createWalker({ creature, input, api, world }) {
  const pos = new THREE.Vector3(0, 0, 1.1);
  const camPos = new THREE.Vector3(), lookAtV = new THREE.Vector3();
  const cam = { yaw: 0, pitch: 0.42, dist: 4.8 };
  let heading = 0, enabled = false;

  function enable(v) {
    enabled = v;
    input.setEnabled(v);
    if (v) {
      pos.set(creature.root.position.x, 0, creature.root.position.z);
      heading = creature.root.rotation.y;
      creature.lookAt(null);
    } else {
      creature.setMove(0, false);
    }
  }

  function update(dt) {
    if (!enabled) return;
    const c = input.consumeCamera(dt);
    cam.yaw += c.yaw;
    cam.pitch = clamp(cam.pitch + c.pitch, 0.25, 1.2);
    cam.dist = clamp(cam.dist + c.zoom, 3, 8);

    const m = input.getMove();
    const mag = Math.min(1, Math.hypot(m.x, m.y));
    let moved = 0;
    if (mag > 0.08) {
      const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);   // camera forward on the ground
      const rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);    // camera right
      let dx = fx * m.y + rx * m.x, dz = fz * m.y + rz * m.x;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len; dz /= len;
      const speed = m.run ? RUN : WALK * clamp(mag / 0.85, 0.45, 1);

      let diff = Math.atan2(dx, dz) - heading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      heading += diff * (1 - Math.exp(-12 * dt));

      const bx = pos.x, bz = pos.z;
      pos.x += dx * speed * dt;
      pos.z += dz * speed * dt;
      world.resolve(pos, RADIUS);
      moved = Math.min(speed, Math.hypot(pos.x - bx, pos.z - bz) / Math.max(dt, 1e-4));
    }
    creature.setMove(moved, moved > WALK * 1.15);
    creature.root.position.set(pos.x, 0, pos.z);
    creature.root.rotation.y = heading;

    // Third-person follow camera
    const cp = Math.cos(cam.pitch);
    lookAtV.set(pos.x, 0.65, pos.z);
    camPos.set(
      pos.x + Math.sin(cam.yaw) * cp * cam.dist,
      0.65 + Math.sin(cam.pitch) * cam.dist,
      pos.z + Math.cos(cam.yaw) * cp * cam.dist
    );
    api.goTo(camPos, lookAtV, 9);
  }

  return { enable, update, isEnabled: () => enabled, getPos: () => pos };
}
