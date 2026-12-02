import * as THREE from 'three';
import { sfx } from '../audio.js';

const PI = Math.PI;
export const BABY_SCALE = 0.75;
const CRACK_AT = [0.2, 0.45, 0.7, 0.9];
const CRACK_TEXT = ['A tiny crack…', 'Something is moving inside!', "It's trying to get out!", 'Almost there…'];

function rng(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function eggProfile(a0, a1, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    const r = 0.62 * Math.sin(a) * (1.12 - 0.2 * (a / PI));
    const y = 0.78 * (1 - Math.cos(a));
    pts.push(new THREE.Vector2(Math.max(r, 0.0001), y));
  }
  return pts;
}

// One canvas texture; cracks are redrawn on top as the egg weakens.
function buildEggTexture() {
  const W = 512;
  const baseC = document.createElement('canvas');
  baseC.width = baseC.height = W;
  const g = baseC.getContext('2d');
  const r = rng(11);
  const grad = g.createLinearGradient(0, 0, 0, W);
  grad.addColorStop(0, '#fff6dc');
  grad.addColorStop(1, '#e3c999');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, W);

  g.fillStyle = '#5d4fb8';
  for (let x = 0; x < W; x += 32) {
    g.beginPath(); g.moveTo(x, 300); g.lineTo(x + 16, 340); g.lineTo(x + 32, 300); g.closePath(); g.fill();
  }
  g.fillRect(0, 346, W, 5);
  for (let i = 0; i < 46; i++) {
    g.fillStyle = `rgba(${(90 + r() * 60) | 0},${(80 + r() * 60) | 0},${(180 + r() * 60) | 0},${0.18 + r() * 0.25})`;
    g.beginPath();
    g.ellipse(r() * W, r() * W, 5 + r() * 14, 4 + r() * 10, r() * 3, 0, PI * 2);
    g.fill();
  }

  const cr = rng(29);
  function path(x, y, n, dx, dy, jit, level) {
    const pts = [[x, y]];
    for (let i = 0; i < n; i++) {
      x += dx + (cr() - 0.5) * jit * 2;
      y += dy + (cr() - 0.5) * jit * 2;
      pts.push([x, y]);
    }
    return { level, pts };
  }
  const cracks = [
    path(262, 105, 5, -4, 24, 12, 1),
    path(240, 150, 5, -22, 14, 10, 2),
    path(258, 160, 4, 18, 16, 10, 2),
    path(200, 200, 5, -8, 22, 10, 3),
    path(300, 200, 5, 10, 22, 10, 3),
    path(110, 285, 14, 22, 2, 14, 4),
  ];

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = W;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  function paint(level) {
    const c = canvas.getContext('2d');
    c.drawImage(baseC, 0, 0);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const k of cracks) {
      if (k.level > level) continue;
      c.beginPath();
      c.moveTo(k.pts[0][0], k.pts[0][1]);
      for (let i = 1; i < k.pts.length; i++) c.lineTo(k.pts[i][0], k.pts[i][1]);
      c.strokeStyle = '#3b2412'; c.lineWidth = 7; c.stroke();
      c.strokeStyle = '#ffe6a0'; c.lineWidth = 3; c.stroke();
    }
    tex.needsUpdate = true;
  }
  paint(0);
  return { tex, paint };
}

const easeOutBack = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

