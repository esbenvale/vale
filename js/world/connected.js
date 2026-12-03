
import * as THREE from 'three';
import { MAPS, createMaps } from './maps.js';
import { makeWorldResolver } from './build.js';

const BOUNDS = {
  x1: -150,
  x2: 150,
  z1: -65,
  z2: 305
};

const CENTRES = {
  beach: [95, 0],
  forest: [-95, 0],
  playground: [0, 95],
  snowland: [100, 95],
  city: [0, 220]
};

const PATHS = [
  [[0, -4], [0, -15], [0, -28], [0, -40], [15, -40], [30, -35], [45, -25], [60, -15], [75, -5]],
  [[-4, 0], [-18, 0], [-32, 0], [-46, 0], [-60, 0], [-75, 0]],
  [[4, 0], [18, 0], [32, 0], [46, 0], [60, 0], [75, 0]],
  [[0, 4], [0, 18], [0, 32], [0, 46], [0, 60], [0, 75]],
  [[0, 75], [12, 86], [28, 95], [45, 95], [62, 95], [80, 95]],
  [[80, 95], [95, 110], [100, 130], [80, 145], [55, 160], [30, 175], [10, 195], [0, 210]],
  [[-75, 0], [-88, 15], [-95, 32], [-95, 50], [-95, 68]],
  [[-95, 68], [-80, 82], [-60, 95], [-40, 95], [-20, 95]]
];

function makeGround(scene) {
  const group = new THREE.Group();

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(
      BOUNDS.x2 - BOUNDS.x1,
      BOUNDS.z2 - BOUNDS.z1
    ),
    new THREE.MeshStandardMaterial({
      color: 0x78bd70,
      roughness: 1
    })
  );

  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.62, 120);
  ground.receiveShadow = true;
  group.add(ground);

  const pathMaterial = new THREE.MeshStandardMaterial({
    color: 0xd9c69b,
    roughness: 1
  });

  for (const path of PATHS) {
    for (let i = 0; i < path.length - 1; i++) {
      const [x1, z1] = path[i];
      const [x2, z2] = path[i + 1];

      const dx = x2 - x1;
      const dz = z2 - z1;
      const length = Math.hypot(dx, dz);

      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(length + 1.5, 0.035, 3.2),
        pathMaterial
      );

      mesh.position.set(
        (x1 + x2) / 2,
        -0.48,
        120 + (z1 + z2) / 2
      );

      mesh.rotation.y = -Math.atan2(dz, dx);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }

  scene.add(group);
  return group;
}

function reduceIslandWater(map) {
  map.group.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;

    const radius = obj.geometry.parameters?.radius;

    // The old maps used enormous circular sea discs.
    // Reduce only those discs, not the playable ground.
    if (radius === 160) {
      obj.scale.setScalar(0.24);
    }
  });
}

function makeRegionLabel(scene, name, x, z, emoji) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;

  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 128);

  ctx.fillStyle = 'rgba(20,35,45,0.72)';
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 112, 28);
  ctx.fill();

  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${emoji}  ${name}`, 256, 64);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false
    })
  );

  sprite.position.set(x, 8, z);
  sprite.scale.set(13, 3.25, 1);
  scene.add(sprite);

  return sprite;
}

export function createConnectedMaps(scene, homeColliders = []) {
  // Update the original definitions before their builders are called.
  for (const [id, centre] of Object.entries(CENTRES)) {
    MAPS[id].ox = centre[0];
    MAPS[id].oz = centre[1];
  }

  const original = createMaps(scene);
  const regions = {};
  const colliders = [...homeColliders];
  const labels = [];

  for (const id of Object.keys(CENTRES)) {
    const map = original.get(id);
    if (!map) continue;

    reduceIslandWater(map);

    regions[id] = map;
    colliders.push(...map.colliders);

    labels.push(
      makeRegionLabel(
        scene,
        map.def.name,
        map.cx,
        map.cz,
        map.def.emoji
      )
    );
  }

  const ground = makeGround(scene);
  const resolve = makeWorldResolver(colliders, BOUNDS);

  function get(id) {
    return regions[id] || null;
  }

  function getAll() {
    return Object.values(regions);
  }

  function regionAt(x, z) {
    let best = null;
    let bestDistance = Infinity;

    for (const [id, map] of Object.entries(regions)) {
      const distance = Math.hypot(
        x - map.cx,
        z - map.cz
      );

      if (distance <= map.rad + 5 && distance < bestDistance) {
        best = id;
        bestDistance = distance;
      }
    }

    return best;
  }

  function spawn(id) {
    const map = get(id);
    return map ? [...map.spawn] : [0, -8.5];
  }

  function dispose() {
    scene.remove(ground);

    for (const label of labels) {
      scene.remove(label);
      label.material.map?.dispose();
      label.material.dispose();
    }
  }

  return {
    get,
    getAll,
    getRegion: regionAt,
    regionAt,
    spawn,
    resolve,
    colliders,
    regions,
    bounds: BOUNDS,
    dispose
  };
}
