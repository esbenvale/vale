
import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const WALK = 1.7, RUN = 3.4, RADIUS = 0.28;
const MAX_STEP = RADIUS * 0.4;

export function createWalker({ creature, input, api, world }) {
  const pos = new THREE.Vector3(0, 0, 1.1);
  const camPos = new THREE.Vector3(), lookAtV = new THREE.Vector3();
  const cam = { yaw: 0, pitch: 0.42, dist: 4.8 };

  let heading = 0, enabled = false, frozen = false;
  let yOff = 0, manual = false, speedNow = 0, focus = false;
  let airY = 0, airV = 0;

  const auto = {
    on: false, x: 0, z: 0, run: false,
    tol: 0.3, state: 'idle', chk: 0, lastD: 0
  };

  function enable(v) {
    enabled = v;
    input.setEnabled(v);

    if (v) {
      pos.set(
        creature.root.position.x,
        0,
        creature.root.position.z
      );
      heading = creature.root.rotation.y;
      creature.lookAt(null);
    } else {
      creature.setMove(0, false);
    }
  }

  function setAuto(x, z, run = false, tol = 0.3) {
    auto.on = true;
    auto.x = x;
    auto.z = z;
    auto.run = run;
    auto.tol = tol;
    auto.state = 'moving';
    auto.chk = 0;
    auto.lastD = Math.hypot(x - pos.x, z - pos.z);
  }

  function clearAuto() {
    auto.on = false;
    auto.state = 'idle';
  }

  function autoDone() {
    if (auto.state === 'arrived') {
      auto.state = 'idle';
      return true;
    }
    return false;
  }

  function place(x, z, o = {}) {
    pos.x = x;
    pos.z = z;

    if (o.heading != null) heading = o.heading;

    yOff = o.y ?? 0;
    airY = 0;
    airV = 0;

    clearAuto();

    creature.root.position.set(x, yOff, z);
    creature.root.rotation.y = heading;
  }

  function faceCamera() {
    heading = Math.atan2(
      api.camera.position.x - pos.x,
      api.camera.position.z - pos.z
    );
    creature.root.rotation.y = heading;
  }

  function freeze(v) {
    frozen = v;

    if (v) {
      clearAuto();
      creature.setMove(0, false);
    }
  }

  function jump() {
    if (!enabled || frozen || airY > 0.001) return false;

    airV = 3.5;
    airY = 0.001;
    return true;
  }

  // Move in short increments so collision resolution cannot be skipped
  // by a long frame or a fast automatic movement.
  function moveResolved(dx, dz) {
    const distance = Math.hypot(dx, dz);
    if (distance < 1e-8) return 0;

    const steps = Math.max(1, Math.ceil(distance / MAX_STEP));
    const sx = dx / steps;
    const sz = dz / steps;

    const startX = pos.x;
    const startZ = pos.z;

    for (let i = 0; i < steps; i++) {
      const oldX = pos.x;
      const oldZ = pos.z;

      pos.x += sx;
      pos.z += sz;

      world.resolve(pos, RADIUS);

      // If the resolver cannot make progress, stop this movement.
      if (
        Math.abs(pos.x - oldX) < 1e-7 &&
        Math.abs(pos.z - oldZ) < 1e-7
      ) {
        break;
      }
    }

    return Math.hypot(pos.x - startX, pos.z - startZ);
  }

  function update(dt) {
    if (!enabled) return;

    dt = Math.min(dt, 0.05);

    const c = input.consumeCamera(dt);
    cam.yaw += c.yaw;
    cam.pitch = clamp(cam.pitch + c.pitch, 0.25, 1.2);
    cam.dist = clamp(cam.dist + c.zoom, 3, 8);

    const m = frozen
      ? { x: 0, y: 0, run: false }
      : input.getMove();

    const mag = Math.min(1, Math.hypot(m.x, m.y));
    manual = mag > 0.15;

    let moved = 0;

    if (manual) {
      clearAuto();

      const fx = -Math.sin(cam.yaw);
      const fz = -Math.cos(cam.yaw);
      const rx = Math.cos(cam.yaw);
      const rz = -Math.sin(cam.yaw);

      let dx = fx * m.y + rx * m.x;
      let dz = fz * m.y + rz * m.x;

      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;

      const speed = m.run
        ? RUN
        : WALK * clamp(mag / 0.85, 0.45, 1);

      let diff = Math.atan2(dx, dz) - heading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      heading += diff * (1 - Math.exp(-12 * dt));

      moved = moveResolved(
        dx * speed * dt,
        dz * speed * dt
      ) / Math.max(dt, 1e-4);

    } else if (auto.on && !frozen) {
      const dx = auto.x - pos.x;
      const dz = auto.z - pos.z;
      const d = Math.hypot(dx, dz);

      if (d <= auto.tol) {
        auto.on = false;
        auto.state = 'arrived';
      } else {
        const speed = auto.run ? RUN : WALK;

        let diff = Math.atan2(dx, dz) - heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        heading += diff * (1 - Math.exp(-12 * dt));

        const step = Math.min(speed * dt, d);
        const before = d;

        const actual = moveResolved(
          (dx / d) * step,
          (dz / d) * step
        );

        moved = actual / Math.max(dt, 1e-4);

        auto.chk += dt;

        if (auto.chk >= 1.2) {
          const remaining = Math.hypot(
            auto.x - pos.x,
            auto.z - pos.z
          );

          if (auto.lastD - remaining < 0.15) {
            auto.on = false;
            auto.state = 'blocked';
          } else if (remaining <= auto.tol) {
            auto.on = false;
            auto.state = 'arrived';
          }

          auto.lastD = remaining;
          auto.chk = 0;
        }

        if (actual < 0.001 && before > auto.tol) {
          auto.on = false;
          auto.state = 'blocked';
        }
      }
    }

    if (airY > 0 || airV > 0) {
      airV -= 11 * dt;
      airY += airV * dt;

      if (airY <= 0) {
        airY = 0;
        airV = 0;
      }
    }

    speedNow = moved;
    creature.setMove(moved, moved > WALK * 1.15);

    creature.root.position.set(
      pos.x,
      yOff + airY,
      pos.z
    );

    creature.root.rotation.y = heading;

    const dist = focus ? 3.3 : cam.dist;
    const pitch = focus ? 0.26 : cam.pitch;
    const cp = Math.cos(pitch);

    lookAtV.set(
      pos.x,
      focus ? -0.45 : 0.65 + yOff * 0.5 + airY * 0.35,
      pos.z
    );

    camPos.set(
      pos.x + Math.sin(cam.yaw) * cp * dist,
      0.65 + Math.sin(pitch) * dist,
      pos.z + Math.cos(cam.yaw) * cp * dist
    );

    api.goTo(camPos, lookAtV, 9);
  }

  return {
    enable,
    update,
    setAuto,
    clearAuto,
    autoDone,
    place,
    faceCamera,
    freeze,
    jump,
    isAirborne: () => airY > 0.001,
    setFocus(v) { focus = v; },
    manualActive: () => manual,
    isFrozen: () => frozen,
    isEnabled: () => enabled,
    getPos: () => pos,
    getSpeed: () => speedNow
  };
}
