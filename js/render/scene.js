import * as THREE from 'three';

const KEYS = [
  { h: 0,    top: 0x0a0b2a, hor: 0x23205a, sun: 0x9aa6ff, si: 0.5,  hs: 0x4a54a0, hg: 0x1a1740, hi: 0.85, fog: 0x1b1848 },
  { h: 5,    top: 0x0d1030, hor: 0x2f2766, sun: 0xa4aeff, si: 0.5,  hs: 0x4f58a8, hg: 0x201c48, hi: 0.85, fog: 0x231f55 },
  { h: 6.3,  top: 0x3b4d88, hor: 0xff9a68, sun: 0xffb27a, si: 1.0,  hs: 0xd6b0c0, hg: 0x54485f, hi: 0.8,  fog: 0xe9a888 },
  { h: 8,    top: 0x4d8fe0, hor: 0xc2e1ff, sun: 0xfff1d6, si: 1.5,  hs: 0xcfe3ff, hg: 0x628058, hi: 0.95, fog: 0xbfdaf5 },
  { h: 12,   top: 0x2f7be0, hor: 0xaed6ff, sun: 0xffffff, si: 1.8,  hs: 0xd6e8ff, hg: 0x6a8a5a, hi: 1.0,  fog: 0xb6d8f7 },
  { h: 16.5, top: 0x3a82d8, hor: 0xc9dcf4, sun: 0xffe6b8, si: 1.6,  hs: 0xd2e0f5, hg: 0x68805a, hi: 0.95, fog: 0xc4daf0 },
  { h: 18.5, top: 0x4b4b92, hor: 0xff7d4d, sun: 0xff8e52, si: 1.0,  hs: 0xdba6ae, hg: 0x4f4259, hi: 0.8,  fog: 0xe88c66 },
  { h: 20,   top: 0x15153f, hor: 0x3a2a62, sun: 0x8a94ff, si: 0.55, hs: 0x464e90, hg: 0x1d1a40, hi: 0.85, fog: 0x2a2255 },
  { h: 24,   top: 0x0a0b2a, hor: 0x23205a, sun: 0x9aa6ff, si: 0.5,  hs: 0x4a54a0, hg: 0x1a1740, hi: 0.85, fog: 0x1b1848 },
];
const WX = {
  clear:  { cover: 0.35, dim: 0,    rain: 0, snow: 0 },
  cloudy: { cover: 0.85, dim: 0.3,  rain: 0, snow: 0 },
  rain:   { cover: 1.0,  dim: 0.55, rain: 1, snow: 0 },
  snow:   { cover: 0.9,  dim: 0.35, rain: 0, snow: 1 },
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createScene(canvas) {
  const api = { onError: null };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => location.reload());

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b1440);
  scene.fog = new THREE.Fog(0x1b1440, 25, 75);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 1.8, 5.4);

  // ---- Lights ----
  const hemi = new THREE.HemisphereLight(0xbfb3ff, 0x2a1f55, 0.9);
  const sun = new THREE.DirectionalLi
