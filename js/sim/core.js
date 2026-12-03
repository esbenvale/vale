// Tunable values live here so balancing never touches logic.
export const CONFIG = {
  needsDecayPerHour: { hunger: 6, energy: 4, hygiene: 3, mood: 2, recreation: 5, wellbeing: 1.5 },
  needFloor: 20,          // needs can never fall below this: no starvation, ever
  maxOfflineHours: 8,     // offline catch-up is capped
  maxEvents: 500,         // raw event log cap (Phase 2 will summarise old events)
  stages: ['egg', 'baby', 'juvenile', 'adult', 'elder'],
};

export const DEFAULT_NAME = 'Pip';
export const GENDERS = ['female', 'male'];
export const GROWTH_STAGES = ['baby', 'juvenile', 'adult', 'elder'];
export const STAGE_INFO = {
  egg: { label: 'Egg' },
  baby: { label: 'Baby' },
  juvenile: { label: 'Juvenile' },
  adult: { label: 'Adult' },
  elder: { label: 'Elder' },
};
export const GENDER_INFO = {
  female: { label: 'Female' },
  male: { label: 'Male' },
};
export const GROWTH_STAGE_SECONDS = { baby: 0, juvenile: 600, adult: 1500, elder: 2700 };
export const GROWTH_STAGE_SCALE = { baby: 0.75, juvenile: 0.95, adult: 1.08, elder: 1.16 };

function randomGender() {
  return GENDERS[Math.floor(Math.random() * GENDERS.length)];
}

export function stageForAge(ageSeconds) {
  const age = Math.max(0, Number(ageSeconds) || 0);
  let stage = GROWTH_STAGES[0];
  for (const next of GROWTH_STAGES) {
    if (age >= GROWTH_STAGE_SECONDS[next]) stage = next;
  }
  return stage;
}

export function growthInfo(ageSeconds) {
  const age = Math.max(0, Number(ageSeconds) || 0);
  const stage = stageForAge(age);
  const i = GROWTH_STAGES.indexOf(stage);
  const next = GROWTH_STAGES[i + 1] || null;
  const start = GROWTH_STAGE_SECONDS[stage];
  const end = next ? GROWTH_STAGE_SECONDS[next] : null;
  return {
    age,
    stage,
    next,
    progress: end ? Math.max(0, Math.min(1, (age - start) / (end - start))) : 1,
    remaining: end ? Math.max(0, end - age) : 0,
    scale: GROWTH_STAGE_SCALE[stage],
  };
}

export function advanceAge(creature, seconds) {
  if (!creature?.hatched) return false;
  const before = creature.stage;
  creature.ageSeconds = Math.max(0, (Number(creature.ageSeconds) || 0) + Math.max(0, seconds || 0));
  const next = stageForAge(creature.ageSeconds);
  if (GROWTH_STAGES.indexOf(next) > GROWTH_STAGES.indexOf(before)) creature.stage = next;
  return creature.stage !== before;
}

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
      name: DEFAULT_NAME,
      nameConfirmed: false,
      gender: randomGender(),
      stage: 'egg',
      ageSeconds: 0,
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
  if (!GENDERS.includes(state.creature.gender)) state.creature.gender = randomGender();
  if (typeof state.creature.name !== 'string' || !state.creature.name.trim()) state.creature.name = DEFAULT_NAME;
  state.creature.name = state.creature.name.trim().slice(0, 16);
  if (typeof state.creature.nameConfirmed !== 'boolean') state.creature.nameConfirmed = !!state.creature.hatched;
  state.creature.ageSeconds = Math.max(0, Number(state.creature.ageSeconds) || 0);
  if (state.creature.hatched) {
    if (!GROWTH_STAGES.includes(state.creature.stage)) state.creature.stage = stageForAge(state.creature.ageSeconds);
  } else {
    state.creature.stage = 'egg';
  }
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
  c.ageSeconds = Math.max(0, Number(c.ageSeconds) || 0);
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
