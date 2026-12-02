// Tunable values live here so balancing never touches logic.
export const CONFIG = {
  needsDecayPerHour: { hunger: 6, energy: 4, hygiene: 3, mood: 2, recreation: 5, wellbeing: 1.5 },
  needFloor: 20,          // needs can never fall below this: no starvation, ever
  maxOfflineHours: 8,     // offline catch-up is capped
  maxEvents: 500,         // raw event log cap (Phase 2 will summarise old events)
  stages: ['egg', 'baby', 'child', 'teen', 'adult'],
};

function freshRelationships() {
  return { p1: { bond: 0, greetings: 0 }, p2: { bond: 0, greetings: 0 } };
}

export function createState(parentNames, now = Date.now()) {
  return {
    version: 2,
    createdAt: now,
    lastTick: now,
    household: {
      parents: [
        { id: 'p1', name: parentNames[0] },
        { id: 'p2', name: parentNames[1] },
      ],
    },
    creature: {
      stage: 'egg',
      hatched: false,
      hatchedAt: null,
      needs: { hunger: 80, energy: 80, hygiene: 80, mood: 80, recreation: 80, wellbeing: 80 },
      relationships: freshRelationships(),
    },
    events: [],       // raw structured events (feeds the pattern engine in Phase 2)
    memoryBook: [],   // milestones only, never chat messages
    flags: {},
  };
}

// Upgrades older saves (e.g. from Chunk 1) without losing anything.
export function migrate(state) {
  state.events ??= [];
  state.memoryBook ??= [];
  state.flags ??= {};
  state.creature.relationships ??= freshRelationships();
  state.creature.hatchedAt ??= null;
  state.version = 2;
  return state;
}

// Timestamp-based catch-up: one calculation per return, not per second.
export function advance(state, now = Date.now()) {
  const c = state.creature;
  const elapsed = Math.max(0, now - state.lastTick);
  const capped = Math.min(elapsed, CONFIG.maxOfflineHours * 3600e3);
  const hours = capped / 3600e3;
  if (c.stage !== 'egg') {
    for (const k of Object.keys(c.needs)) {
      c.needs[k] = Math.max(CONFIG.needFloor, c.needs[k] - CONFIG.needsDecayPerHour[k] * hours);
    }
  }
  state.lastTick = now;
  return state;
}

export function recordEvent(state, ev, now = Date.now()) {
  const e = {
    id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
    t: now,
    location: 'home-island',
    ...ev,
  };
  state.events.push(e);
  if (state.events.length > CONFIG.maxEvents) {
    state.events.splice(0, state.events.length - CONFIG.maxEvents);
  }
  return e;
}

// Memory book entries are unique by id, so milestones can never duplicate.
export function addMemory(state, id, data = {}, now = Date.now()) {
  if (state.memoryBook.some((m) => m.id === id)) return false;
  state.memoryBook.push({ id, t: now, ...data });
  return true;
}

export function markHatched(state, now = Date.now()) {
  const c = state.creature;
  if (c.hatched) return;
  c.hatched = true;
  c.stage = 'baby';
  c.hatchedAt = now;
  state.lastTick = now;
  recordEvent(state, { type: 'hatch', outcome: 'positive' }, now);
  addMemory(state, 'hatched', { kind: 'milestone', title: 'Hatched' }, now);
}

// A parent's first hello. Counted once per parent so it cannot be farmed.
export function greet(state, parentId, now = Date.now()) {
  const r = state.creature.relationships[parentId];
  if (!r || r.greetings > 0) return false;
  r.greetings = 1;
  r.bond = Math.min(100, r.bond + 5);
  recordEvent(state, {
    type: 'greet', parent: parentId, outcome: 'positive',
    mood: Math.round(state.creature.needs.mood),
  }, now);
  addMemory(state, `first-hello-${parentId}`, { kind: 'milestone', parent: parentId, title: 'First hello' }, now);
  return true;
}

// Petting is throttled so tap-spamming gives no extra bond.
export function touchCreature(state, parentId, now = Date.now()) {
  const c = state.creature;
  const r = c.relationships[parentId];
  if (!r || now - (c.lastPetAt || 0) < 2000) return false;
  c.lastPetAt = now;
  r.bond = Math.min(100, r.bond + 0.3);
  c.needs.mood = Math.min(100, c.needs.mood + 1);
  recordEvent(state, {
    type: 'pet', parent: parentId, outcome: 'positive',
    mood: Math.round(c.needs.mood),
  }, now);
  return true;
}
