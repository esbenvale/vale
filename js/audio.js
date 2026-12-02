let ctx = null, master = null, music = null, delay = null, pad = null;
let muted = localStorage.getItem('vale_muted') === '1';
let mood = 'mystery', wantMusic = false, musicTimer = null;

const SCALES = {
  mystery: [196.0, 220.0, 261.63, 293.66, 329.63, 392.0, 440.0],
  warm:    [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33],
};

// Must be called from a user gesture (Android blocks audio until a tap).
export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    music = ctx.createGain();
    music.gain.value = 0;
    music.connect(master);
    delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.38;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(music);
  }
  if (ctx.state === 'suspended') ctx.resume();
  if (wantMusic) beginMusic();
}

function tone({ f = 440, to = null, dur = 0.2, type = 'sine', vol = 0.2, delay: d = 0 }) {
  if (!ctx) return;
  const t0 = ctx.currentTime + d;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.02, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

function noise({ dur = 0.2, vol = 0.3, freq = 1200, q = 1, delay: d = 0 }) {
  if (!ctx) return;
  const n = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ctx.createBufferSource();
  s.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.value = vol;
  s.connect(f);
  f.connect(g);
  g.connect(master);
  s.start(ctx.currentTime + d);
}

export const sfx = {
  tap()    { tone({ f: 200, to: 90, dur: 0.12, vol: 0.25 }); noise({ dur: 0.08, vol: 0.2, freq: 400 }); },
  crack()  {
    noise({ dur: 0.18, vol: 0.5, freq: 2800, q: 0.7 });
    tone({ f: 1200, to: 300, dur: 0.15, type: 'triangle', vol: 0.15 });
    noise({ dur: 0.1, vol: 0.35, freq: 1800, delay: 0.12 });
  },
  hatch()  {
    noise({ dur: 0.7, vol: 0.5, freq: 900, q: 0.5 });
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      tone({ f, dur: 1.2, vol: 0.18, delay: 0.1 + i * 0.12 }));
  },
  squeak() {
    const f = 650 + Math.random() * 150;
    tone({ f, to: f * 1.7, dur: 0.14, vol: 0.22 });
    tone({ f: f * 1.5, to: f * 2.4, dur: 0.14, vol: 0.08 });
  },
  giggle() {
    for (let i = 0; i < 4; i++) {
      const f = 700 + i * 60 + Math.random() * 60;
      tone({ f, to: f * 1.4, dur: 0.09, vol: 0.2, delay: i * 0.11 });
    }
  },
  hello()  {
    tone({ f: 520, to: 880, dur: 0.18, vol: 0.22 });
    tone({ f: 660, to: 1100, dur: 0.2, vol: 0.2, delay: 0.16 });
  },
  pop()    { tone({ f: 300, to: 700, dur: 0.1, vol: 0.25 }); },
};

// Soft generative ambient music (random notes from a scale plus a drone pad).
export function startMusic(m) {
  if (m) mood = m;
  wantMusic = true;
  if (ctx) beginMusic();
}

function beginMusic() {
  if (!ctx || musicTimer) return;
  music.gain.cancelScheduledValues(ctx.currentTime);
  music.gain.setTargetAtTime(0.55, ctx.currentTime, 1.5);
  startPad();
  musicTimer = setInterval(playNote, 850);
}

function startPad() {
  if (pad) return;
  const g = ctx.createGain();
  g.gain.value = 0.05;
  g.connect(music);
  const a = ctx.createOscillator();
  const b = ctx.createOscillator();
  a.type = b.type = 'sine';
  a.frequency.value = mood === 'warm' ? 130.81 : 98;
  b.frequency.value = mood === 'warm' ? 196 : 146.83;
  a.connect(g);
  b.connect(g);
  a.start();
  b.start();
  pad = { a, b };
}

function playNote() {
  if (!ctx || ctx.state !== 'running' || Math.random() < 0.25) return;
  const sc = SCALES[mood];
  const f = sc[Math.floor(Math.random() * sc.length)] * (Math.random() < 0.2 ? 0.5 : 1);
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'triangle';
  o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.09, t + 0.05);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
  o.connect(g);
  g.connect(music);
  g.connect(delay);
  o.start(t);
  o.stop(t + 2.5);
}

export function setMood(m) {
  mood = m;
  if (pad && ctx) {
    pad.a.frequency.setTargetAtTime(m === 'warm' ? 130.81 : 98, ctx.currentTime, 2);
    pad.b.frequency.setTargetAtTime(m === 'warm' ? 196 : 146.83, ctx.currentTime, 2);
  }
}

export function toggleMute() {
  muted = !muted;
  localStorage.setItem('vale_muted', muted ? '1' : '0');
  if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.05);
  return muted;
}

export function isMuted() { return muted; }

// Save battery: silence when the tab is hidden.
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else ctx.resume();
});
// ---- Chunk 4 additions ----
Object.assign(sfx, {
  chomp()  { noise({ dur: 0.08, vol: 0.35, freq: 700, q: 1.2 }); tone({ f: 160, to: 90, dur: 0.1, vol: 0.2 }); },
  yum()    { tone({ f: 520, to: 780, dur: 0.15, vol: 0.2 }); tone({ f: 780, to: 1040, dur: 0.2, vol: 0.2, delay: 0.14 }); },
  yuck()   { tone({ f: 420, to: 140, dur: 0.35, type: 'sawtooth', vol: 0.12 }); },
  splash() { noise({ dur: 0.5, vol: 0.35, freq: 1500, q: 0.4 }); },
  bubble() { const f = 500 + Math.random() * 500; tone({ f, to: f * 1.8, dur: 0.08, vol: 0.12 }); },
  zzz()    { tone({ f: 130, to: 100, dur: 0.9, vol: 0.14 }); },
  click()  { noise({ dur: 0.05, vol: 0.4, freq: 3000, q: 1 }); tone({ f: 1800, to: 900, dur: 0.06, vol: 0.12 }); },
  kick()   { tone({ f: 240, to: 120, dur: 0.1, vol: 0.2 }); },
});

export function getAudio() { return ctx ? { ctx, out: master } : null; }
