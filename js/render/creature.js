import * as THREE from 'three';

const mat = (color, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.65, ...extra });
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const EXPR = {
  neutral:   { sx: 0.8, sy: 0.45, open: false, tilt: 0.35 },
  happy:     { sx: 1.3, sy: 1.0,  open: false, tilt: 0.25 },
  surprised: { sx: 1,   sy: 1,    open: true,  tilt: 0.1 },
  sad:       { sx: 0.9, sy: -0.8, open: false, tilt: 0.9 },
};

export function createCreature() {
  const root = new THREE.Group();   // feet at y = 0, faces +z
  const rig = new THREE.Group();
  root.add(rig);

  const bodyMat = mat(0x8fd8c8), footMat = mat(0x6fc0b0), bellyMat = mat(0xfff0c8);
  const pinkMat = mat(0xff9fb0), darkMat = mat(0x2b1b2e, { roughness: 0.25 });
  const whiteMat = mat(0xffffff, { roughness: 0.2 }), mouthMat = mat(0x7a2b3a);
  const glowMat = mat(0xffd36b, { emissive: 0xffc23d, emissiveIntensity: 0.9 });

  // Body + belly
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 18), bodyMat);
  body.position.y = 0.36;
  body.scale.set(1, 0.95, 0.95);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.25, 20, 14), bellyMat);
  belly.position.set(0, 0.33, 0.22);
  belly.scale.set(1, 1, 0.5);
  rig.add(body, belly);

  // Head
  const head = new
