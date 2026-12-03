export default function (H) {
  const { THREE: T, M, ease, sprite, clamp, lerp } = H;
  const PI = Math.PI;
  const rand = (a, b) => a + Math.random() * (b - a);
  const V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const turn = (cur, tgt, k) => cur + Math.atan2(Math.sin(tgt - cur), Math.cos(tgt - cur)) * k;

  const SPECIES = [
    { n: 'Minnow', e: '🐟', pts: 1, w: 45, c: 0x8ec5ff, s: 1 },
    { n: 'Goldfish', e: '🐠', pts: 2, w: 25, c: 0xffa63d, s: 1.15 },
    { n: 'Rainbow fish', e: '🌈', pts: 3, w: 14, c: 0xc86bff, s: 1.25 },
    { n: 'Pufferfish', e: '🐡', pts: 4, w: 9, c: 0xffd23f, s: 1.2, round: true },
    { n: 'Golden koi', e: '✨', pts: 8, w: 3, c: 0xffe066, s: 1.5 },
    { n: 'Old boot', e: '👢', pts: 0, w: 4, c: 0x6b4a2f, s: 1, boot: true },
  ];
  function pickSpecies() {
    let r = Math.random() * SPECIES.reduce((a, s) => a + s.w, 0);
    for (const s of SPECIES) { r -= s.w; if (r <= 0) return s; }
    return SPECIES[0];
  }

  function mkFish(color, s = 1, round = false) {
    const g = new T.Group(), mat = M(color, { roughness: 0.35 });
    const body = new T.Mesh(new T.SphereGeometry(0.16, 14, 10), mat);
    body.scale.set(round ? 1.1 : 0.62, round ? 1.05 : 0.85, round ? 1.1 : 1.6);
    const piv = new T.Group();
    piv.position.z = -(round ? 0.17 : 0.24);
    const tail = new T.Mesh(new T.ConeGeometry(0.1, 0.22, 4), mat);
    tail.rotation.x = PI / 2;
    tail.position.z = -0.1;
    tail.scale.set(0.25, 1, 1.7);
    piv.add(tail);
    const fin = new T.Mesh(new T.ConeGeometry(0.06, 0.14, 4), mat);
    fin.scale.set(0.25, 1, 1);
    fin.position.set(0, 0.15, 0);
    g.add(body, piv, fin);
    for (const sx of [-1, 1]) {
      const e = new T.Mesh(new T.SphereGeometry(0.035, 8, 6), M(0xffffff));
      const p = new T.Mesh(new T.SphereGeometry(0.018, 6, 5), M(0x111111));
      e.position.set(sx * 0.075, 0.04, round ? 0.14 : 0.2);
      p.position.set(sx * 0.085, 0.04, round ? 0.165 : 0.225);
      g.add(e, p);
    }
    g.scale.setScalar(s);
    return { m: g, tail: piv };
  }
  function mkBoot() {
    const g = new T.Group(), mat = M(0x6b4a2f, { roughness: 0.9 });
    const leg = new T.Mesh(new T.CylinderGeometry(0.09, 0.1, 0.3, 10), mat);
    leg.position.y = 0.15;
    const foot = new T.Mesh(new T.BoxGeometry(0.16, 0.12, 0.3), mat);
    foot.position.set(0, 0.04, 0.1);
    g.add(leg, foot);
    return { m: g, tail: new T.Group() };
  }

  // ================= FISHING =================
  const fishing = {
    id: 'fishing', name: 'Pond Fishing', emoji: '🎣', world: 'home', tag: 'catch fish!',
    duration: 60, goal: 7, button: '🎣 Cast', tapAct: true,
    setup(g) {
      const pond = { x: 0, z: 1.6 }, B = { x: -0.7, z: -1.2 };
      const X = (g.x = {
        pond, st: 'idle', stT: 0, ax: -1.1, axT: -1.1, rate: 8, cool: 0,
        bob: V3(0, 0.2, 0), from: V3(), to: V3(), tipW: V3(), hold: V3(B.x, 1.65, B.z + 0.15),
        tip: new T.Object3D(), waitT: 0, biteT: 0, target: null, fish: [], rip: [], ripI: 0, ripT: 0, cf: null, sp: null,
      });
      g.place(B.x, B.z, Math.atan2(pond.x - B.x, pond.z - B.z));

      const rim = new T.Mesh(new T.TorusGeometry(1.85, 0.22, 10, 32), M(0x9a9aa6, { roughness: 0.9 }));
      rim.rotation.x = PI / 2; rim.position.set(pond.x, 0.14, pond.z); rim.receiveShadow = true;
      const bed = new T.Mesh(new T.CircleGeometry(1.78, 24), M(0x1d5f8a));
      bed.rotation.x = -PI / 2; bed.position.set(pond.x, 0.05, pond.z);
      const water = new T.Mesh(new T.CircleGeometry(1.78, 40), M(0x3fa7d6, { roughness: 0.15, transparent: true, opacity: 0.78 }));
      water.rotation.x = -PI / 2; water.position.set(pond.x, 0.2, pond.z);
      g.add(rim); g.add(bed); g.add(water);
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9 + 0.3, r = new T.Mesh(new T.SphereGeometry(0.2 + (i % 3) * 0.05, 8, 6), M(0x8a8a96));
        r.position.set(pond.x + Math.cos(a) * 2.1, 0.12, pond.z + Math.sin(a) * 2.1); r.scale.y = 0.7; g.add(r);
      }
      for (const [x, z] of [[0.7, 0.9], [-0.8, 2.2], [0.3, 2.6]]) {
        const p = new T.Mesh(new T.CircleGeometry(0.2, 12), M(0x3fae5a, { side: T.DoubleSide }));
        p.rotation.x = -PI / 2; p.position.set(pond.x + x, 0.215, pond.z + z - 1.6); g.add(p);
      }
      for (let i = 0; i < 6; i++) {
        const r = new T.Mesh(new T.CylinderGeometry(0.012, 0.018, 0.7 + (i % 3) * 0.15, 5), M(0x5f8f3a));
        r.position.set(pond.x - 1.6 + i * 0.12, 0.4, pond.z + 1.7 + (i % 2) * 0.1); r.rotation.z = (i - 3) * 0.06; g.add(r);
      }
      for (let i = 0; i < 4; i++) {
        const sp = SPECIES[i], f = mkFish(sp.c, 0.9, !!sp.round);
        f.a = rand(0, PI * 2); f.r = rand(0.5, 1.3); f.w = (Math.random() < 0.5 ? -1 : 1) * rand(0.4, 0.9);
        f.m.position.set(pond.x + Math.cos(f.a) * f.r, 0.12, pond.z + Math.sin(f.a) * f.r);
        g.add(f.m); X.fish.push(f);
      }
      for (let i = 0; i < 5; i++) {
        const m = new T.Mesh(new T.RingGeometry(0.08, 0.11, 28),
          new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false }));
        m.rotation.x = -PI / 2; m.visible = false; g.add(m); X.rip.push({ m, life: 0 });
      }
      const bob = new T.Group();
      const b1 = new T.Mesh(new T.SphereGeometry(0.07, 10, 8), M(0xff4d4d)); b1.position.y = 0.04;
      const b2 = new T.Mesh(new T.SphereGeometry(0.06, 10, 8), M(0xffffff)); b2.position.y = -0.03;
      bob.add(b1, b2); g.add(bob); X.bobM = bob;
      X.pts = new Float32Array(10 * 3);
      const lg = new T.BufferGeometry();
      lg.setAttribute('position', new T.BufferAttribute(X.pts, 3));
      X.line = new T.Line(lg, new T.LineBasicMaterial({ color: 0xffffff }));
      X.line.frustumCulled = false; g.add(X.line);
      X.excl = sprite('❗', 0.55); X.excl.visible = false; g.add(X.excl);

      // fishing rod in the right hand
      const rod = new T.Group(), d = V3(0, -0.8, 0.6).normalize(), len = 1.6;
      const shaft = new T.Mesh(new T.CylinderGeometry(0.012, 0.022, len, 6), M(0x8b5a2b));
      shaft.quaternion.setFromUnitVectors(V3(0, 1, 0), d);
      shaft.position.copy(d).multiplyScalar(len / 2);
      X.tip.position.copy(d).multiplyScalar(len);
      rod.add(shaft, X.tip);
      rod.position.set(0, -0.28, 0.03);
      g.P.armR.add(rod);
      X.rod = rod;

      g.camSnap(V3(3.3, 1.7, -3.4), V3(0, 0.55, 0.3));
      g.hudL('🎣 0');
    },
    start(g) { g.sub('Tap to cast. Tap again the moment you see ❗'); },
    update(g, dt, t) {
      const X = g.x, P = g.P, baby = g.baby;
      X.cool = Math.max(0, X.cool - dt);
      X.stT += dt;
      X.ax = lerp(X.ax, X.axT, Math.min(1, dt * X.rate));
      const cel = X.st === 'show';
      P.armR.rotation.x = X.ax; P.armR.rotation.z = -0.12;
      P.armL.rotation.x = cel ? -0.3 : -0.95; P.armL.rotation.z = cel ? -2.4 : 0.33;
      X.tip.getWorldPosition(X.tipW);

      const splash = (x, z, n = 12) => g.dust(x, 0.25, z, n, [0.7, 0.9, 1], { speed: 1.2, up: 1.5, life: 0.8 });
      const ripple = (x, z) => {
        const r = X.rip[X.ripI++ % X.rip.length];
        r.life = 1.2; r.m.position.set(x, 0.215, z); r.m.visible = true;
      };

      switch (X.st) {
        case 'idle':
          X.axT = -1.1; X.rate = 8;
          X.bob.set(X.tipW.x, X.tipW.y - 0.42, X.tipW.z);
          g.creature.lookAt(null);
          break;
        case 'wind':
          X.axT = -2.6; X.rate = 14;
          X.bob.set(X.tipW.x, X.tipW.y - 0.42, X.tipW.z);
          if (X.stT > 0.32) { X.st = 'fly'; X.stT = 0; X.from.copy(X.tipW); X.axT = -0.7; X.rate = 34; g.sfx('click'); }
          break;
        case 'fly': {
          const u = clamp(X.stT / 0.75, 0, 1);
          X.bob.lerpVectors(X.from, X.to, u);
          X.bob.y += Math.sin(u * PI) * 1.2;
          if (X.stT > 0.18) { X.axT = -1.1; X.rate = 8; }
          if (u >= 1) {
            X.bob.y = 0.2; splash(X.bob.x, X.bob.z); ripple(X.bob.x, X.bob.z); g.sfx('splash');
            X.st = 'wait'; X.stT = 0; X.waitT = rand(1.6, 4.2); X.ripT = 1.2;
            X.target = X.fish[Math.floor(Math.random() * X.fish.length)];
          }
          break;
        }
        case 'wait':
          X.bob.set(X.to.x, 0.2 + Math.sin(t * 3) * 0.012, X.to.z);
          g.creature.lookAt(X.bob);
          X.ripT -= dt;
          if (X.ripT <= 0) { X.ripT = 1.3; ripple(X.to.x, X.to.z); }
          X.waitT -= dt;
          if (X.waitT <= 0) { X.st = 'bite'; X.stT = 0; X.biteT = 1.0; g.sfx('squeak'); splash(X.to.x, X.to.z, 6); }
          break;
        case 'bite': {
          const dip = X.stT < 0.4 ? 0.16 * Math.abs(Math.sin(X.stT * 26)) : 0.1;
          X.bob.set(X.to.x, 0.2 - dip, X.to.z);
          X.biteT -= dt;
          if (X.biteT <= 0) {
            X.st = 'back'; X.stT = 0; X.from.copy(X.bob); X.target = null;
            g.sub('It got away… 🐟'); g.sfx('yuck');
          }
          break;
        }
        case 'back': {
          const u = clamp(X.stT / 0.7, 0, 1);
          X.bob.lerpVectors(X.from, X.tipW, u);
          X.bob.y += Math.sin(u * PI) * 0.6;
          X.axT = -1.5;
          if (u >= 1) { X.st = 'idle'; X.stT = 0; }
          break;
        }
        case 'reel': {
          const u = clamp(X.stT / 0.95, 0, 1);
          X.axT = -2.3; X.rate = 22;
          X.cf.m.position.lerpVectors(X.from, X.hold, ease.inOut(u));
          X.cf.m.position.y += Math.sin(u * PI) * 1.0;
          X.cf.m.rotation.z = Math.sin(t * 26) * 0.6;
          X.cf.m.rotation.y += dt * 6;
          X.cf.tail.rotation.y = Math.sin(t * 30) * 0.7;
          X.bob.copy(X.cf.m.position);
          if (u >= 1) {
            X.st = 'show'; X.stT = 0;
            g.banner(`${X.sp.e} ${X.sp.n}!${X.sp.pts ? ' +' + X.sp.pts : ''}`, 1100);
            g.sfx(X.sp.boot ? 'yuck' : 'yum');
            g.creature.setExpression(X.sp.boot ? 'sad' : 'happy', 1.4);
            g.dust(X.hold.x, X.hold.y, X.hold.z, 14, [1, 0.9, 0.5], { gravity: -1, life: 1 });
          }
          break;
        }
        case 'show':
          X.axT = -2.4;
          X.cf.m.position.copy(X.hold);
          X.cf.m.position.y += Math.sin(t * 5) * 0.05;
          X.cf.m.rotation.y += dt * 3;
          X.cf.m.rotation.z *= 0.9;
          X.bob.copy(X.cf.m.position);
          if (X.stT > 1.15) {
            g.dust(X.hold.x, X.hold.y, X.hold.z, 16, [1, 0.95, 0.6], { gravity: -2, life: 1 });
            g.scene.remove(X.cf.m); X.cf = null; X.st = 'idle'; X.stT = 0;
          }
          break;
        default: break;
      }

      X.bobM.visible = X.st !== 'reel' && X.st !== 'show';
      X.bobM.position.copy(X.bob);
      const slack = X.st === 'wait' || X.st === 'bite' || X.st === 'fly';
      for (let i = 0; i < 10; i++) {
        const u = i / 9, sag = Math.sin(u * PI) * (slack ? 0.22 : 0.05);
        X.pts[i * 3] = lerp(X.tipW.x, X.bob.x, u);
        X.pts[i * 3 + 1] = lerp(X.tipW.y, X.bob.y, u) - sag;
        X.pts[i * 3 + 2] = lerp(X.tipW.z, X.bob.z, u);
      }
      X.line.geometry.attributes.position.needsUpdate = true;
      X.excl.visible = X.st === 'bite';
      if (X.excl.visible) X.excl.position.set(baby.position.x, 1.55 + Math.sin(t * 20) * 0.05, baby.position.z);

      for (const r of X.rip) {
        if (r.life <= 0) continue;
        r.life -= dt;
        if (r.life <= 0) { r.m.visible = false; continue; }
        r.m.scale.setScalar(1 + (1 - r.life / 1.2) * 6);
        r.m.material.opacity = (r.life / 1.2) * 0.7;
      }
      for (const f of X.fish) {
        f.a += f.w * dt;
        const ox = X.pond.x + Math.cos(f.a) * f.r, oz = X.pond.z + Math.sin(f.a) * f.r;
        const chase = f === X.target && (X.st === 'wait' || X.st === 'bite');
        const px = chase ? X.to.x : ox, pz = chase ? X.to.z : oz;
        f.m.position.x = lerp(f.m.position.x, px, Math.min(1, dt * (chase ? 1.8 : 2.5)));
        f.m.position.z = lerp(f.m.position.z, pz, Math.min(1, dt * (chase ? 1.8 : 2.5)));
        f.m.position.y = 0.12 + Math.sin(t * 2 + f.a) * 0.01;
        const dx = px - f.m.position.x, dz = pz - f.m.position.z, sg = Math.sign(f.w);
        if (chase) { if (Math.hypot(dx, dz) > 0.06) f.m.rotation.y = turn(f.m.rotation.y, Math.atan2(dx, dz), 0.2); }
        else f.m.rotation.y = turn(f.m.rotation.y, Math.atan2(-Math.sin(f.a) * sg, Math.cos(f.a) * sg), 0.2);
        f.tail.rotation.y = Math.sin(t * 9 + f.a * 3) * 0.5;
      }
    },
    act(g) {
      const X = g.x;
      if (g.phase !== 'play' || X.cool > 0) return;
      X.cool = 0.15;
      if (X.st === 'idle') {
        X.st = 'wind'; X.stT = 0;
        const a = rand(0, PI * 2), r = rand(0.5, 1.2);
        X.to.set(X.pond.x + Math.cos(a) * r, 0.2, X.pond.z + Math.sin(a) * r);
        g.sub('');
      } else if (X.st === 'wait') {
        X.st = 'back'; X.stT = 0; X.from.copy(X.bob); X.target = null;
        g.sub('Too early! 🙈'); g.sfx('yuck');
      } else if (X.st === 'bite') {
        const sp = pickSpecies(), f = sp.boot ? mkBoot() : mkFish(sp.c, sp.s, !!sp.round);
        X.sp = sp; X.cf = f;
        f.m.position.copy(X.bob); g.add(f.m);
        X.from.copy(X.bob); X.st = 'reel'; X.stT = 0; X.target = null;
        g.score += sp.pts; g.hudL('🎣 ' + g.score);
        g.dust(X.bob.x, 0.25, X.bob.z, 14, [0.7, 0.9, 1], { speed: 1.4, up: 2, life: 0.9 });
        g.sfx('pop');
      }
    },
    teardown(g) {
      const X = g.x;
      if (X && X.rod) {
        g.P.armR.remove(X.rod);
        X.rod.traverse((n) => { if (n.isMesh) { n.geometry.dispose(); n.material.dispose(); } });
      }
    },
    detail(g) { return 'Fish points are worth 1–8 each'; },
  };

  // ================= SANDCASTLE =================
  const LEVELS = [[5, 'Keep built! 🏰'], [13, 'Towers up! 🗼'], [24, 'Walls & gate! 🧱'], [36, 'Flag raised! 🚩']];
  const sandcastle = {
    id: 'sandcastle', name: 'Sandcastle', emoji: '🏰', world: 'beach', tag: 'tap with the ring',
    duration: 25, goal: 30, button: '🪣 PAT!', tapAct: true,
    setup(g) {
      const cm = g.ctx.curMap, S = { x: cm.cx, z: cm.cz + 4 }, C = { x: S.x + 1.0, z: S.z };
      const X = (g.x = { S, C, prog: 0, ringT: 0, pat: -1, side: 0, cool: 0, ms: 0.5, pieces: [], perfect: 0, ax: -0.7 });
      g.place(S.x - 0.5, S.z, PI / 2);
      g.poses.setPose('sit');
      const patch = new T.Mesh(new T.CircleGeometry(2.6, 32), M(0xcfb77c, { roughness: 1 }));
      patch.rotation.x = -PI / 2; patch.position.set(S.x + 0.4, 0.012, S.z); patch.receiveShadow = true; g.add(patch);
      X.mound = new T.Mesh(new T.SphereGeometry(0.75, 20, 12), M(0xd9bf84, { roughness: 1 }));
      X.mound.position.set(C.x, 0.02, C.z); X.mound.castShadow = true; g.add(X.mound);
      const bucket = new T.Mesh(new T.CylinderGeometry(0.24, 0.18, 0.28, 12), M(0xe84a5f));
      bucket.position.set(S.x - 0.2, 0.14, S.z + 0.95); g.add(bucket);
      const spade = new T.Mesh(new T.BoxGeometry(0.1, 0.04, 0.4), M(0x4aa3e8));
      spade.position.set(S.x - 0.7, 0.03, S.z - 0.9); spade.rotation.y = 0.5; g.add(spade);

      const piece = (at, build) => {
        const grp = new T.Group();
        grp.position.set(C.x, 0, C.z);
        build(grp);
        grp.traverse((n) => { if (n.isMesh) n.castShadow = true; });
        grp.scale.setScalar(0.001);
        g.add(grp);
        X.pieces.push({ grp, at, t: -1 });
      };
      const cyl = (r1, r2, h, c, x, y, z) => { const m = new T.Mesh(new T.CylinderGeometry(r1, r2, h, 14), M(c, { roughness: 1 })); m.position.set(x, y, z); return m; };
      const cone = (r, h, c, x, y, z) => { const m = new T.Mesh(new T.ConeGeometry(r, h, 14), M(c)); m.position.set(x, y, z); return m; };
      const bx = (w, h, d, c, x, y, z) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), M(c, { roughness: 1 })); m.position.set(x, y, z); return m; };
      piece(LEVELS[0][0], (p) => { p.add(cyl(0.28, 0.32, 0.55, 0xe6cf98, 0, 0.3, 0), cone(0.38, 0.4, 0xe84a5f, 0, 0.78, 0)); });
      piece(LEVELS[1][0], (p) => {
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          p.add(cyl(0.12, 0.14, 0.42, 0xe0c88e, sx * 0.62, 0.23, sz * 0.62), cone(0.17, 0.26, 0x4aa3e8, sx * 0.62, 0.56, sz * 0.62));
        }
      });
      piece(LEVELS[2][0], (p) => {
        p.add(bx(1.0, 0.26, 0.09, 0xdcc487, 0, 0.15, -0.62), bx(1.0, 0.26, 0.09, 0xdcc487, 0, 0.15, 0.62),
          bx(0.09, 0.26, 1.0, 0xdcc487, -0.62, 0.15, 0), bx(0.09, 0.26, 1.0, 0xdcc487, 0.62, 0.15, 0),
          bx(0.22, 0.2, 0.1, 0x6b4a2f, 0, 0.12, 0.64));
      });
      piece(LEVELS[3][0], (p) => {
        p.add(cyl(0.015, 0.015, 0.5, 0xffffff, 0, 1.22, 0));
        const f = new T.Mesh(new T.PlaneGeometry(0.28, 0.17), M(0xe84a5f, { side: T.DoubleSide }));
        f.position.set(0.15, 1.38, 0); p.add(f);
        [0xffd23f, 0xff8fc7, 0x9be7ff, 0xffffff, 0xc8a2ff, 0xffa63d].forEach((c, i) => {
          const s = new T.Mesh(new T.SphereGeometry(0.06, 8, 6), M(c)); const a = i * 1.05;
          s.position.set(Math.cos(a) * 0.95, 0.07, Math.sin(a) * 0.95); p.add(s);
        });
      });
      X.ring = new T.Mesh(new T.RingGeometry(0.92, 1.0, 40),
        new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false }));
      X.ring.rotation.x = -PI / 2; X.ring.position.set(C.x, 0.06, C.z); g.add(X.ring);

      g.camSnap(V3(S.x + 0.2, 2.0, S.z + 6.2), V3(S.x + 0.4, 0.5, S.z));
      g.hudL('🏰 0');
    },
    start(g) { g.sub('Tap when the ring hugs the castle = Perfect!'); },
    update(g, dt, t) {
      const X = g.x, P = g.P, C = X.C;
      X.cool = Math.max(0, X.cool - dt);
      X.ringT += dt;
      const sc = lerp(2.2, 0.98, (X.ringT % 0.95) / 0.95);
      X.ring.scale.setScalar(sc);
      X.ring.material.color.setHex(sc <= 1.25 ? 0x7dffb0 : 0xffffff);
      X.ring.visible = g.phase === 'play';

      const tgt = 0.55 + Math.min(1, X.prog / 36) * 0.8;
      X.ms = lerp(X.ms, tgt, Math.min(1, dt * 6));
      X.mound.scale.set(X.ms, X.ms * 0.3, X.ms);
      for (let i = 0; i < X.pieces.length; i++) {
        const p = X.pieces[i];
        if (p.t < 0 && X.prog >= p.at) {
          p.t = 0; g.sfx('pop'); g.banner(LEVELS[i][1], 900);
          g.dust(C.x, 0.5, C.z, 16, [1, 0.9, 0.5], { gravity: -1, life: 1 });
        }
        if (p.t >= 0 && p.t < 1) {
          p.t = Math.min(1, p.t + dt * 2.5);
          p.grp.scale.setScalar(Math.max(0.001, ease.outBack(p.t)));
        }
      }
      if (X.pat >= 0) { X.pat += dt; if (X.pat >= 0.2) X.pat = -1; }
      const k = X.pat >= 0 ? Math.sin(clamp(X.pat / 0.2, 0, 1) * PI) : 0;
      P.armL.rotation.x = -0.7 - (X.side === 0 ? 0.9 * k : 0);
      P.armR.rotation.x = -0.7 - (X.side === 1 ? 0.9 * k : 0);
      P.armL.rotation.z = 0.15; P.armR.rotation.z = -0.15;
      P.head.rotation.x = lerp(P.head.rotation.x, 0.28, 0.2);
    },
    act(g) {
      const X = g.x;
      if (g.phase !== 'play' || X.cool > 0) return;
      X.cool = 0.07;
      const perfect = X.ring.scale.x <= 1.25;
      X.prog += perfect ? 2 : 1;
      if (perfect) X.perfect++;
      g.score = X.prog;
      g.hudL('🏰 ' + g.score);
      X.side ^= 1; X.pat = 0;
      g.dust(X.C.x + rand(-0.3, 0.3), 0.15, X.C.z + rand(-0.3, 0.3), perfect ? 10 : 5, [0.85, 0.72, 0.45], { speed: 0.9, up: 1.2, life: 0.6 });
      g.sfx('click');
      g.sub(perfect ? 'Perfect! ✨' : 'Pat!');
    },
    detail(g) { return `${g.x.perfect} perfect pats`; },
  };

  return { fishing, sandcastle };
                                           }
