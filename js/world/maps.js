
import * as THREE from 'three';
import { buildCity } from './city.js';
import {
  createBuilder,
  makeResolver,
  randomSpot,
  hiddenSpot,
  rng
} from './build.js';

// Map definitions
export const MAPS = {
  beach: {
    name: 'Beach',
    emoji: '🏖️',
    xp: 10,
    ox: 400,
    oz: 0,
    rad: 28,
    weather: null,
    items: [
      ['shell', '🐚', 'Seashell'],
      ['crab', '🦀', 'Little crab'],
      ['fish', '🐠', 'Rainbow fish'],
      ['coconut', '🥥', 'Coconut'],
      ['bottle', '🍾', 'Message bottle'],
      ['coin', '💰', 'Pirate coin'],
      ['pearl', '🦪', 'Pearl oyster'],
      ['compass', '🧭', 'Old compass']
    ]
  },

  forest: {
    name: 'Forest',
    emoji: '🌲',
    xp: 40,
    ox: -400,
    oz: 0,
    rad: 29,
    weather: null,
    items: [
      ['mushroom', '🍄', 'Mushroom'],
      ['apple', '🍎', 'Wild apple'],
      ['leaf', '🍂', 'Golden leaf'],
      ['acorn', '🌰', 'Acorn'],
      ['sunflower', '🌻', 'Sunflower'],
      ['owl', '🦉', 'Owl charm'],
      ['honey', '🍯', 'Honey pot'],
      ['orb', '🔮', 'Fairy orb']
    ]
  },

  playground: {
    name: 'Playground',
    emoji: '🛝',
    xp: 80,
    ox: 0,
    oz: 400,
    rad: 29,
    weather: null,
    items: [
      ['balloon', '🎈', 'Balloon'],
      ['kite', '🪁', 'Kite'],
      ['soccer', '⚽', 'Soccer ball'],
      ['chalk', '🎨', 'Paint set'],
      ['teddy', '🧸', 'Lost teddy'],
      ['ticket', '🎟️', 'Golden ticket'],
      ['medal', '🏅', 'Medal'],
      ['puzzle', '🧩', 'Puzzle piece']
    ]
  },

  snowland: {
    name: 'Snowland',
    emoji: '❄️',
    xp: 140,
    ox: 0,
    oz: -400,
    rad: 29,
    weather: 'snow',
    items: [
      ['flake', '❄️', 'Snowflake'],
      ['scarf', '🧣', 'Lost scarf'],
      ['candy', '🍭', 'Candy'],
      ['mitten', '🧤', 'Mitten'],
      ['snowman', '⛄', 'Tiny snowman'],
      ['crystal', '💎', 'Ice crystal'],
      ['bell', '🔔', 'Silver bell'],
      ['gift', '🎁', 'Hidden gift']
    ]
  },

  city: {
    name: 'Vale City',
    emoji: '🌆',
    xp: 0,
    ox: 800,
    oz: 0,
    rad: 78,
    weather: null,
    items: [
      ['ticket', '🎟️', 'City pass'],
      ['coffee', '☕', 'Cafe token'],
      ['star', '⭐', 'Golden star'],
      ['flower', '🌷', 'City flower'],
      ['gem', '💎', 'Lost gem'],
      ['key', '🔑', 'Old key'],
      ['crown', '👑', 'Tiny crown'],
      ['trophy', '🏆', 'City trophy']
    ]
  }
};

function disc(g, r, color, y) {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(r, 48),
    new THREE.MeshStandardMaterial({
      color,
      roughness: 1
    })
  );

  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.receiveShadow = true;
  g.add(m);
}

function scatter(r, n, rmin, rmax, fn, avoid = []) {
  let k = 0;

  for (let t = 0; t < n * 20 && k < n; t++) {
    const a = r() * 6.283;
    const d = rmin + r() * (rmax - rmin);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;

    if (
      avoid.some(
        ([ax, az, ar]) =>
          Math.hypot(x - ax, z - az) < ar
      )
    ) {
      continue;
    }

    fn(x, z);
    k++;
  }
}

