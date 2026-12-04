import * as THREE from 'three';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import { MAPS, createMaps } from './maps.js';
import { makeWorldResolver } from './build.js';

const BOUNDS = { x1: -145, x2: 145, z1: -95, z2: 205 };
const ISLAND_CENTER = { x: 0, z: 55 };

const CENTRES = {
  beach: [94, -2],
  forest: [-94, -2],
  playground: [-62, 126],
  snowland: [62, 126],
  city: [0, 64]
};

const MODEL_BASE =
  'https://raw.githubusercontent.com/shorepine/kenney/3694c6879e487c108f55677be7dd2ca75b07cc3b/3d/';

const MODEL_FILES = {
  houseA: 'city-suburban/building-type-a.glb',
  houseB: 'city-suburban/building-type-b.glb',
  houseC: 'city-suburban/building-type-c.glb',
  houseD: 'city-suburban/building-type-d.glb',
  houseE: 'city-suburban/building-type-e.glb',
  houseF: 'city-suburban/building-type-f.glb',
  houseG: 'city-suburban/building-type-g.glb',
  houseH: 'city-suburban/building-type-h.glb',
  shopA: 'city-commercial/building-a.glb',
  shopB: 'city-commercial/building-b.glb',
  shopC: 'city-commercial/building-c.glb',
  shopD: 'city-commercial/building-d.glb',
  shopE: 'city-commercial/building-e.glb',
  shopF: 'city-commercial/building-f.glb',
  oak: 'nature/tree_oak.glb',
  palm: 'nature/tree_palm.glb',
  pine: 'nature/tree_pineTallA.glb'
};

const PATHS = [
  [[0, -9], [0, -4], [0, 4], [0, 13]],
  [[-5, 8], [-20, 4], [-36, 0], [-52, -1], [-68, -2], [-82, -2]],
  [[5, 8], [20, 4], [36, 0], [52, -1], [68, -2], [82, -2]],
  [[-42, 108], [-50, 116], [-56, 122], [-62, 126]],
  [[42, 108], [50, 116], [56, 122], [62, 126]],
  [[0, 105], [0, 116], [0, 128]]
];

let modelCache = null;

function islandShape() {
  const s = new THREE.Shape();

  s.moveTo(-76, -130);
  s.bezierCurveTo(-115, -118, -143, -83, -139, -42);
  s.bezierCurveTo(-151, -8, -132, 28, -111, 45);
  s.bezierCurveTo(-129, 82, -108, 119, -75, 132);
  s.bezierCurveTo(-48, 151, -15, 132, 7, 142);
  s.bezierCurveTo(43, 155, 78, 137, 92, 111);
  s.bezierCurveTo(132, 96, 147, 59, 130, 27);
  s.bezierCurveTo(145, -9, 125, -47, 104, -58);
  s.bezierCurveTo(99, -102, 62, -132, 22, -126);
  s.bezierCurveTo(-15, -145, -48, -119, -76, -130);

  return s;
}

function makeGround(scene) {
  const group = new THREE.Group();

  const ocean = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 900),
    new THREE.MeshStandardMaterial({
      color: 0x247fa8,
      roughness: 0.48,
      metalness: 0.08
    })
  );

  ocean.rotation.x = -Math.PI / 2;
  ocean.position.set(0, -1.1, ISLAND_CENTER.z);
  ocean.receiveShadow = true;
  group.add(ocean);

  const shape = islandShape();

  const sand = new THREE.Mesh(
    new THREE.ShapeGeometry(shape, 40),
    new THREE.MeshStandardMaterial({
      color: 0xd8bd87,
      roughness: 1
    })
  );

  sand.rotation.x = -Math.PI / 2;
  sand.position.set(0, -0.8, ISLAND_CENTER.z);
  sand.scale.set(1.035, 1.035, 1);
  sand.receiveShadow = true;
  group.add(sand);

  const grass = new THREE.Mesh(
    new THREE.ShapeGeometry(shape, 40),
    new THREE.MeshStandardMaterial({
      color: 0x6eaa65,
      roughness: 1
    })
  );

  grass.rotation.x = -Math.PI / 2;
  grass.position.set(0, -0.62, ISLAND_CENTER.z);
  grass.receiveShadow = true;
  group.add(grass);

  const pathMat = new THREE.MeshStandardMaterial({
    color: 0xc9b58e,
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
        new THREE.BoxGeometry(length + 1.2, 0.055, 3.6),
        pathMat
      );

      mesh.position.set(
        (x1 + x2) / 2,
        -0.48,
        ISLAND_CENTER.z + (z1 + z2) / 2
      );

      mesh.rotation.y = -Math.atan2(dz, dx);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }

  scene.add(group);
  return group;
}

