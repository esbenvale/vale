
import * as THREE from 'three';

// VALE CITY — architectural environment
// Preserve the existing builder API and connected-world metadata.

const MAT = {
  glass: 0x83aeb8,
  glassDark: 0x405963,
  trim: 0xe8dfd0,
  stone: 0xc9bba7,
  dark: 0x394650,
  metal: 0x46545b,
  road: 0x343b42,
  pavement: 0xbeb9ae,
  grass: 0x789477
};

function tree(b, x, z, s = 1, color = 0x63876a) {
  b.cyl(0.19 * s, 2.1 * s, 0x75543d, x, 0, z);
  b.ball(1.05 * s, color, x, 2.05 * s, z);
  b.ball(0.78 * s, color, x - 0.55 * s, 2.0 * s, z + 0.1);
  b.ball(0.78 * s, color, x + 0.55 * s, 2.1 * s, z - 0.1);
  b.ball(0.65 * s, 0x779b75, x, 2.65 * s, z);
}

function streetLamp(b, x, z, horizontal = true) {
  b.cyl(0.075, 3.8, MAT.metal, x, 0, z);
  if (horizontal) {
    b.box(1.05, 0.1, 0.13, MAT.metal, x + 0.4, 3.65, z);
    b.box(0.42, 0.16, 0.42, 0xffe5b0, x + 0.78, 3.55, z);
  } else {
    b.box(0.13, 0.1, 1.05, MAT.metal, x, 3.65, z + 0.4);
    b.box(0.42, 0.16, 0.42, 0xffe5b0, x, 3.55, z + 0.78);
  }
}

function building(b, x, z, w, d, h, wall, roof, accent, style = 0) {
  const front = z + d / 2;
  const doorW = 2.2;
  const sideW = (w - doorW) / 2;
  const floors = Math.max(2, Math.floor(h / 3.1));

  // Structural shell.
  b.box(w, h, 0.5, wall, x, 0, z - d / 2, { solid: true });
  b.box(0.5, h, d, wall, x - w / 2, 0, z, { solid: true });
  b.box(0.5, h, d, wall, x + w / 2, 0, z, { solid: true });
  b.box(w, h, 0.5, wall, x, 0, z + d / 2, { solid: true });

  b.box(sideW, h, 0.5, wall,
    x - (doorW + sideW) / 2, 0, front, { solid: true });
  b.box(sideW, h, 0.5, wall,
    x + (doorW + sideW) / 2, 0, front, { solid: true });

  // Foundation and architectural cornices.
  b.box(w + 0.6, 0.38, d + 0.6, MAT.dark, x, 0, z);
  b.box(w + 0.7, 0.24, d + 0.7, MAT.trim, x, h - 0.25, z);

  // Vertical facade piers.
  for (const side of [-1, 1]) {
    b.box(0.28, h - 0.5, 0.2, MAT.trim,
      x + side * (w / 2 - 0.55), 0.25, front + 0.3);
  }

  // Repeated windows, frames, sills and mullions.
  const count = Math.max(2, Math.floor(w / 3.3));
  const spacing = (w - 2.1) / count;

  for (let floor = 0; floor < floors; floor++) {
    const wy = 1.15 + floor * ((h - 1.8) / floors);
    if (wy + 1.3 > h - 0.4) continue;

    for (let i = 0; i < count; i++) {
      const wx = x - w / 2 + 1.05 + spacing * (i + 0.5);
      const ww = Math.min(1.6, spacing * 0.65);

      b.box(ww + 0.2, 1.55, 0.16, MAT.trim,
        wx, wy, front + 0.29);

      b.box(ww, 1.32, 0.08,
        style % 2 ? 0x7899a4 : MAT.glass,
        wx, wy + 0.1, front + 0.39);

      b.box(0.065, 1.32, 0.06, MAT.glassDark,
        wx, wy + 0.1, front + 0.44);

      b.box(ww, 0.065, 0.06, MAT.glassDark,
        wx, wy + 0.75, front + 0.44);

      b.box(ww + 0.3, 0.13, 0.22, accent,
        wx, wy - 0.1, front + 0.42);
    }
  }

  // Ground-floor entrance and storefront.
  b.box(doorW + 0.5, 2.8, 0.22, MAT.dark,
    x, 0.15, front + 0.34);

  b.box(doorW - 0.3, 2.45, 0.1, 0x536a72,
    x, 0.18, front + 0.48);

  b.box(0.12, 2.35, 0.1, MAT.trim,
    x - 0.95, 0.2, front + 0.56);

  b.box(0.12, 2.35, 0.1, MAT.trim,
    x + 0.95, 0.2, front + 0.56);

  b.box(doorW + 0.9, 0.18, 1.0, accent,
    x, 2.75, front + 0.65);

  // Display windows.
  for (const side of [-1, 1]) {
    const wx = x + side * (w * 0.29);
    b.box(2.35, 1.75, 0.14, MAT.trim,
      wx, 1.35, front + 0.3);

    b.box(2.15, 1.5, 0.08, MAT.glass,
      wx, 1.42, front + 0.4);

    b.box(0.07, 1.5, 0.06, MAT.glassDark,
      wx, 1.42, front + 0.45);
  }

  // Layered roofline and parapet.
  b.box(w + 1.1, 0.4, d + 1.1, roof, x, h, z);
  b.box(w + 0.5, 0.22, 0.35, MAT.trim,
    x, h + 0.35, front);

  b.box(w + 0.5, 0.22, 0.35, MAT.trim,
    x, h + 0.35, z - d / 2);

  if (style % 2 === 0) {
    b.box(w * 0.3, 0.7, d * 0.3, MAT.dark,
      x + w * 0.2, h + 0.35, z - d * 0.12);
  } else {
    b.cyl(0.16, 1.2, accent, x, h + 0.35, z);
  }

  // Signboard.
  b.box(Math.min(w - 1.5, 7.5), 0.8, 0.2,
    MAT.dark, x, 3.25, front + 0.62);

  b.box(Math.min(w - 2, 7), 0.1, 0.08,
    accent, x, 3.2, front + 0.75);

  // Balconies on larger buildings.
  if (h >= 8) {
    for (const side of [-1, 1]) {
      const bx = x + side * w * 0.27;

      b.box(2, 0.12, 0.7, roof,
        bx, 4, front + 0.72);

      b.box(2, 0.55, 0.08, MAT.trim,
        bx, 4.1, front + 1.02);

      for (let i = -2; i <= 2; i++) {
        b.box(0.06, 0.5, 0.06, MAT.dark,
          bx + i * 0.42, 4.15, front + 1.02);
      }
    }
  }

  return {
    x,
    z: front + 3.2,
    name: accent
  };
}

