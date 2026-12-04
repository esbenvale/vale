import assert from 'node:assert/strict';
import * as Sim from '../js/sim/core.js';
import * as Care from '../js/sim/care.js';
import * as Explore from '../js/sim/explore.js';
import * as Wardrobe from '../js/sim/wardrobe.js';
import * as Shop from '../js/sim/shop.js';

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('✓ ' + name); }
  catch (e) { console.error('✗ ' + name + '\n  ' + (e?.stack || e)); process.exitCode = 1; }
}
const fresh = (now = 1700000000000) => {
  const s = Sim.createState(['Aarav', 'Diya'], now);
  Sim.migrate(s); Care.migrateCare(s); Explore.migrateExplore(s); Wardrobe.migrateWardrobe(s); Shop.migrateShop(s);
  return s;
};

test('fresh save has identity, wallet and level state', () => {
  const s = fresh();
  assert.equal(s.creature.name, 'Pip');
  assert.ok(['male', 'female'].includes(s.creature.gender));
  assert.deepEqual([s.wallet.stars, s.wallet.gems, s.wallet.xp], [0, 0, 0]);
  assert.equal(s.progress.level, 1);
});

test('lifecycle thresholds and growth info stay aligned', () => {
  const cases = [[0, 'baby', 0.75], [599, 'baby', 0.75], [600, 'juvenile', 0.95], [1500, 'adult', 1.08], [2700, 'elder', 1.16]];
  for (const [age, stage, scale] of cases) {
    const info = Sim.growthInfo(age);
    assert.equal(info.stage, stage);
    assert.equal(info.scale, scale);
  }
  const c = Sim.createState(['A', 'B']).creature;
  c.hatched = true; c.stage = 'baby';
  assert.equal(Sim.advanceAge(c, 600), true);
  assert.equal(c.stage, 'juvenile');
  assert.equal(Sim.advanceAge(c, 10), false);
});

test('old saves migrate without losing data', () => {
  const old = JSON.stringify({ version: 1, createdAt: 1, lastTick: 1, household: { parents: [{ id: 'p1', name: 'A' }, { id: 'p2', name: 'B' }] }, creature: { stage: 'baby', hatched: true, needs: { hunger: 50, energy: 50, hygiene: 50, mood: 50, recreation: 50, wellbeing: 50 }, relationships: {} }, events: [], memoryBook: [], flags: {} });
  const s = JSON.parse(old);
  Sim.migrate(s); Care.migrateCare(s); Explore.migrateExplore(s); Wardrobe.migrateWardrobe(s); Shop.migrateShop(s);
  assert.equal(s.wallet.xp, 0);
  assert.equal(s.creature.name, 'Pip');
  assert.ok(s.creature.gender);
  assert.ok(s.creature.wardrobe.current);
  assert.deepEqual(s.shop.owned, {});
});

test('XP curve is monotonic and level info is valid', () => {
  let last = -1;
  for (let l = 1; l <= 20; l++) {
    const xp = Care.xpForLevel(l);
    assert.ok(xp > last);
    last = xp;
    assert.equal(Care.levelFromXp(xp), l);
  }
  const info = Care.levelInfo(Care.xpForLevel(3));
  assert.equal(info.level, 3);
  assert.equal(info.progress, 0);
  assert.ok(info.need > 0);
});

test('level-up rewards pay once and persist through save/load', () => {
  const s = fresh();
  s.wallet.xp = Care.xpForLevel(3);
  const up = Care.syncProgress(s);
  assert.equal(up.level, 3);
  assert.equal(up.gems, 2);
  assert.equal(s.wallet.gems, 2);
  assert.equal(Care.syncProgress(s), null);
  s.wallet.xp = Care.xpForLevel(5);
  const up2 = Care.syncProgress(s);
  assert.equal(up2.gems, 2);
  assert.equal(up2.stars, 100);
  assert.equal(Care.syncProgress(s), null);
  const copy = JSON.parse(JSON.stringify(s));
  Sim.migrate(copy); Care.migrateCare(copy); Explore.migrateExplore(copy); Wardrobe.migrateWardrobe(copy); Shop.migrateShop(copy);
  assert.equal(copy.progress.level, 5);
  assert.equal(Care.syncProgress(copy), null);
});

