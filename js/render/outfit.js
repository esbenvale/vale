import * as THREE from 'three';
import { BODY_COLORS } from '../sim/care.js';

const PI = Math.PI, cache = new Map();

function star(g, cx, cy, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -PI / 2 + (i * PI) / 5, d = i % 2 ? r * 0.45 : r; g.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d); }
  g.closePath(); g.fill();
}

function tex(kind, c1, c2) {
  const aliases = {
    polka: 'dots',
    'polka-dots': 'dots',
    checkerboard: 'checks',
    checkers: 'checks',
    star: 'stars',
    paw: 'paws',
    'paw-prints': 'paws',
    wave: 'waves',
  };
  kind = aliases[kind] || kind;

  const key = `${kind}:${c1}:${c2}`;
  if (cache.has(key)) return cache.get(key);

  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');

  g.fillStyle = c1;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = c2;
  g.strokeStyle = c2;
  g.lineWidth = 8;

  function heart(x, y, size) {
    g.save();
    g.translate(x, y);
    g.scale(size / 20, size / 20);
    g.beginPath();
    g.moveTo(0, 8);
    g.bezierCurveTo(-22, -5, -12, -20, 0, -8);
    g.bezierCurveTo(12, -20, 22, -5, 0, 8);
    g.fill();
    g.restore();
  }

  function paw(x, y) {
    g.beginPath();
    g.ellipse(x, y + 7, 10, 8, 0, 0, Math.PI * 2);
    g.fill();
    for (const [dx, dy] of [[-10, -7], [-3, -13], [5, -13], [12, -7]]) {
      g.beginPath();
      g.arc(x + dx, y + dy, 4, 0, Math.PI * 2);
      g.fill();
    }
  }

  function star(x, y, radius) {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const r = i % 2 ? radius * 0.45 : radius;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();
  }

  if (kind === 'stripes') {
    for (let y = 0; y < 128; y += 32) g.fillRect(0, y, 128, 15);
  } else if (kind === 'dots') {
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        g.beginPath();
        g.arc(16 + x * 32 + (y % 2) * 16, 16 + y * 32, 8, 0, Math.PI * 2);
        g.fill();
      }
    }
  } else if (kind === 'checks') {
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if ((x + y) % 2 === 0) g.fillRect(x * 32, y * 32, 32, 32);
      }
    }
  } else if (kind === 'stars') {
    for (const [x, y] of [[32, 32], [96, 32], [32, 96], [96, 96]]) star(x, y, 17);
  } else if (kind === 'zigzag') {
    g.beginPath();
    for (let row = 0; row < 3; row++) {
      const baseY = 12 + row * 48;
      g.moveTo(0, baseY);
      for (let x = 16; x <= 128; x += 16) {
        g.lineTo(x, baseY + (x / 16 % 2 ? 12 : -12));
      }
    }
    g.stroke();
  } else if (kind === 'hearts') {
    for (const [x, y] of [[32, 32], [96, 32], [32, 96], [96, 96]]) heart(x, y, 20);
  } else if (kind === 'clouds') {
    for (const [x, y] of [[32, 32], [96, 32], [32, 96], [96, 96]]) {
      g.beginPath();
      g.arc(x - 10, y + 2, 9, Math.PI * 0.5, Math.PI * 1.5);
      g.arc(x, y - 5, 12, Math.PI, 0);
      g.arc(x + 11, y + 2, 9, Math.PI * 1.5, Math.PI * 0.5);
      g.closePath();
      g.fill();
    }
  } else if (kind === 'paws') {
    for (const [x, y] of [[32, 32], [96, 32], [32, 96], [96, 96]]) paw(x, y);
  } else if (kind === 'diamonds') {
    for (let y = 16; y < 128; y += 32) {
      for (let x = 16; x < 128; x += 32) {
        g.beginPath();
        g.moveTo(x, y - 11);
        g.lineTo(x + 9, y);
        g.lineTo(x, y + 11);
        g.lineTo(x - 9, y);
        g.closePath();
        g.fill();
      }
    }
  } else if (kind === 'waves') {
    g.beginPath();
    for (let row = 0; row < 4; row++) {
      const y = row * 36 + 12;
      for (let x = 0; x <= 128; x += 2) {
        const py = y + Math.sin((x / 128) * Math.PI * 4) * 9;
        if (x === 0) g.moveTo(x, py);
        else g.lineTo(x, py);
      }
    }
    g.stroke();
  }

  const texture = new THREE.CanvasTexture(c);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 1.5);
  texture.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, texture);
  return texture;
}
export function createOutfit(creature, poses) {
  const P = creature.parts, rig = P.rig, head = P.head;
  const body = P.body || rig.children[0], belly = P.belly || rig.children[1];
  const root = new THREE.Group(), hg = new THREE.Group();
  rig.add(root); head.add(hg);
  let extra = [], anim = [];
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
  const mesh = (geo, mat, x = 0, y = 0, z = 0, parent = root) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
  };

  function clear() {
    for (const grp of [root, hg]) for (const m of [...grp.children]) {
      grp.remove(m);
      m.traverse((n) => { if (n.isMesh) { n.geometry.dispose(); n.material.dispose(); } });
    }
    for (const m of extra) { m.parent?.remove(m); m.geometry.dispose(); m.material.dispose(); }
    extra = []; anim = [];
  }

  function apply(cfg) {
    clear();
    poses.setBodyColor(BODY_COLORS[cfg.fur] ?? BODY_COLORS.mint);
    poses.setHat(false);
    const g = cfg.garment, c1 = cfg.c1, c2 = cfg.c2;
    const pat = () => new THREE.MeshStandardMaterial({ map: tex(cfg.pattern, c1, c2), roughness: 0.85, side: THREE.DoubleSide });
    belly.visible = g === 'none';
    const shell = (mat, t0 = 0, tl = PI) => {
      const m = mesh(new THREE.SphereGeometry(0.34, 24, 18, 0, PI * 2, t0, tl), mat);
      m.position.copy(body.position); m.scale.copy(body.scale).multiplyScalar(1.04); return m;
    };
    const sleeve = (side, len, mat) => {
      const arm = side < 0 ? P.armL : P.armR;
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, len, 4, 8), mat);
      m.position.y = -0.05 - len / 2; arm.add(m); extra.push(m);
    };

    if (g === 'tee') { shell(pat()); sleeve(-1, 0.05, pat()); sleeve(1, 0.05, pat()); }
    else if (g === 'hoodie') {
      shell(pat()); sleeve(-1, 0.16, pat()); sleeve(1, 0.16, pat());
      mesh(new THREE.SphereGeometry(0.26, 16, 12), pat(), 0, 0.55, -0.2).scale.set(1.1, 0.8, 0.6);
      mesh(new THREE.BoxGeometry(0.26, 0.11, 0.05), std(c2), 0, 0.22, 0.31);
    } else if (g === 'dress') {
      shell(pat());
      mesh(new THREE.CylinderGeometry(0.27, 0.5, 0.34, 24, 1, true), pat(), 0, 0.2, 0);
      mesh(new THREE.TorusGeometry(0.365, 0.025, 6, 24), std(c2), 0, 0.4, 0).rotation.x = PI / 2;
    } else if (g === 'overalls') {
      shell(std(c2), 0, PI * 0.5); shell(pat(), PI * 0.42, PI * 0.58);
      sleeve(-1, 0.05, std(c2)); sleeve(1, 0.05, std(c2));
      for (const s of [-1, 1]) {
        mesh(new THREE.BoxGeometry(0.05, 0.3, 0.03), std(c1), s * 0.12, 0.52, 0.27).rotation.z = s * 0.15;
        mesh(new THREE.SphereGeometry(0.03, 8, 6), std(0xffd23f), s * 0.12, 0.4, 0.31);
      }
    }

    const h = cfg.hat;
    if (h === 'party') {
      mesh(new THREE.ConeGeometry(0.17, 0.36, 16), std(0xff6b9a), 0, 0.52, 0.02, hg).rotation.z = 0.12;
      mesh(new THREE.SphereGeometry(0.05, 8, 6), std(0xffd23f), 0.04, 0.72, 0.02, hg);
    } else if (h === 'beanie') {
      mesh(new THREE.SphereGeometry(0.43, 24, 16, 0, PI * 2, 0, PI * 0.5), std(0x4aa3e8, { side: THREE.DoubleSide }), 0, 0.04, 0, hg).scale.set(1.08, 0.98, 1.06);
      mesh(new THREE.SphereGeometry(0.07, 10, 8), std(0xffffff), 0, 0.42, 0, hg);
    } else if (h === 'crown') {
      mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.14, 16, 1, true), std(0xffd23f, { side: THREE.DoubleSide, metalness: 0.4 }), 0, 0.4, 0, hg);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2; mesh(new THREE.ConeGeometry(0.05, 0.14, 6), std(0xffd23f), Math.cos(a) * 0.21, 0.52, Math.sin(a) * 0.21, hg); }
    } else if (h === 'wizard') {
      mesh(new THREE.ConeGeometry(0.24, 0.6, 16), std(0x5b3fd6), 0, 0.66, 0, hg).rotation.z = -0.1;
      mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.03, 20), std(0x5b3fd6), 0, 0.36, 0, hg);
    }

    const gl = cfg.glasses;
    if (gl === 'round') {
      for (const s of [-1, 1]) mesh(new THREE.TorusGeometry(0.11, 0.015, 8, 20), std(0x222233), s * 0.16, 0.05, 0.4, hg);
      mesh(new THREE.BoxGeometry(0.1, 0.015, 0.015), std(0x222233), 0, 0.06, 0.4, hg);
    } else if (gl === 'shades') {
      for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.2, 0.13, 0.03), std(0x15151f, { roughness: 0.2 }), s * 0.16, 0.05, 0.41, hg);
      mesh(new THREE.BoxGeometry(0.12, 0.02, 0.02), std(0x15151f), 0, 0.08, 0.41, hg);
    }

    const n = cfg.neck;
    if (n === 'scarf') {
      mesh(new THREE.TorusGeometry(0.31, 0.06, 8, 24), std(c2), 0, 0.52, 0).rotation.x = PI / 2;
      mesh(new THREE.BoxGeometry(0.1, 0.3, 0.04), std(c2), 0.12, 0.38, 0.3).rotation.z = 0.2;
    } else if (n === 'bow') {
      for (const s of [-1, 1]) mesh(new THREE.ConeGeometry(0.08, 0.14, 8), std(c2), s * 0.08, 0.5, 0.31).rotation.z = (s * PI) / 2;
      mesh(new THREE.SphereGeometry(0.035, 8, 6), std(c2), 0, 0.5, 0.31);
    } else if (n === 'bell') {
      mesh(new THREE.TorusGeometry(0.31, 0.022, 8, 24), std(0xe84a5f), 0, 0.52, 0).rotation.x = PI / 2;
      mesh(new THREE.SphereGeometry(0.05, 10, 8), std(0xffd23f, { metalness: 0.5 }), 0, 0.46, 0.3);
    }

    const bk = cfg.back;
    if (bk === 'cape') {
      const m = mesh(new THREE.BoxGeometry(0.55, 0.6, 0.03), std(c2, { side: THREE.DoubleSide }), 0, 0.38, -0.33);
      anim.push((t) => { m.rotation.x = 0.15 + Math.sin(t * 3) * 0.05; });
    } else if (bk === 'wings') {
      for (const s of [-1, 1]) {
        const pv = new THREE.Group(); pv.position.set(s * 0.2, 0.45, -0.28); root.add(pv);
        mesh(new THREE.SphereGeometry(0.2, 12, 8), std(c2, { transparent: true, opacity: 0.9 }), s * 0.18, 0.05, 0, pv).scale.set(1.2, 0.8, 0.12);
        anim.push((t) => { pv.rotation.z = s * (0.4 + Math.sin(t * 9) * 0.3); });
      }
    } else if (bk === 'pack') {
      mesh(new THREE.BoxGeometry(0.34, 0.4, 0.17), std(c2), 0, 0.38, -0.4);
      mesh(new THREE.BoxGeometry(0.22, 0.14, 0.05), std(0xffd23f), 0, 0.3, -0.5);
    }
  }

  return { apply, update: (dt, t) => { for (const f of anim) f(t); } };
               }
