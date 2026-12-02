import { load, save, wipe } from './storage.js';
import { createState, advance } from './sim/core.js';
import { createScene } from './render/scene.js';

const $ = (id) => document.getElementById(id);
const KEY = 'save';
let state = null;

async function boot() {
  if (new URLSearchParams(location.search).has('reset')) {
    await wipe();
    history.replaceState(null, '', location.pathname);
  }
  state = await load(KEY);
  createScene($('game'));

  if (!state) {
    $('setup').classList.remove('hidden');
    $('startBtn').addEventListener('click', onStart);
  } else {
    advance(state);
    enterGame();
  }

  setInterval(persist, 10000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) persist();
  });
}

async function onStart() {
  const a = $('p1').value.trim();
  const b = $('p2').value.trim();
  if (!a || !b) { alert('Please enter both parent names.'); return; }
  if (a.toLowerCase() === b.toLowerCase()) { alert('Parents need different names.'); return; }
  state = createState([a, b]);
  await persist();
  $('setup').classList.add('hidden');
  enterGame();
}

function enterGame() {
  const [p1, p2] = state.household.parents;
  $('hud').classList.remove('hidden');
  $('hudText').textContent = `${p1.name} & ${p2.name}: tap the egg`;
}

async function persist() {
  if (!state) return;
  advance(state);
  try { await save(KEY, state); } catch (e) { console.error('Save failed', e); }
}

boot();
