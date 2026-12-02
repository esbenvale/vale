import * as THREE from 'three';
import { load, save, wipe } from './storage.js';
import * as Sim from './sim/core.js';
import * as Care from './sim/care.js';
import * as Snd from './audio.js';
import { createScene } from './render/scene.js';
import { createCreature } from './render/creature.js';
import { createPoses } from './render/poses.js';
import { createParticles } from './render/particles.js';
import { createHatch, BABY_SCALE } from './render/hatch.js';
import { buildHome } from './world/home.js';
import { createNav } from './world/nav.js';
import { createToys, HOME_TOYS } from './world/toys.js';
import { createInput } from './input.js';
import { createWalker } from './world/walker.js';
import { createActions } from './world/actions.js';
import { createVoice } from './voice.js';

const $ = (id) => document.getElementById(id);
const KEY = 'save';
let state = null, api, creature, poses, particles, hatch, home, nav, toys, input, walker, actions, voice;
let activeParent = 'p1', canContinueEarly = false, saveTimer = null;
let album = [], held = false, heldAt = 0, lp = null, bubbleEmoji = null, hudT = 0;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

// ---------- top text / errors ----------
let hudBase = '', lastErr = '';
function showHud() { $('hudText').textContent = hudBase + (lastErr ? `  ·  ERR ${lastErr}` : ''); }
function setHud(t) { hudBase = t; showHud(); }
function showError(msg) {
  if (msg === lastErr) return;
  lastErr = msg;
  $('hud').classList.remove('hidden');
  showHud();
}
window.addEventListener('error', (e) => showError(e.message || 'error'));
window.addEventListener('unhandledrejection', (e) => showError(e.reason?.message || 'promise error'));

// ---------- UI helpers (used by actions.js) ----------
const ui = {
  toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(ui._t);
    ui._t = setTimeout(() => t.classList.remove('show'), 2400);
  },
  bubble(emoji) {
    bubbleEmoji = emoji;
    const b = $('bubble');
    if (!emoji) { b.classList.add('hidden'); return; }
    b.textContent = emoji;
    b.classList.remove('hidden');
  },
  dim(on) { $('dim').classList.toggle('on', on); },
  refresh() { updateNeeds(); },
  error(msg) { showError(msg); },
};

const NEEDS = [['hunger', '🍎'], ['energy', '⚡'], ['hygiene', '🫧'], ['mood', '😊'], ['recreation', '🎾'], ['wellbeing', '💗']];
function buildNeeds() {
  $('needs').innerHTML = NEEDS.map(([k, e]) =>
    `<div class="need" id="n-${k}"><span>${e}</span><div class="bar"><div class="fill"></div></div></div>`).join('');
}
function updateNeeds() {
  if (!state) return;
  const n = state.creature.needs;
  for (const [k] of NEEDS) {
    const v = Math.round(n[k]), el = $('n-' + k);
    if (!el) continue;
    el.querySelector('.fill').style.width = v + '%';
    el.classList.toggle('low', v < 35);
  }
  $('stars').textContent = Math.floor(state.wallet.stars);
  poses?.setDirt(Math.max(0, Math.min(1, (60 - n.hygiene) / 60)));
}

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
  onRevealReady() { showGreetingBar(); },
};
function pickWeather() {
  const q = new URLSearchParams(location.search).get('weather');
  if (q) return q;
  const blk = Math.floor(Date.now() / 10800000);
  const x = Math.abs((Math.sin(blk * 12.9898) * 43758.5453) % 1);
  return x < 0.55 ? 'clear' : x < 0.8 ? 'cloudy' : 'rain';
}

