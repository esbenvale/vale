import * as THREE from 'three';

const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, ...o });
const S = (r, c, o) => new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), std(c, o));
const B = (w, h, d, c) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std(c));

// Toys placed around the house (absolute coordinates).
export const HOME_TOYS = [
  { kind: 'ball', color: 0x4aa3e8, x: 4.8, z: -16.2 },
  { kind: 'ball', color: 0xff4d4d, x: 4.2, z: -13.4 },
  { kind: 'ball', color: 0x6bd6a8, x: -6.0, z: -14.0 },
  { kind: 'block', color: 0xe84a5f, x: 7.6, z: -16.2 },
  { kind: 'block', color: 0x4aa3e8, x: 8.1, z: -16.2 },
  { kind: 'block', color: 0xffd23f, x: 8.6, z: -16.2 },
  { kind: 'block', color: 0x6bd6a8, x: 7.85, z: -16.7 },
  { kind: 'block', color: 0xc8a2ff, x: 8.35, z: -16.7 },
  { kind: 'car', color: 0xffd23f, x: 6.2, z: -16.8 },
  { kind: 'teddy', color: 0xb8793f, x: 8.8, z: -14.0 },
  { kind: 'teddy', color: 0xe8b4c8, x: -5.2, z: -20.5 },
  { kind: 'tubduck', x: 8.0, z: -23.2, bounds: { x1: 6.6, x2: 8.7, z1: -23.6, z2: -22.8 } },
  { kind: 'minball', color: 0xff6b6b, x: 5.0, z: -22.0 },
  { kind: 'minball', color: 0x4aa3e8, x: 5.4, z: -21.0 },
  { kind: 'minball', color: 0x6bd6a8, x: 4.6, z: -21.4 },
];

const K = {
  ball:     { r: 0.22, fr: 1.4,  bounce: 0.75, push: 1.0,  roll: true,   snd: 'kick'   },
  minball:  { r: 0.10, fr: 1.8,  bounce: 0.7,  push: 1.3,  roll: true,   snd: 'kick'   },
  snowball: { r: 0.18, fr: 2.4,  bounce: 0.35, push: 1.0,  roll: true,   snd: 'pop'    },
  block:    { r: 0.2,  fr: 5.5,  bounce: 0.3,  push: 0.75, spin: true,   snd: 'click'  },
  car:      { r: 0.3,  fr: 1.0,  bounce: 0.5,  push: 1.1,  face: true,   snd: 'pop'    },
  teddy:    { r: 0.28, fr: 6.0,  bounce: 0.2,  push: 0.7,  wobble: true, snd: 'squeak' },
  sled:     { r: 0.38, fr: 0.55, bounce: 0.3,  push: 1.0,  face: true,   snd: 'click'  },
  tubduck:  { r: 0.13, tub: true, snd: 'squeak' },
  plant:    { r: 0.22, static: true, snd: 'squeak' },
  lamp:     { r: 0.18, static: true, snd: 'click' },
  rug:      { r: 0,    static: true, snd: 'pop' },
};

