import * as THREE from 'three';
import { load, save, wipe } from './storage.js';
import * as Sim from './sim/core.js';
import * as Snd from './audio.js';
import { createScene } from './render/scene.js';
import { createCreature } from './render/creature.js';
import { createParticles } from './render/particles.js';
import { createHatch, BABY_SCALE } from './render/hatch.js';
import { buildHome } from './world/home.js';
import { createInput } from './input.js';
import { createWalker } from './world/walker.js';

const $ = (id) => document.getElementById(id);
const KEY = 'save';
let state = null, api, creature, particles, hatch, home, input, walker;
let activeParent = 'p1';
let canContinueEarly = false;
let saveTimer = null;
const tmp = new THREE.Vector3();

// Top text line (errors, if any, are appended so problems are visible).
let hudBase = '', lastErr = '';
function showHud() {
  $('hudText').textContent = hudBase + (lastErr ? `  ·  ERR ${lastErr}` : '');
}
function setHud(t) { hudBase = t; showHud(); }
function showError(msg) { lastErr = msg; $('hud').classList.remove('hidden'); showHud(); }
window.addEventListener('error', (e) => showError(e.message || 'error'));
window.addEventListener('unhandledrejection', (e) => showError(e.reason?.message || 'promise error'));

const callbacks = {
  caption(text) {
    const el = $('caption');
    if (!text) { el.classList.remove('show'); return; }
    el.textContent = text;
    el.classList.add('show');
  },
  flash() {
    const f = $('flash');
    f.classList.add('on');
    setTimeout(() => f.classList.remove('on'), 100);
  },
  onHatched() {
    Sim.markHatched(state);
    persist();
    localStorage.setItem('vale_hatch_seen', '1');
    $('skipBtn').classList.add('hidden');
    Snd.setMood('warm');
  },
  onRevealReady() {
    showGreetingBar();
  },
};

