import * as THREE from 'three';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import { MAPS, createMaps } from './maps.js';
import { makeWorldResolver } from './build.js';

const BOUNDS = {
  x1: -145,
  x2: 145,
  z1: -95,
  z2: 205
};

const ISLAND_CENTER = { x: 0, z: 55 };

const CENTRES = {
  beach: [94, -2],
  forest: [-94, -2],
  playground: [-62, 126],
  snowland: [62, 126],
  city: [0, 64]
};

const MODEL_BASE =
  'https://raw.githubusercontent.com/anshaneja5/skyline-run/main/public/assets/models/';

const MODEL_FILES = {
  smallBuilding: 'b_small.glb',
  mediumBuilding: 'b_medium.glb',
  treeA: 'tree1.glb',
  treeB: 'tree2.glb',
  treeC: 'tree3.glb',
  bush: 'bush.glb'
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
    new THREE.ShapeGeometry(shape, 32),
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
    new THREE.ShapeGeometry(shape, 32),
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

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x78827a,
    roughness: 1
  });

  const rocks = [
    [-118, -38, 1.1],
    [-128, 18, 0.9],
    [-98, 111, 1],
    [112, -43, 1],
    [126, 12, 1.1],
    [100, 113, 0.9],
    [-30, 143, 0.8],
    [43, 145, 0.85]
  ];

  for (const [x, z, scale] of rocks) {
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(3.2 * scale, 1),
      rockMat
    );

    rock.position.set(x, -0.05, ISLAND_CENTER.z + z);
    rock.scale.set(1.5, 0.65, 1);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  scene.add(group);
  return group;
}

function reduceIslandWater(map) {
  map.group.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;

    if (obj.geometry.parameters?.radius === 160) {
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

// ---------------- FREE 3D MODEL LOADER ----------------

function loadModels() {
  if (modelCache) return modelCache;

  modelCache = (async () => {
    const loader = new GLTFLoader();
    const entries = Object.entries(MODEL_FILES);

    const results = await Promise.all(
      entries.map(async ([key, file]) => {
        try {
          const gltf = await loader.loadAsync(MODEL_BASE + file);
          const model = gltf.scene;

          model.traverse((obj) => {
            if (!obj.isMesh) return;
            obj.castShadow = true;
            obj.receiveShadow = true;
          });

          return [key, model];
        } catch (error) {
          console.warn('[VALE] Could not load model:', file, error);
          return [key, null];
        }
      })
    );

    return Object.fromEntries(results);
  })();

  return modelCache;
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

function addModelCollider(model, colliders) {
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

async function addModelDecorations(regions, colliders) {
  const assets = await loadModels();

  // City buildings: additional proper 3D structures.
  const city = regions.city;

  if (city) {
    const buildings = [
      ['smallBuilding', -34, -27, 8, 0.4],
      ['mediumBuilding', 34, -27, 10, -0.4],
      ['smallBuilding', -34, 27, 8, 0],
      ['mediumBuilding', 34, 27, 9, Math.PI]
    ];

    for (const [key, x, z, height, rotation] of buildings) {
      const model = placeModel(
        assets[key],
        city.group,
        x,
        z,
        height,
        rotation
      );

      addModelCollider(model, colliders);
    }
  }

  // Forest: dense natural tree clusters.
  const forest = regions.forest;

  if (forest) {
    const trees = [
      [-20, -18, 6],
      [-12, -25, 5.5],
      [0, -23, 6],
      [18, -19, 5.7],
      [23, 0, 6],
      [18, 20, 5.5],
      [0, 24, 6],
      [-21, 18, 5.7],
      [-25, 2, 5.5]
    ];

    trees.forEach(([x, z, h], i) => {
      placeModel(
        assets[['treeA', 'treeB', 'treeC'][i % 3]],
        forest.group,
        x,
        z,
        h,
        i * 0.73
      );
    });

    for (const [x, z] of [
      [-14, 12], [14, 13], [-12, -12], [12, -12]
    ]) {
      placeModel(assets.bush, forest.group, x, z, 1.8);
    }
  }

  // Snowland: trees arranged around the frozen clearing.
  const snow = regions.snowland;

  if (snow) {
    const trees = [
      [-22, -20],
      [-12, -25],
      [3, -25],
      [22, -18],
      [24, 12],
      [12, 24],
      [-20, 21],
      [-25, 4]
    ];

    trees.forEach(([x, z], i) => {
      placeModel(
        assets[['treeA', 'treeB', 'treeC'][i % 3]],
        snow.group,
        x,
        z,
        5.5,
        i * 0.8
      );
    });
  }

  // Playground: a few trees around the outer edge.
  const playground = regions.playground;

  if (playground) {
    const trees = [
      [-23, -22],
      [23, -22],
      [-23, 22],
      [23, 22],
      [0, 27]
    ];

    trees.forEach(([x, z], i) => {
      placeModel(
        assets[['treeA', 'treeB', 'treeC'][i % 3]],
        playground.group,
        x,
        z,
        4.8,
        i * 0.9
      );
    });
  }

  console.info('[VALE] 3D world decorations loaded.');
}

// ---------------- CONNECTED ISLAND ----------------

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

  // Models load in the background; the game does not wait for them.
  const assetsReady = addModelDecorations(regions, colliders)
    .catch((error) => {
      console.warn('[VALE] Decoration loading failed:', error);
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
