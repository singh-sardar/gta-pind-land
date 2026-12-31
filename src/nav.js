import { roads } from './layout.js';

/*  Navigatore: le strade diventano un grafo di punti ogni 5 m; i punti di strade diverse che si toccano sono incroci. */
const nodes = [], links = [];
const link = (a, b, k = 1) => { const d = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]) * k; links[a].push([b, d]); links[b].push([a, d]); };
roads.forEach((r, n) => r.pts.forEach((p, i) => {
  if (i) { const q = r.pts[i - 1], m = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 5)); for (let j = 1; j <= m; j++) { nodes.push([q[0] + (p[0] - q[0]) * j / m, q[1] + (p[1] - q[1]) * j / m, n]); links.push([]); link(nodes.length - 2, nodes.length - 1); } }
  else { nodes.push([...p, n]); links.push([]); }
}));
{ // incroci: si confrontano solo i punti nelle celle da 12 m vicine (con il pind grande erano milioni di coppie)
  const cell = new Map(), key = (i, j) => i * 4096 + j;
  nodes.forEach((p, a) => { const k = key(Math.floor(p[0] / 12), Math.floor(p[1] / 12)); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(a); });
  nodes.forEach((p, a) => { const ci = Math.floor(p[0] / 12), cj = Math.floor(p[1] / 12); for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const b of cell.get(key(i, j)) ?? []) if (b > a && p[2] !== nodes[b][2] && Math.hypot(p[0] - nodes[b][0], p[1] - nodes[b][1]) < (roads[p[2]].w + roads[nodes[b][2]].w) / 2 + 2.6) link(a, b, 1.05); });
}

/** Percorso lungo le strade da a a b: [[x, z], …] e lunghezza. Fuori strada si cammina dritti, ma costa il triplo. */
export function route(a, b) {
  const direct = Math.hypot(a.x - b.x, a.z - b.z), n = nodes.length, cost = nodes.map(p => Math.hypot(p[0] - a.x, p[1] - a.z) * 3), from = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  let best = direct * 3, end = -1;
  // Dijkstra con un heap binario (coppie [costo, nodo]; le voci vecchie si saltano): il navigatore ricalcola ogni mezzo secondo.
  const heap = cost.map((c, i) => [c, i]).sort((p, q) => p[0] - q[0]);
  const push = e => { let i = heap.push(e) - 1; while (i) { const up = (i - 1) >> 1; if (heap[up][0] <= e[0]) break; heap[i] = heap[up]; i = up; } heap[i] = e; };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[i] = heap[c]; i = c; } heap[i] = last; } return top; };
  while (heap.length) {
    const [c, i] = pop(); if (done[i] || c > cost[i]) continue;
    if (c >= best) break; done[i] = 1;
    const out = c + Math.hypot(nodes[i][0] - b.x, nodes[i][1] - b.z) * 3; if (out < best) { best = out; end = i; }
    for (const [k, d] of links[i]) if (c + d < cost[k]) { cost[k] = c + d; from[k] = i; push([cost[k], k]); }
  }
  const pts = [[b.x, b.z]]; for (let i = end; i >= 0; i = from[i]) pts.unshift(nodes[i].slice(0, 2)); pts.unshift([a.x, a.z]);
  return { pts, length: pts.reduce((s, p, i) => i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0, 0) };
}
