import * as W from './sim/wardrobe.js';
import { BODY_COLORS } from './sim/care.js';
import { recordEvent, addMemory } from './sim/core.js';

const $ = (id) => document.getElementById(id);
const clone = (o) => JSON.parse(JSON.stringify(o));

export function createDesigner({ outfit, getState, walker, actions, ui, persist, hideBars }) {
  const panel = $('designer'), body = $('dBody');
  let draft = null, snap = null, isOpen = false;

  function row(title) {
    const r = document.createElement('div');
    r.className = 'drow';
    r.innerHTML = `<div class="dtitle">${title}</div><div class="dchips"></div>`;
    body.appendChild(r);
    return r.lastChild;
  }
  function chips(title, key) {
    const c = row(title);
    for (const [v, e, l] of W.OPT[key]) {
      const b = document.createElement('button');
      b.className = 'dchip' + (draft[key] === v ? ' sel' : '');
      b.innerHTML = `${e}<small>${l}</small>`;
      b.onclick = () => {
        draft[key] = v; outfit.apply(draft);
        if (key === 'garment' || key === 'pattern') render();
        else { [...c.children].forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); }
      };
      c.appendChild(b);
    }
  }
  function swatches(title, key, list) {
    const c = row(title);
    for (const v of list) {
      const b = document.createElement('button');
      b.className = 'dsw' + (draft[key] === v ? ' sel' : '');
      b.style.background = key === 'fur' ? '#' + BODY_COLORS[v].toString(16).padStart(6, '0') : v;
      b.onclick = () => { draft[key] = v; outfit.apply(draft); [...c.children].forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); };
      c.appendChild(b);
    }
  }
  function render() {
    const st = body.scrollTop;
    body.innerHTML = '';
    chips('Clothes', 'garment');
    if (draft.garment !== 'none') {
      chips('Pattern', 'pattern');
      swatches('Main colour', 'c1', W.COLORS);
      swatches(draft.pattern === 'solid' ? 'Accent colour (belt, scarf, cape…)' : 'Pattern & accent colour', 'c2', W.COLORS);
    } else swatches('Accent colour (scarf, cape, wings…)', 'c2', W.COLORS);
    chips('Hat', 'hat'); chips('Glasses', 'glasses'); chips('Neck', 'neck'); chips('Back', 'back');
    swatches('Fur colour', 'fur', W.FUR);
    body.scrollTop = st;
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
    render();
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