// Map builders
const B = {
  city(b, g, r) {
    return buildCity(b, g, r);
  },

  beach(b, g, r) {
    disc(g, 160, 0x2a8fc7, -0.45);
    disc(g, 35, 0x7fe0e8, -0.3);
    disc(g, 29.5, 0xeed9a0, 0);

    const foam = new THREE.Mesh(
      new THREE.RingGeometry(29.2, 30.4, 48),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.6
      })
    );

    foam.rotation.x = -Math.PI / 2;
    foam.position.y = 0.02;
    g.add(foam);

    const clear = [[0, 4, 6]];

    scatter(r, 11, 8, 26, (x, z) => {
      b.cyl(
        0.16, 2.6, 0x8b5a2b,
        x, 0, z,
        { r2: 0.11, solid: true }
      );

      for (let i = 0; i < 6; i++) {
        const a = i * 1.047;

        b.ball(
          0.5,
          0x2f9e55,
          x + Math.cos(a) * 0.7,
          2.7,
          z + Math.sin(a) * 0.7,
          { s: [1.6, 0.25, 0.7], ry: -a }
        );
      }

      b.ball(0.2, 0x6b4a2f, x, 2.55, z);
    }, clear);

    scatter(r, 7, 6, 26, (x, z) =>
      b.ball(
        0.9, 0x8e8e9a,
        x, 0.35, z,
        { s: [1.4, 0.8, 1.1], solid: true }
      ),
      clear
    );

    scatter(r, 4, 5, 24, (x, z) => {
      b.cyl(0.04, 1.7, 0xffffff, x, 0, z);

      b.cone(
        1.0,
        0.45,
        [0xe84a5f, 0xffd23f, 0x4aa3e8, 0xff8fc7][
          Math.floor(r() * 4)
        ],
        x, 1.5, z,
        { seg: 8 }
      );

      b.flat(1.6, 0.9, 0xffffff, x + 1.2, z + 0.5, 0.025);
    }, clear);

    scatter(r, 3, 5, 22, (x, z) => {
      b.box(0.9, 0.5, 0.9, 0xd9bf84, x, 0, z, { solid: true });
      b.cone(0.28, 0.4, 0xe84a5f, x, 0.5, z);
      b.box(0.3, 0.35, 0.3, 0xd9bf84, x + 0.7, 0, z + 0.3);
    }, clear);

    return {
      spawn: [0, 3],
      toys: [
        { kind: 'ball', color: 0xff6b6b, x: 3, z: 3 },
        { kind: 'ball', color: 0x4aa3e8, x: -3, z: 5 },
        { kind: 'minball', color: 0xffd23f, x: 1, z: 6 },
        { kind: 'minball', color: 0x6bd6a8, x: -1, z: 7 },
        { kind: 'minball', color: 0xff8fc7, x: 2, z: 8 }
      ]
    };
  },

  forest(b, g, r) {
    disc(g, 160, 0x244f2e, -0.45);
    disc(g, 31, 0x2f6b3a, 0);

    const clear = [[0, 0, 6]];
    const streamZ = (x) =>
      10 + Math.sin(((x + 15) / 3.2) * 0.7) * 2;

    for (let i = 0; i < 10; i++) {
      b.flat(
        3.4, 1.8, 0x4aa3e8,
        -15 + i * 3.2,
        streamZ(-15 + i * 3.2),
        0.03
      );
    }

    scatter(r, 48, 4, 28, (x, z) => {
      if (Math.abs(z - streamZ(x)) < 2.4) return;

      b.cyl(0.2, 1.3, 0x6b4a2f, x, 0, z, { solid: true });
      b.cone(1.5, 2.2, 0x2d6b3a, x, 1.1, z);
      b.cone(1.15, 1.9, 0x347a43, x, 2.3, z);
      b.cone(0.8, 1.6, 0x3d8a4c, x, 3.4, z);
    }, clear);

    scatter(r, 5, 5, 26, (x, z) =>
      b.box(2.4, 0.7, 0.7, 0x6b4a2f, x, 0, z, { solid: true }),
      clear
    );

    scatter(r, 16, 4, 27, (x, z) => {
      b.cyl(0.07, 0.25, 0xf4ecd8, x, 0, z);
      b.ball(0.2, 0xe84a5f, x, 0.28, z, {
        s: [1, 0.6, 1]
      });
    }, clear);

    scatter(r, 6, 5, 26, (x, z) =>
      b.ball(0.8, 0x7d8a7a, x, 0.3, z, {
        s: [1.3, 0.8, 1.1],
        solid: true
      }),
      clear
    );

    scatter(r, 30, 3, 27, (x, z) =>
      b.flat(
        0.5, 0.5,
        [0xc8a2ff, 0xffd166, 0xff8fb1][Math.floor(r() * 3)],
        x, z, 0.03
      ),
      clear
    );

    return {
      spawn: [0, 0],
      toys: [
        { kind: 'teddy', color: 0xb8793f, x: 2, z: 2 },
        { kind: 'ball', color: 0x6bd6a8, x: -2, z: 3 },
        { kind: 'ball', color: 0xff6b6b, x: 3, z: -2 }
      ]
    };
  },

  playground(b, g, r) {
    disc(g, 160, 0x6cc060, -0.45);
    disc(g, 31, 0x86d36e, 0);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(14, 16.5, 48),
      new THREE.MeshStandardMaterial({
        color: 0xe0765a,
        roughness: 1
      })
    );

    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    ring.receiveShadow = true;
    g.add(ring);

    // Swings
    {
      const x = -9, z = -6;

      b.box(0.2, 2.6, 0.2, 0xe84a5f, x - 1.8, 0, z, { solid: true });
      b.box(0.2, 2.6, 0.2, 0xe84a5f, x + 1.8, 0, z, { solid: true });
      b.box(3.8, 0.2, 0.2, 0xe84a5f, x, 2.6, z);

      for (const dx of [-0.8, 0.8]) {
        b.box(0.04, 1.9, 0.04, 0x666666, x + dx, 0.7, z);
        b.box(0.5, 0.08, 0.3, 0xffd23f, x + dx, 0.62, z);
      }
    }

    // Slide
    {
      const x = 8, z = -7;

      b.box(1.2, 0.1, 1.2, 0x4aa3e8, x, 1.4, z);
      b.solid(x, z, 1.4, 1.4);

      for (const [dx, dz] of [
        [-0.55, -0.55],
        [0.55, -0.55],
        [-0.55, 0.55],
        [0.55, 0.55]
      ]) {
        b.box(0.12, 1.4, 0.12, 0xffd23f, x + dx, 0, z + dz);
      }

      b.box(0.7, 1.5, 0.06, 0xffd23f, x, 0, z + 0.75);
      b.box(0.8, 0.06, 2.6, 0xff8fb1, x, 0.75, z - 1.9, { rx: -0.52 });
      b.solid(x, z - 1.9, 0.9, 2.3);
    }

    // Seesaw
    {
      const x = 10, z = 5;

      b.cone(0.5, 0.6, 0x888888, x, 0, z);
      b.box(3, 0.12, 0.4, 0xffd23f, x, 0.6, z, { rz: 0.18 });
      b.solid(x, z, 1, 1);
    }

    // Merry-go-round
    {
      const x = -9, z = 7;

      b.cyl(1.5, 0.2, 0xff8fb1, x, 0.15, z, { seg: 16 });
      b.cyl(0.1, 1.2, 0x888888, x, 0.3, z);
      b.solid(x, z, 3, 3);
    }

    // Climbing frame
    {
      const x = 2, z = -13;

      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          b.box(0.12, 2, 0.12, 0x4aa3e8, x + i * 0.9, 0, z + j * 0.9, { solid: true });
        }
      }

      for (let j = 0; j < 3; j++) {
        b.box(1.9, 0.08, 0.08, 0xffd23f, x + 0.9, 1.0, z + j * 0.9);
        b.box(1.9, 0.08, 0.08, 0xffd23f, x + 0.9, 1.9, z + j * 0.9);
      }
    }

    // Sandbox
    {
      const x = -3, z = 11;

      b.box(3.2, 0.25, 0.2, 0x9b6b43, x, 0, z - 1.5);
      b.box(3.2, 0.25, 0.2, 0x9b6b43, x, 0, z + 1.5);
      b.box(0.2, 0.25, 3.2, 0x9b6b43, x - 1.5, 0, z);
      b.box(0.2, 0.25, 3.2, 0x9b6b43, x + 1.5, 0, z);
      b.flat(3, 3, 0xe8d49a, x, z, 0.05);
    }

    scatter(r, 9, 20, 27, (x, z) => {
      b.cyl(0.25, 1.4, 0x8b5a2b, x, 0, z, { solid: true });
      b.ball(1.3, 0x3fb859, x, 2.0, z);
    });

    return {
      spawn: [0, 3],
      toys: [
        { kind: 'ball', color: 0x4aa3e8, x: 2, z: 4 },
        { kind: 'ball', color: 0xff6b6b, x: -2, z: 5 },
        { kind: 'minball', color: 0xffd23f, x: 0, z: 6 },
        { kind: 'car', color: 0xffd23f, x: 4, z: 2 },
        { kind: 'teddy', color: 0xe8b4c8, x: -4, z: 3 },
        { kind: 'block', color: 0xe84a5f, x: 1, z: 7 },
        { kind: 'block', color: 0x4aa3e8, x: 1.6, z: 7 },
        { kind: 'block', color: 0xffd23f, x: 1.3, z: 7.5 }
      ]
    };
  },

  snowland(b, g, r) {
    disc(g, 160, 0xdfe9f7, -0.45);
    disc(g, 31, 0xf1f6ff, 0);

    const clear = [
      [0, 0, 6],
      [12, 6, 7],
      [-10, -11, 5]
    ];

    // Frozen pond
    b.flat(10, 8, 0xdff3ff, 12, 6, 0.02);
    b.flat(9, 7, 0x9fe3ff, 12, 6, 0.03);

    // Snow hills
    scatter(r, 7, 8, 27, (x, z) =>
      b.ball(1.6, 0xffffff, x, 0, z, {
        s: [1.4, 0.5, 1.4],
        solid: true
      }),
      clear
    );

    // Snowy pines
    scatter(r, 34, 5, 28, (x, z) => {
      b.cyl(0.2, 1.2, 0x6b4a2f, x, 0, z, { solid: true });
      b.cone(1.4, 2.0, 0x2d6b4f, x, 1.0, z);
      b.cone(1.0, 1.7, 0x347a5a, x, 2.1, z);
      b.cone(0.65, 1.4, 0x3d8a65, x, 3.1, z);
      b.cone(0.5, 0.5, 0xffffff, x, 3.9, z);
    }, clear);

    // Snowmen
    scatter(r, 3, 4, 20, (x, z) => {
      b.ball(0.55, 0xffffff, x, 0.5, z, { solid: true });
      b.ball(0.4, 0xffffff, x, 1.3, z);
      b.ball(0.28, 0xffffff, x, 1.85, z);

      b.ball(0.04, 0x222222, x - 0.1, 1.92, z + 0.25);
      b.ball(0.04, 0x222222, x + 0.1, 1.92, z + 0.25);

      b.cone(0.05, 0.3, 0xf08a2c, x, 1.82, z + 0.4, {
        rx: Math.PI / 2
      });

      b.box(0.5, 0.08, 0.5, 0xe84a5f, x, 1.55, z);
      b.cyl(0.2, 0.3, 0x222222, x, 2.05, z);
    }, clear);

    // Igloo
    b.ball(2.4, 0xf6faff, -10, 0, -11, {
      s: [1, 0.85, 1],
      solid: true
    });

    b.box(1.2, 1.3, 1.0, 0x2b3a55, -10, 0, -9.2);

    // Presents
    scatter(r, 5, 4, 22, (x, z) => {
      b.box(
        0.55, 0.5, 0.55,
        [0xe84a5f, 0x4aa3e8, 0xffd23f][Math.floor(r() * 3)],
        x, 0, z,
        { solid: true }
      );

      b.box(0.58, 0.1, 0.1, 0xffffff, x, 0.5, z);
    }, clear);

    return {
      spawn: [0, 3],
      toys: [
        { kind: 'snowball', x: 2, z: 4 },
        { kind: 'snowball', x: -2, z: 5 },
        { kind: 'snowball', x: 1, z: 7 },
        { kind: 'snowball', x: -3, z: 7 },
        { kind: 'snowball', x: 4, z: 5 },
        { kind: 'snowball', x: 0, z: 9 },
        { kind: 'sled', color: 0xe84a5f, x: 3, z: 2 },
        { kind: 'teddy', color: 0xb8793f, x: -4, z: 3 }
      ]
    };
  }
};