// ---------- boot ----------
async function boot() {
  if (new URLSearchParams(location.search).has('reset')) {
    await wipe();
    history.replaceState(null, '', location.pathname);
  }
  state = await load(KEY);
  if (state) { Sim.migrate(state); Care.migrateCare(state); }
  album = (await load('album')) || [];

  api = createScene($('game'));
  api.onError = (e) => showError('frame: ' + (e?.message || e));
  api.setWeather(pickWeather());
  setInterval(() => api.setWeather(pickWeather()), 60000);

  home = buildHome(api.scene);
  nav = createNav(home);
  toys = createToys(api.scene, { sfx: (n) => Snd.sfx[n]?.(), kick: onKick });
  toys.load(HOME_TOYS, home.resolve);
  particles = createParticles(api.scene);
  creature = createCreature();
  creature.onSound = (n) => Snd.sfx[n]?.();
  creature.root.visible = false;
  api.scene.add(creature.root);
  poses = createPoses(creature);
  hatch = createHatch({ scene: api.scene, api, creature, particles, callbacks });
  input = createInput({ joyBase: $('joyBase'), joyKnob: $('joyKnob'), onTap });
  walker = createWalker({ creature, input, api, world: home });
  actions = createActions({
    creature, poses, walker, nav, particles, toys, api, ui,
    getState: () => state, getParent: () => activeParent,
  });
  voice = createVoice({
    onSpeech() { poses.setListening(true); },
    onPlay() { poses.setListening(false); creature.setExpression('happy', 99); },
    onEnd() {
      const r = Care.talk(state, activeParent);
      persistSoon(); updateNeeds();
      creature.setExpression('happy', 1.2);
      poses.setListening(true);
      if (r.stars) ui.toast(`+${r.stars}⭐ for chatting`);
    },
  });

  let moteT = 0, lastRoom = '';
  api.onFrame((dt, t) => {
    creature.update(dt, t);
    poses.update(dt, t);            // pose layer runs after the base animation
    hatch.update(dt, t);
    actions.update(dt);             // before the walker so a cancel lands first
    walker.update(dt);
    const cp = creature.root.position;
    toys.update(dt, t, { x: cp.x, z: cp.z, y: cp.y }, walker.getSpeed());
    if (walker.isEnabled()) {
      hudT += dt;
      if (hudT > 0.5) {
        Care.tickCare(state, hudT);
        Sim.advance(state);
        updateNeeds();
        hudT = 0;
      }
    }
    if (held && performance.now() - heldAt > 8000) drop();      // never stay stuck in the air
    if (voice.isOn()) poses.setTalk(voice.mode() === 'playing' ? Math.min(1, voice.level() * 6) : 0);
    particles.update(dt);
    api.follow(cp.x, cp.z);
    moteT -= dt;
    if (moteT < 0) { particles.mote(); moteT = 0.18; }
    if (walker.isEnabled()) {
      const rm = home.roomAt(cp.x, cp.z);
      if (rm !== lastRoom) { lastRoom = rm; $('roomLabel').textContent = rm; }
    }
    if (bubbleEmoji) {
      creature.headWorld(tmp);
      tmp.y += 0.55;
      tmp.project(api.camera);
      const b = $('bubble');
      b.style.left = (tmp.x * 0.5 + 0.5) * innerWidth + 'px';
      b.style.top = (-tmp.y * 0.5 + 0.5) * innerHeight + 'px';
    }
  });

  // Overlays swallow their own touches so they never move the baby.
  for (const id of ['sheet', 'photoView', 'actionBar', 'needs']) {
    $(id).addEventListener('pointerdown', (e) => e.stopPropagation());
  }
  window.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('blur', () => { if (held) drop(); });
  $('actionBar').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    Snd.unlock();
    onAct(b.dataset.act);
  });
  $('sheetClose').addEventListener('click', closeSheet);
  $('sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });
  $('photoClose').addEventListener('click', () => $('photoView').classList.add('hidden'));
  $('muteBtn').textContent = Snd.isMuted() ? '🔇' : '🔊';
  $('muteBtn').addEventListener('click', () => { $('muteBtn').textContent = Snd.toggleMute() ? '🔇' : '🔊'; });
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
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { persist(); if (held) drop(); if (voice.isOn()) stopTalk(); }
  });
}

async function onStart() {
  const a = $('p1').value.trim(), b = $('p2').value.trim();
  if (!a || !b) { alert('Please enter both parent names.'); return; }
  if (a.toLowerCase() === b.toLowerCase()) { alert('Parents need different names.'); return; }
  try { Snd.unlock(); } catch (e) { showError('audio: ' + e.message); }
  state = Sim.createState([a, b]);
  Care.migrateCare(state);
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
      hearts(14);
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
  buildNeeds();
  applyStyle();
  updateNeeds();
  for (const id of ['needs', 'wallet', 'actionBar', 'roomLabel']) $(id).classList.remove('hidden');
  setHud('Walk: left side / WASD · Look: right side · Tap = pat · Hold = pick up · Tap toys!');
  renderWhoBar();
  walker.enable(true);
  actions.setActive(true);
  setTimeout(() => { if (walker.isEnabled()) setHud(''); }, 9000);
}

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

function hearts(n = 10) {
  creature.headWorld(tmp);
  particles.burst(tmp.x, tmp.y + 0.3, tmp.z, n, { speed: 0.9, color: [1, 0.55, 0.75], up: 1.2, gravity: -0.8, life: 1.4 });
}

