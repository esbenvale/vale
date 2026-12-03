import { recordEvent, addMemory } from './core.js';

export const XP_NEED = {
  city: 0,
  beach: 10,
  forest: 40,
  playground: 80,
  snowland: 140
};
// All reward numbers are configurable here.
export const REWARD = { normal: { stars: 25, xp: 5 }, hidden: { stars: 100, xp: 15, gems: 3 }, complete: { stars: 150, xp: 20, gems: 5 } };

export function migrateExplore(state) {
  state.explore ??= { rounds: {}, seen: {}, done: {} };
  state.wallet.gems ??= 0;
  return state;
}
export const unlocked = (state, id, all) => all || state.wallet.xp >= XP_NEED[id];
export const foundCount = (state, id) => state.explore.rounds[id]?.found.length || 0;

// A "round" is one set of treasures. It stays until completed (15 min) or 60 min old, so there is no farming.
export function getRound(state, id, now = Date.now()) {
  const e = state.explore;
  let r = e.rounds[id];
  if (!r || now - r.t > 3600000 || (r.found.length >= 8 && now - r.t > 900000)) {
    r = e.rounds[id] = { seed: (now % 2147483000) + 1, t: now, found: [] };
  }
  return r;
}

export function collect(state, id, idx, items, now = Date.now()) {
  const e = state.explore, r = e.rounds[id], def = items[idx];
  if (!r || !def || r.found.includes(idx)) return null;
  r.found.push(idx);
  const hidden = idx >= 5, rw = hidden ? REWARD.hidden : REWARD.normal, key = id + ':' + def[0];
  const first = !e.seen[key];
  e.seen[key] = (e.seen[key] || 0) + 1;
  let stars = rw.stars, xp = rw.xp, gems = hidden && first ? rw.gems : 0, complete = false;
  if (r.found.length >= items.length) {
    complete = true;
    stars += REWARD.complete.stars; xp += REWARD.complete.xp;
    if (!e.done[id]) gems += REWARD.complete.gems;       // gems only for the first completion of each map
    e.done[id] = (e.done[id] || 0) + 1;
    addMemory(state, 'complete-' + id, { kind: 'milestone', title: `Completed the ${id} treasure hunt`, location: id }, now);
  }
  state.wallet.stars += stars; state.wallet.xp += xp; state.wallet.gems += gems;
  recordEvent(state, { type: 'discover', object: def[0], location: id, outcome: hidden ? 'hidden' : 'found' }, now);
  if (first) addMemory(state, 'found-' + key, { kind: 'discovery', title: `Found ${def[2]}`, location: id }, now);
  return { def, hidden, first, stars, xp, gems, complete, left: items.length - r.found.length };
}