// Create and cache maps
export function createMaps(scene) {
  const built = {};

  function get(id) {
    if (built[id]) return built[id];

    const def = MAPS[id];

    if (!def || !B[id]) {
      console.warn('Unknown map:', id);
      return null;
    }

    const b = createBuilder(def.ox, def.oz);
    const g = new THREE.Group();

    g.position.set(def.ox, 0, def.oz);

    const meta = B[id](b, g, rng(id.length * 977 + 13));

    b.finish(g);
    scene.add(g);

    built[id] = {
      id,
      def,
      group: g,
      colliders: b.colliders,
      cx: def.ox,
      cz: def.oz,
      rad: def.rad,

      resolve: makeResolver(
        b.colliders,
        def.ox,
        def.oz,
        def.rad - 0.4
      ),

      spawn: [
        meta.spawn[0] + def.ox,
        meta.spawn[1] + def.oz
      ],

      entrances: (meta.entrances || []).map((e) => ({
        ...e,
        x: e.x + def.ox,
        z: e.z + def.oz
      })),

      toys: meta.toys.map((t) => ({
        ...t,
        x: t.x + def.ox,
        z: t.z + def.oz
      }))
    };

    return built[id];
  }

  return { get };
}

// ---- Collectibles (emoji sprites that bob; walk into them to collect) ----

