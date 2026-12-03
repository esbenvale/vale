import { CONFIG, recordEvent, addMemory } from './core.js';

// ---- All tunable values live here ----
export const CARE = {
  rewards: { feed: 20, play: 35, bath: 20, sleep: 15, photo: 10, talk: 5 },
  xpPerStar: 0.2,
  sleepEnergyPerSec: 6,
  bathHygiene: 70,
  playRecreation: 25,
  tvRecreation: 10,
  cooldowns: { photo: 60, talk: 45 },     // seconds between rewards (no farming)
  // gentle decay while the game is open, per minute (never below CONFIG.needFloor)
  liveDecayPerMin: { hunger: 1.2, energy: 0.8, hygiene: 0.6, recreation: 1.0 },
};

export const FOODS = {
  apple:  { name: 'Apple',  emoji: '🍎', hunger: 14, mood: 2, color: 0xe84a5f, kind: 'food' },
  banana: { name: 'Banana', emoji: '🍌', hunger: 16, mood: 2, color: 0xffd23f, kind: 'food' },
  carrot: { name: 'Carrot', emoji: '🥕', hunger: 14, mood: 1, color: 0xf08a2c, kind: 'food' },
  cookie: { name: 'Cookie', emoji: '🍪', hunger: 10, mood: 6, color: 0xc58b4d, kind: 'treat' },
  cake:   { name: 'Cake',   emoji: '🍰', hunger: 12, mood: 9, color: 0xff9fc4, kind: 'treat' },
  milk:   { name: 'Milk',   emoji: '🥛', hunger: 8,  mood: 3, energy: 2, color: 0xf4f4ff, kind: 'drink' },
};

export const BODY_COLORS = {
  mint: 0x8fd8c8, peach: 0xffc29b, lavender: 0xc8b4ff, sky: 0x9cd3ff, sunny: 0xffe28a,
};

export const PROGRESS = {
  baseXp: 40, stepXp: 30, curveXp: 8,
  gemsPerLevel: 1,
  bonusEvery: 5, bonusStars: 100,
};

export function xpForLevel(level) {
  const target = Math.max(1, Math.floor(Number(level) || 1));
  let total = 0;
  for (let l = 2; l <= target; l++) {
    const n = l - 1;
    total += PROGRESS.baseXp + n * PROGRESS.stepXp + n * n * PROGRESS.curveXp;
  }
  return total;
}

export function levelFromXp(xp) {
  const value = Math.max(0, Number(xp) || 0);
  let level = 1;
  while (level < 60 && value >= xpForLevel(level + 1)) level++;
  return level;
}

export function levelInfo(xp) {
  const value = Math.max(0, Number(xp) || 0);
  const level = levelFromXp(value);
  const start = xpForLevel(level), next = xpForLevel(level + 1);
  return { level, xp: value, start, next, into: value - start, need: next - start, progress: Math.max(0, Math.min(1, (value - start) / (next - start))) };
}

const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));

export function migrateCare(state) {
  const c = state.creature;
  state.wallet ??= { stars: 0, gems: 0, xp: 0 };
  state.wallet.stars = Math.max(0, Number(state.wallet.stars) || 0);
  state.wallet.gems = Math.max(0, Number(state.wallet.gems) || 0);
  state.wallet.xp = Math.max(0, Number(state.wallet.xp) || 0);
  state.progress ??= {};
  const current = levelFromXp(state.wallet.xp);
  if (!Number.isFinite(state.progress.level)) state.progress.level = current;
  if (!Number.isFinite(state.progress.rewardedLevel)) state.progress.rewardedLevel = Math.max(current, state.progress.level);
  c.prefs ??= { food: {}, activity: {} };
  c.style ??= { body: 'mint', hat: false };
  c.rewardAt ??= {};
  if (!c.tastes) {
    // Hidden tastes, seeded from the household so every baby is different.
    let s = (state.createdAt % 2147483646) + 1;
    const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    c.tastes = {};
    for (const [id, f] of Object.entries(FOODS)) {
      c.tastes[id] = clamp(rnd() * 1.6 - 0.6 + (f.kind === 'treat' ? 0.35 : 0), -1, 1);
    }
  }
  return state;
}

