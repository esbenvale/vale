import * as THREE from 'three';
import { load, save, wipe } from './storage.js';
import * as Sim from './sim/core.js';
import * as Care from './sim/care.js';
import * as Explore from './sim/explore.js';
import * as Wardrobe from './sim/wardrobe.js';
import * as Shop from './sim/shop.js';
import * as Snd from './audio.js';
import { createScene } from './render/scene.js';
import { createCreature } from './render/creature.js';
import { createPoses } from './render/poses.js';
import { createOutfit } from './render/outfit.js';
import { createParticles } from './render/particles.js';
import { createHatch } from './render/hatch.js';
import { buildHome } from './world/home.js';
import { createNav } from './world/nav.js';
import { createToys, HOME_TOYS } from './world/toys.js';
import { createItems, MAPS } from './world/maps.js';
import { createConnectedMaps } from './world/connected.js';
import { createInput } from './input.js';
import { createWalker } from './world/walker.js';
import { createActions } from './world/actions.js';
import { createDesigner } from './designer.js';

const $ = (id) => document.getElementById(id);
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const KEY = 'save';
const UNLOCK_ALL = new URLSearchParams(location.search).has('unlock');
let state = null, api, creature, poses, outfit, particles, hatch, home, nav, toys, maps, items, input, walker, actions, designer;
let activeParent = 'p1', canContinueEarly = false, saveTimer = null;
let album = [], held = false, heldAt = 0, lp = null, bubbleEmoji = null, hudT = 0, ageT = 0;
let world = 'home', curMap = null, curResolve = null, travelling = false, aiT = 0, aiGoal = null;
let namingOpen = false, namingRename = false, namingPaused = false;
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

// ---------- UI helpers (used by actions.js and designer.js) ----------

const ui = {
  mic: $('micDot'),
  talkBtn: $('talkBtn'),

  toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(ui._t);
    ui._t = setTimeout(() => t.classList.remove('show'), 2600);
  },

  bubble(emoji) {
    bubbleEmoji = emoji;
    const b = $('bubble');
    if (!emoji) {
      b.classList.add('hidden');
      return;
    }
    b.textContent = emoji;
    b.classList.remove('hidden');
  },

  dim(on) {
    $('dim').classList.toggle('on', on);
  },

  refresh() {
    updateNeeds();
  },

  error(msg) {
    showError(msg);
  },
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
  const up = Care.syncProgress(state);
  if (up) {
    const bonus = up.stars ? ` · +${up.stars}⭐` : '';
    ui.toast(`Level ${up.level}! +${up.gems}💎${bonus}`);
    persistSoon();
  }
  const lv = Care.levelInfo(state.wallet.xp);
  $('stars').textContent = Math.floor(state.wallet.stars);
  $('gems').textContent = Math.floor(state.wallet.gems || 0);
  $('level').textContent = lv.level;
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
  onRevealReady() {
    applyGrowth();
    if (!state.creature.nameConfirmed) openNaming(false);
    else showGreetingBar();
  },
};

// Weather for the home island: the same for everyone in a given 3-hour block.
function pickWeather() {
  const q = new URLSearchParams(location.search).get('weather');
  if (q) return q;
  const blk = Math.floor(Date.now() / 10800000);
  const x = Math.abs((Math.sin(blk * 12.9898) * 43758.5453) % 1);
  return x < 0.55 ? 'clear' : x < 0.8 ? 'cloudy' : 'rain';
}

const prepare = (s) => { Sim.migrate(s); Care.migrateCare(s); Explore.migrateExplore(s); Wardrobe.migrateWardrobe(s); Shop.migrateShop(s); };
const applyOutfit = () => outfit.apply(state.creature.wardrobe.current);
const hideBars = (h) => { $('actionBar').classList.toggle('hidden', h); $('parentBar').classList.toggle('hidden', h); };