function makeRegionLabel(scene, name, x, z, emoji) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;

  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 128);
  ctx.fillStyle = 'rgba(20,35,45,0.76)';
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 112, 28);
  ctx.fill();

  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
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

function loadModels() {
  if (modelCache) return modelCache;

  modelCache = (async () => {
    const loader = new GLTFLoader();
    const entries = Object.entries(MODEL_FILES);
    const results = {};
    let cursor = 0;

    // Limit simultaneous downloads for mobile devices.
    async function worker() {
      while (cursor < entries.length) {
        const index = cursor++;
        const [key, file] = entries[index];

        try {
          const gltf = await loader.loadAsync(MODEL_BASE + file);
          const model = gltf.scene;

          model.traverse((obj) => {
            if (!obj.isMesh) return;
            obj.castShadow = true;
            obj.receiveShadow = true;
          });

          results[key] = model;
        } catch (error) {
          console.warn('[VALE] Model unavailable:', file, error);
          results[key] = null;
        }
      }
    }

    await Promise.all(
      Array.from({ length: 4 }, () => worker())
    );

    return results;
  })();

  return modelCache;
}

function clearMap(map) {
  map.group.traverse((obj) => {
    if (!obj.isMesh) return;

    obj.geometry?.dispose();

    const materials = Array.isArray(obj.material)
      ? obj.material
      : [obj.material];

    for (const material of materials) {
      if (!material) continue;

      for (const value of Object.values(material)) {
        if (value?.isTexture) value.dispose();
      }

      material.dispose();
    }
  });

  map.group.clear();
  map.colliders.length = 0;
}

function addFloor(map, color, radius = 30) {
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 64),
    new THREE.MeshStandardMaterial({
      color,
      roughness: 1
    })
  );

  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.43;
  floor.receiveShadow = true;
  map.group.add(floor);
}

function addRoad(parent, x, z, width, length, rotation = 0) {
  const road = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.06, length),
    new THREE.MeshStandardMaterial({
      color: 0xc9b58e,
      roughness: 1
    })
  );

  road.position.set(x, -0.38, z);
  road.rotation.y = rotation;
  road.receiveShadow = true;
  parent.add(road);
}

function placeModel(source, parent, x, z, height, rotation = 0) {
  if (!source) return null;

  const model = source.clone(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();

  box.getSize(size);
  box.getCenter(center);

  if (!Number.isFinite(size.y) || size.y < 0.001) {
    return null;
  }

  const scale = height / size.y;
  model.scale.multiplyScalar(scale);

  model.position.set(
    x - center.x * scale,
    -box.min.y * scale,
    z - center.z * scale
  );

  model.rotation.y = rotation;
  parent.add(model);
  return model;
}

function addCollider(model, colliders) {
  if (!model) return;

  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);

  if (box.isEmpty()) return;

  colliders.push({
    x1: box.min.x,
    x2: box.max.x,
    z1: box.min.z,
    z2: box.max.z
  });
}