async function boot() {
  if (new URLSearchParams(location.search).has('reset')) {
    await wipe();
    history.replaceState(null, '', location.pathname);
  }
  state = await load(KEY);
  if (state) Sim.migrate(state);

  api = createScene($('game'));
  home = buildHome(api.scene);
  particles = createParticles(api.scene);
  creature = createCreature();
  creature.onSound = (n) => Snd.sfx[n]?.();
  creature.root.visible = false;
  api.scene.add(creature.root);
  hatch = createHatch({ scene: api.scene, api, creature, particles, callbacks });
  input = createInput({ joyBase: $('joyBase'), joyKnob: $('joyKnob'), onTap });
  walker = createWalker({ creature, input, api, world: home });

  let moteT = 0, lastRoom = '';
  api.onFrame((dt, t) => {
    creature.update(dt, t);
    hatch.update(dt, t);
    walker.update(dt);
    particles.update(dt);
    const cp = creature.root.position;
    api.follow(cp.x, cp.z);
    moteT -= dt;
    if (moteT < 0) { particles.mote(); moteT = 0.18; }
    if (walker.isEnabled()) {
      const rm = home.roomAt(cp.x, cp.z);
      if (rm !== lastRoom) { lastRoom = rm; $('roomLabel').textContent = rm; }
    }
  });

  window.addEventListener('pointerdown', onPointer);   // egg taps
  $('muteBtn').textContent = Snd.isMuted() ? '🔇' : '🔊';
  $('muteBtn').addEventListener('click', () => {
    $('muteBtn').textContent = Snd.toggleMute() ? '🔇' : '🔊';
  });
  $('skipBtn').addEventListener('click', () => { canContinueEarly = true; hatch.skip(); });
  $('continueBtn').addEventListener('click', enterHome);

  if (!state) {
    $('setup').classList.remove('hidden');
    $('startBtn').addEventListener('click', onStart);
  } else if (!state.creature.hatched || new URLSearchParams(location.search).has('replay')) {
    Sim.advance(state);
    startCinematic();
  } else {
    Sim.advance(state);
    resumeHome();
  }

  setInterval(persist, 10000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
}

async function onStart() {
  const a = $('p1').value.trim();
  const b = $('p2').value.trim();
  if (!a || !b) { alert('Please enter both parent names.'); return; }
  if (a.toLowerCase() === b.toLowerCase()) { alert('Parents need different names.'); return; }
  try { Snd.unlock(); } catch (e) { showError('audio: ' + e.message); }
  state = Sim.createState([a, b]);
  await persist();
  $('setup').classList.add('hidden');
  startCinematic();
}

function startCinematic() {
  $('hud').classList.remove('hidden');
  setHud('');
  $('muteBtn').classList.remove('hidden');
  if (localStorage.getItem('vale_hatch_seen')) $('skipBtn').classList.remove('hidden');
  Snd.startMusic('mystery');
  hatch.start();
}

function resumeHome() {
  $('hud').classList.remove('hidden');
  $('muteBtn').classList.remove('hidden');
  Snd.startMusic('warm');
  hatch.restore(BABY_SCALE);
  if (!state.flags.introDone) showGreetingBar();
  else enterHomeUI();
}

function showGreetingBar() {
  $('skipBtn').classList.add('hidden');
  setHud('Say hello to your baby!');
  const bar = $('parentBar');
  bar.classList.remove('ingame');
  bar.innerHTML = '';
  bar.classList.remove('hidden');
  for (const p of state.household.parents) {
    const b = document.createElement('button');
    b.className = 'pill';
    const done = () => state.creature.relationships[p.id].greetings > 0;
    b.textContent = done() ? `✓ ${p.name}` : `👋 ${p.name}: say hello`;
    if (done()) b.classList.add('done');
    b.addEventListener('click', () => {
      try { Snd.unlock(); } catch (e) { showError('audio: ' + e.message); }
      creature.lookAt(api.camera.position);
      creature.react('hello');
      creature.headWorld(tmp);
      particles.burst(tmp.x, tmp.y + 0.3, tmp.z, 14, { speed: 0.9, color: [1, 0.55, 0.75], up: 1.2, gravity: -0.8, life: 1.4 });
      Sim.greet(state, p.id);
      persistSoon();
      b.textContent = `✓ ${p.name}`;
      b.classList.add('done');
      checkBothGreeted();
    });
    bar.appendChild(b);
  }
  checkBothGreeted();
}

function checkBothGreeted() {
  const both = state.household.parents.every((p) => state.creature.relationships[p.id].greetings > 0);
  $('continueBtn').classList.toggle('hidden', !(both || canContinueEarly));
}

function enterHome() {
  state.flags.introDone = true;
  persist();
  $('continueBtn').classList.add('hidden');
  Snd.setMood('warm');
  enterHomeUI();
}

function enterHomeUI() {
  setHud('Walk: left side or WASD · Look: right side or mouse drag · Tap your baby!');
  $('roomLabel').classList.remove('hidden');
  renderWhoBar();
  walker.enable(true);
  setTimeout(() => { if (walker.isEnabled()) setHud(''); }, 9000);
}

// Which parent is playing right now (used to attribute events).
function renderWhoBar() {
  const bar = $('parentBar');
  bar.classList.add('ingame');
  bar.innerHTML = '';
  bar.classList.remove('hidden');
  for (const p of state.household.parents) {
    const b = document.createElement('button');
    b.className = 'pill' + (p.id === activeParent ? ' active' : '');
    b.textContent = p.name;
    b.addEventListener('click', () => { activeParent = p.id; renderWhoBar(); });
    bar.appendChild(b);
  }
}

// Generous screen-space hit test around the egg (works even if raycasting misses).
const p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
function eggHit(x, y) {
  const w = window.innerWidth, h = window.innerHeight;
  p0.set(0, 0, 0).project(api.camera);
  p1.set(0, 1.56, 0).project(api.camera);
  const x0 = (p0.x * 0.5 + 0.5) * w, y0 = (-p0.y * 0.5 + 0.5) * h;
  const x1 = (p1.x * 0.5 + 0.5) * w, y1 = (-p1.y * 0.5 + 0.5) * h;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const r = Math.max(70, Math.hypot(x1 - x0, y1 - y0) * 0.6);
  return Math.hypot(x - cx, y - cy) < r;
}

function onPointer(e) {
  if (e.target.closest?.('button, input, label')) return;
  try { Snd.unlock(); } catch (err) { showError('audio: ' + err.message); }
  if (!hatch) return;
  const phase = hatch.getPhase();
  if (phase === 'intro') {
    setHud('Hold on… the egg wakes in a moment, then tap it.');
    return;
  }
  if (phase === 'warm' && (api.pick(e.clientX, e.clientY, [hatch.eggMesh]) || eggHit(e.clientX, e.clientY))) {
    hatch.tap();
  }
}

// Short taps (from input.js): tap the baby to make it giggle.
function onTap(x, y) {
  if (!state?.creature.hatched || !creature.root.visible) return;
  if (!api.pick(x, y, [creature.root])) return;
  creature.react('giggle');
  creature.headWorld(tmp);
  particles.burst(tmp.x, tmp.y + 0.3, tmp.z, 10, { speed: 0.8, color: [1, 0.55, 0.75], up: 1.2, gravity: -0.8, life: 1.2 });
  if (Sim.touchCreature(state, activeParent)) persistSoon();
}

function persistSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persist, 1000);
}

async function persist() {
  if (!state) return;
  Sim.advance(state);
  try { await save(KEY, state); } catch (e) { console.error('Save failed', e); }
}

boot();
