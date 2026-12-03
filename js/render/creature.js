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

const GROWTH_ANIM = {
  baby:     { breath: 1.15, tail: 1.15, hop: 0.25 },
  juvenile: { breath: 1.0,  tail: 1.0,  hop: 0.25 },
  adult:    { breath: 0.9,  tail: 0.85, hop: 0.27 },
  elder:    { breath: 0.78, tail: 0.7,  hop: 0.18 },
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
  const head = new THREE.Group();
  head.position.y = 0.78;
  rig.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.4, 28, 22), bodyMat);
  skull.scale.set(1.05, 0.95, 1);
  head.add(skull);

  function makeEar(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.24, 0.3, 0);
    const outer = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.28, 6, 12), bodyMat);
    outer.position.y = 0.2;
    const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.18, 4, 8), pinkMat);
    inner.position.set(0, 0.2, 0.05);
    pivot.add(outer, inner);
    head.add(pivot);
    return pivot;
  }
  const earL = makeEar(-1), earR = makeEar(1);

  function makeEye(side) {
    const g = new THREE.Group();
    g.position.set(side * 0.16, 0.05, 0.33);
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), whiteMat);
    white.scale.set(1, 1.15, 0.6);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.065, 16, 12), darkMat);
    pupil.position.z = 0.035;
    pupil.scale.set(1, 1.1, 0.6);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), whiteMat);
    shine.position.set(0.025, 0.03, 0.06);
    pupil.add(shine);
    g.add(white, pupil);
    head.add(g);
    return { g, pupil };
  }
  const eyeL = makeEye(-1), eyeR = makeEye(1);

  function makeCheek(side) {
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), pinkMat);
    c.position.set(side * 0.25, -0.06, 0.3);
    c.scale.set(1, 0.7, 0.3);
    c.rotation.y = side * 0.5;
    head.add(c);
  }
  makeCheek(-1); makeCheek(1);

  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 16, Math.PI), mouthMat);
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.05, 0.39);
  const mouthO = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), mouthMat);
  mouthO.scale.set(1, 1.2, 0.4);
  mouthO.position.set(0, -0.09, 0.39);
  mouthO.visible = false;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), darkMat);
  nose.scale.set(1.3, 0.8, 0.7);
  nose.position.set(0, -0.005, 0.395);
  head.add(smile, mouthO, nose);

  // Arms
  function makeArm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.3, 0.5, 0.05);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.14, 4, 8), bodyMat);
    arm.position.y = -0.12;
    pivot.add(arm);
    rig.add(pivot);
    return pivot;
  }
  const armL = makeArm(-1), armR = makeArm(1);

  // Feet (animated for walking)
  const [footL, footR] = [-1, 1].map((side) => {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), footMat);
    f.position.set(side * 0.17, 0.06, 0.08);
    f.scale.set(1, 0.6, 1.3);
    rig.add(f);
    return f;
  });

  // Tail with a glowing tip
  const tail = new THREE.Group();
  tail.position.set(0, 0.2, -0.3);
  const tailBall = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), bodyMat);
  tailBall.position.set(0, 0.04, -0.08);
  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), glowMat);
  tailTip.position.set(0, 0.1, -0.17);
  tail.add(tailBall, tailTip);
  rig.add(tail);

  root.traverse((m) => { if (m.isMesh) m.castShadow = true; });

  // ---- Animation state ----
  const S = {
    blink: 2, blinking: 0, eyes: 1, eyesTarget: 1,
    look: null, expr: 'neutral', exprHold: 0,
    hopT: -1, hopCount: 0, hopH: 0.25,
    waveT: 0, waveK: 0, giggleT: 0, squint: false,
    danceT: 0, spinT: -1,
    moveK: 0, moveTarget: 0, phase: 0, speed: 0, run: false,
    growth: 'baby',
  };
  const hw = new THREE.Vector3(), dir = new THREE.Vector3(), q = new THREE.Quaternion();
  const api = { root, onSound: null };

  function setExpression(name, hold = 0) { S.expr = name; S.exprHold = hold; }

  function react(name) {
    if (name === 'hello') {
      S.waveT = 1.8; setExpression('happy', 2.2); api.onSound?.('hello');
    } else if (name === 'giggle') {
      S.hopT = 0; S.hopCount = 2; S.giggleT = 1.0; setExpression('happy', 1.4); api.onSound?.('giggle');
    } else if (name === 'surprised') {
      setExpression('surprised', 0.9); api.onSound?.('squeak');
    } else if (name === 'dance') {
      S.danceT = 2.8; S.hopT = 0; S.hopCount = 2; setExpression('happy', 3); api.onSound?.('giggle');
    } else if (name === 'spin') {
      S.spinT = 0; setExpression('happy', 1.2); api.onSound?.('hello');
    }
  }

  function update(dt, t) {
    const ga = GROWTH_ANIM[S.growth] || GROWTH_ANIM.baby;
    // Breathing
    const br = Math.sin(t * 2.2);
    rig.scale.set(1 - br * 0.008 * ga.breath, 1 + br * 0.018 * ga.breath, 1 - br * 0.008 * ga.breath);

    // Hop
    let hopY = 0;
    if (S.hopT >= 0) {
      S.hopT += dt;
      const k = S.hopT / 0.45;
      if (k >= 1) {
        S.hopCount--;
        S.hopT = S.hopCount > 0 ? 0 : -1;
      } else {
        hopY = Math.sin(k * Math.PI) * S.hopH;
      }
    }
    rig.position.y = hopY;

    // Walk / run cycle
    S.moveK = lerp(S.moveK, S.moveTarget, 1 - Math.exp(-10 * dt));
    S.phase += dt * (5 + S.speed * 2.4);
    const sn = Math.sin(S.phase), cs = Math.cos(S.phase);
    const stride = S.run ? 0.2 : 0.14;
    footL.position.z = 0.08 + sn * stride * S.moveK;
    footR.position.z = 0.08 - sn * stride * S.moveK;
    footL.position.y = 0.06 + Math.max(0, cs) * 0.06 * S.moveK;
    footR.position.y = 0.06 + Math.max(0, -cs) * 0.06 * S.moveK;
    rig.position.y += Math.abs(sn) * (S.run ? 0.05 : 0.03) * S.moveK;
    rig.rotation.x = lerp(rig.rotation.x, S.moveK * (S.run ? 0.14 : 0.05), 1 - Math.exp(-8 * dt));
    rig.rotation.z = sn * 0.04 * S.moveK;

    // Expression timer
    if (S.exprHold > 0) {
      S.exprHold -= dt;
      if (S.exprHold <= 0) S.expr = 'neutral';
    }
    const E = EXPR[S.expr];

    // Eyes: blinking, opening, squinting
    S.blink -= dt;
    if (S.blink <= 0) { S.blinking = 0.16; S.blink = 2 + Math.random() * 3.5; }
    S.blinking = Math.max(0, S.blinking - dt);
    S.eyes = lerp(S.eyes, S.eyesTarget, 1 - Math.exp(-5 * dt));
    S.giggleT = Math.max(0, S.giggleT - dt);
    S.squint = S.giggleT > 0;
    let open = S.eyes * (S.blinking > 0 ? 0.08 : 1) * (S.squint ? 0.45 : 1);
    if (S.expr === 'surprised') open = S.eyes * 1.15;
    eyeL.g.scale.y = eyeR.g.scale.y = Math.max(0.05, open);

    // Looking
    let yawT = Math.sin(t * 0.6) * 0.15, pitchT = Math.sin(t * 0.9) * 0.04;
    let px = 0, py = 0;
    if (S.look) {
      head.getWorldPosition(hw);
      dir.copy(S.look).sub(hw);
      root.getWorldQuaternion(q).invert();
      dir.applyQuaternion(q);
      const yaw = clamp(Math.atan2(dir.x, dir.z), -0.9, 0.9);
      const pitch = clamp(Math.atan2(dir.y, Math.hypot(dir.x, dir.z)), -0.45, 0.45);
      yawT = yaw * 0.7;
      pitchT = -pitch * 0.6;
      px = yaw * 0.045;
      py = pitch * 0.045;
    }
    const kh = 1 - Math.exp(-6 * dt);
    head.rotation.y = lerp(head.rotation.y, yawT, kh);
    head.rotation.x = lerp(head.rotation.x, pitchT, kh);
    head.rotation.z = S.giggleT > 0 ? Math.sin(t * 28) * 0.07 : lerp(head.rotation.z, 0, kh);
    for (const e of [eyeL, eyeR]) {
      e.pupil.position.x = lerp(e.pupil.position.x, px, kh);
      e.pupil.position.y = lerp(e.pupil.position.y, py, kh);
    }

    // Mouth + ears
    smile.visible = !E.open;
    mouthO.visible = E.open;
    const km = 1 - Math.exp(-12 * dt);
    smile.scale.x = lerp(smile.scale.x, E.sx, km);
    smile.scale.y = lerp(smile.scale.y, E.sy, km);
    smile.position.y = E.sy < 0 ? -0.115 : -0.05;
    const tilt = E.tilt + Math.sin(t * 2.7) * 0.04;
    earL.rotation.z = tilt;
    earR.rotation.z = -tilt;

    // Arms + tail
    S.waveT = Math.max(0, S.waveT - dt);
    S.waveK = lerp(S.waveK, S.waveT > 0 ? 1 : 0, 1 - Math.exp(-10 * dt));
    armR.rotation.z = 0.25 + S.waveK * (2.2 + Math.sin(t * 16) * 0.3);
    armL.rotation.z = -0.25 - Math.sin(t * 2.2) * 0.03;
    const swing = (1 - S.waveK) * S.moveK * (S.run ? 0.9 : 0.55);
    armL.rotation.x = sn * swing;
    armR.rotation.x = -sn * swing;
    tail.rotation.y = Math.sin(t * (S.expr === 'happy' || S.moveK > 0.5 ? 10 : 2.5)) * 0.5 * ga.tail;

    S.danceT = Math.max(0, S.danceT - dt);
    if (S.danceT > 0) {
      const beat = Math.sin(t * 10);
      rig.rotation.z += beat * 0.16;
      armL.rotation.z = -1.1 + beat * 0.35;
      armR.rotation.z = 1.1 + beat * 0.35;
      armL.rotation.x = beat * 0.35;
      armR.rotation.x = -beat * 0.35;
    }
    if (S.spinT >= 0) {
      S.spinT = Math.min(1, S.spinT + dt / 0.85);
      const k = S.spinT < 0.5 ? 2 * S.spinT * S.spinT : 1 - Math.pow(-2 * S.spinT + 2, 2) / 2;
      rig.rotation.y = k * Math.PI * 4;
      if (S.spinT >= 1) { S.spinT = -1; rig.rotation.y = 0; }
    } else rig.rotation.y = 0;
  }

  Object.assign(api, {
    update,
    react,
    setExpression,
    lookAt(v) { S.look = v; },          // pass a Vector3 (kept by reference) or null
    setEyesOpen(v, snap = false) { S.eyesTarget = v; if (snap) S.eyes = v; },
    setMove(speed, run) { S.speed = speed; S.run = run; S.moveTarget = speed > 0.05 ? 1 : 0; },
    setGrowth(stage) {
      S.growth = GROWTH_ANIM[stage] ? stage : 'baby';
      S.hopH = GROWTH_ANIM[S.growth].hop;
    },
    headWorld(out) { return head.getWorldPosition(out); },
    parts: { rig, head, smile, mouthO, bodyMat, footMat, footL, footR, armL, armR, earL, earR, eyeL, eyeR },
  });
  return api;
}
