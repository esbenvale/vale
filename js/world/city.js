import * as THREE from 'three';

function building(b, x, z, w, d, h, wall, roof, sign) {
  const front = z + d / 2;
  const doorW = 2.2;
  const sideW = (w - doorW) / 2;

  // Main structure: front wall is split to leave a real entrance gap.
  b.box(w, h, 0.45, wall, x, 0, z - d / 2, { solid: true });
  b.box(0.45, h, d, wall, x - w / 2, 0, z, { solid: true });
  b.box(0.45, h, d, wall, x + w / 2, 0, z, { solid: true });
  b.box(w, h, 0.45, wall, x, 0, z + d / 2, { solid: true });
  b.box(sideW, h, 0.45, wall, x - (doorW + sideW) / 2, 0, front, { solid: true });
  b.box(sideW, h, 0.45, wall, x + (doorW + sideW) / 2, 0, front, { solid: true });

  // Roof and architectural trim.
  b.box(w + 0.8, 0.55, d + 0.8, roof, x, h, z);
  b.box(w + 0.5, 0.25, 0.5, 0xf2e7d5, x, h - 0.15, front);

  // Entrance frame, door and glowing marker.
  b.box(0.16, 2.5, 0.2, 0xf4d7a1, x - 1.2, 0, front + 0.22);
  b.box(0.16, 2.5, 0.2, 0xf4d7a1, x + 1.2, 0, front + 0.22);
  b.box(2.4, 0.16, 0.2, 0xf4d7a1, x, 2.35, front + 0.22);
  b.box(1.8, 2.1, 0.12, 0x493b58, x, 0, front + 0.28);

  // Shopfront windows.
  for (const side of [-1, 1]) {
    b.box(2.4, 1.7, 0.12, 0x8ed8e8, x + side * (w * 0.29), 1.35, front + 0.27);
    b.box(2.55, 0.12, 0.2, 0xffe5a8, x + side * (w * 0.29), 2.25, front + 0.3);
  }

  // Signboard.
  b.box(Math.min(w - 1, 7), 1.0, 0.22, sign, x, h - 0.9, front + 0.38);
  b.box(0.12, 0.7, 0.12, 0x493b58, x - 2.4, h - 1.8, front + 0.35);
  b.box(0.12, 0.7, 0.12, 0x493b58, x + 2.4, h - 1.8, front + 0.35);

  // Entrance marker visible from a distance.
  b.cyl(0.12, 1.8, 0xffd36b, x, 0, front + 2.2);
  b.ball(0.42, 0xffd36b, x, 2.0, front + 2.2);
  b.ball(0.23, 0xffffff, x, 2.0, front + 2.2);

  return { x, z: front + 3.0, name: sign };
}

