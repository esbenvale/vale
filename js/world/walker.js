import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const WALK = 1.7, RUN = 3.4, RADIUS = 0.28;

export function createWalker({ creature, input, api, world }) {
  const pos = new THREE.Vector3(0, 0, 1.1);
  const camPos = new THREE.Vector3(), lookAtV = new THREE.Vector3();
  const cam = { yaw: 0, pitch: 0.42, dist: 4.8 };
  let heading = 0, enabled = false, frozen = false, yOff = 0, manual = false, speedNow = 0, focus = false;
  let airY = 0, airV = 0;
  const auto = { on: false, x: 0, z: 0, run: false, tol: 0.3, state: 'idle', chk: 0, lastD: 0 };

  function enable(v) {
    enabled = v;
    input.setEnabled(v);
    if (v) {
      pos.set(creature.root.position.x, 0, creature.root.position.z);
      heading = creature.root.rotation.y;
      creature.lookAt(null);
    } else creature.setMove(0, false);
  }
  function setAuto(x, z, run = false, tol = 0.3) {
    auto.on = true; auto.x = x; auto.z = z; auto.run = run; auto.tol = tol;
    auto.state = 'moving'; auto.chk = 0;
    auto.lastD = Math.hypot(x - pos.x, z - pos.z);
  }
  function clearAuto() { auto.on = false; auto.state = 'idle'; }
  function autoDone() {
    if (auto.state === 'arrived') { auto.state = 'idle'; return true; }
    return false;
  }
  function place(x, z, o = {}) {
    pos.x = x; pos.z = z;
    if (o.heading != null) heading = o.heading;
    yOff = o.y ?? 0;
    airY = 0; airV = 0;
    clearAuto();
    creature.root.position.set(x, yOff, z);
    creature.root.rotation.y = heading;
  }
  function faceCamera() {
    heading = Math.atan2(api.camera.position.x - pos.x, api.camera.position.z - pos.z);
    creature.root.rotation.y = heading;
  }
  function freeze(v) {
    frozen = v;
    if (v) { clearAuto(); creature.setMove(0, false); }
  }
  function jump() {
    if (!enabled || frozen || airY > 0.001) return false;
    airV = 3.5;
    airY = 0.001;
    return true;
  }

  function update(dt) {
    if (!enabled) return;
    const c = input.consumeCamera(dt);
    cam.yaw += c.yaw;
    cam.pitch = clamp(cam.pitch + c.pitch, 0.25, 1.2);
    cam.dist = clamp(cam.dist + c.zoom, 3, 8);

    const m = frozen ? { x: 0, y: 0, run: false } : input.getMove();
    const mag = Math.min(1, Math.hypot(m.x, m.y));
    manual = mag > 0.15;
    let moved = 0;

    if (manual) {
      clearAuto();
      const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
      const rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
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
    } else if (auto.on && !frozen) {
      const dx0 = auto.x - pos.x, dz0 = auto.z - pos.z, d = Math.hypot(dx0, dz0);
      if (d <= auto.tol) {
        auto.on = false; auto.state = 'arrived';
      } else {
        const speed = auto.run ? RUN : WALK;
        let diff = Math.atan2(dx0, dz0) - heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        heading += diff * (1 - Math.exp(-12 * dt));
        const bx = pos.x, bz = pos.z, step = Math.min(speed * dt, d);
        pos.x += (dx0 / d) * step;
        pos.z += (dz0 / d) * step;
        world.resolve(pos, RADIUS);
        moved = Math.hypot(pos.x - bx, pos.z - bz) / Math.max(dt, 1e-4);
        auto.chk += dt;
        if (auto.chk >= 1.2) {
          const nd = Math.hypot(auto.x - pos.x, auto.z - pos.z);
          if (auto.lastD - nd < 0.15) { pos.x = auto.x; pos.z = auto.z; auto.on = false; auto.state = 'arrived'; }
          auto.lastD = nd; auto.chk = 0;
        }
      }
    }

    if (airY > 0 || airV > 0) {
      airV -= 11 * dt;
      airY += airV * dt;
      if (airY <= 0) { airY = 0; airV = 0; }
    }

    speedNow = moved;
    creature.setMove(moved, moved > WALK * 1.15);
    creature.root.position.set(pos.x, yOff + airY, pos.z);
    creature.root.rotation.y = heading;

    // Follow camera (closer, and aimed lower so the baby sits above the wardrobe panel)
    const dist = focus ? 3.3 : cam.dist, pitch = focus ? 0.26 : cam.pitch, cp = Math.cos(pitch);
    lookAtV.set(pos.x, focus ? -0.45 : 0.65 + yOff * 0.5 + airY * 0.35, pos.z);
    camPos.set(pos.x + Math.sin(cam.yaw) * cp * dist, 0.65 + Math.sin(pitch) * dist, pos.z + Math.cos(cam.yaw) * cp * dist);
    api.goTo(camPos, lookAtV, 9);
  }

  return {
    enable, update, setAuto, clearAuto, autoDone, place, faceCamera, freeze, jump,
    isAirborne: () => airY > 0.001,
    setFocus(v) { focus = v; },
    manualActive: () => manual,
    isFrozen: () => frozen,
    isEnabled: () => enabled,
    getPos: () => pos,
    getSpeed: () => speedNow,
  };
}
