import { recordEvent, addMemory } from './core.js';
import { levelFromXp } from './care.js';

// Cosmetic home pieces and palettes. Pure data so saves stay tiny.
export const SHOP = [
  {
    id: 'ballbasket', cat: 'Home', name: 'Ball Basket', emoji: '⚽', cost: { stars: 120 },
    blurb: 'Three extra bouncy balls',
    decor: [
      { kind: 'minball', color: 0xff6b9d, x: 3.8, z: -17.1 },
      { kind: 'minball', color: 0xffd23f, x: 4.2, z: -16.5 },
      { kind: 'minball', color: 0x7e6bd6, x: 3.5, z: -16.4 },
    ],
  },
  {
    id: 'teddyfriend', cat: 'Home', name: 'Teddy Friend', emoji: '🧸', cost: { stars: 160 },
    blurb: 'A soft new playroom friend',
    decor: [{ kind: 'teddy', color: 0xd6a46f, x: 9.1, z: -17.2 }],
  },
  {
    id: 'racecar', cat: 'Home', name: 'Race Car', emoji: '🏎️', cost: { stars: 210 }, minLevel: 2,
    blurb: 'Zoom across the playroom',
    decor: [{ kind: 'car', color: 0xff5d73, x: 3.5, z: -13.2 }],
  },
  {
    id: 'blocks', cat: 'Home', name: 'Castle Blocks', emoji: '🧱', cost: { stars: 180 },
    blurb: 'A fresh stack of building blocks',
    decor: [
      { kind: 'block', color: 0xff9f43, x: 8.7, z: -13.5 },
      { kind: 'block', color: 0x6bd6a8, x: 9.1, z: -13.2 },
      { kind: 'block', color: 0x4aa3e8, x: 8.45, z: -13.1 },
    ],
  },
  {
    id: 'plants', cat: 'Home', name: 'Leafy Plants', emoji: '🪴', cost: { stars: 140 },
    blurb: 'Two cosy corner plants',
    decor: [
      { kind: 'plant', x: -9.35, z: -12.85 },
      { kind: 'plant', x: 9.35, z: -23.05 },
    ],
  },
  {
    id: 'lamp', cat: 'Home', name: 'Warm Lamp', emoji: '🪔', cost: { stars: 190 }, minLevel: 3,
    blurb: 'A soft glow for the living room',
    decor: [{ kind: 'lamp', x: -9.25, z: -16.8 }],
  },
  {
    id: 'rug', cat: 'Home', name: 'Round Rug', emoji: '🟠', cost: { stars: 150 }, minLevel: 2,
    blurb: 'A cosy rug in the playroom',
    decor: [{ kind: 'rug', color: 0xffb84d, x: 6.5, z: -15.25 }],
  },
  {
    id: 'pastel', cat: 'Style', name: 'Pastel Palette', emoji: '🎨', cost: { gems: 2 },
    blurb: 'Six extra wardrobe colours',
    colors: ['#b8e0d2', '#d6c6f5', '#ffd6e0', '#cde7ff', '#f7e8a4', '#ffc9a3'],
  },
  {
    id: 'neon', cat: 'Style', name: 'Neon Palette', emoji: '🌈', cost: { gems: 3 }, minLevel: 4,
    blurb: 'Six bold wardrobe colours',
    colors: ['#39ff88', '#ff3d81', '#3de1ff', '#ffe83d', '#b45cff', '#ff7a3d'],
  },
];

export const CATS = ['Home', 'Style'];

export function migrateShop(state) {
  state.shop ??= { owned: {}, colors: [] };
  state.shop.owned ??= {};
  if (!Array.isArray(state.shop.colors)) state.shop.colors = [];
  return state;
}

export const item = (id) => SHOP.find((i) => i.id === id);
export const owned = (state, id) => !!(state?.shop?.owned?.[id]);
export const paletteColors = (state) => (state?.shop?.colors || []).slice();
export const decorFor = (state) => SHOP.filter((i) => owned(state, i.id)).flatMap((i) => i.decor || []);

export function affordable(state, def) {
  const c = def.cost || {};
  return (state.wallet?.stars || 0) >= (c.stars || 0) && (state.wallet?.gems || 0) >= (c.gems || 0);
}

export function buy(state, id, now = Date.now()) {
  const def = item(id);
  if (!def || owned(state, id)) return { ok: false, reason: 'owned' };
  if (levelFromXp(state.wallet?.xp || 0) < (def.minLevel || 1)) return { ok: false, reason: 'level' };
  if (!affordable(state, def)) return { ok: false, reason: 'funds' };
  const c = def.cost || {};
  state.wallet.stars -= c.stars || 0;
  state.wallet.gems -= c.gems || 0;
  state.shop.owned[id] = now;
  if (def.colors) {
    for (const color of def.colors) if (!state.shop.colors.includes(color)) state.shop.colors.push(color);
  }
  recordEvent(state, { type: 'shop', outcome: 'bought', object: id, stars: c.stars || 0, gems: c.gems || 0 }, now);
  addMemory(state, 'shop-' + id, { kind: 'milestone', title: `Bought ${def.name}` }, now);
  return { ok: true, item: def };
}