async function buildIslandAssets(regions, colliders) {
  const assets = await loadModels();

  // Replace the old primitive scenery after the models are ready.
  for (const map of Object.values(regions)) {
    clearMap(map);
  }

  const put = (
    key, map, x, z, height, rotation = 0, solid = false
  ) => {
    if (!map || !assets[key]) return null;

    const model = placeModel(
      assets[key],
      map.group,
      x,
      z,
      height,
      rotation
    );

    if (solid) addCollider(model, colliders);
    return model;
  };

  // TOWN: residential streets, shops and a central plaza.
  const city = regions.city;

  if (city) {
    addFloor(city, 0xb8b7a8, 69);

    addRoad(city.group, 0, 0, 5, 116);
    addRoad(city.group, 0, 0, 116, 5, Math.PI / 2);

    const plaza = new THREE.Mesh(
      new THREE.CircleGeometry(12, 48),
      new THREE.MeshStandardMaterial({
        color: 0xd8c7a4,
        roughness: 1
      })
    );

    plaza.rotation.x = -Math.PI / 2;
    plaza.position.y = -0.32;
    city.group.add(plaza);

    const homes = [
      ['houseA', -36, -28, 8.5, 0.2],
      ['houseB', -15, -36, 9, -0.2],
      ['houseC', 12, -36, 8, 0.4],
      ['houseD', 36, -27, 8.5, -0.5],
      ['houseE', -37, 27, 8, 0.1],
      ['houseF', -15, 37, 8.5, 0.6],
      ['houseG', 14, 36, 8, -0.4],
      ['houseH', 37, 25, 9, Math.PI]
    ];

    homes.forEach(([key, x, z, h, r]) =>
      put(key, city, x, z, h, r, true)
    );

    const shops = [
      ['shopA', -25, -8, 10, 0],
      ['shopB', -9, -15, 9.5, 0.15],
      ['shopC', 10, -15, 10, -0.1],
      ['shopD', 26, -7, 9.5, Math.PI],
      ['shopE', -10, 15, 9, Math.PI / 2],
      ['shopF', 12, 15, 9.5, -Math.PI / 2]
    ];

    shops.forEach(([key, x, z, h, r]) =>
      put(key, city, x, z, h, r, true)
    );

    for (const [x, z, key] of [
      [-48, -39, 'oak'],
      [48, -39, 'oak'],
      [-49, 39, 'oak'],
      [49, 39, 'oak'],
      [-5, -48, 'palm'],
      [5, 48, 'palm']
    ]) {
      put(key, city, x, z, 5.5, (x + z) * 0.07);
    }
  }

  // BEACH: palms around the sand and open play area.
  const beach = regions.beach;

  if (beach) {
    addFloor(beach, 0xe8d39e, 30);

    for (const [x, z, h] of [
      [-22, -18, 7],
      [-16, 21, 6.5],
      [19, -19, 7],
      [23, 15, 6.5],
      [-27, 2, 6],
      [27, -3, 6]
    ]) {
      put('palm', beach, x, z, h, x * 0.13);
    }
  }

  // FOREST: a dense ring of oak trees around a clearing.
  const forest = regions.forest;

  if (forest) {
    addFloor(forest, 0x477b49, 31);

    const trees = [
      [-22, -19], [-12, -25], [1, -24], [17, -21],
      [24, -7], [23, 12], [12, 24], [-5, 25],
      [-22, 17], [-26, 1], [-17, 5], [4, 10],
      [8, -17], [-8, 17], [26, 22], [-27, -12]
    ];

    trees.forEach(([x, z], i) => {
      put(
        i % 4 === 0 ? 'pine' : 'oak',
        forest,
        x,
        z,
        5.5 + (i % 4) * 0.45,
        i * 0.61
      );
    });
  }

  // SNOWLAND: tall pines around the frozen centre.
  const snow = regions.snowland;

  if (snow) {
    addFloor(snow, 0xdce8f1, 31);

    for (const [x, z] of [
      [-23, -20], [-12, -25], [3, -25], [22, -18],
      [25, 12], [12, 24], [-20, 21], [-25, 4],
      [23, 0], [0, 27], [26, -27], [-27, 27]
    ]) {
      put('pine', snow, x, z, 5.5, Math.atan2(z, x));
    }
  }

  // PLAYGROUND: trees frame the existing play area.
  const playground = regions.playground;

  if (playground) {
    addFloor(playground, 0x80bd69, 31);

    for (const [x, z] of [
      [-24, -22], [24, -22], [-24, 22], [24, 22], [0, 28]
    ]) {
      put('oak', playground, x, z, 4.8, x * 0.08);
    }
  }

  console.info('[VALE] Kenney CC0 island assets loaded.');
}

export function createConnectedMaps(scene, homeColliders = []) {
  for (const [id, centre] of Object.entries(CENTRES)) {
    MAPS[id].ox = centre[0];
    MAPS[id].oz = centre[1];
  }

  MAPS.city.rad = 70;

  const original = createMaps(scene);
  const regions = {};
  const colliders = [...homeColliders];
  const labels = [];

  for (const id of Object.keys(CENTRES)) {
    const map = original.get(id);
    if (!map) continue;

    regions[id] = map;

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

  // Load the models without blocking the game's initial boot.
  const assetsReady = buildIslandAssets(regions, colliders)
    .catch((error) => {
      console.error('[VALE] Island asset loading failed:', error);
    });

  const baseResolve = makeWorldResolver(colliders, BOUNDS);

  const resolve = (p, radius) => {
    const cx = ISLAND_CENTER.x;
    const cz = ISLAND_CENTER.z;
    const rx = 140 - radius;
    const rz = 145 - radius;

    const dx = (p.x - cx) / rx;
    const dz = (p.z - cz) / rz;
    const distance = Math.hypot(dx, dz);

    if (distance > 1) {
      p.x = cx + (p.x - cx) / distance;
      p.z = cz + (p.z - cz) / distance;
    }

    baseResolve(p, radius);
  };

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
      const distance = Math.hypot(x - map.cx, z - map.cz);

      if (distance <= map.rad && distance < bestDistance) {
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
    dispose,
    assetsReady
  };
}
