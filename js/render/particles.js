import * as THREE from 'three';

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.4, 'rgba(255,255,255,0.6)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createParticles(scene, max = 400) {
  const pos = new Float32Array(max * 3);
  const col = new Float32Array(max * 3);
  const base = new Float32Array(max * 3);
  const vel = new Float32Array(max * 3);
  const life = new Float32Array(max);
  const span = new Float32Array(max);
  const grav = new Float32Array(max);
  const soft = new Uint8Array(max);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.14, map: dotTexture(), vertexColors: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);

  let next = 0;
  function emit(x, y, z, vx, vy, vz, l, c, g, isSoft) {
    const i = next;
    next = (next + 1) % max;
    const j = i * 3;
    pos[j] = x; pos[j + 1] = y; pos[j + 2] = z;
    vel[j] = vx; vel[j + 1] = vy; vel[j + 2] = vz;
    base[j] = c[0]; base[j + 1] = c[1]; base[j + 2] = c[2];
    life[i] = span[i] = l;
    grav[i] = g;
    soft[i] = isSoft ? 1 : 0;
  }

  function burst(x, y, z, n = 30, o = {}) {
    const { speed = 2.5, color = [1, 0.85, 0.4], up = 1.5, gravity = -3, life: l = 1.2 } = o;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2;
      const e = (Math.random() - 0.3) * (Math.PI / 2);
      const s = speed * (0.4 + Math.random() * 0.8);
      emit(x, y, z,
        Math.cos(a) * Math.cos(e) * s,
        Math.sin(e) * s + up,
        Math.sin(a) * Math.cos(e) * s,
        l * (0.6 + Math.random() * 0.6), color, gravity, false);
    }
  }

  function mote() {
    const a = Math.random() * Math.PI * 2;
    const r = 1 + Math.random() * 6;
    emit(Math.cos(a) * r, 0.1 + Math.random() * 0.6, Math.sin(a) * r,
      (Math.random() - 0.5) * 0.1, 0.15 + Math.random() * 0.2, (Math.random() - 0.5) * 0.1,
      5 + Math.random() * 3, [0.5, 0.8, 1], 0, true);
  }

  function update(dt) {
    for (let i = 0; i < max; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      const j = i * 3;
      if (life[i] <= 0) { col[j] = col[j + 1] = col[j + 2] = 0; continue; }
      vel[j + 1] += grav[i] * dt;
      pos[j] += vel[j] * dt;
      pos[j + 1] += vel[j + 1] * dt;
      pos[j + 2] += vel[j + 2] * dt;
      const k = life[i] / span[i];
      const f = soft[i] ? Math.sin(Math.PI * (1 - k)) * 0.6 : k;
      col[j] = base[j] * f; col[j + 1] = base[j + 1] * f; col[j + 2] = base[j + 2] * f;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  }

  return { burst, mote, update };
}