let kickT = 0;
function onKick() {
  if (!state?.creature.hatched) return;
  const now = performance.now();
  if (now - kickT < 400) return;
  kickT = now;
  Care.boost(state, 'recreation', 0.4);
  if (Math.random() < 0.12) creature.react('giggle');
}
function onAct(a) {
  if (!walker.isEnabled() || held) return;
  if (voice.isOn() && a !== 'talk' && a !== 'photo') stopTalk();
  switch (a) {
    case 'food': openFoodSheet(); break;
    case 'bath': actions.bath(); break;
    case 'sleep': if (actions.currentId() === 'sleep') actions.cancel(); else actions.sleep(false); break;
    case 'play': actions.play(false); break;
    case 'talk': toggleTalk(); break;
    case 'photo': takePhoto(); break;
    case 'style': openStyleSheet(); break;
    case 'album': openAlbum(); break;
    case 'map': ui.toast('Maps arrive in the next update 🗺️'); break;
  }
}

function sheet(title, items) {
  $('sheetTitle').textContent = title;
  const body = $('sheetBody');
  body.innerHTML = '';
  for (const it of items) {
    const b = document.createElement('button');
    b.className = 'opt';
    b.innerHTML = it.img
      ? `<img src="${it.img}" alt=""><small>${it.label}</small>`
      : `<span class="em"${it.color ? ` style="color:${it.color}"` : ''}>${it.emoji}</span><b>${it.label}</b><small>${it.sub || ''}</small>`;
    b.addEventListener('click', () => { Snd.unlock(); it.onClick(); });
    body.appendChild(b);
  }
  $('sheet').classList.remove('hidden');
}
function closeSheet() { $('sheet').classList.add('hidden'); }

function openFoodSheet() {
  const c = state.creature;
  sheet('What would you like to feed?', Object.entries(Care.FOODS).map(([id, f]) => {
    const p = c.prefs.food[id];
    const tag = p && p.count >= 1 ? (p.score > 0.3 ? '❤️ likes' : p.score < -0.3 ? '👎 dislikes' : '') : '';
    return { emoji: f.emoji, label: f.name, sub: tag, onClick: () => { closeSheet(); actions.feed(id); } };
  }));
}

function openStyleSheet() {
  const s = state.creature.style;
  const items = Object.entries(Care.BODY_COLORS).map(([k, hex]) => ({
    emoji: '●', color: '#' + hex.toString(16).padStart(6, '0'), label: k,
    sub: s.body === k ? '✓' : '', onClick: () => { setStyle({ body: k }); openStyleSheet(); },
  }));
  items.push({ emoji: '🎉', label: 'Party hat', sub: s.hat ? 'on' : 'off', onClick: () => { setStyle({ hat: !s.hat }); openStyleSheet(); } });
  sheet('Wardrobe', items);
}
function setStyle(p) { Object.assign(state.creature.style, p); applyStyle(); persistSoon(); }
function applyStyle() {
  const s = state.creature.style;
  poses.setBodyColor(Care.BODY_COLORS[s.body] ?? Care.BODY_COLORS.mint);
  poses.setHat(!!s.hat);
}

// ---------- talking (voice repeat) ----------
async function toggleTalk() {
  if (voice.isOn()) { stopTalk(); return; }
  actions.cancel();
  actions.pause(true);
  try {
    await voice.start();
  } catch (e) {
    actions.pause(false);
    ui.toast('Microphone unavailable. Allow mic access for this site and try again.');
    return;
  }
  $('micDot').classList.remove('hidden');
  $('talkBtn').classList.add('on');
  creature.lookAt(api.camera.position);
  poses.setListening(true);
  ui.toast('Say something! 🎤 Nothing is recorded or sent anywhere.');
}
function stopTalk() {
  voice.stop();
  poses.setListening(false);
  poses.setTalk(0);
  creature.lookAt(null);
  creature.setExpression('neutral');
  actions.pause(false);
  $('micDot').classList.add('hidden');
  $('talkBtn').classList.remove('on');
}