export function boost(state, key, amt) {
  const n = state.creature.needs;
  n[key] = clamp((n[key] ?? 0) + amt);
}

export function reward(state, key) {
  const amt = CARE.rewards[key] ?? 0;
  if (!amt) return 0;
  state.wallet.stars += amt;
  state.wallet.xp += Math.round(amt * CARE.xpPerStar);
  return amt;
}

// Derives the level from total XP and pays any newly reached levels once.
// Safe to call from the UI tick: progress.level is persisted.
export function syncProgress(state, now = Date.now()) {
  if (!state?.wallet) return null;
  state.progress ??= {};
  const info = levelInfo(state.wallet.xp);
  const old = Math.max(1, Math.floor(Number(state.progress.level) || 1));
  if (info.level <= old) {
    state.progress.level = old;
    return null;
  }
  let gems = 0, stars = 0;
  for (let l = old + 1; l <= info.level; l++) {
    gems += PROGRESS.gemsPerLevel;
    if (l % PROGRESS.bonusEvery === 0) stars += PROGRESS.bonusStars;
  }
  state.progress.level = info.level;
  state.progress.rewardedLevel = Math.max(Number(state.progress.rewardedLevel) || 1, info.level);
  state.wallet.gems = (state.wallet.gems || 0) + gems;
  state.wallet.stars += stars;
  recordEvent(state, { type: 'level', outcome: 'up', level: info.level, gems, stars }, now);
  addMemory(state, 'level-' + info.level, { kind: 'milestone', title: `Reached level ${info.level}` }, now);
  return { ...info, from: old, gained: info.level - old, gems, stars };
}

// Cooldown-gated rewards (photo, talk) so repeating them is not a farm.
export function rewardReady(state, key, now = Date.now()) {
  const cd = (CARE.cooldowns[key] || 0) * 1000;
  const last = state.creature.rewardAt[key] || 0;
  if (now - last < cd) return false;
  state.creature.rewardAt[key] = now;
  return true;
}

// Learned preference for an activity, fading with time (half-life ~2 days).
function bumpPref(state, key, now) {
  const p = (state.creature.prefs.activity[key] ??= { score: 0, count: 0, last: now });
  p.score = prefWeight(state, key, now);
  p.score += (1 - p.score) * 0.25;
  p.count++;
  p.last = now;
}
export function prefWeight(state, key, now = Date.now()) {
  const p = state.creature.prefs.activity[key];
  if (!p) return 0;
  return p.score * Math.exp(-(now - p.last) / (3 * 86400000));
}

export function feed(state, foodId, parentId, now = Date.now()) {
  const f = FOODS[foodId], c = state.creature;
  const taste = c.tastes[foodId];
  const before = c.needs.hunger;
  if (before >= 98) {
    recordEvent(state, { type: 'feed', parent: parentId, object: foodId, location: 'kitchen', outcome: 'full', mood: Math.round(c.needs.mood) }, now);
    return { outcome: 'full', stars: 0 };
  }
  const outcome = taste > 0.25 ? 'liked' : taste < -0.2 ? 'disliked' : 'neutral';
  boost(state, 'hunger', f.hunger * (outcome === 'liked' ? 1.2 : outcome === 'disliked' ? 0.6 : 1));
  boost(state, 'mood', outcome === 'liked' ? f.mood + 3 : outcome === 'disliked' ? -4 : f.mood);
  if (f.energy) boost(state, 'energy', f.energy);
  // Learned food preference: moves gradually toward what the baby actually enjoyed.
  const p = (c.prefs.food[foodId] ??= { score: 0, count: 0, last: 0 });
  const v = outcome === 'liked' ? 1 : outcome === 'disliked' ? -1 : 0.15;
  p.score += (v - p.score) * 0.35;
  p.count++;
  p.last = now;
  recordEvent(state, { type: 'feed', parent: parentId, object: foodId, location: 'kitchen', outcome, mood: Math.round(c.needs.mood) }, now);
  addMemory(state, 'first-meal', { kind: 'milestone', title: 'First meal', object: foodId }, now);
  return { outcome, stars: before < 90 ? reward(state, 'feed') : 0 };
}