export function buildCity(b, g, r) {
  const asphalt = 0x34394c;
  const pavement = 0xb9b6c7;
  const cream = 0xf4e6cf;

  // City ground and connected road network.
  b.flat(132, 132, 0x91a98c, 0, 0, 0.005);
  b.flat(14, 120, asphalt, 0, 0, 0.025);
  b.flat(120, 14, asphalt, 0, 0, 0.03);

  // Sidewalks along both main roads.
  for (const x of [-9, 9]) b.flat(3, 120, pavement, x, 0, 0.045);
  for (const z of [-9, 9]) b.flat(120, 3, pavement, 0, z, 0.05);

  // Road centre dashes.
  for (let z = -55; z <= 55; z += 8) b.flat(0.35, 3.2, 0xf7e6a6, 0, z, 0.06);
  for (let x = -55; x <= 55; x += 8) b.flat(3.2, 0.35, 0xf7e6a6, x, 0, 0.065);

  // Crosswalks at the central intersection.
  for (let i = -3; i <= 3; i++) {
    b.flat(1.1, 5.5, 0xffffff, i * 1.65, -8.5, 0.075);
    b.flat(1.1, 5.5, 0xffffff, i * 1.65, 8.5, 0.075);
    b.flat(5.5, 1.1, 0xffffff, -8.5, i * 1.65, 0.08);
    b.flat(5.5, 1.1, 0xffffff, 8.5, i * 1.65, 0.08);
  }

  // Central plaza.
  b.flat(20, 20, 0xd8c9bb, 0, 0, 0.09);
  b.cyl(2.5, 0.35, 0x8bd5d0, 0, 0.1, 0, { seg: 24 });
  b.cyl(1.6, 0.2, 0x4aa3e8, 0, 0.4, 0, { seg: 24 });
  b.ball(0.35, 0xffffff, 0, 1.1, 0);
  for (const [x, z] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) {
    b.cyl(0.12, 2.2, 0x6b4a2f, x, 0, z);
    b.ball(1.2, 0x59ad73, x, 2.1, z, { s: [1, 1.1, 1] });
  }

  // Distinct city destinations.
  const entrances = [
    { ...building(b, -25, -24, 15, 12, 9, 0xf0c7a5, 0x9b6b83, 0xff8c78), id: 'penthouse', label: 'VALE RESIDENCES', kind: 'home' },
    { ...building(b, 25, -24, 13, 11, 7, 0xffe1a8, 0xe58b65, 0xffc84d), id: 'shop', label: 'STARLIGHT SHOP', kind: 'shop' },
    { ...building(b, -25, 25, 14, 12, 8, 0xb8d9e8, 0x6689b7, 0x4aa3e8), id: 'cafe', label: 'CLOUD NINE CAFE', kind: 'cafe' },
    { ...building(b, 25, 25, 15, 12, 8, 0xd2c4ef, 0x8874bd, 0xa58be8), id: 'arcade', label: 'PIXEL ARCADE', kind: 'arcade' },
    { ...building(b, -49, 0, 12, 10, 7, 0xb9dfbd, 0x6a9c75, 0x69b77b), id: 'garden', label: 'BOTANICAL HOUSE', kind: 'garden' },
    { ...building(b, 49, 0, 12, 10, 7, 0xf2d5e6, 0xb77e9e, 0xe88bb8), id: 'transit', label: 'CITY TRANSIT', kind: 'transit' },
  ];

  // Small park and pond in the south district.
  b.flat(27, 20, 0x78b77b, 0, 48, 0.08);
  b.flat(9, 6, 0x7ccfe0, 0, 48, 0.11);
  for (let i = 0; i < 9; i++) {
    const x = -11 + r() * 22, z = 40 + r() * 16;
    b.cyl(0.18, 1.8, 0x79543a, x, 0, z);
    b.ball(1.1, 0x3d9860, x, 2.0, z, { s: [1, 1.2, 1] });
  }

  // Street lamps.
  for (let i = -5; i <= 5; i++) {
    for (const x of [-12, 12]) {
      const z = i * 10;
      b.cyl(0.09, 3.2, 0x4d5062, x, 0, z);
      b.box(1.0, 0.12, 0.35, 0xffe7a8, x + 0.35, 3.0, z);
    }
    for (const z of [-12, 12]) {
      const x = i * 10;
      b.cyl(0.09, 3.2, 0x4d5062, x, 0, z);
      b.box(0.35, 0.12, 1.0, 0xffe7a8, x, 3.0, z + 0.35);
    }
  }

  // Decorative flower beds around the plaza.
  for (let i = 0; i < 24; i++) {
    const a = r() * Math.PI * 2, d = 14 + r() * 5;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    b.ball(0.22, [0xff8fb1, 0xffd166, 0xc8a2ff][Math.floor(r() * 3)], x, 0.22, z);
  }

  return {
    spawn: [0, 17],
    entrances,
    toys: [
      { kind: 'ball', color: 0xff6b6b, x: -3, z: 19 },
      { kind: 'ball', color: 0x4aa3e8, x: 3, z: 19 },
      { kind: 'teddy', color: 0xd6a46f, x: 5, z: 15 },
    ],
  };
}³
