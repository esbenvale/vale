// Key places (x, z)
export const SPOTS = {
  fridge: [2.3, -22.4],
  tub: [7.5, -21.8], tubIn: [7.5, -23.2],
  bedside: [-6.6, -21.6], bed: [-8.4, -22.0],
  sofa: [-8.0, -13.8], sofaSeat: [-8.0, -12.9],
  bathHub: [5.3, -20.5],
};

// Safe spots to wander to
export const WANDER = [
  [-6, -20], [0, -19.3], [5.3, -20.5], [-5.5, -15], [0, -17], [6.5, -16.5],
  [-1.8, -13], [0, -6], [-2.5, -3], [3, -4], [2.5, -7.5], [0, -9],
];

const NODES = {
  out0: [0, -10.2],
  fd: [0, -12.0], dA: [-1.8, -12.9], dB: [-1.8, -15.0], dC: [-1.8, -16.6], dD: [0, -17.0],
  dF: [1.8, -16.6], dE: [1.8, -15.0], dk: [0, -18.0],
  kH: [0, -19.3], kB: [1.7, -20.0], kF: [2.3, -22.4], kW: [-3.0, -21.0], kE: [3.0, -21.0],
  bathHub: [5.3, -20.5], tub: [7.5, -21.8], bP: [6.5, -19.0], pD: [6.5, -18.0],
  pH: [6.5, -16.5], p3: [3.0, -15.0], pC: [4.2, -15.0],
  lD: [-3.0, -15.0], lH: [-5.5, -15.0], lS0: [-5.5, -13.8], lS: [-8.0, -13.8],
  lB: [-6.5, -17.0], bD: [-6.5, -18.0], bedHub: [-6.5, -19.3], bedside: [-6.6, -21.6],
};

const EDGES = [
  ['out0', 'fd'], ['fd', 'dA'], ['dA', 'dB'], ['dB', 'dC'], ['dC', 'dD'], ['dD', 'dk'], ['dk', 'kH'],
  ['dD', 'dF'], ['dF', 'dE'], ['dE', 'p3'], ['p3', 'pC'], ['pC', 'pH'],
  ['kH', 'kB'], ['kB', 'kF'], ['kH', 'kW'], ['kH', 'kE'], ['kE', 'bathHub'],
  ['bathHub', 'tub'], ['bathHub', 'bP'], ['bP', 'pD'], ['pD', 'pH'],
  ['dB', 'lD'], ['lD', 'lH'], ['lH', 'lS0'], ['lS0', 'lS'], ['lH', 'lB'], ['lB', 'bD'],
  ['bD', 'bedHub'], ['bedHub', 'kW'], ['bedHub', 'bedside'],
];

export function createNav(home) {
  const ids = Object.keys(NODES);
  const adj = {};
  ids.forEach((i) => { adj[i] = []; });
  for (const [a, b] of EDGES) {
    const d = Math.hypot(NODES[a][0] - NODES[b][0], NODES[a][1] - NODES[b][1]);
    adj[a].push([b, d]);
    adj[b].push([a, d]);
  }

  function roomOf(x, z) {
    for (const r of home.rooms) {
      if (x >= r.x1 && x <= r.x2 && z >= r.z1 && z <= r.z2) return r.id;
    }
    return 'out';
  }

  function nearest(x, z, room) {
    let best = null, bd = 1e9;
    for (const id of ids) {
      const n = NODES[id];
      if (room && roomOf(n[0], n[1]) !== room) continue;
      const d = Math.hypot(n[0] - x, n[1] - z);
      if (d < bd) { bd = d; best = id; }
    }
    return best ?? (room ? nearest(x, z, null) : ids[0]);
  }

  function route(a, b) {
    const dist = {}, prev = {}, todo = new Set(ids);
    ids.forEach((i) => { dist[i] = Infinity; });
    dist[a] = 0;
    while (todo.size) {
      let u = null;
      for (const i of todo) if (u === null || dist[i] < dist[u]) u = i;
      if (dist[u] === Infinity) break;
      todo.delete(u);
      if (u === b) break;
      for (const [v, w] of adj[u]) {
        if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; }
      }
    }
    const out = [];
    for (let c = b; c; c = prev[c]) out.unshift(c);
    return out[0] === a ? out : [b];
  }

  // Returns a list of {x, z} waypoints ending exactly at the target.
  function path(sx, sz, tx, tz) {
    const sr = roomOf(sx, sz), tr = roomOf(tx, tz);
    if (sr === 'out' && tr === 'out') return [{ x: tx, z: tz }];
    const a = nearest(sx, sz, sr), b = nearest(tx, tz, tr);
    const pts = route(a, b).map((i) => ({ x: NODES[i][0], z: NODES[i][1] }));
    if (pts.length > 1 && Math.hypot(pts[0].x - sx, pts[0].z - sz) < 0.6) pts.shift();
    pts.push({ x: tx, z: tz });
    return pts;
  }

  return { path, roomOf };
}
