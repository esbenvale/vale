import * as THREE from 'three';

const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, ...o });
const sph = (r, c, o) => new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat(c, o));

// Home toys (absolute coordinates)
export const HOME_TOYS = [
  { kind: 'ball', color: 0x4aa3e8, x: 4.8, z: -16.2 },
  { kind: 'ball', color: 0xff4d4d, x: 5.4, z: -14.2 },
  { kind: 'ball', color: 0x6bd6a8, x: -6.0, z: -14.0 },
  { kind: 'block', color: 0xe84a5f, x: 7.6, z: -13.2 },
  { kind: 'block', color: 0x4aa3e8, x: 8.1, z: -13.2 },
  { kind: 'block', color: 0xffd23f, x: 8.6, z: -13.2 },
  { kind: 'block', color: 0x6bd6a8, x: 7.85, z: -13.7 },
  { kind: 'block', color: 0xc8a2ff, x: 8.35, z: -13.7 },
  { kind: 'car', color: 0xffd23f, x: 6.2, z: -16.8 },
  { kind: 'teddy', color: 0xb8793f, x: 8.8, z: -16.8 },
  { kind: 'tubduck', x: 6.6, z: -23.2, bounds: { x1: 6.3, x2: 7.0, z1: -23.6, z2: -22.8 } },
  { kind: 'minball', color: 0xff6b6b, x: 6.2, z: -21.8 },
  { kind: 'minball', color: 0x4aa3e8, x: 6.5, z: -21.6 },
  { kind: 'minball', color: 0x6bd6a8, x: 5.9, z: -21.5 },
];

const K = {
  ball:     { r: 0.22, y: 0.22, fr: 1.4,  bounce: 0.75, push: 1.0,  roll: true,   snd: 'kick' },
  minball:  { r: 0.10, y: 0.10, fr: 1.8,  bounce: 0.7,  push: 1.3,  roll: true,   snd: 'kick' },
  snowball: { r: 0.18, y: 0.18, fr: 2.4,  bounce: 0.35, push: 1.0,  roll: true,   snd: 'pop' },
  block:    { r: 0.2,  y: 0.17, fr: 5.5,  bounce: 0.3,  push: 0.75, spin: true,   snd: 'click' },
  car:      { r: 0.3,  y: 0,    fr: 1.0,  bounce: 0.5,  push: 1.1,  face: true,   snd: 'pop' },
  teddy:    { r: 0.28, y: 0,    fr: 6.0,  bounce: 0.2,  push: 0.7,  wobble: true, snd: 'squeak' },
  sled:     { r: 0.38, y: 0,    fr: 0.55, bounce: 0.3,  push: 1.0,  face: true,   snd: 'click' },
  tubduck:  { r: 0.13, y: 0,    tub: true, snd: 'squeak' },
};

function build(kind, color = 0xffffff) {
  const g = new THREE.Group();
  const put = (m, x = 0, y = 0, z = 0) => { m.
