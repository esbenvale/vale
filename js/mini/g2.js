export default function (H) {
  const { THREE: T, M, ease, clamp, lerp } = H;
  const PI = Math.PI;
  const rand = (a, b) => a + Math.random() * (b - a);
  const V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const turn = (cur, tgt, k) => cur + Math.atan2(Math.sin(tgt - cur), Math.cos(tgt - cur)) * k;
  const tmp = V3(), tmp2 = V3();

  function ballTex() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const x = c.getContext('2d');
    ['#ff5d73', '#ffffff', '#ffd23f', '#ffffff', '#4aa3e8', '#ffffff', '#6bd6a8', '#ffffff']
      .forEach((col, i) => { x.fillStyle = col; x.fillRect(i * 32, 0, 32, 128); });
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    return t;
  }

  // ================= BEACH BALL BOUNCE =================
  const ballbounce = {
    id: 'ballbounce', name: 'Beach Ball Bounce', emoji: '🏐', world: 'beach', tag: 'keep it up!',
    duration: 0, goal: 12, ownHud: true, tapAct: true, button: '⬆️ BUMP',
    setup(g) {
      const cm = g.ctx.curMap, S = { x: cm.cx, z: cm.cz + 4 };
      const X = (g.x = { S, b: V3(S.x, 2.6, S.z), v: V3(), lives: 3, streak: 0, jump: -1, cool: 0, missed: false, resetT: 0 });
      g.place(S.x, S.z, 0);
      X.ball = new T.Mesh(new T.SphereGeometry(0.3, 20, 14), new T.MeshStandardMaterial({ map: ballTex(), roughness: 0.4 }));
      X.ball.castShadow = true;
      g.add(X.ball);
      X.sh = new T.Mesh(new T.CircleGeometry(0.3, 16), new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
      X.sh.rotation.x = -PI / 2; X.sh.position.y = 0.025;
      g.add(X.sh);
      const towel = new T.Mesh(new T.BoxGeometry(1.6, 0.02, 0.9), M(0xff8fc7));
      towel.position.set(S.x + 2.4, 0.02, S.z - 0.6); towel.rotation.y = 0.3; g.add(towel);
      g.creature.lookAt(X.b);
      g.camSnap(V3(S.x, 1.6, S.z + 6.6), V3(S.x, 1.15, S.z));
      g.hudL('🏐 0'); g.hudR('❤️❤️❤️');
    },
    start(g) { g.sub('Tap when the ball is above your head!'); },
    update(g, dt, t) {
      const X = g.x, P = g.P, b = X.b, v = X.v, S = X.S, play = g.phase === 'play';
      X.cool = Math.max(0, X.cool - dt);
      if (g.phase === 'ready') b.set(S.x, 2.5 + Math.sin(t * 3) * 0.1, S.z);
      if (play) {
        v.y -= 9.5 * dt;
        b.addScaledVector(v, dt);
        if (b.x < S.x - 1.7 || b.x > S.x + 1.7) { b.x = clamp(b.x, S.x - 1.7, S.x + 1.7); v.x *= -0.6; }
        if (b.y <= 0.3 && v.y < 0) {
          b.y = 0.3; v.y = -v.y * 0.45; v.x *= 0.6;
          if (!X.missed) {
            X.missed = true; X.lives--; X.streak = 0; X.resetT = 1.0;
            g.sfx('yuck');
            g.banner(X.lives > 0 ? 'Oops!' : 'Out of lives!', 800);
            g.hudR(X.lives > 0 ? '❤️'.repeat(X.lives) : '💔');
            if (X.lives <= 0) g.finish('Game over');
          }
        }
        if (X.missed && X.lives > 0) {
          X.resetT -= dt;
          if (X.resetT <= 0) { X.missed = false; b.set(S.x + rand(-0.6, 0.6), 3.0, S.z); v.set(0, 0, 0); }
        }
      }
      g.baby.position.x = lerp(g.baby.position.x, clamp(b.x, S.x - 1.7, S.x + 1.7), Math.min(1, dt * 5));
      let raise = 0, jy = 0;
      if (X.jump >= 0) {
        X.jump += dt;
        const u = X.jump / 0.38;
        if (u >= 1) X.jump = -1; else { jy = 0.5 * Math.sin(u * PI); raise = Math.sin(u * PI); }
      }
      g.baby.position.y = jy;
      P.armR.rotation.z = lerp(P.armR.rotation.z, 2.4, raise);
      P.armL.rotation.z = lerp(P.armL.rotation.z, -2.4, raise);
      X.ball.position.copy(b);
      X.ball.rotation.x += v.y * dt * 0.4;
      X.ball.rotation.z -= (v.x + 0.8) * dt;
      X.sh.position.set(b.x, 0.025, b.z);
      X.sh.scale.setScalar(clamp(1 - b.y / 5, 0.25, 1));
    },
    act(g) {
      const X = g.x;
      if (g.phase !== 'play' || X.cool > 0 || X.missed) return;
      X.cool = 0.38; X.jump = 0;
      const b = X.b, v = X.v, dx = Math.abs(b.x - g.baby.position.x);
      if (v.y < 1.5 && b.y > 0.55 && b.y < 1.9 && dx < 0.8) {
        v.y = 6.6 + Math.min(X.streak * 0.2, 2.4);
        v.x = clamp(-(b.x - X.S.x) * 1.1 + rand(-0.7, 0.7), -1.8, 1.8);
        X.streak++; g.score++;
        g.hudL('🏐 ' + g.score);
        g.dust(b.x, b.y, b.z, 8, [1, 0.9, 0.5], { speed: 1.5, life: 0.6 });
        g.sfx('pop');
        g.creature.setExpression('happy', 0.5);
        if (X.streak % 5 === 0) g.banner(`${X.streak} in a row! 🔥`, 700);
        else g.sub('');
      } else g.sub(b.y >= 1.9 ? 'Too early!' : 'Too late!');
    },
    teardown(g) { g.x.ball.material.map?.dispose(); },
  };

  // ================= BUTTERFLY NET =================
  function mkButterfly(col, gold) {
    const grp = new T.Group();
    const body = new T.Mesh(new T.CapsuleGeometry(0.03, 0.18, 4, 6), M(0x3b2a2a));
    body.rotation.x = PI / 2;
    grp.add(body);
    const wm = M(col, { side: T.DoubleSide, emissive: gold ? col : 0x000000, emissiveIntensity: gold ? 0.6 : 0, roughness: 0.5 });
    const mk = (s) => {
      const piv = new T.Group(), w = new T.Mesh(new T.CircleGeometry(0.2, 12), wm);
      w.scale.set(1, 0.85, 1); w.rotation.x = -PI / 2; w.position.x = s * 0.2;
      piv.add(w); grp.add(piv);
      return piv;
    };
    return { grp, L: mk(-1), R: mk(1) };
  }
  function pickGoal(a, S) {
    a.goal.set(S.x + rand(-3.3, 3.3), rand(0.7, 2.4), S.z - rand(1.5, 6.5));
    a.t = rand(1.4, 3);
  }
  function spawn(g, S, gold = Math.random() < 0.17) {
    const col = gold ? 0xffd23f : [0xff8fb1, 0x9be7ff, 0xc8a2ff, 0xffb86b, 0x8affc1][Math.floor(Math.random() * 5)];
    const bf = mkButterfly(col, gold);
    const a = {
      grp: bf.grp, L: bf.L, R: bf.R, gold, pts: gold ? 3 : 1, spd: gold ? 2.0 : rand(0.8, 1.3),
      pos: V3(S.x + rand(-3, 3), rand(0.8, 2.3), S.z - rand(2, 6)), goal: V3(), vel: V3(), t: 0,
      ph: rand(0, 6), alive: true, pop: 0, respawn: 0,
    };
    pickGoal(a, S);
    a.grp.position.copy(a.pos);
    a.grp.scale.setScalar(0.001);
    g.add(a.grp);
    return a;
  }

  const butterflies = {
    id: 'butterflies', name: 'Butterfly Net', emoji: '🦋', world: 'forest', tag: 'catch them all',
    duration: 30, goal: 10,
    setup(g) {
      const cm = g.ctx.curMap, S = { x: cm.cx, z: cm.cz + 3 };
      const X = (g.x = { S, list: [], swing: -1, aimH: PI, cool: 0 });
      g.place(S.x, S.z, PI);
      const rod = new T.Group(), d = V3(0, -0.8, 0.6).normalize(), len = 1.15;
      const pole = new T.Mesh(new T.CylinderGeometry(0.014, 0.02, len, 6), M(0x8b5a2b));
      pole.quaternion.setFromUnitVectors(V3(0, 1, 0), d);
      pole.position.copy(d).multiplyScalar(len / 2);
      const hoop = new T.Mesh(new T.TorusGeometry(0.17, 0.014, 6, 18), M(0xe0e0e0));
      hoop.quaternion.setFromUnitVectors(V3(0, 0, 1), d);
      hoop.position.copy(d).multiplyScalar(len + 0.12);
      const bag = new T.Mesh(new T.SphereGeometry(0.17, 12, 8, 0, PI * 2, 0, PI / 2),
        new T.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, side: T.DoubleSide }));
      bag.quaternion.setFromUnitVectors(V3(0, 1, 0), d.clone().negate());
      bag.position.copy(d).multiplyScalar(len + 0.12);
      rod.add(pole, hoop, bag);
      rod.position.set(0, -0.28, 0.03);
      g.P.armR.add(rod);
      X.rod = rod;
      for (let i = 0; i < 6; i++) X.list.push(spawn(g, S));
      g.camSnap(V3(S.x, 2.2, S.z + 5.4), V3(S.x, 1.1, S.z - 3));
      g.hudL('🦋 0');
    },
    start(g) { g.sub('Tap a butterfly to swing the net!'); },
    update(g, dt, t) {
      const X = g.x, P = g.P, S = X.S;
      X.cool = Math.max(0, X.cool - dt);
      for (let i = 0; i < X.list.length; i++) {
        const a = X.list[i];
        if (!a.alive) { a.respawn -= dt; if (a.respawn <= 0) X.list[i] = spawn(g, S); continue; }
        a.pop = Math.min(1, a.pop + dt * 2);
        a.grp.scale.setScalar(Math.max(0.001, ease.outBack(a.pop)) * 1.5);
        a.t -= dt;
        if (a.t <= 0) pickGoal(a, S);
        tmp.copy(a.goal).sub(a.pos);
        const d = tmp.length() || 1;
        tmp.multiplyScalar(a.spd / d);
        a.vel.lerp(tmp, Math.min(1, dt * 1.6));
        a.pos.addScaledVector(a.vel, dt);
        a.pos.y += Math.sin(t * 5 + a.ph) * 0.35 * dt;
        a.grp.position.copy(a.pos);
        if (a.vel.lengthSq() > 0.01) a.grp.rotation.y = turn(a.grp.rotation.y, Math.atan2(a.vel.x, a.vel.z), 0.15);
        const f = Math.sin(t * (a.gold ? 22 : 17) + a.ph) * 0.9 + 0.35;
        a.L.rotation.z = -f;
        a.R.rotation.z = f;
      }
      if (X.swing >= 0) { X.swing += dt; if (X.swing >= 0.34) X.swing = -1; }
      const u = X.swing >= 0 ? X.swing / 0.34 : 0;
      P.armR.rotation.x = -0.95 - 1.7 * Math.sin(u * PI);
      P.armR.rotation.z = -0.1;
      P.armL.rotation.x = -0.6; P.armL.rotation.z = 0.3;
      g.baby.rotation.y = turn(g.baby.rotation.y, X.aimH, 0.12);
    },
    pointer(g, type, e) {
      if (type !== 'down') return;
      const X = g.x;
      if (X.cool > 0) return;
      X.cool = 0.32; X.swing = 0;
      const w = window.innerWidth, h = window.innerHeight;
      let best = null, bd = 70;
      for (const a of X.list) {
        if (!a.alive) continue;
        tmp2.copy(a.pos).project(g.api.camera);
        const d = Math.hypot((tmp2.x * 0.5 + 0.5) * w - e.clientX, (-tmp2.y * 0.5 + 0.5) * h - e.clientY);
        if (d < bd) { bd = d; best = a; }
      }
      if (!best) {
        X.aimH = PI - (e.clientX / w - 0.5) * 1.6;
        g.sub('Missed! Aim for the wings.');
        return;
      }
      const raw = Math.atan2(best.pos.x - g.baby.position.x, best.pos.z - g.baby.position.z);
      const diff = Math.atan2(Math.sin(raw - PI), Math.cos(raw - PI));
      X.aimH = PI + clamp(diff, -1.1, 1.1);
      best.alive = false;
      best.respawn = 0.8 + rand(0, 0.8);
      best.grp.visible = false;
      g.score += best.pts;
      g.hudL('🦋 ' + g.score);
      g.dust(best.pos.x, best.pos.y, best.pos.z, best.gold ? 24 : 12, best.gold ? [1, 0.85, 0.3] : [0.9, 0.6, 1], { speed: 1.6, up: 0.8, gravity: -1.5, life: 1.0 });
      g.sfx(best.gold ? 'hello' : 'yum');
      if (best.gold) g.banner('Golden! +3 ✨', 700);
      g.sub('');
      g.creature.setExpression('happy', 0.6);
    },
    teardown(g) {
      const X = g.x;
      if (X && X.rod) {
        g.P.armR.remove(X.rod);
        X.rod.traverse((n) => { if (n.isMesh) { n.geometry.dispose(); n.material.dispose(); } });
      }
    },
  };

  return { ballbounce, butterflies };
                                                                                      }