function build(kind, color = 0xffffff) {
  const g = new THREE.Group();
  const add = (m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  if (kind === 'ball' || kind === 'minball' || kind === 'snowball') {
    const r = K[kind].r;
    add(S(r, kind === 'snowball' ? 0xf4f8ff : color), 0, r, 0);
    if (kind === 'ball') {
      const band = new THREE.Mesh(new THREE.TorusGeometry(r * 1.005, 0.035, 8, 20), std(0xffd23f));
      band.position.y = r;
      g.add(band);
    }
  } else if (kind === 'block') {
    add(B(0.34, 0.34, 0.34, color), 0, 0.17, 0);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.01, 12), std(0xffffff)), 0, 0.345, 0);
  } else if (kind === 'car') {
    add(B(0.28, 0.14, 0.5, color), 0, 0.16, 0);
    add(B(0.22, 0.12, 0.24, 0xe8f4ff), 0, 0.29, -0.03);
    for (const [x, z] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.17], [0.16, 0.17]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 12), std(0x222222));
      w.rotation.z = Math.PI / 2;
      add(w, x, 0.075, z);
    }
  } else if (kind === 'teddy') {
    add(S(0.17, color), 0, 0.2, 0);
    add(S(0.14, color), 0, 0.43, 0.02);
    add(S(0.05, color), -0.11, 0.55, 0.02);
    add(S(0.05, color), 0.11, 0.55, 0.02);
    add(S(0.06, 0xf3d9b1), 0, 0.41, 0.14);
    add(S(0.02, 0x222222), 0, 0.43, 0.19);
    add(S(0.025, 0x222222), -0.05, 0.47, 0.14);
    add(S(0.025, 0x222222), 0.05, 0.47, 0.14);
    add(S(0.06, color), -0.17, 0.22, 0.03);
    add(S(0.06, color), 0.17, 0.22, 0.03);
  } else if (kind === 'sled') {
    add(B(0.4, 0.07, 0.8, color), 0, 0.12, 0);
    add(B(0.05, 0.04, 0.9, 0x8b5a2b), -0.15, 0.04, 0);
    add(B(0.05, 0.04, 0.9, 0x8b5a2b), 0.15, 0.04, 0);
  } else if (kind === 'tubduck') {
    add(S(0.13, 0xffd23f), 0, 0.13, 0);
    add(S(0.085, 0xffd23f), 0, 0.27, 0.08);
    add(B(0.06, 0.03, 0.06, 0xff8c1a), 0, 0.26, 0.16);
  } else if (kind === 'plant') {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.24, 12), std(0xc46f4a)), 0, 0.12, 0);
    add(S(0.13, 0x3f9d63), -0.08, 0.36, 0.02);
    add(S(0.11, 0x58b978), 0.09, 0.42, 0);
    add(S(0.09, 0x2f8552), 0, 0.52, 0.03);
    add(S(0.07, 0x7ad293), -0.1, 0.52, -0.02);
  } else if (kind === 'lamp') {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.08, 14), std(0x6a4a3a)), 0, 0.04, 0);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 10), std(0x8a6a4a)), 0, 0.35, 0);
    add(new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.28, 16, 1, true), std(0xffdd9a, { emissive: 0xffb84d, emissiveIntensity: 0.7 })), 0, 0.78, 0);
  } else if (kind === 'rug') {
    const rug = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.035, 28), std(color, { roughness: 0.9 }));
    rug.receiveShadow = true;
    add(rug, 0, 0.018, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.028, 6, 32), std(0xfff0c8, { roughness: 0.9 }));
    ring.rotation.x = Math.PI / 2;
    add(ring, 0, 0.04, 0);
  }
  return g;
}

