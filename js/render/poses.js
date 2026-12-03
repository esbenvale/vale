import * as THREE from 'three';

const lerp = (a, b, k) => a + (b - a) * k;
const sstep = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const CYCLE = 0.87;   // one bite cycle (matches the 3 chomp sounds in actions.js)

export function createPoses(creature) {
  const P = creature.parts;
  if (!P) throw new Error('creature.js is missing "parts"');
  const st = {
    pose: null, lie: 0, sit: 0, held: 0, talk: 0, talkT: 0, listen: 0, listenT: 0, dirt: 0,
    chew: false, eat: 0, cycle: 0, lastU: 0, squash: 0, puff: 0, lick: 0, wasFood: false, frac: 1,
  };
  const base = new THREE.Color(0x8fd8c8), dirtC = new THREE.Color(0x8a7458);

  // Legacy party hat (the outfit system keeps it hidden)
  const hat = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.36, 16), new THREE.MeshStandardMaterial({ color: 0xff6b9a, roughness: 0.5 }));
  cone.position.y = 0.18;
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffd23f }));
  pom.position.y = 0.38;
  hat.add(cone, pom);
  hat.position.set(0, 0.34, 0.02);
  hat.rotation.z = 0.12;
  hat.visible = false;
  P.head.add(hat);

  // Food held in both hands
  const food = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
  food.visible = false;
  food.castShadow = true;
  P.rig.add(food);

  // Tongue for the lip-lick
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshStandardMaterial({ color: 0xff7a93 }));
  tongue.scale.set(1.2, 0.6, 0.8);
  tongue.position.set(0, -0.085, 0.385);
  tongue.visible = false;
  P.head.add(tongue);

  // Crumbs
  const crumbMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  const crumbs = [];
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.035), crumbMat);
    m.visible = false;
    P.rig.add(m);
    crumbs.push({ m, v: new THREE.Vector3(), life: 0 });
  }
  let ci = 0;
  function bite() {
    st.squash = 1;
    crumbMat.color.copy(food.material.color);
    for (let i = 0; i < 6; i++) {
      const c = crumbs[ci++ % crumbs.length];
      c.life = 0.7;
      c.m.visible = true;
      c.m.position.set((Math.random() - 0.5) * 0.12, 0.66, 0.44);
      c.v.set((Math.random() - 0.5) * 0.9, 0.5 + Math.random() * 0.6, 0.3 + Math.random() * 0.5);
    }
  }

  // Runs AFTER creature.update each frame and layers poses on top.
  function update(dt, t) {
    const k = 1 - Math.exp(-8 * dt);
    st.lie = lerp(st.lie, st.pose === 'lie' ? 1 : 0, k);
    st.sit = lerp(st.sit, st.pose === 'sit' ? 1 : 0, k);
    st.held = lerp(st.held, st.pose === 'held' ? 1 : 0, k);
    st.talk = lerp(st.talk, st.talkT, 1 - Math.exp(-20 * dt));
    st.listen = lerp(st.listen, st.listenT, k);
    const foodOn = food.visible;
    st.eat = lerp(st.eat, foodOn ? 1 : 0, 1 - Math.exp(-7 * dt));
    if (st.wasFood && !foodOn) { st.lick = 1.5; creature.setExpression('happy', 1.6); }
    st.wasFood = foodOn;
    st.lick = Math.max(0, st.lick - dt);

    if (st.lie > 0.01) {
      P.rig.rotation.x = lerp(P.rig.rotation.x, -1.5, st.lie);
      P.rig.position.y += 0.32 * st.lie;
    }
    const sit = Math.max(st.sit, st.eat * 0.9);
    if (sit > 0.01) {
      P.rig.position.y -= 0.1 * sit;
      P.footL.position.z = lerp(P.footL.position.z, 0.3, sit);
      P.footR.position.z = lerp(P.footR.position.z, 0.3, sit);
    }
    if (st.held > 0.01) {
      P.rig.position.y += 0.6 * st.held;
      const sw = Math.sin(t * 5) * 0.1;
      P.footL.position.z = lerp(P.footL.position.z, 0.08 + sw, st.held);
      P.footR.position.z = lerp(P.footR.position.z, 0.08 - sw, st.held);
      P.armL.rotation.z = lerp(P.armL.rotation.z, -1.2, st.held);
      P.armR.rotation.z = lerp(P.armR.rotation.z, 1.2, st.held);
    }
    if (st.listen > 0.05) {
      P.earL.rotation.z = lerp(P.earL.rotation.z, 0.05, st.listen);
      P.earR.rotation.z = lerp(P.earR.rotation.z, -0.05, st.listen);
      const e = lerp(P.eyeL.g.scale.y, 1.2, st.listen);
      P.eyeL.g.scale.y = e;
      P.eyeR.g.scale.y = e;
    }

    // ---- Eating ----
    let open = 0, puffT = 0;
    if (st.eat > 0.02) {
      let lift = 0.4;                                      // holding the food at the chest
      if (st.chew) {
        st.cycle += dt / CYCLE;
        const u = st.cycle % 1;
        if (u < st.lastU) bite();                          // cycle wrapped: next bite
        st.lastU = u;
        lift = u < 0.12 ? 1 : u < 0.4 ? 1 - sstep((u - 0.12) / 0.28) : u < 0.7 ? 0 : sstep((u - 0.7) / 0.3);
        open = lift > 0.8 ? 1 : (u > 0.12 && u < 0.7) ? 0.18 + 0.2 * (0.5 + 0.5 * Math.sin(t * 17)) : 0.1;
        puffT = u > 0.14 && u < 0.7 ? 1 : 0;
      } else open = 0.5 * lift;
      const e = st.eat;
      const ax = -1.0 - 0.3 * lift;
      P.armL.rotation.x = lerp(P.armL.rotation.x, ax, e);
      P.armR.rotation.x = lerp(P.armR.rotation.x, ax, e);
      P.armL.rotation.z = lerp(P.armL.rotation.z, 0.4, e);
      P.armR.rotation.z = lerp(P.armR.rotation.z, -0.4, e);
      P.head.rotation.x = lerp(P.head.rotation.x, 0.16 * lift, 0.25 * e);
      st.squash = Math.max(0, st.squash - dt * 6);
      const sq = st.squash * 0.35, f = st.frac;
      food.position.set(0, lerp(0.5, 0.7, lift), lerp(0.43, 0.47, lift));
      food.scale.set(f * (1 + sq), f * (1 - sq), f * (1 + sq));
    }
    st.puff = lerp(st.puff, puffT, 0.3);
    P.head.scale.set(1 + st.puff * 0.07, 1 - st.puff * 0.025, 1 + st.puff * 0.04);

    // ---- Lip lick + belly rub after eating ----
    tongue.visible = st.lick > 0;
    if (st.lick > 0) {
      tongue.position.x = Math.sin(t * 14) * 0.05;
      P.eyeL.g.scale.y = P.eyeR.g.scale.y = 0.45;
      P.armR.rotation.x = lerp(P.armR.rotation.x, -0.55 + Math.sin(t * 9) * 0.25, 0.6);
      P.armR.rotation.z = lerp(P.armR.rotation.z, -0.55, 0.6);
    }

    // ---- Mouth ----
    if (st.talk > 0.04) open = Math.max(open, st.talk);
    if (open > 0) {
      P.smile.visible = false;
      P.mouthO.visible = true;
      P.mouthO.scale.set(1 + open * 0.35, 0.4 + open * 1.5, 0.4);
    }

    // ---- Crumbs ----
    for (const c of crumbs) {
      if (c.life <= 0) continue;
      c.life -= dt;
      if (c.life <= 0) { c.m.visible = false; continue; }
      c.v.y -= 3.2 * dt;
      c.m.position.addScaledVector(c.v, dt);
      c.m.rotation.x += dt * 8;
      c.m.rotation.z += dt * 6;
      c.m.scale.setScalar(Math.max(0.05, c.life / 0.7));
    }

    const furColor = base.clone().lerp(dirtC, st.dirt * 0.55);
P.bodyMat.color.copy(furColor);
P.footMat.color.copy(furColor);
  }

  return {
    update,
    setPose(name) {
      const prev = st.pose;
      st.pose = name;
      if (name === 'held') creature.setExpression('happy', 999);
      else if (prev === 'held') creature.setExpression('neutral');
    },
    setTalk(v) { st.talkT = v; },
    setListening(b) { st.listenT = b ? 1 : 0; },
    setChewing(b) {
      if (b && !st.chew) { st.cycle = 0; st.lastU = 0; if (food.visible) bite(); }
      st.chew = b;
    },
    setDirt(v) { st.dirt = v; },
    setBodyColor(hex) { base.setHex(hex); },
    setHat(b) { hat.visible = b; },
    setFood(color, frac = 1) {
      if (color == null) { food.visible = false; return; }
      food.visible = true;
      food.material.color.setHex(color);
      st.frac = frac;
    },
  };
}
