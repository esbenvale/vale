import * as THREE from 'three';

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b1440);
  scene.fog = new THREE.Fog(0x1b1440, 12, 30);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 1.8, 5);
  camera.lookAt(0, 0.9, 0);

  scene.add(new THREE.HemisphereLight(0xbfb3ff, 0x2a1f55, 0.9));
  const sun = new THREE.DirectionalLight(0xffe2b0, 1.1);
  sun.position.set(4, 8, 5);
  sun.castShadow = true;
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(8, 48),
    new THREE.MeshStandardMaterial({ color: 0x3b7a57 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Placeholder egg: replaced by the full cracking/hatching cinematic in Chunk 2.
  const egg = new THREE.Mesh(
    new THREE.SphereGeometry(0.7, 32, 24),
    new THREE.MeshStandardMaterial({ color: 0xf6efe0, roughness: 0.45 })
  );
  egg.scale.set(1, 1.3, 1);
  egg.position.y = 0.95;
  egg.castShadow = true;
  scene.add(egg);

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let wobble = 0;
  canvas.addEventListener('pointerdown', (e) => {
    ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (ray.intersectObject(egg).length) wobble = 1;
  });

  const clock = new THREE.Clock();
  function frame() {
    const t = clock.getElapsedTime();
    wobble = Math.max(0, wobble - clock.getDelta() * 0 - 0.02);
    egg.rotation.z = Math.sin(t * 2) * 0.03 + Math.sin(t * 30) * 0.12 * wobble;
    egg.position.y = 0.95 + Math.sin(t * 1.2) * 0.04;
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  frame();

  return { scene, camera, renderer, egg };
}