export function createToys(scene, hooks = {}) {
  let list = [], resolve = null, uid = 0;

  function clear() {
    for (const o of list) {
      scene.remove(o.mesh);
      o.mesh.traverse((n) => { if (n.isMesh) { n.geometry.dispose(); n.material.dispose(); } });
    }
    list = [];
  }

  function load(defs, resolveFn) {
    clear();
    resolve = resolveFn;
    for (const d of defs) {
      const k = K[d.kind];
      if (!k) continue;
      const mesh = build(d.kind, d.color);
      const o = {
        id: uid++, kind: d.kind, k, mesh, static: !!k.static,
        p: new THREE.Vector3(d.x, 0, d.z), v: new THREE.Vector3(),
        h: 0, vy: 0, cool: 0, yaw: 0, bounds: d.bounds,
        idle: 3 + Math.random() * 8,
      };
      mesh.userData.toy = o;
      mesh.position.set(d.x, 0, d.z);
      if (o.static) mesh.traverse((n) => { if (n.isMesh) n.castShadow = n.geometry.type !== 'CylinderGeometry' || n.geometry.parameters.height > 0.1; });
      scene.add(mesh);
      list.push(o);
    }
  }

  function vertical(o, dt) {
    if (o.h > 0 || o.vy > 0) {
      o.vy -= 12 * dt;
      o.h += o.vy * dt;
      if (o.h <= 0) {
        o.h = 0;
        o.vy = o.vy < -1.5 ? -o.vy * (o.k.bounce || 0.3) * 0.6 : 0;
      }
    }
  }

  function idleAction(o) {
    const a = Math.random() * 6.283;
    switch (o.kind) {
      case 'ball': case 'minball': case 'snowball':
        o.v.x += Math.cos(a) * (0.5 + Math.random() * 0.5);
        o.v.z += Math.sin(a) * (0.5 + Math.random() * 0.5);
        if (Math.random() < 0.4) o.vy = 2.2;
        break;
      case 'car':
        o.v.x += Math.cos(a) * 1.1;
        o.v.z += Math.sin(a) * 1.1;
        break;
      case 'teddy':
        o.vy = 2.8;
        break;
      default: break;
    }
  }

  function interactBaby(o, baby, sp) {
    if (o.static) return;
    const dx = o.p.x - baby.x, dz = o.p.z - baby.z, d = Math.hypot(dx, dz), minD = o.k.r + 0.3;
    if (baby.y > 0.25 || d > minD || d < 1e-4) return;
    const nx = dx / d, nz = dz / d;
    o.p.x += nx * (minD - d);
    o.p.z += nz * (minD - d);
    if (sp > 0.4) {
      const s = (1.8 + sp) * o.k.push;
      o.v.x = nx * s;
      o.v.z = nz * s;
      if (o.kind === 'teddy') o.vy = 2.5;
      if (o.cool <= 0) { o.cool = 0.35; hooks.sfx?.(o.k.snd); hooks.kick?.(o); }
    }
  }

  function duckUpdate(o, dt, t) {
    const b = o.bounds;
    o.tt = (o.tt || 0) - dt;
    if (o.tt <= 0 || !o.goal) {
      o.tt = 3 + Math.random() * 4;
      o.goal = { x: b.x1 + 0.2 + Math.random() * (b.x2 - b.x1 - 0.4), z: b.z1 + 0.2 + Math.random() * (b.z2 - b.z1 - 0.4) };
    }
    const dx = o.goal.x - o.p.x, dz = o.goal.z - o.p.z, d = Math.hypot(dx, dz);
    if (d > 0.05) {
      o.p.x += (dx / d) * 0.15 * dt;
      o.p.z += (dz / d) * 0.15 * dt;
      o.mesh.rotation.y = Math.atan2(dx, dz);
    }
    vertical(o, dt);
    o.mesh.position.set(o.p.x, 0.4 + Math.sin(t * 2.2 + o.id) * 0.025 + o.h, o.p.z);
    o.mesh.rotation.z = Math.sin(t * 1.7 + o.id) * 0.08;
  }

  function update(dt, t, baby, babySpeed) {
    const n = list.length;
    for (let i = 0; i < n; i++) {
      const o = list[i], k = o.k;
      if (o.static) { o.mesh.position.set(o.p.x, 0, o.p.z); continue; }
      if (k.tub) { duckUpdate(o, dt, t); continue; }
      o.cool = Math.max(0, o.cool - dt);
      o.idle -= dt;
      if (o.idle <= 0 && o.h <= 0.001 && o.v.lengthSq() < 0.05) { o.idle = 7 + Math.random() * 9; idleAction(o); }
      if (baby) interactBaby(o, baby, babySpeed || 0);
      vertical(o, dt);

      const travel = Math.hypot(o.v.x, o.v.z) * dt;
      const steps = Math.min(6, Math.max(1, Math.ceil(travel / 0.08)));
      for (let step = 0; step < steps; step++) {
        o.p.x += (o.v.x * dt) / steps;
        o.p.z += (o.v.z * dt) / steps;
        const ox = o.p.x, oz = o.p.z;
        resolve?.(o.p, k.r);
        const dx = o.p.x - ox, dz = o.p.z - oz;
        if (dx !== 0 || dz !== 0) {
          const l = Math.hypot(dx, dz), nx = dx / l, nz = dz / l, vn = o.v.x * nx + o.v.z * nz;
          if (vn < 0) { o.v.x -= (1 + k.bounce) * vn * nx; o.v.z -= (1 + k.bounce) * vn * nz; }
        }
      }
      const f = Math.exp(-k.fr * (o.h > 0 ? 0.3 : 1) * dt);
      o.v.x *= f; o.v.z *= f;
      if (o.v.lengthSq() < 0.0016) o.v.set(0, 0, 0);

      const sp = Math.hypot(o.v.x, o.v.z);
      o.mesh.position.set(o.p.x, o.h, o.p.z);
      if (k.roll && sp > 0.02) {
        o.mesh.rotation.x += (o.v.z * dt) / k.r;
        o.mesh.rotation.z -= (o.v.x * dt) / k.r;
      } else if (k.face && sp > 0.15) {
        let diff = Math.atan2(o.v.x, o.v.z) - o.yaw;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        o.yaw += diff * Math.min(1, dt * 8);
        o.mesh.rotation.y = o.yaw;
      } else if (k.spin && sp > 0.05) {
        o.mesh.rotation.y += sp * dt * 2;
      }
      if (k.wobble) o.mesh.rotation.z = o.h > 0.01 ? Math.sin(t * 14 + o.id) * 0.18 : 0;
    }

    // toy-toy collisions
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = list[i], b = list[j];
        if (a.k.tub || b.k.tub) continue;
        if (a.static || b.static) {
          if (a.static && b.static) continue;
          const fixed = a.static ? a : b, moving = a.static ? b : a;
          if (fixed.kind === 'rug') continue;
          const dx = moving.p.x - fixed.p.x, dz = moving.p.z - fixed.p.z;
          const dist = Math.hypot(dx, dz), min = fixed.k.r + moving.k.r;
          if (dist >= min || dist < 1e-4) continue;
          const nx = dx / dist, nz = dz / dist, push = min - dist;
          moving.p.x += nx * push; moving.p.z += nz * push;
          const vn = moving.v.x * nx + moving.v.z * nz;
          if (vn < 0) { moving.v.x -= (1 + moving.k.bounce) * vn * nx; moving.v.z -= (1 + moving.k.bounce) * vn * nz; }
          continue;
        }
        const dx = b.p.x - a.p.x, dz = b.p.z - a.p.z, d = Math.hypot(dx, dz), m = a.k.r + b.k.r;
        if (d >= m || d < 1e-4) continue;
        const nx = dx / d, nz = dz / d, ov = (m - d) / 2;
        a.p.x -= nx * ov; a.p.z -= nz * ov;
        b.p.x += nx * ov; b.p.z += nz * ov;
        const rel = (a.v.x - b.v.x) * nx + (a.v.z - b.v.z) * nz;
        if (rel > 0) {
          const imp = rel * 0.8;
          a.v.x -= imp * nx; a.v.z -= imp * nz;
          b.v.x += imp * nx; b.v.z += imp * nz;
        }
      }
    }
  }

  function poke(obj) {
    let n = obj;
    while (n && !n.userData.toy) n = n.parent;
    if (!n) return false;
    const o = n.userData.toy;
    if (o.static) { hooks.sfx?.(o.k.snd); return false; }
    o.vy = 3.2;
    o.h = Math.max(o.h, 0.001);
    if (!o.k.tub) {
      const a = Math.random() * 6.283;
      o.v.x += Math.cos(a);
      o.v.z += Math.sin(a);
    }
    hooks.sfx?.(o.k.snd);
    return true;
  }

  return {
    load, update, poke, clear,
    all: () => list,
    targets: () => list.filter((o) => !o.static).map((o) => o.mesh),
  };
}
