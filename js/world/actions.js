import * as THREE from 'three';
import * as Care from '../sim/care.js';
import { recordEvent } from '../sim/core.js';
import { sfx } from '../audio.js';
import { SPOTS, WANDER } from './nav.js';

const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const COOL = { wander: 0, sit: 15, greet: 40, toy: 30, tv: 60, askFood: 45, askBath: 60, sleepAuto: 90 };

export function createActions({ creature, poses, walker, nav, particles, toys, api, getState, getParent, ui }) {
  let task = null, idleT = 0, last = [], paused = false, active = false;
  const cool = {};
  const look = new THREE.Vector3(), tmp = new THREE.Vector3();

  const goto = (x, z, run = false) => ({ goto: { x, z }, run });
  const wait = (dur, o = {}) => ({ do: dur, ...o });
  const call = (fn) => ({ call: fn });

  function hearts(n = 10) {
    creature.headWorld(tmp);
    particles.burst(tmp.x, tmp.y + 0.3, tmp.z, n, { speed: 0.8, color: [1, 0.55, 0.75], up: 1.2, gravity: -0.8, life: 1.3 });
  }
  function leaveSpot(x, z) { walker.place(x, z, { y: 0 }); poses.setPose(null); }
  function lookAround() {
    const c = walker.getPos();
    look.set(c.x + (Math.random() - 0.5) * 6, 0.8 + Math.random() * 0.6, c.z + (Math.random() - 0.5) * 6);
    creature.lookAt(look);
  }

  // ---------- task runner ----------
  function begin(id, steps, o = {}) {
    cancel();
    task = { id, steps, i: 0, age: 0, auto: !!o.auto, onEnd: o.onEnd, onCancel: o.onCancel };
    ui.bubble(null);
  }
  function cancel() {
    if (!task) return;
    const t = task;
    task = null;
    walker.clearAuto();
    try { t.onCancel?.(); t.onEnd?.(false); } catch (e) { ui.error?.('cancel: ' + (e.message || e)); }
    idleT = 0;
  }
  function finish() {
    const t = task;
    task = null;
    walker.clearAuto();
    t.onEnd?.(true);
    idleT = t.auto ? 3 : 0;
  }

  function stepTask(dt) {
    if (walker.manualActive()) { cancel(); return; }      // the player takes over
    task.age += dt;
    if (task.age > 45) { ui.error?.('watchdog: ' + task.id + ' timed out'); cancel(); return; }
    const s = task.steps[task.i];
    if (!s) { finish(); return; }
    if (!s.begun) {
      s.begun = true;
      s.el = 0;
      if (s.goto) {
        const p = walker.getPos();
        s.wp = nav.path(p.x, p.z, s.goto.x, s.goto.z);
        s.wi = 0;
        walker.setAuto(s.wp[0].x, s.wp[0].z, s.run);
      } else if (s.call) {
        s.call();
        if (task) task.i++;
        return;
      } else {
        s.t = 0;
        s.enter?.();
      }
    }
    s.el += dt;
    if (s.goto) {
      if (s.el > 14) {                                     // stuck: hop to the end of the route
        const end = s.wp[s.wp.length - 1];
        ui.error?.('watchdog: ' + task.id + ' step ' + task.i + ' (teleported)');
        walker.place(end.x, end.z, { y: 0 });
        task.i++;
        return;
      }
      if (walker.autoDone()) {
        s.wi++;
        if (s.wi >= s.wp.length) task.i++;
        else walker.setAuto(s.wp[s.wi].x, s.wp[s.wi].z, s.run);
      }
    } else {
      s.t += dt;
      s.tick?.(dt, s.do && isFinite(s.do) ? Math.min(1, s.t / s.do) : 0);
      if (s.t >= s.do || (s.until && s.until())) { s.exit?.(); task.i++; }
    }
  }

  // ---------- care actions ----------
  function feed(foodId) {
    const st = getState(), f = Care.FOODS[foodId];
    if (st.creature.needs.hunger >= 98) { ui.toast('Too full for now 😊'); creature.setExpression('sad', 1.2); return; }
    const cleanup = () => { poses.setChewing(false); poses.setFood(null); };
    begin('feed', [
      goto(...SPOTS.fridge),
      call(() => { walker.faceCamera(); sfx.pop?.(); poses.setFood(f.color, 1); }),
      wait(2.6, {
        enter() { poses.setChewing(true); this.bite = -1; },
        tick(dt, k) {
          const b = Math.floor(k * 3);
          if (b !== this.bite) { this.bite = b; sfx.chomp?.(); }
          poses.setFood(f.color, Math.max(0.1, 1 - k * 0.9));
        },
        exit: cleanup,
      }),
      call(() => {
        cleanup();
        const r = Care.feed(getState(), foodId, getParent());
        ui.refresh();
        const bonus = r.stars ? ` · +${r.stars}⭐` : '';
        if (r.outcome === 'liked') { creature.react('giggle'); sfx.yum?.(); hearts(14); ui.toast(`Yum! ${f.emoji} loved it${bonus}`); }
        else if (r.outcome === 'disliked') { creature.setExpression('sad', 2.2); sfx.yuck?.(); ui.toast(`Yuck… ${f.emoji} not a fan${bonus}`); }
        else { creature.setExpression('happy', 1.5); sfx.yum?.(); ui.toast(`${f.emoji} Tasty!${bonus}`); }
      }),
    ], { onCancel: cleanup });
  }

  function bath() {
    if (getState().creature.needs.hygiene >= 95) { ui.toast('Already squeaky clean! 🫧'); return; }
    const T = SPOTS.tubIn;
    let placed = false;
    const out = () => { if (!placed) return; placed = false; leaveSpot(SPOTS.tub[0], SPOTS.tub[1]); };
    begin('bath', [
      goto(...SPOTS.tub),
      call(() => { walker.place(T[0], T[1], { y: 0.28 }); walker.faceCamera(); poses.setPose('sit'); placed = true; sfx.splash?.(); }),
      wait(6.5, {
        tick(dt) {
          this.b = (this.b || 0) - dt;
          if (this.b <= 0) {
            this.b = 0.45;
            particles.burst(T[0], 0.75, T[1], 6, { speed: 0.5, color: [0.7, 0.9, 1], up: 0.8, gravity: -0.3, life: 1.6 });
            sfx.bubble?.();
          }
        },
      }),
      call(() => {
        out();
        const r = Care.bath(getState(), getParent());
        ui.refresh(); creature.react('giggle'); hearts(10);
        ui.toast(`Squeaky clean!${r.stars ? ` · +${r.stars}⭐` : ''}`);
      }),
    ], { onCancel: out });
  }

  function sleep(auto = false) {
    if (!auto && getState().creature.needs.energy >= 90) { ui.toast('Not sleepy yet 😊'); return; }
    const B = SPOTS.bed, S = SPOTS.bedside;
    let placed = false, e0 = getState().creature.needs.energy;
    const wake = (done) => {
      if (placed) {
        placed = false;
        leaveSpot(S[0], S[1]);
        creature.setEyesOpen(1);
        ui.dim(false);
      }
      if (done) {
        const r = Care.finishSleep(getState(), getParent(), e0, !auto);
        ui.refresh(); creature.react('giggle');
        ui.toast(`Good morning!${r.stars ? ` · +${r.stars}⭐` : ''}`);
      }
    };
    begin('sleep', [
      goto(S[0], S[1]),
      call(() => {
        e0 = getState().creature.needs.energy;
        walker.place(B[0], B[1], { heading: 0, y: 0.9 });
        poses.setPose('lie'); creature.setEyesOpen(0); ui.dim(true); placed = true;
      }),
      wait(60, {
        until: () => getState().creature.needs.energy >= 97,
        tick(dt) {
          Care.sleepTick(getState(), dt);
          this.z = (this.z || 0) - dt;
          if (this.z <= 0) {
            this.z = 2.2;
            sfx.zzz?.();
            particles.burst(B[0], 1.4, B[1] - 0.6, 3, { speed: 0.2, color: [0.7, 0.8, 1], up: 0.6, gravity: 0, life: 2 });
          }
        },
      }),
      call(() => wake(true)),
    ], { auto, onCancel: () => wake(false) });
  }

  // ---------- toys ----------
  function likeToy(st, kind) {
    const key = 'toy:' + kind, now = Date.now();
    const p = (st.creature.prefs.activity[key] ??= { score: 0, count: 0, last: now });
    p.score = Care.prefWeight(st, key, now);
    p.score += (1 - p.score) * 0.25;
    p.count++;
    p.last = now;
  }
  function chooseToy(st) {
    const list = toys.all().filter((o) => !o.k.tub);
    if (!list.length) return null;
    const w = list.map((o) => 1 + 3 * Care.prefWeight(st, 'toy:' + o.kind) + (o.k.roll ? 0.6 : 0));
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
    return list[0];
  }
  function topToyPref(st) {
    let m = 0;
    for (const o of toys.all()) m = Math.max(m, Care.prefWeight(st, 'toy:' + o.kind));
    return m;
  }

  function play(auto = false) {
    const st = getState(), r0 = st.creature.needs.recreation;
    const target = chooseToy(st);
    if (!target) { if (!auto) ui.toast('No toys here yet'); return; }
    const kind = target.kind;
    begin('play', [
      goto(target.p.x, target.p.z),
      wait(10, {
        tick() {                      // run through the toy so it gets kicked
          const p = walker.getPos(), q = target.p;
          const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1;
          walker.setAuto(q.x + (dx / d) * 0.5, q.z + (dz / d) * 0.5, false, 0.1);
        },
        exit() { walker.clearAuto(); },
      }),
      call(() => {
        const r = Care.playDone(getState(), getParent(), !auto, r0);
        likeToy(getState(), kind);
        recordEvent(getState(), { type: 'play-toy', parent: auto ? null : getParent(), object: kind, outcome: 'positive' });
        ui.refresh(); creature.react('giggle'); hearts(8);
        if (!auto) ui.toast(`That was fun! 🎾${r.stars ? ` · +${r.stars}⭐` : ''}`);
      }),
    ], { auto, onCancel: () => walker.clearAuto() });
  }

  // ---------- autonomous behaviours ----------
  function watchTv() {
    const S = SPOTS.sofaSeat;
    let placed = false;
    const out = () => { if (!placed) return; placed = false; leaveSpot(SPOTS.sofa[0], SPOTS.sofa[1]); };
    begin('tv', [
      goto(...SPOTS.sofa),
      call(() => { walker.place(S[0], S[1], { heading: Math.PI, y: 0.5 }); poses.setPose('sit'); placed = true; }),
      wait(9, {}),
      call(() => { out(); Care.tvDone(getState(), null); ui.refresh(); }),
    ], { auto: true, onCancel: out });
  }

  function wander() {
    const cur = walker.getPos();
    let p = pickOne(WANDER);
    for (let i = 0; i < 4 && Math.hypot(p[0] - cur.x, p[1] - cur.z) < 2.5; i++) p = pickOne(WANDER);
    begin('wander', [
      goto(p[0], p[1]),
      wait(2 + Math.random() * 2, { enter() { lookAround(); }, exit() { creature.lookAt(null); } }),
    ], { auto: true, onCancel: () => creature.lookAt(null) });
  }

  function sitLook() {
    begin('sit', [
      call(() => poses.setPose('sit')),
      wait(4.5, {
        enter() { lookAround(); },
        tick(dt) { this.q = (this.q || 0) + dt; if (this.q > 2) { this.q = 0; lookAround(); } },
        exit() { creature.lookAt(null); },
      }),
      call(() => poses.setPose(null)),
    ], { auto: true, onCancel: () => { poses.setPose(null); creature.lookAt(null); } });
  }

  function greetPlayer() {
    begin('greet', [
      call(() => { walker.faceCamera(); creature.lookAt(api.camera.position); creature.react('hello'); }),
      wait(2.8, { exit() { creature.lookAt(null); } }),
    ], { auto: true, onCancel: () => creature.lookAt(null) });
  }

  function ask(spot, emoji) {
    const done = () => { ui.bubble(null); creature.lookAt(null); };
    begin('ask', [
      goto(...SPOTS[spot]),
      call(() => { walker.faceCamera(); creature.lookAt(api.camera.position); ui.bubble(emoji); }),
      wait(7, {
        tick(dt) { this.q = (this.q || 0) + dt; if (this.q > 2.5) { this.q = 0; creature.react('surprised'); } },
        exit: done,
      }),
    ], { auto: true, onCancel: done });
  }

  // Weighted decision: needs + learned preferences + variation + cooldowns.
  function chooseAuto() {
    const st = getState(), n = st.creature.needs, nowMs = performance.now();
    const opts = [];
    const add = (id, w, fn) => {
      if (w > 0 && (cool[id] || 0) < nowMs && last[last.length - 1] !== id) opts.push({ id, w, fn });
    };
    add('wander', 1.0, wander);
    add('sit', 0.5, sitLook);
    add('greet', 0.7, greetPlayer);
    add('toy', 0.5 + (100 - n.recreation) / 40 + 1.5 * topToyPref(st), () => play(true));
    add('tv', 0.35 + (100 - n.recreation) / 80 + 1.2 * Care.prefWeight(st, 'tv'), watchTv);
    if (n.energy < 28) add('sleepAuto', 6, () => sleep(true));
    if (n.hunger < 45) add('askFood', 3, () => ask('fridge', '🍎'));
    if (n.hygiene < 35) add('askBath', 3, () => ask('bathHub', '🛁'));
    if (!opts.length) { last = []; return; }
    let pick;
    if (Math.random() < 0.08) pick = pickOne(opts);            // something unexpected
    else {
      let r = Math.random() * opts.reduce((a, o) => a + o.w, 0);
      pick = opts.find((o) => (r -= o.w) <= 0) || opts[0];
    }
    last.push(pick.id);
    if (last.length > 2) last.shift();
    cool[pick.id] = nowMs + (COOL[pick.id] || 0) * 1000;
    pick.fn();
  }

  function update(dt) {
    if (!active) return;
    try {
      if (task) { stepTask(dt); return; }
      if (paused || walker.isFrozen() || walker.manualActive()) { idleT = 0; return; }
      idleT += dt;
      if (idleT >= 6) { idleT = 0; chooseAuto(); }
    } catch (e) {
      // Never let one failing step freeze the baby: reset everything.
      ui.error?.('action: ' + (e.message || e));
      task = null;
      try { walker.clearAuto(); poses.setPose(null); poses.setChewing(false); poses.setFood(null); ui.dim(false); ui.bubble(null); } catch (_) { /* ignore */ }
      idleT = 0;
    }
  }

  return {
    update, feed, bath, sleep, play, cancel,
    setActive(v) { active = v; if (!v) cancel(); },
    pause(v) { paused = v; },
    currentId: () => (task ? task.id : null),
    isBusy: () => !!task,
  };
}
