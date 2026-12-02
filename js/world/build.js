import * as THREE from 'three';

export function rng(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function merge(geoms) {
  let vc = 0, ic = 0;
  for (const g of geoms) { vc += g.attributes.position.count; ic += g.index.count; }
  const pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), idx = new Uint32Array(ic);
  let vo = 0, io = 0;
  for (const g of geoms) {
    pos.set(g.attributes.position.array, vo * 3);
    nor.set(g.attributes.normal.array, vo * 3);
    const gi = g.index.array;
    for (let i = 0; i < gi.length; i++) idx[io + i] = gi[i] + vo;
    vo += g.attributes.position.count;
    io += gi.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

// Builder with a world offset: write local coordinates, they are placed at (ox, oz).
export function createBuilder(ox = 0, oz = 0) {
  const colliders = [], batches = new Map();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eul = new THREE.Euler();
  const pv = new THREE.Vector3(), sv = new THREE.Vector3();

  function add(geo, color, x, y, z, o = {}) {
    eul.set(o.rx || 0, o.ry || 0, o.rz || 0);
    q.setFromEuler(eul);
    const s = o.s || [1, 1, 1];
    m4.compose(pv.set(x + ox, y, z + oz), q, sv.set(s[0], s[1], s[2]));
    geo.applyMatrix4(m4);
    const cast = o.cast !== false;
    const key = color + (cast ? 'c' : 'n');
    if (!batches.has(key)) batches.set(key, { color, cast, geoms: [] });
    batches.get(key).geoms.push(geo);
  }
  const solidRect = (x, z, w, d) =>
    colliders.push({ x1: x + ox - w / 2, x2: x + ox + w / 2, z1: z + oz - d / 2, z2: z + oz + d / 2 });
  // y = bottom of the object (balls: y = centre)
  const box = (w, h, d, color, x, y, z, o = {}) => {
    add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, o);
    if (o.solid) solidRect(x, z, w, d);
  };
  const cyl = (r, h, color, x, y, z, o = {}) => {
    add(new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.seg || 12), color, x, y + h / 2, z, o);
    if (o.solid) solidRect(x, z, r * 2, r * 2);
  };
  const cone = (r, h, color, x, y, z, o = {}) => {
    add(new THREE.ConeGeometry(r, h, o.seg || 12), color, x, y + h / 2, z, o);
    if (o.solid) solidRect(x, z, r * 2, r * 2);
  };
  const ball = (r, color, x, y, z, o = {}) => {
    add(new THREE.SphereGeometry(r, 12, 9), color, x, y, z, o);
    if (o.solid) solidRect(x, z, r * 2 * (o.s ? o.s[0] : 1), r * 2 * (o.s ? o.s[2] : 1));
  };
  const flat = (w, d, color, x, z, lift = 0.02) => box(w, 0.015, d, color, x, lift, z, { cast: false });

  function finish(group) {
    for (const b of batches.values()) {
      const geo = merge(b.geoms);
      b.geoms.forEach((g) => g.dispose());
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.85 }));
      m.castShadow = b.cast;
      m.receiveShadow = true;
      group.add(m);
    }
    batches.clear();
  }
  return { colliders, add, box, cyl, cone, ball, flat, solidRect, finish };
}

// Pushes a circle (the baby / a toy) out of colliders and keeps it on the island.
export function makeResolver(colliders, cx, cz, radius) {
  return (p, rad) => {
    const dx0 = p.x - cx, dz0 = p.z - cz, d0 = Math.hypot(dx0, dz0);
    if (d0 > radius) { p.x = cx + (dx0 * radius) / d0; p.z = cz + (dz0 * radius) / d0; }
    for (let iter = 0; iter < 2; iter++) {
      for (const c of colliders) {
        if (p.x < c.x1 - rad || p.x > c.x2 + rad || p.z < c.z1 - rad || p.z > c.z2 + rad) continue;
        const qx = Math.max(c.x1, Math.min(p.x, c.x2));
        const qz = Math.max(c.z1, Math.min(p.z, c.z2));
        const dx = p.x - qx, dz = p.z - qz, d2 = dx * dx + dz * dz;
        if (d2 >= rad * rad) continue;
        if (d2 > 1e-8) {
          const dd = Math.sqrt(d2), k = (rad - dd) / dd;
          p.x += dx * k; p.z += dz * k;
        } else {
          const l = p.x - c.x1, r = c.x2 - p.x, t = p.z - c.z1, b = c.z2 - p.z;
          const m = Math.min(l, r, t, b);
          if (m === l) p.x = c.x1 - rad;
          else if (m === r) p.x = c.x2 + rad;
          else if (m === t) p.z = c.z1 - rad;
          else p.z = c.z2 + rad;
        }
      }
    }
  };
}

const blocked = (cols, x, z, m) => cols.some((c) => x > c.x1 - m && x < c.x2 + m && z > c.z1 - m && z < c.z2 + m);

export function randomSpot(cols, cx, cz, rmin, rmax, rnd = Math.random) {
  for (let i = 0; i < 50; i++) {
    const a = rnd() * Math.PI * 2, d = rmin + rnd() * (rmax - rmin);
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (!blocked(cols, x, z, 0.8)) return [x, z];
  }
  return [cx + rmin, cz];
}

// A spot tucked next to an obstacle (for "hidden" discoveries).
export function hiddenSpot(cols, cx, cz, rnd = Math.random) {
  for (let i = 0; i < 40 && cols.length; i++) {
    const c = cols[Math.floor(rnd() * cols.length)];
    const hx = (c.x2 - c.x1) / 2 + 0.8, hz = (c.z2 - c.z1) / 2 + 0.8, a = rnd() * Math.PI * 2;
    const x = (c.x1 + c.x2) / 2 + Math.cos(a) * hx, z = (c.z1 + c.z2) / 2 + Math.sin(a) * hz;
    if (Math.hypot(x - cx, z - cz) < 31 && !blocked(cols, x, z, 0.45)) return [x, z];
  }
  return null;
}