export function createHatch({ scene, api, creature, particles, callbacks }) {
  const group = new THREE.Group();
  scene.add(group);
  const { tex, paint } = buildEggTexture();

  const eggMat = new THREE.MeshStandardMaterial({
    map: tex, roughness: 0.4, emissive: 0xffc870, emissiveIntensity: 0, side: THREE.DoubleSide,
  });
  const egg = new THREE.Mesh(new THREE.LatheGeometry(eggProfile(0, PI, 40), 48), eggMat);
  egg.rotation.y = PI;
  egg.castShadow = true;
  const wob = new THREE.Group();
  wob.add(egg);
  group.add(wob);

  // Bottom half of the shell that stays behind
  const baseMesh = new THREE.Mesh(
    new THREE.LatheGeometry(eggProfile(0, 1.27, 16), 48),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, side: THREE.DoubleSide }));
  baseMesh.rotation.y = PI;
  baseMesh.visible = false;
  baseMesh.castShadow = true;
  group.add(baseMesh);

  const nest = new THREE.Mesh(
    new THREE.TorusGeometry(0.85, 0.2, 10, 32),
    new THREE.MeshStandardMaterial({ color: 0xb98a4e, roughness: 1 }));
  nest.rotation.x = PI / 2;
  nest.position.y = 0.12;
  nest.receiveShadow = true;
  group.add(nest);

  const glow = new THREE.PointLight(0xffd27a, 0, 6);
  glow.position.set(0, 0.8, 0.3);
  group.add(glow);

  const shardMat = new THREE.MeshStandardMaterial({ color: 0xf1e2bd, roughness: 0.6, side: THREE.DoubleSide, flatShading: true });
  const shards = [];
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.1 + Math.random() * 0.1, 0.22 + Math.random() * 0.2, 3), shardMat);
    m.visible = false;
    m.castShadow = true;
    group.add(m);
    shards.push({ m, v: new THREE.Vector3(), spin: new THREE.Vector3(), settled: true });
  }

  const camIntro = new THREE.Vector3(0, 2.8, 9.5), camStart = new THREE.Vector3(0, 1.7, 5.4);
  const camHome = new THREE.Vector3(0, 1.2, 4.0), lookHome = new THREE.Vector3(0, 0.65, 1.0);
  const lookA = new THREE.Vector3(-2, 0.9, 3), lookB = new THREE.Vector3(2, 1.1, 3);

  let phase = 'idle', T = 0, progress = 0, crackLevel = 0, burst = 0, nextBurst = 2;
  let hatchedFired = false, popped = false, timeline = [], tlI = 0;

  function say(t) { callbacks.caption(t); }

  function motion(t) {
    const p = progress;
    wob.rotation.z = Math.sin(t * 2) * 0.02 * (1 + p * 3) + Math.sin(t * 30) * 0.09 * burst;
    wob.rotation.x = Math.cos(t * 1.7) * 0.015 * (1 + p * 2) + Math.cos(t * 26) * 0.05 * burst;
    wob.position.y = Math.abs(Math.sin(t * 25)) * 0.03 * burst;
  }

  function start() {
    phase = 'intro'; T = 0; progress = 0; crackLevel = 0; burst = 0; nextBurst = 2;
    popped = false; hatchedFired = false;
    paint(0);
    egg.visible = true; baseMesh.visible = false; nest.visible = true;
    shards.forEach((s) => { s.m.visible = false; s.settled = true; });
    eggMat.emissiveIntensity = 0; glow.intensity = 0;
    creature.root.visible = false;
    api.goTo(camIntro, new THREE.Vector3(0, 1, 0), 3, true);
    api.goTo(camStart, new THREE.Vector3(0, 0.85, 0), 0.5);
  }

  function onCrack(i) {
    paint(i + 1);
    sfx.crack();
    burst = 1;
    say(CRACK_TEXT[i]);
    api.shake(0.04);
    particles.burst(0, 0.9 + i * 0.1, 0.55, 14, { speed: 1.2, color: [1, 0.9, 0.5], gravity: -2, life: 0.9 });
    navigator.vibrate?.(30);
  }

  function tap() {
    if (phase !== 'warm') return;
    progress = Math.min(1, progress + 0.08);
    burst = Math.max(burst, 0.6);
    sfx.tap();
    particles.burst(0, 0.9, 0.6, 6, { speed: 1, color: [1, 0.9, 0.5], gravity: -2, life: 0.8 });
    navigator.vibrate?.(12);
  }

  function startHatch() {
    phase = 'hatch'; T = 0; popped = false;
    say('');
    api.goTo(new THREE.Vector3(0, 1.4, 4.2), new THREE.Vector3(0, 0.8, 0), 1.2);
    sfx.crack();
    setTimeout(() => sfx.crack(), 250);
    setTimeout(() => sfx.crack(), 550);
  }

  function pop() {
    popped = true;
    egg.visible = false;
    baseMesh.visible = true;
    wob.rotation.set(0, 0, 0);
    wob.position.y = 0;
    callbacks.flash();
    sfx.hatch();
    api.shake(0.25);
    navigator.vibrate?.([40, 30, 80]);
    particles.burst(0, 0.8, 0, 70, { speed: 3.2, color: [1, 0.85, 0.4], up: 2, gravity: -4, life: 1.6 });
    particles.burst(0, 0.8, 0, 40, { speed: 2, color: [0.6, 0.9, 1], up: 1, gravity: -1, life: 2 });
    for (const s of shards) {
      const a = Math.random() * PI * 2, r = 0.35 + Math.random() * 0.25;
      s.m.visible = true;
      s.settled = false;
      s.m.position.set(Math.cos(a) * r, 0.5 + Math.random() * 0.8, Math.sin(a) * r);
      s.v.set(Math.cos(a) * (1.5 + Math.random() * 2.5), 2.5 + Math.random() * 3, Math.sin(a) * (1.5 + Math.random() * 2.5));
      s.spin.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
      s.m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    }
    creature.root.visible = true;
    creature.root.position.set(0, 0.12, 0);
    creature.root.scale.setScalar(0.01);
    creature.setEyesOpen(0, true);
    creature.lookAt(null);
    if (!hatchedFired) { hatchedFired = true; callbacks.onHatched(); }
  }

  function beginReveal() {
    phase = 'reveal'; T = 0; tlI = 0;
    timeline = [
      { at: 0.4, fn: () => { creature.setEyesOpen(1); creature.react('surprised'); } },
      { at: 1.5, fn: () => creature.lookAt(lookA) },
      { at: 2.4, fn: () => creature.lookAt(lookB) },
      { at: 3.3, fn: () => creature.lookAt(null) },
      { at: 4.2, fn: () => { sfx.pop(); api.goTo(camHome, lookHome, 1.5); creature.lookAt(api.camera.position); } },
      { at: 4.8, fn: () => { creature.react('hello'); say('Hello, little one.'); } },
      { at: 6.3, fn: () => { phase = 'free'; callbacks.onRevealReady(); } },
    ];
  }

  function animateShards(dt) {
    for (const s of shards) {
      if (s.settled || !s.m.visible) continue;
      s.v.y -= 9 * dt;
      s.m.position.addScaledVector(s.v, dt);
      s.m.rotation.x += s.spin.x * dt;
      s.m.rotation.y += s.spin.y * dt;
      s.m.rotation.z += s.spin.z * dt;
      if (s.m.position.y < 0.05) {
        s.m.position.y = 0.05;
        if (s.v.y < -1.2) { s.v.y *= -0.3; s.v.x *= 0.6; s.v.z *= 0.6; s.spin.multiplyScalar(0.5); }
        else s.settled = true;
      }
    }
  }

  function update(dt, t) {
    animateShards(dt);
    if (phase === 'idle' || phase === 'free') return;
    T += dt;

    if (phase === 'intro') {
      motion(t);
      if (T > 0.4 && !update.c1) { update.c1 = true; say('Deep in a quiet, glowing meadow…'); }
      if (T > 3.0 && !update.c2) { update.c2 = true; say('…something is stirring.'); }
      if (T > 5.6) { phase = 'warm'; T = 0; update.c1 = update.c2 = false; say('Tap the egg gently. It can feel you.'); }
    } else if (phase === 'warm') {
      progress = Math.min(1, progress + 0.035 * dt);
      nextBurst -= dt;
      if (nextBurst <= 0) {
        burst = 0.5 + progress * 0.5;
        nextBurst = 2.5 - progress * 1.5 + Math.random() * 1.5;
        sfx.tap();
      }
      burst = Math.max(0, burst - dt * 1.2);
      motion(t);
      eggMat.emissiveIntensity = progress * 0.4 + Math.sin(t * 3) * 0.1 * progress;
      glow.intensity = progress * 9;
      while (crackLevel < 4 && progress >= CRACK_AT[crackLevel]) { onCrack(crackLevel); crackLevel++; }
      if (progress >= 1) startHatch();
    } else if (phase === 'hatch') {
      if (!popped) {
        const k = Math.min(1, T / 0.9);
        burst = 1.2;
        motion(t);
        eggMat.emissiveIntensity = 0.5 + k * 1.5;
        glow.intensity = 9 + k * 18;
        api.shake(0.03 * k);
        if (T >= 0.9) pop();
      } else {
        const pt = T - 0.9;
        const s = BABY_SCALE * easeOutBack(Math.min(1, pt / 0.8));
        creature.root.scale.setScalar(Math.max(0.01, s));
        glow.intensity = Math.max(0, 27 - pt * 20);
        if (pt > 1.6) beginReveal();
      }
    } else if (phase === 'reveal') {
      glow.intensity = Math.max(0, glow.intensity - dt * 3);
      while (tlI < timeline.length && T >= timeline[tlI].at) { timeline[tlI].fn(); tlI++; }
      if (T >= 3.3 && T < 4.1) {
        const k = (T - 3.3) / 0.8, e = k * k * (3 - 2 * k);
        creature.root.position.set(0, (1 - e) * 0.12 + Math.sin(k * PI) * 0.5, e * 1.1);
      } else if (T >= 4.1) {
        creature.root.position.set(0, 0, 1.1);
      }
    }
  }

  function finishInstant(scale = BABY_SCALE) {
    phase = 'free';
    egg.visible = false; baseMesh.visible = true; nest.visible = true;
    glow.intensity = 0; eggMat.emissiveIntensity = 0;
    wob.position.y = 0; wob.rotation.set(0, 0, 0);
    shards.forEach((s, i) => {
      const a = (i / shards.length) * PI * 2 + Math.random() * 0.4, r = 0.9 + Math.random() * 0.5;
      s.m.visible = true; s.settled = true;
      s.m.position.set(Math.cos(a) * r, 0.05, Math.sin(a) * r);
      s.m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    });
    creature.root.visible = true;
    creature.root.position.set(0, 0, 1.1);
    creature.root.scale.setScalar(scale);
    creature.setEyesOpen(1, true);
    creature.lookAt(null);
    api.goTo(camHome, lookHome, 2, true);
  }

  function skip() {
    if (phase === 'idle' || phase === 'free') return;
    finishInstant();
    say('');
    if (!hatchedFired) { hatchedFired = true; callbacks.onHatched(); }
    callbacks.onRevealReady();
  }

  function restore(scale) { hatchedFired = true; finishInstant(scale); }

  return { start, update, tap, skip, restore, eggMesh: egg, getPhase: () => phase };
}
