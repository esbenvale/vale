export const SAVE_COST = 30, MAX_SAVED = 12;
export const COLORS = ['#ff5d73', '#ff9f43', '#ffd23f', '#6bd6a8', '#4aa3e8', '#7e6bd6', '#ff8fc7', '#ffffff', '#2b2b3a', '#8b5a2b'];
export const FUR = ['mint', 'peach', 'lavender', 'sky', 'sunny'];
// [value, emoji, label]
export const OPT = {
  garment: [['none', '🚫', 'None'], ['tee', '👕', 'Tee'], ['hoodie', '🧥', 'Hoodie'], ['dress', '👗', 'Dress'], ['overalls', '🩳', 'Overalls']],
  pattern: [['solid', '🟦', 'Solid'], ['stripes', '🦓', 'Stripes'], ['dots', '⚪', 'Dots'], ['checks', '🏁', 'Checks'], ['stars', '⭐', 'Stars'], ['zigzag', '〰️', 'Zigzag']],
  hat: [['none', '🚫', 'None'], ['party', '🎉', 'Party'], ['beanie', '🧢', 'Beanie'], ['crown', '👑', 'Crown'], ['wizard', '🧙', 'Wizard']],
  glasses: [['none', '🚫', 'None'], ['round', '👓', 'Round'], ['shades', '🕶️', 'Shades']],
  neck: [['none', '🚫', 'None'], ['scarf', '🧣', 'Scarf'], ['bow', '🎀', 'Bow tie'], ['bell', '🔔', 'Bell']],
  back: [['none', '🚫', 'None'], ['cape', '🦸', 'Cape'], ['wings', '🦋', 'Wings'], ['pack', '🎒', 'Backpack']],
};
export const defaultOutfit = () => ({ garment: 'none', pattern: 'solid', c1: '#ff5d73', c2: '#ffffff', hat: 'none', glasses: 'none', neck: 'none', back: 'none', fur: 'mint' });

export function migrateWardrobe(state) {
  const c = state.creature;
  c.wardrobe ??= { current: null, saved: [] };
  if (!c.wardrobe.current) {
    const o = defaultOutfit();
    if (c.style) { o.fur = c.style.body || 'mint'; if (c.style.hat) o.hat = 'party'; }   // carry over the old wardrobe
    c.wardrobe.current = o;
  }
  return state;
}
