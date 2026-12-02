import * as THREE from 'three';

const KEYS = [
  { h: 0,    top: 0x0a0b2a, hor: 0x23205a, sun: 0x9aa6ff, si: 0.5,  hs: 0x4a54a0, hg: 0x1a1740, hi: 0.85, fog: 0x1b1848 },
  { h: 5,    top: 0x0d1030, hor: 0x2f2766, sun: 0xa4aeff, si: 0.5,  hs: 0x4f58a8, hg: 0x201c48, hi: 0.85, fog: 0x231f55 },
  { h: 6.3,  top: 0x3b4d88, hor: 0xff9a68, sun: 0xffb27a, si: 1.0,  hs: 0xd6b0c0, hg: 0x54485f, hi: 0.8,  fog: 0xe9a888 },
  { h: 8,    top: 0x4d8fe0, hor: 0xc2e1ff, sun: 0xfff1d6, si: 1.5,  hs: 0xcfe3ff, hg: 0x628058, hi: 0.95, fog: 0xbfdaf5 },
  { h: 12,   top: 0x2f7be0, hor: 0xaed6ff, sun: 0xffffff, si: 1.8,  hs: 0xd6e8ff, hg: 0x6a8a5a, hi: 1.0,  fog: 0xb6d8f7 },
  { h: 16.5, top: 0x3a82d8, hor: 0xc9dcf4, sun: 0xffe6b8, si: 1.6,  hs: 0xd2e0f5, hg: 0x68805a, hi: 0.95, fog: 0xc4daf0 },
  { h: 18.5, top: 0x4b4b92, hor: 0xff7d4d, sun: 0xff8e52, si: 1.0,  hs: 0xdba6ae, hg: 0x4f4259, hi: 0.8,  fog: 0xe88c66 },
  { h: 20,   top: 0x15153f, hor: 0x3a2a62, sun: 0x8a94ff, si: 0.55, hs: 0x464e90, hg: 0x1d1a40, hi: 0.85, fog: 0x2a2255 },
  { h: 24,   top: 0x0a0b2a, hor: 0x23205a, sun: 0x9aa6ff, si: 0.5,  hs: 0x4a54a0, hg: 0x1a1740, hi: 0.85, fog: 0x1b1848 },
];
const WX = {
  clear:  { cover: 0.35, dim: 0,    rain: 0, snow: 0 },
  cloudy: { cover: 0.85, dim: 0.3,  rain: 0, snow: 0 },
  rain:   { cover: 1.0,  dim: 0.55, rain: 1, snow: 0 },
  snow:   { cover: 0.9,  dim: 0.35, rain: 0, snow: 1 },
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createScene(canvas) {
  const api = { onError: null };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => location.reload());

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b1440);
  scene.fog = new THREE.Fog(0x1b1440, 25, 75);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 1.8, 5.4);

  // ---- Lights ----
  const hemi = new THREE.HemisphereLight(0xbfb3ff, 0x2a1f55, 0.9);
  const sun = new THREE.DirectionalLight(0xffe2b0, 1.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(hemi, sun, sun.target);
  let fx = 0, fz = 0;
  function follow(x, z) { fx = x; fz = z; }

  // ---- Sky dome (gradient + sun glow) ----
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color() }, hor: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, glow: { value: 1 },
    },
    vertexShader: `varying vec3 vP;
      void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; uniform float glow;
      varying vec3 vP;
      void main(){
        float t = pow(clamp(vP.y, 0.0, 1.0), 0.55);
        vec3 col = mix(hor, top, t);
        col = mix(col, hor * 0.6, smoothstep(0.0, -0.25, vP.y));
        float s = max(dot(normalize(vP), normalize(sunDir)), 0.0);
        col += sunCol * (pow(s, 700.0) * 2.5 + pow(s, 14.0) * 0.3) * glow;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(95, 32, 16), skyMat);
  dome.renderOrder = -2;
  scene.add(dome);

  // ---- Stars + moon ----
  const sp = new Float32Array(400 * 3);
  for (let i = 0; i < 400; i++) {
    const a = Math.random() * Math.PI * 2, e = Math.random() * 1.25 + 0.05;
    sp[i * 3] = Math.cos(a) * Math.cos(e) * 85;
    sp[i * 3 + 1] = Math.sin(e) * 85;
    sp[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 85;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false, transparent: true, toneMapped: false });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(3, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff3d6, fog: false, toneMapped: false }));
  scene.add(moon);

  // ---- Clouds (one draw call) ----
  const clouds = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false, fog: false, toneMapped: false }), 60);
  {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    let n = 0;
    for (let c = 0; c < 20; c++) {
      const a = Math.random() * 6.283, d = 30 + Math.random() * 40, y = 24 + Math.random() * 16;
      for (let k = 0; k < 3; k++) {
        p.set(Math.cos(a) * d + (k - 1) * 4.5, y + Math.random() * 1.5, Math.sin(a) * d + Math.random() * 3);
        s.set(4 + Math.random() * 3, 1.5 + Math.random() * 0.8, 3 + Math.random() * 2);
        m.compose(p, q, s);
        clouds.setMatrixAt(n++, m);
      }
    }
  }
  clouds.frustumCulled = false;
  scene.add(clouds);

  // ---- Rain + snow ----
  const RAIN = 700, SNOW = 600;
  const rp = new Float32Array(RAIN * 6), rs = new Float32Array(RAIN * 3);
  for (let i = 0; i < RAIN; i++) { rs[i * 3] = (Math.random() - 0.5) * 30; rs[i * 3 + 1] = Math.random(); rs[i * 3 + 2] = (Math.random() - 0.5) * 30; }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xaec4ff, transparent: true, opacity: 0.5, fog: false, toneMapped: false }));
  rain.frustumCulled = false; rain.visible = false;
  scene.add(rain);
  const np = new Float32Array(SNOW * 3), ns = new Float32Array(SNOW * 3);
  for (let i = 0; i < SNOW; i++) { ns[i * 3] = (Math.random() - 0.5) * 26; ns[i * 3 + 1] = Math.random(); ns[i * 3 + 2] = (Math.random() - 0.5) * 26; }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(np, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.9, fog: false, toneMapped: false }));
  snow.frustumCulled = false; snow.visible = false;
  scene.add(snow);

  // ---- Time + weather state ----
  const cur = { top: new THREE.Color(), hor: new THREE.Color(), sun: new THREE.Color(), hs: new THREE.Color(), hg: new THREE.Color(), fog: new THREE.Color(), si: 1, hi: 1 };
  const tmpC = new THREE.Color(), top = new THREE.Color(), hor = new THREE.Color(), fogC = new THREE.Color();
  const white = new THREE.Color(0xffffff), snowHor = new THREE.Color(0xdbe6f3), snowTop = new THREE.Color(0xb7c6da);
  const sunDir = new THREE.Vector3(), moonDir = new THREE.Vector3(), lightDir = new THREE.Vector3();
  const wx = { cover: 0.35, dim: 0, rain: 0, snow: 0 };
  let wxT = WX.clear, wxName = 'clear', timeMode = 'real';
  const qh = new URLSearchParams(location.search).get('hour');

  function hourNow() {
    if (qh !== null && !isNaN(+qh)) return ((+qh % 24) + 24) % 24;
    if (typeof timeMode === 'number') return timeMode;
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  }
  function sample(h) {
    let i = 0;
    while (i < KEYS.length - 2 && h >= KEYS[i + 1].h) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = (h - a.h) / (b.h - a.h);
    for (const k of ['top', 'hor', 'sun', 'hs', 'hg', 'fog']) cur[k].setHex(a[k]).lerp(tmpC.setHex(b[k]), t);
    cur.si = a.si + (b.si - a.si) * t;
    cur.hi = a.hi + (b.hi - a.hi) * t;
  }
  const desat = (c, amt) => { const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; c.r += (l - c.r) * amt; c.g += (l - c.g) * amt; c.b += (l - c.b) * amt; };

  function updateEnv(dt, t) {
    const h = hourNow();
    sample(h);
    const ang = ((h - 6) / 12) * Math.PI;
    sunDir.set(Math.cos(ang) * 0.9, Math.sin(ang), 0.35).normalize();
    const el = sunDir.y;
    const dayK = clamp(el * 2.5, 0, 1), nightK = clamp((0.2 - el) * 5, 0, 1);
    const k = Math.min(1, dt * 0.7);
    for (const key of ['cover', 'dim', 'rain', 'snow']) wx[key] += (wxT[key] - wx[key]) * k;

    top.copy(cur.top); hor.copy(cur.hor); fogC.copy(cur.fog);
    desat(top, wx.dim * 0.85); desat(hor, wx.dim * 0.7); desat(fogC, wx.dim * 0.7);
    if (wx.snow > 0.02) {
      top.lerp(snowTop, wx.snow * 0.5 * dayK);
      hor.lerp(snowHor, wx.snow * 0.55 * dayK);
      fogC.lerp(snowHor, wx.snow * 0.6 * dayK);
    }
    skyMat.uniforms.top.value.copy(top);
    skyMat.uniforms.hor.value.copy(hor);
    skyMat.uniforms.sunDir.value.copy(sunDir);
    skyMat.uniforms.sunCol.value.copy(cur.sun);
    skyMat.uniforms.glow.value = 1 - clamp(wx.cover * 0.85, 0, 0.9);
    scene.background.copy(hor);
    scene.fog.color.copy(fogC);
    const fm = 1 - wx.rain * 0.35 - wx.snow * 0.4;
    scene.fog.near = 25 * fm; scene.fog.far = 75 * fm;

    // light direction blends between sun and moon
    moonDir.copy(sunDir).multiplyScalar(-1);
    const w = clamp((el + 0.05) / 0.15, 0, 1);
    lightDir.copy(moonDir).lerp(sunDir, w);
    lightDir.y = Math.max(lightDir.y, 0.3);
    lightDir.normalize();
    sun.position.set(fx + lightDir.x * 14, lightDir.y * 14, fz + lightDir.z * 14);
    sun.target.position.set(fx, 0, fz);
    sun.target.updateMatrixWorld();
    sun.color.copy(cur.sun);
    sun.intensity = cur.si * (1 - wx.dim * 0.65);
    hemi.color.copy(cur.hs); hemi.groundColor.copy(cur.hg);
    hemi.intensity = cur.hi * (1 - wx.dim * 0.2);

    // sky objects follow the camera
    const cp = camera.position;
    dome.position.copy(cp);
    stars.position.copy(cp);
    starMat.opacity = nightK * (1 - wx.cover * 0.7);
    stars.visible = starMat.opacity > 0.02;
    moon.position.copy(cp).addScaledVector(sunDir, -70);
    moon.visible = nightK > 0.05 && wx.cover < 0.9;
    clouds.position.set(cp.x, 0, cp.z);
    clouds.rotation.y = t * 0.004;
    clouds.count = Math.floor(60 * clamp(wx.cover, 0, 1));
    clouds.material.color.copy(hor).lerp(white, 0.5 * dayK).multiplyScalar(1 - wx.dim * 0.5);

    // weather particles
    rain.visible = wx.rain > 0.05;
    if (rain.visible) {
      rain.material.opacity = 0.5 * wx.rain;
      for (let i = 0; i < RAIN; i++) {
        const x = rs[i * 3] + cp.x, z = rs[i * 3 + 2] + cp.z;
        const y = 14 - ((rs[i * 3 + 1] * 14 + t * 20) % 14) + cp.y - 4;
        const o = i * 6;
        rp[o] = x; rp[o + 1] = y; rp[o + 2] = z;
        rp[o + 3] = x + 0.08; rp[o + 4] = y - 0.55; rp[o + 5] = z;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }
    snow.visible = wx.snow > 0.05;
    if (snow.visible) {
      snow.material.opacity = 0.9 * wx.snow;
      for (let i = 0; i < SNOW; i++) {
        const ph = ns[i * 3 + 1];
        np[i * 3] = ns[i * 3] + cp.x + Math.sin(t * 0.8 + ph * 20) * 0.4;
        np[i * 3 + 1] = 12 - ((ph * 12 + t * 1.4) % 12) + cp.y - 3;
        np[i * 3 + 2] = ns[i * 3 + 2] + cp.z + Math.cos(t * 0.7 + ph * 15) * 0.4;
      }
      snowGeo.attributes.position.needsUpdate = true;
    }
  }

  // ---- Camera rig ----
  const cam = { pos: camera.position.clone(), look: new THREE.Vector3(0, 0.9, 0), speed: 2 };
  const curLook = cam.look.clone();
  let shakeAmt = 0;
  function goTo(pos, look, speed = 2, snap = false) {
    cam.pos.copy(pos); cam.look.copy(look); cam.speed = speed;
    if (snap) { camera.position.copy(pos); curLook.copy(look); }
  }
  function shake(a) { shakeAmt = Math.max(shakeAmt, a); }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 1 ? 62 : 50;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pickHit(x, y, objects) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(objects, true);
    return hits.length ? hits[0] : null;
  }
  const pick = (x, y, objects) => !!pickHit(x, y, objects);

  // ---- Loop: scheduled FIRST, every step guarded so one error never freezes the game ----
  const updaters = [];
  const clock = new THREE.Clock();
  const off = new THREE.Vector3();
  const report = (e) => api.onError?.(e);
  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    for (const fn of updaters) { try { fn(dt, t); } catch (e) { report(e); } }
    try {
      updateEnv(dt, t);
      const k = 1 - Math.exp(-cam.speed * dt);
      camera.position.lerp(cam.pos, k);
      curLook.lerp(cam.look, k);
      camera.lookAt(curLook);
      if (shakeAmt > 0.001) {
        off.set((Math.random() - 0.5) * shakeAmt, (Math.random() - 0.5) * shakeAmt, 0);
        camera.position.add(off);
        shakeAmt *= Math.exp(-6 * dt);
      } else off.set(0, 0, 0);
      renderer.render(scene, camera);
      camera.position.sub(off);
    } catch (e) { report(e); }
  }
  frame();

  Object.assign(api, {
    scene, camera, renderer, goTo, shake, pick, pickHit, follow,
    onFrame: (fn) => updaters.push(fn),
    setTime: (m) => { timeMode = m; },
    setWeather: (n) => { wxName = WX[n] ? n : 'clear'; wxT = WX[wxName]; },
    getWeather: () => wxName,
    getHour: hourNow,
  });
  return api;
}
