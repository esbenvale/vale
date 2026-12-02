import * as THREE from 'three';

const lerp = (a, b, k) => a + (b - a) * k;

export function createPoses(creature) {
  const P = creature.parts;
  if (!P) throw new Error('creature.js is missing the "parts" line (patch step 1)');
  const st = { pose: null, lie: 0, sit: 0, held: 0, talk: 0, talkT: 0, listen: 0, listenT: 0, chew: false, dirt: 0 };
  const base = new THREE.Color(0x8fd8c8), dirtC = new THREE.Color(0x8a7458);

  // Party hat
  const hat = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.36, 16),
    new THREE.MeshStandardMaterial({ color: 0xff6b9a, roughness: 0.5 }));
  cone.position.y = 0.18;
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xffd23f }));
  pom.position.y = 0.38;
  hat.add(cone, pom);
  hat.position.set(0, 0.34, 0.02);
  hat.rotation.z = 0.12;
  hat.visible = false;
  P.head.add(hat);

  // Food held at the mouth
  const food = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10),
    new THREE.MeshStandardMaterial({ color: 0xffffff }));
  food.position.set(0, -0.12, 0.46);
  food.visible = false;
  P.head.add(food);

  // Runs AFTER creature.update each frame and overrides what it needs.
  function update(dt, t) {
    const k = 1 - Math.exp(-8 * dt);
    st.lie = lerp(st.lie, st.pose === 'lie' ? 1 : 0, k);
    st.sit = lerp(st.sit, st.pose === 'sit' ? 1 : 0, k);
    st.held = lerp(st.held, st.pose === 'held' ? 1 : 0, k);
    st.talk = lerp(st.talk, st.talkT, 1 - Math.exp(-20 * dt));
    st.listen = lerp(st.listen, st.listenT, k);

    if (st.lie > 0.01) {
      P.rig.rotation.x = lerp(P.rig.rotation.x, -1.5, st.lie);
      P.rig.position.y += 0.32 * st.lie;
    }
    if (st.sit > 0.01) {
      P.rig.position.y -= 0.1 * st.sit;
      P.footL.position.z = lerp(P.footL.position.z, 0.3, st.sit);
      P.footR.position.z = lerp(P.footR.position.z, 0.3, st.sit);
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

    let open = 0;
    if (st.talk > 0.04) open = st.talk;
    else if (st.chew) open = 0.3 + 0.3 * Math.sin(t * 14);
    if (open > 0) {
      P.smile.visible = false;
      P.mouthO.visible = true;
      P.mouthO.scale.set(1 + open * 0.3, 0.45 + open * 1.4, 0.4);
      P.head.rotation.x += st.talk > 0.04 ? -open * 0.08 : Math.sin(t * 14) * 0.03;
    }

    P.bodyMat.color.copy(base).lerp(dirtC, st.dirt * 0.55);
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
    setChewing(b) { st.chew = b; },
    setDirt(v) { st.dirt = v; },
    setBodyColor(hex) { base.setHex(hex); },
    setHat(b) { hat.visible = b; },
    setFood(color, frac = 1) {
      if (color == null) { food.visible = false; return; }
      food.visible = true;
      food.material.color.setHex(color);
      food.scale.setScalar(frac);
    },
  };
}
