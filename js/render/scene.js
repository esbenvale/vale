import * as THREE from 'three';

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b1440);
  scene.fog = new THREE.Fog(0x1b1440, 25, 75);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 1.8, 5.4);

  // Lights (the sun follows the baby so shadows stay sharp near it)
  scene.add(new THREE.HemisphereLight(0xbfb3ff, 0x2a1f55, 0.9));
  const sun = new THREE.DirectionalLight(0xffe2b0, 1.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target);
  function follow(x, z) {
    sun.target.position.set(x, 0, z);
    sun.position.set(x + 6, 12, z + 6);
    sun.target.updateMatrixWorld();
  }
  follow(0, 0);

  // Stars
  const sp = new Float32Array(300 * 3);
  for (let i = 0; i < 300; i++) {
    const a = Math.random() * Math.PI * 2;
    const e = Math.random() * 1.2 + 0.1;
    sp[i * 3] = Math.cos(a) * Math.cos(e) * 60;
    sp[i * 3 + 1] = Math.sin(e) * 60;
    sp[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 60;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  scene.add(new THREE.Points(starGeo,
    new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false })));

  // Moon
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(3, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xfff3d6, fog: false })
  );
  moon.position.set(-22, 26, -45);
  scene.add(moon);

  // Smooth camera rig: other code just sets a goal.
  const cam = { pos: camera.position.clone(), look: new THREE.Vector3(0, 0.9, 0), speed: 2 };
  const curLook = cam.look.clone();
  let shakeAmt = 0;

  function goTo(pos, look, speed = 2, snap = false) {
    cam.pos.copy(pos);
    cam.look.copy(look);
    cam.speed = speed;
    if (snap) { camera.position.copy(pos); curLook.copy(look); }
  }
  function shake(a) { shakeAmt = Math.max(shakeAmt, a); }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 1 ? 62 : 50;   // wider view in portrait
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pick(x, y, objects) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects(objects, true).length > 0;
  }

  const updaters = [];
  const clock = new THREE.Clock();
  const off = new THREE.Vector3();
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    for (const fn of updaters) fn(dt, t);

    const k = 1 - Math.exp(-cam.speed * dt);
    camera.position.lerp(cam.pos, k);
    curLook.lerp(cam.look, k);
    camera.lookAt(curLook);

    if (shakeAmt > 0.001) {
      off.set((Math.random() - 0.5) * shakeAmt, (Math.random() - 0.5) * shakeAmt, 0);
      camera.position.add(off);
      shakeAmt *= Math.exp(-6 * dt);
    } else {
      off.set(0, 0, 0);
    }
    renderer.render(scene, camera);
    camera.position.sub(off);
    requestAnimationFrame(frame);
  }
  frame();

  return { scene, camera, renderer, goTo, shake, pick, follow, onFrame: (fn) => updaters.push(fn) };
}
