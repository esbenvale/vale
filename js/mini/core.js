import * as THREE from 'three';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = {
  outBack: (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
  outCubic: (x) => 1 - Math.pow(1 - x, 3),
  inOut: (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2),
};
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
const texCache = new Map();
function sprite(emoji, size = 0.6) {
  let tex = texCache.get(emoji);
  if (!tex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    x.font = '96px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(emoji, 64, 70);
    tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    texCache.set(emoji, tex);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.setScalar(size);
  return s;
}
const H = { THREE, M, ease, sprite, clamp, lerp };

const CSS = `
#mgHud{position:fixed;inset:0;pointer-events:none;display:none}
#mgHud.on{display:block}
#mgL,#mgR{position:fixed;top:calc(env(safe-area-inset-top,0px) + 10px);font-weight:800;font-size:1.05rem;padding:5px 12px;border-radius:999px;background:rgba(34,27,74,.82);text-shadow:0 2px 6px #000}
#mgL{left:12px} #mgR{right:12px}
#mgSub{position:fixed;left:0;right:0;top:calc(env(safe-area-inset-top,0px) + 56px);text-align:center;font-weight:800;text-shadow:0 2px 6px #000;padding:0 14px}
#mgBanner{position:fixed;left:0;right:0;top:28%;text-align:center;font-size:2.4rem;font-weight:900;text-shadow:0 3px 10px #000;opacity:0;transform:scale(.6);transition:opacity .2s,transform .25s}
#mgBanner.on{opacity:1;transform:scale(1)}
#mgMeter{position:fixed;left:18%;right:18%;bottom:calc(env(safe-area-inset-bottom,0px) + 96px);height:16px;border-radius:9px;background:rgba(255,255,255,.2);overflow:hidden;display:none}
#mgMeter i{display:block;height:100%;width:0;background:linear-gradient(90deg,#7dffb0,#ffd23f,#ff6b6b)}
#mgBtns{position:fixed;left:0;right:0;bottom:calc(env(safe-area-inset-bottom,0px) + 16px);display:flex;gap:10px;justify-content:center;padding:0 14px;pointer-events:auto}
#mgAct{flex:1;max-width:260px;width:auto;margin:0;padding:16px 10px;font-size:1.25rem;border-radius:18px}
#mgQuit{width:auto;margin:0;padding:16px 18px;border-radius:18px;background:#2f2763;color:#f4f1ff}
#mgRes{position:fixed;inset:0;display:none;align-items:center;justify-content:center;background:rgba(10,8,25,.72);padding:16px}
#mgRes.on{display:flex}
`;
const HTML = `
<div id="mgHud">
  <div id="mgL"></div><div id="mgR"></div><div id="mgSub"></div><div id="mgBanner"></div>
  <div id="mgMeter"><i></i></div>
  <div id="mgBtns"><button id="mgQuit">✕</button><button id="mgAct"></button></div>
</div>
<div id="mgRes"><div class="card">
  <h1 id="mgResT" style="letter-spacing:.05em"></h1>
  <p class="sub" id="mgResS"></p>
  <div id="mgResB" style="text-align:center;line-height:1.8;margin-bottom:6px"></div>
  <button id="mgAgain">Play again</button>
  <button id="mgExit" style="background:#2f2763;color:#f4f1ff">Exit</button>
</div></div>`;

function dispose(o) {
  o.traverse((n) => {
    if (n.isMesh || n.isLine || n.isPoints) n.geometry?.dispose?.();
    if (n.isMesh || n.isLine || n.isPoints || n.isSprite) {
      const m = n.material;
      (Array.isArray(m) ? m : [m]).forEach((x) => x && x.dispose && x.dispose());
    }
  });
}

export function install(ctx, builders) {
  const games = {};
  for (const b of builders) Object.assign(games, b(H));
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const holder = document.createElement('div');
  holder.innerHTML = HTML;
  while (holder.firstChild) document.body.appendChild(holder.firstChild);
  const $ = (id) => document.getElementById(id);
  let run = null, busy = false, saved = {};
  const UI_IDS = ['actionBar', 'parentBar', 'hot', 'roomLabel', 'needs', 'wallet'];

  const fade = (on) => $('fade').classList.toggle('on', on);
  function hideUI(h) {
    for (const id of UI_IDS) {
      const el = $(id);
      if (!el) continue;
      if (h) { saved[id] = el.classList.contains('hidden'); el.classList.add('hidden'); }
      else if (saved[id] === false) el.classList.remove('hidden');
    }
    if (!h) saved = {};
  }

  function fail(e) {
    ctx.ui.error('minigame: ' + ((e && e.message) || e));
    exit();
  }

  function makeRun(def) {
    const api = ctx.api, creature = ctx.creature;
    const back = { x: creature.root.position.x, z: creature.root.position.z, h: creature.root.rotation.y };
    const g = {
      def, ctx, api, creature, THREE, H, scene: api.scene, particles: ctx.particles, poses: ctx.poses,
      P: creature.parts, baby: creature.root, back,
      phase: 'ready', t: 0, time: 0, score: 0, objs: [], x: null, dead: false, cd: 3, shown: 3, end: 0, _bt: 0,
      add(o) { api.scene.add(o); g.objs.push(o); return o; },
      place(x, z, h) { creature.root.position.set(x, 0, z); creature.root.rotation.y = h; },
      cam(pos, look, speed = 5) { api.goTo(pos, look, speed); },
      camSnap(pos, look) { api.goTo(pos, look, 4, true); },
      hudL(t) { $('mgL').textContent = t; },
      hudR(t) { $('mgR').textContent = t; },
      sub(t) { $('mgSub').textContent = t; },
      banner(t, ms = 800) {
        const b = $('mgBanner');
        b.textContent = t;
        b.classList.add('on');
        clearTimeout(g._bt);
        g._bt = setTimeout(() => b.classList.remove('on'), ms);
      },
      meter(v) {
        const m = $('mgMeter');
        if (v == null) { m.style.display = 'none'; return; }
        m.style.display = 'block';
        m.firstChild.style.width = Math.round(clamp(v, 0, 1) * 100) + '%';
      },
      sfx(n) { ctx.Snd.sfx[n]?.(); },
      dust(x, y, z, n, color, o) {
        ctx.particles.burst(x, y, z, n, Object.assign({ speed: 1.2, color, up: 1.4, gravity: -6, life: 0.8 }, o || {}));
      },
      finish(msg) {
        if (g.phase !== 'play') return;
        g.phase = 'ending';
        g.end = 1.3;
        g.banner(msg || 'Done!', 1200);
        g.sfx('hatch');
      },
    };
    return g;
  }

  function begin(def) {
    ctx.actions.cancel();
    ctx.actions.pause(true);
    const g = makeRun(def);
    ctx.walker.enable(false);          // from here the mini-game moves the baby and the camera
    ctx.poses.setPose(null);
    hideUI(true);
    run = g;
    $('mgHud').classList.add('on');
    $('mgRes').classList.remove('on');
    $('mgBtns').style.display = '';
    $('mgAct').textContent = def.button || '';
    $('mgAct').style.display = def.button ? '' : 'none';
    g.hudL(def.emoji + ' ' + def.name);
    g.hudR('');
    g.sub('');
    def.setup(g);
    g.banner('3', 700);
    g.sfx('click');
  }

  function teardown() {
    if (!run) return;
    const g = run;
    run = null;
    clearTimeout(g._bt);
    try { g.def.teardown?.(g); } catch (e) { /* ignore */ }
    for (const o of g.objs) { g.scene.remove(o); dispose(o); }
    const c = ctx.creature;
    ctx.poses.setPose(null);
    ctx.poses.setFood(null);
    ctx.poses.setChewing(false);
    c.lookAt(null);
    c.setMove(0, false);
    c.setExpression('neutral');
    c.root.position.y = 0;
    $('mgHud').classList.remove('on');
    $('mgRes').classList.remove('on');
    $('mgBanner').classList.remove('on');
    $('mgMeter').style.display = 'none';
    hideUI(false);
    ctx.walker.place(g.back.x, g.back.z, { heading: g.back.h });
    ctx.walker.enable(true);
    ctx.walker.freeze(false);
    ctx.actions.pause(false);
    ctx.persistSoon();
    ctx.updateNeeds();
  }

  async function start(id) {
    const def = games[id];
    if (!def || busy || run || !ctx.state?.creature.hatched) return;
    busy = true;
    ctx.closeSheet();
    ctx.actions.cancel();
    ctx.actions.pause(true);
    ctx.walker.freeze(true);            // the wait below lets the baby stop moving first
    fade(true);
    await sleep(480);
    try { begin(def); } catch (e) {
      ctx.ui.error('minigame: ' + ((e && e.message) || e));
      try { teardown(); } catch (_) { /* ignore */ }
      ctx.walker.enable(true); ctx.walker.freeze(false); ctx.actions.pause(false);
    }
    fade(false);
    busy = false;
  }

  async function exit() {
    if (!run || busy) return;
    busy = true;
    run.dead = true;
    fade(true);
    await sleep(450);
    try { teardown(); } catch (e) { ctx.ui.error('exit: ' + ((e && e.message) || e)); }
    fade(false);
    busy = false;
  }

  async function again() {
    if (!run || busy) return;
    const def = run.def;
    busy = true;
    run.dead = true;
    fade(true);
    await sleep(450);
    try { teardown(); } catch (_) { /* ignore */ }
    ctx.walker.freeze(true);
    await sleep(150);
    try { begin(def); } catch (e) {
      ctx.ui.error('minigame: ' + ((e && e.message) || e));
      try { teardown(); } catch (_) { /* ignore */ }
    }
    fade(false);
    busy = false;
  }

  function reward(def, score) {
    const s = ctx.state;
    const m = (s.mini ??= { best: {}, plays: {}, last: {}, gem: {} });
    const now = Date.now();
    const rep = now - (m.last[def.id] || 0) < 90000 ? 0.5 : 1;      // quick replays pay half (no farming)
    const stars = Math.round(rep * (40 + 120 * Math.min(1, score / def.goal)));
    const xp = Math.round(stars * 0.2);
    let gems = 0;
    if (score >= def.goal && !m.gem[def.id]) { m.gem[def.id] = true; gems = 5; }
    const best = m.best[def.id] || 0, newBest = score > best;
    if (newBest) m.best[def.id] = score;
    m.plays[def.id] = (m.plays[def.id] || 0) + 1;
    m.last[def.id] = now;
    s.wallet.stars += stars;
    s.wallet.xp += xp;
    s.wallet.gems = (s.wallet.gems || 0) + gems;
    ctx.Care.boost(s, 'recreation', 15);
    ctx.Care.boost(s, 'mood', 4);
    ctx.Sim.recordEvent(s, { type: 'minigame', object: def.id, location: ctx.world, outcome: score >= def.goal ? 'win' : 'played', score });
    ctx.Sim.addMemory(s, 'first-minigame', { kind: 'milestone', title: 'First mini-game' });
    if (score >= def.goal) ctx.Sim.addMemory(s, 'won-' + def.id, { kind: 'milestone', title: 'Beat ' + def.name, location: ctx.world });
    return { stars, xp, gems, best: m.best[def.id], newBest, rep };
  }

  function showResult(g) {
    g.phase = 'result';
    const d = g.def;
    const score = Math.max(0, Math.round(d.result ? d.result(g) : g.score));
    const r = reward(d, score);
    const win = score >= d.goal;
    $('mgResT').textContent = win ? 'Great job! 🎉' : 'Nice try! 💪';
    $('mgResS').textContent = d.emoji + ' ' + d.name;
    $('mgResB').innerHTML =
      `Score <b>${score}</b> · goal ${d.goal}<br>⭐ +${r.stars} &nbsp; ✨ +${r.xp} XP${r.gems ? ` &nbsp; 💎 +${r.gems}` : ''}` +
      `<br>Best: <b>${r.best}</b>${r.newBest ? ' 🏆 new!' : ''}` +
      (d.detail ? '<br>' + d.detail(g) : '') + (r.rep < 1 ? '<br><small>Quick replays pay half</small>' : '');
    $('mgBtns').style.display = 'none';
    $('mgRes').classList.add('on');
    if (win) { ctx.creature.react('giggle'); g.sfx('hello'); }
    ctx.updateNeeds();
    ctx.persistSoon();
  }

  function tick(dt, t) {
    const g = run;
    if (!g || g.dead) return;
    try {
      g.t += dt;
      const d = g.def;
      if (g.phase === 'ready') {
        g.cd -= dt;
        const n = Math.ceil(g.cd);
        if (n < g.shown) {
          g.shown = n;
          if (n > 0) { g.banner(String(n), 700); g.sfx('click'); }
          else { g.banner('GO!', 800); g.sfx('hello'); g.phase = 'play'; g.time = 0; d.start?.(g); }
        }
      } else if (g.phase === 'play') {
        g.time += dt;
        if (d.duration) {
          const left = Math.max(0, d.duration - g.time);
          if (!d.ownHud) g.hudR('⏱ ' + Math.ceil(left));
          if (left <= 0) g.finish("Time's up!");
        }
      } else if (g.phase === 'ending') {
        g.end -= dt;
        if (g.end <= 0) showResult(g);
      }
      if (g.phase !== 'result') d.update?.(g, dt, t);
    } catch (e) { fail(e); }
  }

  function pointer(type) {
    return (e) => {
      const g = run;
      if (!g || g.dead || g.phase !== 'play') return;
      if (e.target.closest?.('button, #mgRes')) return;
      try {
        g.def.pointer?.(g, type, e);
        if (type === 'down' && g.def.tapAct) g.def.act?.(g);
      } catch (er) { fail(er); }
    };
  }
  window.addEventListener('pointerdown', pointer('down'));
  window.addEventListener('pointermove', pointer('move'));
  window.addEventListener('pointerup', pointer('up'));
  window.addEventListener('pointercancel', pointer('cancel'));

  $('mgAct').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const g = run;
    if (!g || g.dead || g.phase !== 'play') return;
    try { g.def.act?.(g); } catch (er) { fail(er); }
  });
  $('mgQuit').addEventListener('click', exit);
  $('mgExit').addEventListener('click', exit);
  $('mgAgain').addEventListener('click', again);

  function openMenu() {
    if (run || busy) return;
    if (!ctx.walker.isEnabled() || ctx.travelling || ctx.held || ctx.designer.isOpen()) return;
    const list = Object.values(games).filter((d) => d.world === ctx.world);
    if (!list.length) { ctx.ui.toast('No mini-games here'); return; }
    const best = ctx.state.mini?.best || {};
    ctx.sheet('Mini-games', list.map((d) => ({
      emoji: d.emoji, label: d.name, sub: best[d.id] ? 'best ' + best[d.id] : d.tag,
      onClick: () => start(d.id),
    })));
  }

  const bar = $('actionBar');
  const btn = document.createElement('button');
  btn.id = 'mgOpen';
  btn.innerHTML = '<i>🎮</i><small>Games</small>';
  btn.addEventListener('click', () => { ctx.Snd.unlock(); openMenu(); });
  bar.appendChild(btn);

  ctx.api.onFrame(tick);
          }
