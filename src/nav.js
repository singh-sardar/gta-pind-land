import { roads } from './layout.js';

/*  Navigatore: le strade diventano un grafo di punti ogni 5 m; i punti di strade diverse che si toccano sono incroci. */
const nodes = [], links = [];
const link = (a, b, k = 1) => { const d = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]) * k; links[a].push([b, d]); links[b].push([a, d]); };
roads.forEach((r, n) => r.pts.forEach((p, i) => {
  if (i) { const q = r.pts[i - 1], m = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 5)); for (let j = 1; j <= m; j++) { nodes.push([q[0] + (p[0] - q[0]) * j / m, q[1] + (p[1] - q[1]) * j / m, n]); links.push([]); link(nodes.length - 2, nodes.length - 1); } }
  else { nodes.push([...p, n]); links.push([]); }
}));
for (let a = 0; a < nodes.length; a++) for (let b = a + 1; b < nodes.length; b++) if (nodes[a][2] !== nodes[b][2] && Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]) < (roads[nodes[a][2]].w + roads[nodes[b][2]].w) / 2 + 2.6) link(a, b, 1.05);

/** Percorso lungo le strade da a a b: [[x, z], …] e lunghezza. Fuori strada si cammina dritti, ma costa il triplo. */
export function route(a, b) {
  const direct = Math.hypot(a.x - b.x, a.z - b.z), n = nodes.length, cost = nodes.map(p => Math.hypot(p[0] - a.x, p[1] - a.z) * 3), from = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  let best = direct * 3, end = -1;
  // shortcut: ricerca lineare del minimo, basta per un migliaio di punti; con mappe più grandi serve una coda di priorità.
  for (;;) {
    let i = -1; for (let k = 0; k < n; k++) if (!done[k] && (i < 0 || cost[k] < cost[i])) i = k;
    if (i < 0 || cost[i] >= best) break; done[i] = 1;
    const out = cost[i] + Math.hypot(nodes[i][0] - b.x, nodes[i][1] - b.z) * 3; if (out < best) { best = out; end = i; }
    for (const [k, d] of links[i]) if (cost[i] + d < cost[k]) { cost[k] = cost[i] + d; from[k] = i; }
  }
  const pts = [[b.x, b.z]]; for (let i = end; i >= 0; i = from[i]) pts.unshift(nodes[i].slice(0, 2)); pts.unshift([a.x, a.z]);
  return { pts, length: pts.reduce((s, p, i) => i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0, 0) };
}
