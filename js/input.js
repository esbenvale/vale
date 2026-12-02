// Floating touch joystick (left half), camera drag (elsewhere / mouse),
// keyboard, mouse wheel, and tap detection.
export function createInput({ joyBase, joyKnob, onTap }) {
  const R = 55;
  let enabled = false;
  let mx = 0, my = 0;
  let joyId = null, joyCx = 0, joyCy = 0;
  let dragId = null, lastX = 0, lastY = 0;
  let yawD = 0, pitchD = 0, zoomD = 0;
  const keys = new Set();
  const pts = new Map();

  const isUI = (e) => e.target.closest?.('button, input, label, #setup');

  function resetJoy() {
    joyId = null; mx = 0; my = 0;
    joyBase.classList.add('hidden');
    joyKnob.style.transform = 'translate(0px, 0px)';
  }

  window.addEventListener('pointerdown', (e) => {
    if (isUI(e)) return;
    const p = { x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: false, role: null };
    pts.set(e.pointerId, p);
    if (!enabled) return;
    const leftZone = e.clientX < window.innerWidth * 0.5 && e.clientY > window.innerHeight * 0.3;
    if (e.pointerType === 'touch' && leftZone && joyId === null) {
      joyId = e.pointerId;
      joyCx = e.clientX; joyCy = e.clientY;
      p.role = 'joy';
      joyBase.style.left = joyCx + 'px';
      joyBase.style.top = joyCy + 'px';
      joyKnob.style.transform = 'translate(0px, 0px)';
      joyBase.classList.remove('hidden');
    } else if (dragId === null) {
      dragId = e.pointerId;
      lastX = e.clientX; lastY = e.clientY;
      p.role = 'drag';
    }
  });

  window.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > 10) p.moved = true;
    if (p.role === 'joy') {
      let dx = e.clientX - joyCx, dy = e.clientY - joyCy;
      const d = Math.hypot(dx, dy);
      const k = d > R ? R / d : 1;
      dx *= k; dy *= k;
      joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      mx = dx / R;
      my = -dy / R;
    } else if (p.role === 'drag') {
      yawD -= (e.clientX - lastX) * 0.006;
      pitchD += (e.clientY - lastY) * 0.005;
      lastX = e.clientX; lastY = e.clientY;
    }
  });

  function release(e) {
    const p = pts.get(e.pointerId);
    if (!p) return;
    pts.delete(e.pointerId);
    if (p.role === 'joy') resetJoy();
    if (p.role === 'drag') dragId = null;
    const quick = performance.now() - p.t0 < 350;
    if (!p.moved && quick && p.role !== 'joy' && e.type === 'pointerup') onTap?.(e.clientX, e.clientY);
  }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (enabled && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); resetJoy(); });
  window.addEventListener('wheel', (e) => { zoomD += e.deltaY * 0.003; }, { passive: true });

  return {
    setEnabled(v) {
      enabled = v;
      if (!v) { resetJoy(); dragId = null; }
    },
    getMove() {
      if (!enabled) return { x: 0, y: 0, run: false };
      let x = mx, y = my;
      const usingJoy = joyId !== null;
      if (!usingJoy) {
        x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
        y = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
        const l = Math.hypot(x, y);
        if (l > 1) { x /= l; y /= l; }
      }
      const mag = Math.hypot(x, y);
      const shift = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const run = usingJoy ? mag > 0.85 : shift && mag > 0;
      return { x, y, run };
    },
    consumeCamera(dt) {
      const kyaw = ((keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0)) * dt * 1.8;
      const r = { yaw: yawD + kyaw, pitch: pitchD, zoom: zoomD };
      yawD = 0; pitchD = 0; zoomD = 0;
      return r;
    },
  };
}