const texCache = new Map();

function emojiTex(e) {
  if (texCache.has(e)) return texCache.get(e);

  const c = document.createElement('canvas');
  c.width = c.height = 128;

  const g = c.getContext('2d');

  g.font = '96px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(e, 64, 70);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;

  texCache.set(e, t);

  return t;
}

export function createItems(scene, particles) {
  let list = [];
  let spark = 0;

  function clear() {
    for (const o of list) {
      scene.remove(o.s);
    }

    list = [];
  }

  function load(map, round, defs) {
    clear();

    const r = rng(round.seed);

    const spots = defs.map((d, i) =>
      (i >= 5 &&
        hiddenSpot(
          map.colliders,
          map.cx,
          map.cz,
          r,
          map.rad - 2
        )
      ) ||
      randomSpot(
        map.colliders,
        map.cx,
        map.cz,
        4,
        map.rad - 3,
        r
      )
    );

    defs.forEach((d, i) => {
      if (round.found.includes(i)) return;

      const hidden = i >= 5;

      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: emojiTex(d[1]),
          transparent: true,
          opacity: hidden ? 0.85 : 1
        })
      );

      s.scale.setScalar(hidden ? 0.45 : 0.6);
      s.position.set(spots[i][0], 0.6, spots[i][1]);

      scene.add(s);

      list.push({
        i,
        s,
        x: spots[i][0],
        z: spots[i][1],
        hidden
      });
    });
  }

  function update(dt, t, baby, onFound) {
    spark -= dt;

    const doSpark = spark <= 0;

    if (doSpark) {
      spark = 1.3;
    }

    for (let k = list.length - 1; k >= 0; k--) {
      const o = list[k];

      o.s.position.y = 0.6 + Math.sin(t * 2 + o.i) * 0.08;

      const d = Math.hypot(
        o.x - baby.x,
        o.z - baby.z
      );

      if (d < 0.8) {
        scene.remove(o.s);
        list.splice(k, 1);
        onFound(o.i);
        continue;
      }

      if (doSpark && d < 16) {
        particles.burst(
          o.x,
          0.6,
          o.z,
          o.hidden ? 4 : 2,
          {
            speed: 0.3,
            color: o.hidden
              ? [1, 0.9, 0.4]
              : [0.6, 0.9, 1],
            up: 0.5,
            gravity: 0,
            life: 1
          }
        );
      }
    }
  }

  function nearest(p) {
    let best = null;
    let bd = 1e9;

    for (const o of list) {
      const d = Math.hypot(
        o.x - p.x,
        o.z - p.z
      );

      if (d < bd) {
        bd = d;
        best = o;
      }
    }

    return best ? [best.x, best.z] : null;
  }

  return {
    load,
    update,
    clear,
    nearest
  };
}