export function buildCity(b, g, r) {
  const asphalt = MAT.road;
  const pavement = MAT.pavement;
  const stone = 0xe1d9cb;

  // Large ground plane and connected roads.
  b.flat(132, 132, MAT.grass, 0, 0, 0.005);
  b.flat(15, 126, asphalt, 0, 0, 0.025);
  b.flat(126, 15, asphalt, 0, 0, 0.03);

  // Sidewalks and raised kerbs.
  for (const x of [-8.2, 8.2]) {
    b.flat(2.6, 126, pavement, x, 0, 0.045);
    b.box(0.16, 0.16, 126, stone,
      x + (x < 0 ? -1.35 : 1.35), 0.04, 0);
  }

  for (const z of [-8.2, 8.2]) {
    b.flat(126, 2.6, pavement, 0, z, 0.05);
    b.box(126, 0.16, 0.16, stone,
      0, 0.04, z + (z < 0 ? -1.35 : 1.35));
  }

  // Road markings.
  for (let z = -58; z <= 58; z += 8) {
    b.flat(0.16, 3.1, 0xe8dfc9, 0, z, 0.06);
  }

  for (let x = -58; x <= 58; x += 8) {
    b.flat(3.1, 0.16, 0xe8dfc9, x, 0, 0.065);
  }

  // Crosswalks.
  for (let i = -3; i <= 3; i++) {
    b.flat(0.95, 5.4, 0xf5f1e8,
      i * 1.65, -8, 0.075);

    b.flat(0.95, 5.4, 0xf5f1e8,
      i * 1.65, 8, 0.075);

    b.flat(5.4, 0.95, 0xf5f1e8,
      -8, i * 1.65, 0.08);

    b.flat(5.4, 0.95, 0xf5f1e8,
      8, i * 1.65, 0.08);
  }

  // Central plaza and tiered fountain.
  b.flat(22, 22, stone, 0, 0, 0.09);
  b.box(7.2, 0.28, 7.2, 0x9dabb0, 0, 0.08, 0);
  b.cyl(2.8, 0.35, 0x8eaaa8, 0, 0.25, 0, { seg: 32 });
  b.cyl(2.15, 0.2, 0x5d9ea5, 0, 0.52, 0, { seg: 32 });
  b.cyl(0.38, 1.35, 0x8eaaa8, 0, 0.62, 0);
  b.ball(0.3, 0xe8f4ee, 0, 1.55, 0);

  // Plaza trees and seating.
  for (const [x, z] of [
    [-8, -8], [8, -8], [-8, 8], [8, 8]
  ]) {
    b.box(2.8, 0.2, 0.9, 0x826d58, x, 0.1, z);
    tree(b, x + (x < 0 ? -1.4 : 1.4), z, 0.8);
  }

  // Destinations. IDs and labels remain unchanged.
  const entrances = [
    {
      ...building(b, -25, -24, 15, 12, 10,
        0xd8c5ae, 0x566b80, 0xc69b72, 0),
      id: 'penthouse',
      label: 'VALE RESIDENCES',
      kind: 'home'
    },
    {
      ...building(b, 25, -24, 13, 11, 7,
        0xe4c99e, 0x596d77, 0xd39a55, 1),
      id: 'shop',
      label: 'STARLIGHT SHOP',
      kind: 'shop'
    },
    {
      ...building(b, -25, 25, 14, 12, 8,
        0xc5d5d3, 0x637e83, 0x6c9e9c, 2),
      id: 'cafe',
      label: 'CLOUD NINE CAFE',
      kind: 'cafe'
    },
    {
      ...building(b, 25, 25, 15, 12, 8,
        0xd2c8dc, 0x6c637e, 0x9c86b2, 3),
      id: 'arcade',
      label: 'PIXEL ARCADE',
      kind: 'arcade'
    },
    {
      ...building(b, -49, 0, 12, 10, 7,
        0xc8d3bd, 0x637b62, 0x83a16f, 4),
      id: 'garden',
      label: 'BOTANICAL HOUSE',
      kind: 'garden'
    },
    {
      ...building(b, 49, 0, 12, 10, 7,
        0xd8c7c1, 0x806b69, 0xb68a7b, 5),
      id: 'transit',
      label: 'CITY TRANSIT',
      kind: 'transit'
    }
  ];

  // Public park and pond.
  b.flat(31, 23, 0x789d75, 0, 48, 0.08);
  b.flat(11, 7, 0x78bdc2, 0, 48, 0.11);

  b.flat(13, 0.35, stone, 0, 44.2, 0.13);
  b.flat(13, 0.35, stone, 0, 51.8, 0.13);

  for (let i = 0; i < 8; i++) {
    const x = -12 + r() * 24;
    const z = 39 + r() * 18;
    tree(b, x, z, 0.65 + r() * 0.25);
  }

  // Park benches.
  for (const x of [-7, 7]) {
    b.box(3.2, 0.18, 0.55, 0x80644e, x, 0.65, 56);
    b.box(3.2, 0.5, 0.18, 0x80644e, x, 0.9, 56.2);

    for (const dx of [-1.2, 1.2]) {
      b.box(0.16, 0.62, 0.16, MAT.metal,
        x + dx, 0.05, 56);
    }
  }

  // Street trees and lighting.
  for (let i = -5; i <= 5; i++) {
    const p = i * 10;

    if (Math.abs(p) > 15) {
      tree(b, -12.3, p, 0.72);
      tree(b, 12.3, p, 0.72);

      streetLamp(b, -9.8, p + 4);
      streetLamp(b, 9.8, p + 4, false);
    }
  }

  // Street bins.
  for (const [x, z] of [
    [-10, -11], [10, -11], [-10, 11], [10, 11]
  ]) {
    b.box(0.7, 0.9, 0.7, 0x657b7a, x, 0, z);
    b.box(0.76, 0.12, 0.76, MAT.dark, x, 0.9, z);
  }

  // Landscaped planting beds.
  for (const [x, z] of [
    [-39, -18], [39, -18],
    [-39, 18], [39, 18],
    [-18, 39], [18, 39]
  ]) {
    b.box(5.2, 0.32, 2.4, 0x9b927e, x, 0.08, z);

    for (let i = 0; i < 5; i++) {
      b.ball(0.34,
        [0x6c9e72, 0x829f70, 0x9eaa79][i % 3],
        x - 1.8 + i * 0.9, 0.48, z);
    }
  }

  return {
    spawn: [0, 17],
    entrances,
    toys: [
      { kind: 'ball', color: 0xff6b6b, x: -3, z: 19 },
      { kind: 'ball', color: 0x4aa3e8, x: 3, z: 19 },
      { kind: 'teddy', color: 0xd6a46f, x: 5, z: 15 }
    ]
  };
}
