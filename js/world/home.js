import * as THREE from 'three';

const WALL_H = 1.35, WALL_T = 0.3;
const WALL = 0xefe6d2, WALL_CAP = 0x9c7b52, POST = 0xb08a5a;

export const ROOMS = [
  { id: 'bedroom',  name: 'Bedroom',     x1: -10, x2: -3, z1: -24, z2: -18, floor: 0xb8a1e3 },
  { id: 'kitchen',  name: 'Kitchen',     x1: -3,  x2: 3,  z1: -24, z2: -18, floor: 0xe8e2d0 },
  { id: 'bathroom', name: 'Bathroom',    x1: 3,   x2: 10, z1: -24, z2: -18, floor: 0xa7dff0 },
  { id: 'living',   name: 'Living Room', x1: -10, x2: -3, z1: -18, z2: -12, floor: 0xc79d6d },
  { id: 'dining',   name: 'Dining Area', x1: -3,  x2: 3,  z1: -18, z2: -12, floor: 0xd9bb8e },
  { id: 'playroom', name: 'Playroom',    x1: 3,   x2: 10, z1: -18, z2: -12, floor: 0xffd27a },
];

function rng(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

// Merge many small geometries into one (far fewer draw calls on phones).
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

export function buildHome(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const colliders = [];
  const batches = new Map();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eul = new THREE.Euler();
  const pv = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);

  function add(geo, color, x, y, z, o = {}) {
    eul.set(o.rx || 0, o.ry || 0, o.rz || 0);
    q.setFromEuler(eul);
    m4.compose(pv.set(x, y, z), q, one);
    geo.applyMatrix4(m4);
    const cast = o.cast !== false;
    const key = color + (cast ? 'c' : 'n');
    if (!batches.has(key)) batches.set(key, { color, cast, geoms: [] });
    batches.get(key).geoms.push(geo);
  }
  const solidRect = (x, z, w, d) =>
    colliders.push({ x1: x - w / 2, x2: x + w / 2, z1: z - d / 2, z2: z + d / 2 });
  // y = height of the object's bottom; x,z = centre
  function box(w, h, d, color, x, y, z, o = {}) {
    add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, o);
    if (o.solid) solidRect(x, z, w, d);
  }
  function cyl(r, h, color, x, y, z, o = {}) {
    add(new THREE.CylinderGeometry(r, r, h, 14), color, x, y + h / 2, z, o);
    if (o.solid) solidRect(x, z, r * 2, r * 2);
  }
  function ball(r, color, x, y, z, o = {}) {   // y = centre height
    add(new THREE.SphereGeometry(r, 12, 9), color, x, y, z, o);
  }
  const flat = (w, d, color, x, z, lift = 0.025) => box(w, 0.015, d, color, x, lift, z, { cast: false });
  const SOL = { solid: true };

  function glow(geo, color, x, y, z) {
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9 }));
    m.position.set(x, y, z);
    group.add(m);
  }

  // ================= TERRAIN =================
  const sea = new THREE.Mesh(new THREE.CircleGeometry(160, 48),
    new THREE.MeshStandardMaterial({ color: 0x1f4b8f, roughness: 0.35 }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -0.45; group.add(sea);
  const sand = new THREE.Mesh(new THREE.CircleGeometry(43, 64),
    new THREE.MeshStandardMaterial({ color: 0xe3cf9a, roughness: 1 }));
  sand.rotation.x = -Math.PI / 2; sand.position.y = -0.03; sand.receiveShadow = true; group.add(sand);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 64),
    new THREE.MeshStandardMaterial({ color: 0x3b7a57, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; group.add(ground);

  // ================= HOUSE SHELL =================
  for (const rm of ROOMS) {
    box(rm.x2 - rm.x1, 0.02, rm.z2 - rm.z1, rm.floor,
      (rm.x1 + rm.x2) / 2, 0, (rm.z1 + rm.z2) / 2, { cast: false });
  }

  // Axis-aligned wall with door gaps (gaps are [start, end] along the wall, ascending)
  function wall(ax, az, bx, bz, gaps = []) {
    const horiz = az === bz;
    const a = horiz ? ax : az, b = horiz ? bx : bz;
    const pts = [a, ...gaps.flat(), b];
    for (let i = 0; i < pts.length; i += 2) {
      const s = pts[i], t = pts[i + 1];
      if (t - s < 0.05) continue;
      const len = t - s, mid = (s + t) / 2;
      if (horiz) {
        box(len, WALL_H, WALL_T, WALL, mid, 0, az, SOL);
        box(len, 0.06, WALL_T + 0.04, WALL_CAP, mid, WALL_H, az);
      } else {
        box(WALL_T, WALL_H, len, WALL, ax, 0, mid, SOL);
        box(WALL_T + 0.04, 0.06, len, WALL_CAP, ax, WALL_H, mid);
      }
    }
    for (const g of gaps) {
      [g[0] - 0.09, g[1] + 0.09].forEach((e) => {
        if (horiz) box(0.18, WALL_H + 0.1, WALL_T + 0.1, POST, e, 0, az);
        else box(WALL_T + 0.1, WALL_H + 0.1, 0.18, POST, ax, 0, e);
      });
    }
  }
  // Outer walls (front + back have doors)
  wall(-10.15, -12, 10.15, -12, [[-1.2, 1.2]]);
  wall(-10.15, -24, 10.15, -24, [[-1.2, 1.2]]);
  wall(-10, -24, -10, -12);
  wall(10, -24, 10, -12);
  // Inner walls
  wall(-10, -18, 10, -18, [[-7.5, -5.5], [-1, 1], [5.5, 7.5]]);
  wall(-3, -24, -3, -12, [[-22, -20], [-16, -14]]);
  wall(3, -24, 3, -12, [[-22, -20], [-16, -14]]);

  // ================= BEDROOM =================
  box(2.2, 0.3, 3.0, 0x7a4b2a, -8.4, 0, -22.3, SOL);          // bed frame
  box(2.2, 0.9, 0.12, 0x6a3f22, -8.4, 0, -23.74);             // headboard
  box(2.0, 0.35, 2.8, 0xf4f0ff, -8.4, 0.3, -22.3);            // mattress
  box(2.0, 0.1, 1.6, 0x7e6bd6, -8.4, 0.65, -21.7);            // blanket
  box(0.8, 0.15, 0.5, 0xffffff, -8.9, 0.65, -23.3);           // pillows
  box(0.8, 0.15, 0.5, 0xffffff, -7.9, 0.65, -23.3);
  box(1.8, 1.8, 0.8, 0x9b6b43, -4.5, 0, -23.4, SOL);          // wardrobe
  box(0.04, 1.5, 0.02, 0x6e4a2d, -4.5, 0.15, -22.99);
  box(0.6, 0.55, 0.6, 0x9b6b43, -6.8, 0, -23.5, SOL);         // nightstand
  glow(new THREE.SphereGeometry(0.16, 12, 9), 0xffe2a0, -6.8, 0.75, -23.5);   // night lamp
  flat(3.0, 2.0, 0x9b6fd1, -5.8, -20.8);                      // rug

  // ================= KITCHEN =================
  box(1.45, 0.9, 0.7, 0xf0f0f0, -2.125, 0, -23.5, SOL);       // counter
  box(1.45, 0.05, 0.75, 0x6b6b72, -2.125, 0.9, -23.5);        // worktop
  box(0.6, 0.06, 0.4, 0xbfc7d1, -2.125, 0.93, -23.5);         // sink
  box(0.85, 1.7, 0.75, 0xdfe6ee, 2.425, 0, -23.45, SOL);      // fridge
  box(0.6, 0.9, 0.7, 0x4a4a52, 1.7, 0, -23.5, SOL);           // stove
  [[1.55, -23.65], [1.85, -23.65], [1.55, -23.35], [1.85, -23.35]]
    .forEach(([x, z]) => cyl(0.09, 0.02, 0x111111, x, 0.9, z));
  box(1.8, 0.9, 0.9, 0xe9d7b5, 0, 0, -21.0, SOL);             // island
  box(1.9, 0.05, 1.0, 0x6b4a2f, 0, 0.9, -21.0);
  box(0.4, 1.5, 1.4, 0xa8793f, 2.65, 0, -19.2, SOL);          // pantry shelf
  box(0.2, 0.25, 0.2, 0xe84a5f, 2.65, 1.5, -19.6);
  box(0.2, 0.25, 0.2, 0xffd23f, 2.65, 1.5, -19.2);
  box(0.2, 0.25, 0.2, 0x4aa3e8, 2.65, 1.5, -18.8);
  flat(2.0, 1.2, 0xd6704a, 0, -19.4);                         // mat

  // ================= BATHROOM =================
  box(3.0, 0.2, 1.4, 0xffffff, 7.5, 0, -23.2);                // tub base
  box(3.0, 0.6, 0.15, 0xffffff, 7.5, 0, -22.575);             // tub sides
  box(3.0, 0.6, 0.15, 0xffffff, 7.5, 0, -23.825);
  box(0.15, 0.6, 1.1, 0xffffff, 6.075, 0, -23.2);
  box(0.15, 0.6, 1.1, 0xffffff, 8.925, 0, -23.2);
  box(2.7, 0.03, 1.1, 0x8fe3ff, 7.5, 0.4, -23.2, { cast: false });   // water
  solidRect(7.5, -23.2, 3.0, 1.4);
  ball(0.13, 0xffd23f, 7.0, 0.5, -23.2);                      // rubber duck
  ball(0.08, 0xffd23f, 6.93, 0.63, -23.2);
  box(0.1, 0.04, 0.06, 0xff8c1a, 6.84, 0.6, -23.2);
  flat(1.1, 1.1, 0xd8e6ee, 9.35, -21.3, 0.03);                // shower tray
  cyl(0.04, 1.8, 0xb8c0c8, 9.8, 0, -21.3);                    // shower pole + head
  box(0.35, 0.07, 0.2, 0xb8c0c8, 9.62, 1.8, -21.3);
  cyl(0.15, 0.7, 0xffffff, 3.7, 0, -23.2);                    // sink
  box(0.7, 0.12, 0.5, 0xffffff, 3.7, 0.7, -23.2);
  solidRect(3.7, -23.2, 0.7, 0.5);
  flat(1.6, 1.0, 0xf7a8c4, 6.5, -20.0);                       // bath mat
  ball(0.1, 0xff6b6b, 6.2, 0.12, -21.8);                      // bath toys
  ball(0.1, 0x4aa3e8, 6.5, 0.12, -21.6);
  ball(0.1, 0x6bd6a8, 5.9, 0.12, -21.5);

  // ================= LIVING ROOM =================
  box(1.7, 0.5, 0.5, 0x5a3b24, -9.0, 0, -17.55, SOL);         // TV unit
  box(1.3, 0.8, 0.08, 0x111111, -9.0, 0.5, -17.6);            // TV frame
  glow(new THREE.BoxGeometry(1.2, 0.7, 0.02), 0x3a7bd5, -9.0, 0.9, -17.55);   // TV screen
  box(3.0, 0.45, 1.0, 0x6b8fd6, -8.0, 0, -12.8, SOL);         // sofa
  box(3.0, 0.5, 0.25, 0x5878bf, -8.0, 0.45, -12.35);
  box(0.25, 0.3, 1.0, 0x5878bf, -9.4, 0.45, -12.8);
  box(0.25, 0.3, 1.0, 0x5878bf, -6.6, 0.45, -12.8);
  box(1.2, 0.15, 0.7, 0x86a8ee, -8.7, 0.45, -12.9);
  box(1.2, 0.15, 0.7, 0x86a8ee, -7.3, 0.45, -12.9);
  box(1.5, 0.08, 0.8, 0x6a3f22, -8.0, 0.4, -14.7);            // coffee table
  [[-8.7, -15.0], [-7.3, -15.0], [-8.7, -14.4], [-7.3, -14.4]]
    .forEach(([x, z]) => box(0.08, 0.4, 0.08, 0x6a3f22, x, 0, z));
  solidRect(-8.0, -14.7, 1.5, 0.8);
  box(0.35, 1.4, 1.5, 0x8b5a2b, -9.7, 0, -15.7, SOL);         // bookshelf
  const bookCols = [0xe84a5f, 0x4aa3e8, 0xffd23f, 0x6bd6a8, 0xc8a2ff];
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 5; i++) {
      box(0.22, 0.3, 0.08, bookCols[(i + row) % 5], -9.6, 0.1 + row * 0.45, -16.3 + i * 0.25, { cast: false });
    }
  }
  cyl(0.28, 0.4, 0xc7683c, -3.7, 0, -12.7, SOL);              // plant
  ball(0.45, 0x3d9a54, -3.7, 0.85, -12.7);
  flat(3.4, 2.2, 0xd96c6c, -7.8, -14.7);                      // rug

  // ================= DINING AREA =================
  box(2.0, 0.08, 1.2, 0x8b5a2b, 0, 0.75, -15.0);              // table
  [[-0.9, -15.5], [0.9, -15.5], [-0.9, -14.5], [0.9, -14.5]]
    .forEach(([x, z]) => box(0.1, 0.75, 0.1, 0x6a3f22, x, 0, z));
  solidRect(0, -15.0, 2.0, 1.2);
  function chair(x, z, backDz) {
    box(0.5, 0.07, 0.5, 0xc8794a, x, 0.45, z);
    box(0.5, 0.5, 0.06, 0xc8794a, x, 0.52, z + backDz);
    [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]
      .forEach(([dx, dz]) => box(0.05, 0.45, 0.05, 0x6a3f22, x + dx, 0, z + dz));
    solidRect(x, z, 0.5, 0.5);
  }
  chair(-0.5, -16.0, -0.22); chair(0.5, -16.0, -0.22);
  chair(-0.5, -14.0, 0.22);  chair(0.5, -14.0, 0.22);
  box(0.4, 0.9, 1.2, 0xa8793f, 2.7, 0, -13.2, SOL);           // sideboard
  cyl(0.08, 0.3, 0x6bb6d6, 2.7, 0.9, -13.2);                  // vase
  flat(3.0, 2.2, 0xc8a96a, 0, -15.0);                         // rug

  // ================= PLAYROOM =================
  box(0.4, 1.1, 2.4, 0xe08a4b, 9.7, 0, -15.0, SOL);           // toy shelf
  box(0.25, 0.25, 0.25, 0xe84a5f, 9.7, 1.1, -15.8);
  box(0.25, 0.25, 0.25, 0x4aa3e8, 9.7, 1.1, -15.0);
  box(0.25, 0.25, 0.25, 0xffd23f, 9.7, 1.1, -14.2);
  box(0.4, 0.4, 0.4, 0xe84a5f, 8.0, 0, -13.0);                // block tower
  box(0.4, 0.4, 0.4, 0x4aa3e8, 8.0, 0.4, -13.0, { ry: 0.3 });
  box(0.4, 0.4, 0.4, 0xffd23f, 8.0, 0.8, -13.0, { ry: 0.6 });
  solidRect(8.0, -13.0, 0.5, 0.5);
  box(0.3, 0.3, 0.3, 0x6bd6a8, 6.4, 0, -13.5, { ry: 0.5 });   // loose blocks
  box(0.3, 0.3, 0.3, 0xc8a2ff, 6.8, 0, -13.2, { ry: 0.2 });
  ball(0.25, 0xff4d4d, 5.4, 0.27, -14.2);                     // ball
  flat(4.0, 3.0, 0xff8fb1, 6.8, -14.8);                       // play mats
  flat(2.0, 2.0, 0x6bd6a8, 6.8, -14.8, 0.04);
  box(1.5, 1.0, 0.04, 0x8b5a2b, 4.6, 0.3, -17.82, { cast: false });   // blackboard
  box(1.4, 0.9, 0.06, 0x2f5d4a, 4.6, 0.35, -17.8, { cast: false });

  // ================= GARDEN =================
  for (let z = -11; z <= -3; z += 1) flat(1.2, 0.7, 0xd9c9a3, 0, z, 0.01);   // path
  flat(1.6, 0.8, 0x6b4a2f, 0, -11.5, 0.01);                                   // doormat
  glow(new THREE.SphereGeometry(0.12, 10, 8), 0xffe2a0, 1.45, 1.5, -11.8);    // porch lamp
  function gardenBed(x, z, w, d) {
    box(w, 0.35, d, 0x8b5a2b, x, 0, z, SOL);
    box(w - 0.3, 0.05, d - 0.3, 0x4a2f1b, x, 0.35, z, { cast: false });
    for (let i = 0; i < 5; i++) {
      ball(0.14, i % 2 ? 0x57c26b : 0x3fa75a, x - w / 2 + 0.5 + i * ((w - 1) / 4), 0.5, z);
    }
  }
  gardenBed(-5.5, -8.0, 3.0, 1.6);
  gardenBed(-5.5, -5.0, 3.0, 1.6);
  gardenBed(5.5, -8.0, 3.0, 1.6);
  [[-9.6, -10.8], [9.6, -10.8], [-8.4, -10.9], [8.4, -10.9]].forEach(([x, z]) => {
    ball(0.55, 0x2f8a4f, x, 0.5, z);
    solidRect(x, z, 0.9, 0.9);
  });

  // Trees
  const r = rng(7);
  let placed = 0;
  for (let tries = 0; tries < 400 && placed < 38; tries++) {
    const a = r() * Math.PI * 2, d = 10 + r() * 26;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (x > -14 && x < 14 && z < -8.5 && z > -28) continue;
    if (Math.abs(x) < 2.2 && z > -11 && z < 4) continue;
    if (Math.hypot(x, z) < 8) continue;
    const big = r() > 0.4;
    cyl(0.22, 1.5, 0x6b4a2f, x, 0, z, SOL);
    ball(big ? 1.25 : 0.95, big ? 0x2f8a4f : 0x3da35d, x, 2.0, z);
    placed++;
  }
  // Flowers
  const pal = [0xff8fb1, 0xffd166, 0x9be7ff, 0xc8a2ff];
  for (let i = 0, n = 0; i < 500 && n < 90; i++) {
    const a = r() * Math.PI * 2, d = 3 + r() * 14;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (z < -9.2 && Math.abs(x) < 12) continue;
    if (Math.abs(x) < 1.1 && z < 0) continue;
    ball(0.07, pal[n % 4], x, 0.08, z, { cast: false });
    n++;
  }

  // ================= BUILD MESHES =================
  for (const b of batches.values()) {
    const geo = merge(b.geoms);
    b.geoms.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.85 }));
    mesh.castShadow = b.cast;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  batches.clear();

  // ================= QUERIES =================
  function roomAt(x, z) {
    for (const rm of ROOMS) {
      if (x >= rm.x1 && x <= rm.x2 && z >= rm.z1 && z <= rm.z2) return rm.name;
    }
    return z < -24.2 ? 'Backyard' : 'Garden';
  }

  // Push a circle (the baby) out of walls, furniture, trees and the island edge.
  function resolve(p, rad) {
    const d = Math.hypot(p.x, p.z);
    if (d > 36) { p.x *= 36 / d; p.z *= 36 / d; }
    for (let iter = 0; iter < 2; iter++) {
      for (const c of colliders) {
        if (p.x < c.x1 - rad || p.x > c.x2 + rad || p.z < c.z1 - rad || p.z > c.z2 + rad) continue;
        const cx = Math.max(c.x1, Math.min(p.x, c.x2));
        const cz = Math.max(c.z1, Math.min(p.z, c.z2));
        const dx = p.x - cx, dz = p.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= rad * rad) continue;
        if (d2 > 1e-8) {
          const dd = Math.sqrt(d2), k = (rad - dd) / dd;
          p.x += dx * k;
          p.z += dz * k;
        } else {
          const l = p.x - c.x1, rr = c.x2 - p.x, t = p.z - c.z1, b = c.z2 - p.z;
          const m = Math.min(l, rr, t, b);
          if (m === l) p.x = c.x1 - rad;
          else if (m === rr) p.x = c.x2 + rad;
          else if (m === t) p.z = c.z1 - rad;
          else p.z = c.z2 + rad;
        }
      }
    }
  }

  return { group, colliders, rooms: ROOMS, roomAt, resolve };
    }