// ---------- photos ----------
function takePhoto() {
  Snd.sfx.click?.();
  const f = $('camFlash');
  f.classList.add('on');
  setTimeout(() => f.classList.remove('on'), 80);
  api.renderer.render(api.scene, api.camera);
  const full = api.renderer.domElement.toDataURL('image/jpeg', 0.85);
  const img = new Image();
  img.onload = async () => {
    const w = 640, h = Math.round((img.height * w) / img.width);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    album.push({ t: Date.now(), img: c.toDataURL('image/jpeg', 0.7) });
    if (album.length > 24) album.shift();
    try { await save('album', album); } catch (e) { showError('album: ' + e.message); }
  };
  img.src = full;
  const r = Care.photo(state, activeParent);
  persistSoon(); updateNeeds();
  creature.setExpression('happy', 1.5);
  showPhoto(full);
  if (r.stars) ui.toast(`+${r.stars}⭐`);
}
function showPhoto(url) {
  $('photoImg').src = url;
  $('photoDl').href = url;
  $('photoDl').download = `vale-${Date.now()}.jpg`;
  $('photoView').classList.remove('hidden');
}
function openAlbum() {
  if (!album.length) { ui.toast('No photos yet. Tap 📷!'); return; }
  sheet(`Album (${album.length})`, album.slice().reverse().map((p) => ({
    img: p.img, label: new Date(p.t).toLocaleString([], { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }),
    onClick: () => { closeSheet(); showPhoto(p.img); },
  })));
}

// ---------- touch on the baby ----------
function onPointerDown(e) {
  if (e.target.closest?.('button, input, label')) return;
  try { Snd.unlock(); } catch (err) { showError('audio: ' + err.message); }
  if (!hatch) return;
  const phase = hatch.getPhase();
  if (phase === 'intro') { setHud('Hold on… the egg wakes in a moment, then tap it.'); return; }
  if (phase === 'warm') {
    if (api.pick(e.clientX, e.clientY, [hatch.eggMesh]) || eggHit(e.clientX, e.clientY)) hatch.tap();
    return;
  }
  if (!walker.isEnabled()) return;
  if (actions.currentId() === 'sleep') { actions.cancel(); return; }     // tap to wake
  if (state.creature.hatched && creature.root.visible && api.pick(e.clientX, e.clientY, [creature.root])) {
    lp = { x: e.clientX, y: e.clientY, id: e.pointerId, timer: setTimeout(() => { lp = null; pickup(); }, 450) };
  }
}
function onPointerMove(e) {
  if (lp && e.pointerId === lp.id && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 14) {
    clearTimeout(lp.timer);
    lp = null;
  }
}
function onPointerUp(e) {
  if (lp && e.pointerId === lp.id) { clearTimeout(lp.timer); lp = null; }
  if (held) drop();
}
function pickup() {
  if (held) return;
  actions.cancel();
  held = true;
  heldAt = performance.now();
  walker.freeze(true);
  poses.setPose('held');
  Snd.sfx.hello?.();
  navigator.vibrate?.(20);
}
function drop() {
  held = false;
  poses.setPose(null);
  walker.freeze(false);
  creature.react('giggle');
}

// Short tap: pat the head, tickle the tummy, or poke a toy.
function onTap(x, y) {
  if (!state?.creature.hatched || !creature.root.visible || held || !walker.isEnabled()) return;
  if (api.pick(x, y, [creature.root])) {
    creature.headWorld(tmp);
    tmp.project(api.camera);
    const hy = (-tmp.y * 0.5 + 0.5) * innerHeight;
    tmp2.copy(creature.root.position);
    tmp2.y += 0.2;
    tmp2.project(api.camera);
    const by = (-tmp2.y * 0.5 + 0.5) * innerHeight;
    if (y < (hy + by) / 2) { creature.setExpression('happy', 1.6); Snd.sfx.squeak?.(); hearts(8); }
    else { creature.react('giggle'); hearts(6); }
    if (Sim.touchCreature(state, activeParent)) { persistSoon(); updateNeeds(); }
    return;
  }
  const hit = api.pickHit(x, y, toys.targets());
  if (hit) toys.poke(hit.object);
    }
// Generous screen-space hit test around the egg.
const p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
function eggHit(x, y) {
  const w = innerWidth, h = innerHeight;
  p0.set(0, 0, 0).project(api.camera);
  p1.set(0, 1.56, 0).project(api.camera);
  const x0 = (p0.x * 0.5 + 0.5) * w, y0 = (-p0.y * 0.5 + 0.5) * h;
  const x1 = (p1.x * 0.5 + 0.5) * w, y1 = (-p1.y * 0.5 + 0.5) * h;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return Math.hypot(x - cx, y - cy) < Math.max(70, Math.hypot(x1 - x0, y1 - y0) * 0.6);
}

function persistSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(persist, 1000); }
async function persist() {
  if (!state) return;
  Sim.advance(state);
  try { await save(KEY, state); } catch (e) { console.error('Save failed', e); }
}

boot();