test('shop purchases deduct currency and unlock decor', () => {
  const s = fresh();
  s.wallet.stars = 1000; s.wallet.gems = 20;
  const before = s.wallet.stars;
  const r = Shop.buy(s, 'ballbasket');
  assert.equal(r.ok, true);
  assert.equal(s.wallet.stars, before - 120);
  assert.equal(Shop.owned(s, 'ballbasket'), true);
  assert.equal(Shop.decorFor(s).length, 3);
  assert.equal(Shop.buy(s, 'ballbasket').reason, 'owned');
  assert.equal(Shop.buy(s, 'racecar').reason, 'level');
  s.wallet.xp = Care.xpForLevel(2);
  assert.equal(Shop.buy(s, 'racecar').ok, true);
  assert.equal(Shop.buy(s, 'pastel').ok, true);
  assert.equal(Shop.paletteColors(s).length, 6);
  const copy = JSON.parse(JSON.stringify(s));
  Sim.migrate(copy); Care.migrateCare(copy); Explore.migrateExplore(copy); Wardrobe.migrateWardrobe(copy); Shop.migrateShop(copy);
  assert.equal(Shop.owned(copy, 'ballbasket'), true);
  assert.equal(Shop.owned(copy, 'pastel'), true);
  assert.equal(Shop.decorFor(copy).length, 4);
  assert.equal(Shop.paletteColors(copy).length, 6);
});

test('shop catalogue decor data is complete', () => {
  const kinds = new Set(['ball', 'minball', 'block', 'car', 'teddy', 'plant', 'lamp', 'rug', 'tubduck', 'snowball', 'sled']);
  for (const item of Shop.SHOP) {
    assert.ok(item.name && item.blurb && item.cat);
    for (const d of item.decor || []) {
      assert.ok(kinds.has(d.kind), item.id + ' has unknown decor ' + d.kind);
      assert.ok(Number.isFinite(d.x) && Number.isFinite(d.z), item.id + ' has invalid position');
    }
  }
});

test('exploration rewards XP and cannot collect the same item twice', () => {
  const s = fresh();
  Explore.getRound(s, 'beach', 1700000000000);
  const items = Array.from({ length: 8 }, (_, i) => ['item' + i, i, 'Item ' + i]);
  const first = Explore.collect(s, 'beach', 0, items, 1700000000000);
  assert.ok(first.stars > 0 && first.xp > 0);
  assert.equal(Explore.unlocked(s, 'beach', false), false);
  assert.equal(Explore.collect(s, 'beach', 0, items, 1700000000000), null);
  const hidden = Explore.collect(s, 'beach', 5, items, 1700000000000);
  assert.ok(hidden.xp > 0 && s.wallet.xp >= Explore.XP_NEED.beach);
  assert.equal(Explore.unlocked(s, 'beach', false), true);
  assert.equal(Explore.unlocked(s, 'forest', false), false);
});

test('wardrobe defaults and saved outfit JSON survive a round trip', () => {
  const s = fresh();
  const o = Wardrobe.defaultOutfit();
  o.hat = 'party'; o.c1 = '#ff5d73';
  s.creature.wardrobe.saved.push({ name: 'Party', cfg: o });
  s.creature.wardrobe.current = o;
  const copy = JSON.parse(JSON.stringify(s));
  Sim.migrate(copy); Care.migrateCare(copy); Explore.migrateExplore(copy); Wardrobe.migrateWardrobe(copy); Shop.migrateShop(copy);
  assert.equal(copy.creature.wardrobe.saved[0].name, 'Party');
  assert.equal(copy.creature.wardrobe.saved[0].cfg.hat, 'party');
});

console.log(`\n${passed} regression tests passed`);
