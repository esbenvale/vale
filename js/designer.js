import * as W from './sim/wardrobe.js';
import * as Shop from './sim/shop.js';
import { BODY_COLORS } from './sim/care.js';
import { recordEvent, addMemory } from './sim/core.js';

const $ = (id) => document.getElementById(id);
const clone = (o) => JSON.parse(JSON.stringify(o));

export function createDesigner({ outfit, getState, walker, actions, ui, persist, hideBars }) {
  const panel = $('designer'), body = $('dBody');
  let draft = null, snap = null, isOpen = false;
  let rows = {}, controls = [];

  function row(title) {
    const r = document.createElement('div');
    r.className = 'drow';
    r.innerHTML = `<div class="dtitle">${title}</div><div class="dchips"></div>`;
    body.appendChild(r);
    return { wrap: r, title: r.firstChild, chips: r.lastChild };
  }
  function addControl(key, value, el) { controls.push({ key, value, el }); }
  function chips(title, key) {
    const r = row(title);
    rows[key] = r;
    for (const [v, e, l] of W.OPT[key]) {
      const b = document.createElement('button');
      b.className = 'dchip';
      b.innerHTML = `${e}<small>${l}</small>`;
      b.onclick = () => { draft[key] = v; outfit.apply(draft); sync(); };
      addControl(key, v, b);
      r.chips.appendChild(b);
    }
  }
  function swatches(title, key, list) {
    const r = row(title);
    rows[key] = r;
    for (const v of list) {
      const b = document.createElement('button');
      b.className = 'dsw';
      b.style.background = key === 'fur' ? '#' + BODY_COLORS[v].toString(16).padStart(6, '0') : v;
      b.onclick = () => { draft[key] = v; outfit.apply(draft); sync(); };
      addControl(key, v, b);
      r.chips.appendChild(b);
    }
  }
  function sync() {
    for (const c of controls) c.el.classList.toggle('sel', draft[c.key] === c.value);
    const wearing = draft.garment !== 'none';
    rows.pattern.wrap.style.display = wearing ? '' : 'none';
    rows.c1.wrap.style.display = wearing ? '' : 'none';
    rows.c2.title.textContent = wearing && draft.pattern !== 'solid' ? 'Pattern & accent colour' : 'Accent colour (scarf, cape, wings…)';
  }
  function build() {
    body.innerHTML = '';
    rows = {}; controls = [];
    const extra = Shop.paletteColors(getState());
    chips('Clothes', 'garment');
    chips('Pattern', 'pattern');
    swatches('Main colour', 'c1', W.COLORS.concat(extra));
    swatches('Accent colour (scarf, cape, wings…)', 'c2', W.COLORS.concat(extra));
    chips('Hat', 'hat'); chips('Glasses', 'glasses'); chips('Neck', 'neck'); chips('Back', 'back');
    swatches('Fur colour', 'fur', W.FUR);
    sync();
  }

  function open() {
    if (isOpen) return;
    const s = getState();
    draft = clone(s.creature.wardrobe.current);
    snap = clone(draft);
    isOpen = true;
    actions.cancel(); actions.pause(true); walker.freeze(true); walker.setFocus(true); hideBars(true);
    panel.classList.remove('hidden');
    $('dName').value = '';
    $('dCost').textContent = `Save: ${W.SAVE_COST}⭐`;
    build();
    body.scrollTop = 0;
  }
  function close() {
    isOpen = false;
    panel.classList.add('hidden');
    walker.setFocus(false); walker.freeze(false); actions.pause(false); hideBars(false);
    persist();
  }

  $('dSave').onclick = () => {
    const s = getState(), w = s.creature.wardrobe;
    if (w.saved.length >= W.MAX_SAVED) { ui.toast(`Wardrobe full (${W.MAX_SAVED}). Remove one first.`); return; }
    if (s.wallet.stars < W.SAVE_COST) { ui.toast(`Need ${W.SAVE_COST}⭐ to save`); return; }
    const name = $('dName').value.trim().slice(0, 16) || `Outfit ${w.saved.length + 1}`;
    s.wallet.stars -= W.SAVE_COST;
    w.saved.push({ name, cfg: clone(draft) });
    w.current = clone(draft);
    recordEvent(s, { type: 'outfit', outcome: 'positive', object: name });
    addMemory(s, 'first-outfit', { kind: 'milestone', title: 'Designed a first outfit' });
    ui.refresh(); close(); ui.toast(`Saved "${name}" 👗`);
  };
  $('dWear').onclick = () => { getState().creature.wardrobe.current = clone(draft); close(); };
  $('dCancel').onclick = () => { outfit.apply(snap); close(); };

  return { open, isOpen: () => isOpen };
}