// ---------- boot ----------
async function boot() {
  if (new URLSearchParams(location.search).has('reset')) {
    await wipe();
    history.replaceState(null, '', location.pathname);
  }
  state = await load(KEY);
  if (state) prepare(state);
  album = (await load('album')) || [];

  api = createScene($('game'));
  api.onError = (e) => showError('frame: ' + (e?.message || e));
api.setTime(12);
api.setWeather('clear');
  home = buildHome(api.scene);
  nav = createNav(home);

  maps = createConnectedMaps(api.scene, home.colliders);

  for (const map of maps.getAll()) {
    map.group.visible = true;
  }

  curResolve = maps.resolve;

  toys = createToys(api.scene, {
    sfx: (n) => Snd.sfx[n]?.(),
    kick: onKick
  });

  reloadHomeToys();

  particles = createParticles(api.scene);
  items = createItems(api.scene, particles);
  creature = createCreature();
  creature.onSound = (n) => Snd.sfx[n]?.();
  creature.root.visible = false;
  api.scene.add(creature.root);
  poses = createPoses(creature);
  outfit = createOutfit(creature, poses);
  hatch = createHatch({ scene: api.scene, api, creature, particles, callbacks });
  input = createInput({ joyBase: $('joyBase'), joyKnob: $('joyKnob'), onTap });
  walker = createWalker({ creature, input, api, world: { resolve: (p, r) => curResolve(p, r) } });
  actions = createActions({
    creature, poses, walker, nav, particles, toys, api, ui,
    getState: () => state, getParent: () => activeParent,
  });
  designer = createDesigner({ outfit, getState: () => state, walker, actions, ui, persist: persistSoon, hideBars });

  let moteT = 0, lastRoom = '';
  api.onFrame((dt, t) => {
    creature.update(dt, t);
    poses.update(dt, t);            // pose layer runs after the base animation
    outfit.update(dt, t);
    hatch.update(dt, t);
    actions.update(dt);             // before the walker so a cancel lands first
    mapAI(dt);
walker.update(dt);

const cp = creature.root.position;
updateRegion(cp.x, cp.z);
    toys.update(dt, t, { x: cp.x, z: cp.z, y: cp.y }, walker.getSpeed());
    if (world !== 'home') items.update(dt, t, cp, onFound);
    if (walker.isEnabled()) {
      hudT += dt;
      if (hudT > 0.5) { Care.tickCare(state, hudT); Sim.advance(state); updateNeeds(); hudT = 0; }
    }
    if (state.creature.hatched && state.flags.introDone && !namingOpen && !designer.isOpen()) {
      ageT += dt;
      if (ageT > 0.5) {
        if (Sim.advanceAge(state.creature, ageT)) {
          applyGrowth();
          ui.toast(`Growing up: ${Sim.STAGE_INFO[state.creature.stage].label}`);
          persistSoon();
        }
        ageT = 0;
      }
    }
    if (held && performance.now() - heldAt > 8000) drop();      // never stay stuck in the air
    particles.update(dt);
    api.follow(cp.x, cp.z);
    if (world === 'home') {
      moteT -= dt;
      if (moteT < 0) { particles.mote(); moteT = 0.18; }
      if (walker.isEnabled()) {
        const rm = home.roomAt(cp.x, cp.z);
        if (rm !== lastRoom) { lastRoom = rm; $('roomLabel').textContent = rm; }
      }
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
  for (const id of ['sheet', 'photoView', 'actionBar', 'needs', 'designer', 'naming']) {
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
  $('hot').addEventListener('click', () => travel('home'));
  $('sheetClose').addEventListener('click', closeSheet);
  $('sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });
  $('photoClose').addEventListener('click', () => $('photoView').classList.add('hidden'));
  $('muteBtn').textContent = Snd.isMuted() ? '🔇' : '🔊';
  $('muteBtn').addEventListener('click', () => { $('muteBtn').textContent = Snd.toggleMute() ? '🔇' : '🔊'; });
  $('skipBtn').addEventListener('click', () => { canContinueEarly = true; hatch.skip(); });
  $('continueBtn').addEventListener('click', enterHome);
  $('nameSave').addEventListener('click', () => finishNaming(true));
  $('nameSkip').addEventListener('click', () => finishNaming(false));
  $('babyName').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    finishNaming(true);
  });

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
  document.addEventListener('visibilitychange', () => { if (document.hidden) { persist(); if (held) drop(); } });
}

async function onStart() {
  const a = $('p1').value.trim(), b = $('p2').value.trim();
  if (!a || !b) { alert('Please enter both parent names.'); return; }
  if (a.toLowerCase() === b.toLowerCase()) { alert('Parents need different names.'); return; }
  try { Snd.unlock(); } catch (e) { showError('audio: ' + e.message); }
  state = Sim.createState([a, b]);
  prepare(state);
  await persist();
  $('setup').classList.add('hidden');
  startCinematic();
}

function startCinematic() {
  $('hud').classList.remove('hidden');
  setHud('');
  $('muteBtn').classList.remove('hidden');
  if (localStorage.getItem('vale_hatch_seen')) $('skipBtn').classList.remove('hidden');
  applyOutfit();
  creature.setGrowth('baby');
  Snd.startMusic('mystery');
  hatch.start();
}

function resumeHome() {
  $('hud').classList.remove('hidden');
  $('muteBtn').classList.remove('hidden');
  Snd.startMusic('warm');
  applyOutfit();
  hatch.restore(Sim.growthInfo(state.creature.ageSeconds).scale);
  applyGrowth();
  if (!state.creature.nameConfirmed) openNaming(false);
  else if (!state.flags.introDone) showGreetingBar();
  else enterHomeUI();
}

function applyGrowth() {
  if (!state?.creature || !creature) return;
  const info = Sim.growthInfo(state.creature.ageSeconds);
  creature.setGrowth(info.stage);
  if (hatch?.getPhase() === 'free') creature.root.scale.setScalar(info.scale);
}

function openNaming(rename) {
  if (!state || namingOpen) return;
  namingOpen = true;
  namingRename = rename;
  namingPaused = walker.isEnabled();
  actions.cancel();
  if (namingPaused) {
    walker.freeze(true);
    hideBars(true);
  }
  const c = state.creature;
  const input = $('babyName');
  input.value = rename ? c.name : '';
  input.placeholder = Sim.DEFAULT_NAME;
  $('naming').classList.remove('hidden');
  setHud(rename ? 'Choose a new name.' : 'What should we call your little one?');
  setTimeout(() => { input.focus(); input.select?.(); }, 40);
}

async function finishNaming(commit) {
  if (!namingOpen) return;
  const c = state.creature;
  if (commit) {
    const name = $('babyName').value.trim().slice(0, 16);
    c.name = name || Sim.DEFAULT_NAME;
  }
  c.nameConfirmed = true;
  namingOpen = false;
  $('naming').classList.add('hidden');
  $('babyName').blur();
  await persist();
  if (namingRename) {
    namingRename = false;
    if (namingPaused) walker.freeze(false);
    hideBars(false);
    setHud('');
    ui.toast(`Meet ${c.name}!`);
    return;
  }
  namingPaused = false;
  if (state.flags.introDone) enterHomeUI();
  else showGreetingBar();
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
  applyOutfit();
  updateNeeds();

  for (const id of ['needs', 'wallet', 'actionBar', 'roomLabel']) {
    $(id).classList.remove('hidden');
  }

  setHud('Welcome home! 🏡');
  renderWhoBar();

  walker.enable(true);
  actions.setActive(true);

  enterWorld('home');

  setTimeout(() => {
    if (walker.isEnabled()) setHud('');
  }, 9000);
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
// ---------- maps: travel, treasures, away-from-home autonomy ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function travel(id) {
  
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function travel(id) {
  if (travelling || id === world || !walker.isEnabled()) return;

  if (id !== 'home' && !Explore.unlocked(state, id, UNLOCK_ALL)) {
    ui.toast(`🔒 ${MAPS[id].name} needs ${Explore.XP_NEED[id]} XP`);
    return;
  }

  travelling = true;
  actions.cancel();
  closeSheet();
  walker.freeze(true);
  $('fade').classList.add('on');

  await sleep(450);

  try {
    enterWorld(id, true);
  } catch (e) {
    showError('travel: ' + (e.message || e));
  }

  await sleep(450);

  $('fade').classList.remove('on');
  walker.freeze(false);
  travelling = false;
}

// Detect the region the creature is physically standing in.
function updateRegion(x, z) {
  if (travelling) return;

  // Check named regions first.
  const region = maps.regionAt(x, z);

  if (region && region !== world) {
    enterWorld(region, false);
    return;
  }

  // Home island boundary.
  const inHome = Math.hypot(x, z) <= 45;

  if (inHome && world !== 'home') {
    enterWorld('home', false);
  }
}

// Switch activities without teleporting or hiding scenery.
function enterWorld(id, teleport = false) {
  if (id !== 'home' && !maps.get(id)) return;

  aiGoal = null;
  aiT = 0;
  items.clear();

  world = id;
  api.setTime(12);

  // The entire connected world remains visible.
  home.group.visible = true;

  for (const map of maps.getAll()) {
    map.group.visible = true;
  }

  // One collision resolver covers the complete world.
  curResolve = maps.resolve;

  if (id === 'home') {
    curMap = null;

    reloadHomeToys();
    actions.setActive(true);

    api.setWeather('clear');

    $('hot').classList.add('hidden');
    $('roomLabel').textContent = 'Garden';

    if (teleport) {
      walker.place(0, -8.5, { heading: 0 });
    }
  } else {
    curMap = maps.get(id);

    toys.load(curMap.toys, maps.resolve);
    actions.setActive(false);

    api.setWeather(MAPS[id].weather || 'clear');

    const round = Explore.getRound(state, id);
    items.load(curMap, round, MAPS[id].items);

    $('hot').textContent = '🏠 Home';
    $('hot').classList.remove('hidden');
    $('roomLabel').textContent = `${MAPS[id].emoji} ${MAPS[id].name}`;

    if (teleport) {
      const spawn = maps.spawn(id);
      walker.place(spawn[0], spawn[1], { heading: 0 });
    }

    ui.toast(
      round.found.length >= 8
        ? 'All treasures found here! 🎉'
        : `${MAPS[id].emoji} Find the treasures! ${8 - round.found.length} left (3 are hidden ✨)`
    );
  }

  persistSoon();
}


function enterWorld(id) {
  aiGoal = null;
  aiT = 0;
  items.clear();

  if (curMap) curMap.group.visible = false;

  world = id;
  api.setTime(12);

  if (id === 'home') {
    curMap = null;
    home.group.visible = true;
    curResolve = home.resolve;

    reloadHomeToys();
    walker.place(0, -8.5, { heading: 0 });
    actions.setActive(true);

    api.setWeather('clear');

    $('hot').classList.add('hidden');
    $('roomLabel').textContent = 'Garden';
  } else {
    curMap = maps.get(id);
    home.group.visible = false;
    curMap.group.visible = true;
    curResolve = curMap.resolve;

    toys.load(curMap.toys, curMap.resolve);
    walker.place(curMap.spawn[0], curMap.spawn[1], { heading: 0 });
    actions.setActive(false);

    api.setWeather(MAPS[id].weather || 'clear');

    const round = Explore.getRound(state, id);
    items.load(curMap, round, MAPS[id].items);

    $('hot').textContent = '🏠 Home';
    $('hot').classList.remove('hidden');
    $('roomLabel').textContent = `${MAPS[id].emoji} ${MAPS[id].name}`;

    ui.toast(
      round.found.length >= 8
        ? 'All treasures found here! 🎉'
        : `${MAPS[id].emoji} Find the treasures! ${8 - round.found.length} left (3 are hidden ✨)`
    );
  }

  persistSoon();
}

function onFound(idx) {
  const r = Explore.collect(state, world, idx, MAPS[world].items);
  if (!r) return;
  Snd.sfx[r.hidden ? 'hello' : 'yum']?.();
  creature.react('giggle');
  hearts(r.hidden ? 16 : 8);
  let m = `${r.def[1]} ${r.def[2]}! +${r.stars}⭐${r.gems ? ` +${r.gems}💎` : ''}`;
  if (r.hidden) m = '✨ Hidden find! ' + m;
  m += r.complete ? ' · 🎉 Map complete!' : ` · ${r.left} left`;
  ui.toast(m);
  updateNeeds();
  persistSoon();
}

// Simple autonomy away from home: wander, sometimes head for a treasure.
function mapAI(dt) {
  if (world === 'home' || travelling || held || designer.isOpen() || !walker.isEnabled()) return;
  if (walker.manualActive()) { aiT = 0; aiGoal = null; return; }
  aiT += dt;
  if (aiGoal) {
    if (walker.autoDone() || aiT > 14) {
      if (aiGoal === 'play') {
        const r = Care.playDone(state, activeParent, true, state.creature.needs.recreation);
        ui.refresh(); creature.react('giggle');
        ui.toast(`That was fun! 🎾${r.stars ? ` · +${r.stars}⭐` : ''}`);
      }
      aiGoal = null; aiT = 0;
    }
    return;
  }
  if (aiT < 6) return;
  aiT = 0;
  const p = walker.getPos();
  const it = Math.random() < 0.35 ? items.nearest(p) : null;
  let x, z;
  if (it) { x = it[0]; z = it[1]; }
  else { const a = Math.random() * 6.283, d = 3 + Math.random() * 5; x = p.x + Math.cos(a) * d; z = p.z + Math.sin(a) * d; }
  aiGoal = 'wander';
  walker.setAuto(x, z, false, 0.4);
}

function mapPlay() {
  const l = toys.all().filter((o) => !o.k.tub && !o.static);
  if (!l.length) return;
  const o = l[Math.floor(Math.random() * l.length)];
  aiGoal = 'play'; aiT = 0;
  walker.setAuto(o.p.x, o.p.z, true, 0.15);
}

// ---------- action bar ----------
function onAct(a) {
  if (!walker.isEnabled() || held || travelling || designer.isOpen()) return;
  const homeOnly = ['food', 'bath', 'sleep'];
  if (world !== 'home' && homeOnly.includes(a)) { ui.toast("Let's go home first 🏠"); return; }
  switch (a) {
    case 'food': openFoodSheet(); break;
    case 'bath': actions.bath(); break;
    case 'sleep': if (actions.currentId() === 'sleep') actions.cancel(); else actions.sleep(false); break;
    case 'play': if (world === 'home') actions.play(false); else mapPlay(); break;
    case 'jump':
      if (!walker.jump()) return;
      creature.react('giggle');
      Snd.sfx.pop?.();
      break;
    case 'emote': openEmotes(); break;
    case 'photo': takePhoto(); break;
    case 'style': openWardrobe(); break;
    case 'more': openMore(); break;
    case 'album': openAlbum(); break;
    case 'profile': openProfile(); break;
    case 'map': openMaps(); break;
    case 'shop': openShop(); break;
  }
}

function openMore() {
  sheet('More', [
    { emoji: '☺️', label: 'Profile', sub: 'name, age, level', onClick: () => { closeSheet(); openProfile(); } },
    { emoji: '🗺️', label: 'Maps', sub: 'explore & unlock', onClick: () => { closeSheet(); openMaps(); } },
    { emoji: '🛍️', label: 'Shop', sub: 'home & style', onClick: () => { closeSheet(); openShop(); } },
    { emoji: '🖼️', label: 'Album', sub: 'photo memories', onClick: () => { closeSheet(); openAlbum(); } },
  ]);
}

function openEmotes() {
  sheet('Emotes', [
    { emoji: '👋', label: 'Wave', sub: 'say hello', onClick: () => { closeSheet(); creature.react('hello'); } },
    { emoji: '😄', label: 'Giggle', sub: 'happy hops', onClick: () => { closeSheet(); creature.react('giggle'); } },
    { emoji: '💃', label: 'Dance', sub: 'wiggle & sway', onClick: () => { closeSheet(); creature.react('dance'); } },
    { emoji: '🌀', label: 'Spin', sub: 'twirl around', onClick: () => { closeSheet(); creature.react('spin'); } },
    { emoji: '😮', label: 'Surprise', sub: 'wide eyes', onClick: () => { closeSheet(); creature.react('surprised'); } },
    { emoji: '😢', label: 'Sad', sub: 'a little pout', onClick: () => { closeSheet(); creature.setExpression('sad', 2.2); } },
  ]);
}

function openShop(cat = 'Home') {
  const lv = Care.levelInfo(state.wallet.xp);
  const list = Shop.CATS.map((c) => ({
    emoji: c === 'Home' ? '🏠' : '🎨', label: c, sub: c === cat ? 'showing' : 'view',
    onClick: () => openShop(c),
  }));
  for (const it of Shop.SHOP.filter((i) => i.cat === cat)) {
    const have = Shop.owned(state, it.id);
    const locked = !have && lv.level < (it.minLevel || 1);
    const cost = [it.cost?.stars ? `${it.cost.stars}⭐` : '', it.cost?.gems ? `${it.cost.gems}💎` : ''].filter(Boolean).join(' ');
    list.push({
      emoji: locked ? '🔒' : it.emoji, label: it.name,
      sub: have ? 'owned ✓' : locked ? `Lv ${it.minLevel} · ${it.blurb}` : `${cost} · ${it.blurb}`,
      onClick: () => {
        if (have) { ui.toast(`${it.name} is already yours`); return; }
        if (locked) { ui.toast(`Reach level ${it.minLevel} to unlock ${it.name}`); return; }
        const r = Shop.buy(state, it.id);
        if (!r.ok) { ui.toast(r.reason === 'funds' ? 'Not enough stars or gems yet' : r.reason === 'level' ? 'Level too low' : 'Already owned'); return; }
        ui.toast(`Bought ${it.name}!`);
        reloadHomeToys();
        updateNeeds();
        persistSoon();
        openShop(cat);
      },
    });
  }
  sheet(`Shop · Lv ${lv.level} · ⭐ ${Math.floor(state.wallet.stars)} · 💎 ${Math.floor(state.wallet.gems || 0)}`, list);
}

function sheet(title, list) {
  $('sheetTitle').textContent = title;
  const body = $('sheetBody');
  body.innerHTML = '';
  for (const it of list) {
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

function openMaps() {
  const list = [{ emoji: '🏠', label: 'Home Island', sub: world === 'home' ? 'you are here' : 'go home', onClick: () => travel('home') }];
  for (const [id, m] of Object.entries(MAPS)) {
    const ok = Explore.unlocked(state, id, UNLOCK_ALL);
    list.push({
      emoji: ok ? m.emoji : '🔒', label: m.name,
      sub: ok ? (world === id ? 'you are here' : `${Explore.foundCount(state, id)}/8 found`) : `${Explore.XP_NEED[id]} XP`,
      onClick: () => travel(id),
    });
  }
  const lv = Care.levelInfo(state.wallet.xp);
  sheet(`Maps · Lv ${lv.level} · ${Math.floor(state.wallet.xp)} XP`, list);
}

function formatAge(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function openProfile() {
  const c = state.creature;
  const info = Sim.growthInfo(c.ageSeconds);
  const stage = Sim.STAGE_INFO[c.stage] || Sim.STAGE_INFO[info.stage];
  const gender = Sim.GENDER_INFO[c.gender] || Sim.GENDER_INFO.female;
  const lv = Care.levelInfo(state.wallet.xp);
  $('sheetTitle').textContent = 'Creature profile';
  const body = $('sheetBody');
  body.innerHTML = `
    <div class="profileCard">
      <div class="pName">${escapeHtml(c.name)}</div>
      <div class="pMeta">${gender.label} · ${stage.label} · Lv ${lv.level}</div>
      <div class="pAge">Age ${formatAge(info.age)} · ${lv.into}/${lv.need} XP to next level</div>
    </div>
    <div class="pGrow"><i style="width:${Math.round(lv.progress * 100)}%"></i></div>
    <div class="pNext">Level ${lv.level} · ${lv.need - lv.into} XP to level ${lv.level + 1}</div>
    ${info.next
      ? `<div class="pGrow"><i style="width:${Math.round(info.progress * 100)}%"></i></div>
         <div class="pNext">Next: ${Sim.STAGE_INFO[info.next].label} in ${formatAge(info.remaining)}</div>`
      : '<div class="pNext">Fully grown</div>'}
    <button class="opt pRename" id="pRename"><b>Rename</b><small>change their name</small></button>
  `;
  body.querySelector('#pRename').addEventListener('click', () => {
    closeSheet();
    openNaming(true);
  });
  $('sheet').classList.remove('hidden');
}

// ---------- wardrobe ----------
function openWardrobe() {
  const w = state.creature.wardrobe;
  const list = [{ emoji: '✨', label: 'Design new', sub: 'create an outfit', onClick: () => { closeSheet(); designer.open(); } }];
  w.saved.forEach((o) => list.push({
    emoji: '👗', label: o.name, sub: 'wear',
    onClick: () => { w.current = JSON.parse(JSON.stringify(o.cfg)); outfit.apply(w.current); closeSheet(); persistSoon(); },
  }));
  if (w.saved.length) list.push({ emoji: '🗑️', label: 'Remove…', sub: '', onClick: openRemove });
  sheet(`Wardrobe (${w.saved.length}/${Wardrobe.MAX_SAVED})`, list);
}
function openRemove() {
  const w = state.creature.wardrobe;
  sheet('Remove which outfit?', w.saved.map((o, i) => ({
    emoji: '🗑️', label: o.name, sub: 'delete',
    onClick: () => { w.saved.splice(i, 1); persistSoon(); openWardrobe(); },
  })));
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
  if (!walker.isEnabled() || designer.isOpen() || travelling) return;
  if (actions.currentId() === 'sleep') { actions.cancel(); return; }     // tap to wake
  if (state.creature.hatched && creature.root.visible && api.pick(e.clientX, e.clientY, [creature.root])) {
    lp = { x: e.clientX, y: e.clientY, id: e.pointerId, timer: setTimeout(() => { lp = null; pickup(); }, 450) };
  }
}
let hoverT = 0;
function onPointerMove(e) {
  if (lp && e.pointerId === lp.id && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 14) {
    clearTimeout(lp.timer);
    lp = null;
  }
  if (e.pointerType !== 'mouse' || !state?.creature.hatched || designer?.isOpen()) return;
  const now = performance.now();
  if (now - hoverT < 120) return;
  hoverT = now;
  const onBaby = creature.root.visible && !!api.pick(e.clientX, e.clientY, [creature.root]);
  const onToy = !!api.pickHit(e.clientX, e.clientY, toys.targets());
  $('game').style.cursor = onBaby || onToy ? 'pointer' : 'default';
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
  if (!state?.creature.hatched || !creature.root.visible || held || !walker.isEnabled() || designer.isOpen() || travelling) return;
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
  if (hit) { toys.poke(hit.object); return; }
  if (walker.jump()) {
    creature.react('giggle');
    Snd.sfx.pop?.();
  }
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

const homeToyDefs = () => HOME_TOYS.concat(Shop.decorFor(state));
function reloadHomeToys() {
  if (!toys || !home || world !== 'home') return;
  toys.load(state ? homeToyDefs() : HOME_TOYS, home.resolve);
}
function persistSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(persist, 1000); }
async function persist() {
  if (!state) return;
  Sim.advance(state);
  try { await save(KEY, state); } catch (e) { console.error('Save failed', e); }
}

boot();
// ---- Mini-games hook (Chunk 6) ----
(() => {
  const v = new URL(import.meta.url).searchParams.get('v') || String(Date.now());
  const ctx = {
    THREE, Sim, Care, Snd, MAPS, ui,
    get state() { return state; }, get api() { return api; }, get creature() { return creature; },
    get poses() { return poses; }, get walker() { return walker; }, get actions() { return actions; },
    get particles() { return particles; }, get world() { return world; }, get curMap() { return curMap; },
    get travelling() { return travelling; }, get held() { return held; }, get designer() { return designer; },
    sheet: (a, b) => sheet(a, b), closeSheet: () => closeSheet(),
    persistSoon: () => persistSoon(), updateNeeds: () => updateNeeds(),
  };
  Promise.all(['core', 'g1', 'g2'].map((f) => import(`./mini/${f}.js?v=${v}`)))
    .then((mods) => {
      const wait = setInterval(() => {
        if (!(ctx.api && ctx.walker && ctx.actions && ctx.designer && ctx.creature && ctx.poses)) return;
        clearInterval(wait);
        mods[0].install(ctx, mods.slice(1).map((m) => m.default));
      }, 300);
    })
    .catch((e) => showError('minigames: ' + ((e && e.message) || e)));
})();