export function bath(state, parentId, now = Date.now()) {
  const c = state.creature, before = c.needs.hygiene;
  boost(state, 'hygiene', CARE.bathHygiene);
  boost(state, 'mood', 3);
  recordEvent(state, { type: 'bath', parent: parentId, location: 'bathroom', outcome: 'positive', mood: Math.round(c.needs.mood) }, now);
  addMemory(state, 'first-bath', { kind: 'milestone', title: 'First bath' }, now);
  return { stars: before < 80 ? reward(state, 'bath') : 0 };
}

export function sleepTick(state, dt) {
  boost(state, 'energy', CARE.sleepEnergyPerSec * dt);
}

export function finishSleep(state, parentId, startEnergy, byParent, now = Date.now()) {
  boost(state, 'mood', 4);
  recordEvent(state, { type: 'sleep', parent: byParent ? parentId : null, location: 'bedroom', outcome: 'positive', mood: Math.round(state.creature.needs.mood) }, now);
  addMemory(state, 'first-sleep', { kind: 'milestone', title: 'First sleep in the big bed' }, now);
  return { stars: byParent && startEnergy < 60 ? reward(state, 'sleep') : 0 };
}

export function playDone(state, parentId, byParent, recBefore, now = Date.now()) {
  boost(state, 'recreation', CARE.playRecreation);
  boost(state, 'energy', -4);
  boost(state, 'mood', 5);
  bumpPref(state, 'ball', now);
  recordEvent(state, { type: 'play', parent: byParent ? parentId : null, object: 'ball', location: 'playroom', outcome: 'positive', mood: Math.round(state.creature.needs.mood) }, now);
  addMemory(state, 'first-play', { kind: 'milestone', title: 'First game with the ball' }, now);
  return { stars: byParent && recBefore < 85 ? reward(state, 'play') : 0 };
}

export function tvDone(state, parentId, now = Date.now()) {
  boost(state, 'recreation', CARE.tvRecreation);
  boost(state, 'mood', 2);
  bumpPref(state, 'tv', now);
  recordEvent(state, { type: 'tv', parent: null, object: 'television', location: 'living-room', outcome: 'positive' }, now);
}

export function talk(state, parentId, now = Date.now()) {
  boost(state, 'mood', 2);
  boost(state, 'wellbeing', 3);
  recordEvent(state, { type: 'talk', parent: parentId, outcome: 'positive' }, now);
  addMemory(state, 'first-voice', { kind: 'milestone', title: 'Heard a parent\'s voice and answered' }, now);
  return { stars: rewardReady(state, 'talk', now) ? reward(state, 'talk') : 0 };
}

export function photo(state, parentId, now = Date.now()) {
  recordEvent(state, { type: 'photo', parent: parentId, outcome: 'positive' }, now);
  addMemory(state, 'first-photo', { kind: 'milestone', title: 'First photo together' }, now);
  return { stars: rewardReady(state, 'photo', now) ? reward(state, 'photo') : 0 };
}

// Called every ~0.5s while playing.
export function tickCare(state, dt) {
  const n = state.creature.needs, floor = CONFIG.needFloor;
  for (const [k, perMin] of Object.entries(CARE.liveDecayPerMin)) {
    n[k] = Math.max(floor, n[k] - (perMin * dt) / 60);
  }
  const avg = (n.hunger + n.energy + n.hygiene + n.recreation) / 4;
  n.mood += (avg - n.mood) * (1 - Math.exp(-dt / 90));
  n.wellbeing += (n.mood * 0.7 + 30 - n.wellbeing) * (1 - Math.exp(-dt / 300));
}
