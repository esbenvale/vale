// Tunable values live here so balancing never touches logic.
export const CONFIG = {
  needsDecayPerHour: { hunger: 6, energy: 4, hygiene: 3, mood: 2, recreation: 5, wellbeing: 1.5 },
  needFloor: 20,          // needs can never fall below this: no starvation, ever
  maxOfflineHours: 8,     // offline catch-up is capped
  stages: ['egg', 'baby', 'child', 'teen', 'adult'],
};

export function createState(parentNames, now = Date.now()) {
  return {
    version: 1,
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
      needs: { hunger: 80, energy: 80, hygiene: 80, mood: 80, recreation: 80, wellbeing: 80 },
    },
    events: [],   // used by the pattern engine in Phase 2
  };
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
