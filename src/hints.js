// Suggerimenti per le battan mentre si lega l'acqua: dove scavare (E, apri il nakka della kiara che aspetta)
// e dove alzare (R, chiudi il nakka della kiara piena o ripara una batt rotta). Calcolati dallo stato della Khala.
import * as THREE from 'three';
import { KH, BATT } from './farm.js';

const OPEN = BATT - 0.06;                                  // sotto questa quota la batt lascia passare l'acqua
const COLS = [[5, 24], [26, 44], [46, 62]], ROWS = [[4, 28, 3], [30, 50, 29]];   // kiare: colonne, righe e riga del nakka che le nutre
// Ordine di lavoro: per ogni colonna prima la kiara di testa (dal khaal), poi quella sotto (attraverso la prima).
const KIARE = COLS.flatMap(([i0, i1], c) => ROWS.map(([j0, j1, feed], r) => ({ c, r, i0, i1, j0, j1, feed })));
const isBatt = (i, j) => (j === 3 || j === 29) ? i >= 4 && i <= 63 : (i === 25 || i === 45) && j >= 4 && j <= 50;   // le battan esterne non perdono acqua: non contano
const at = (i, j) => ({ x: KH.x + (i + 0.5) * KH.s, z: KH.z + (j + 0.5) * KH.s });

/** Kiara piena: tutte le sue celle del campo sono bagnate. */
function full(k, farm) {
  for (let j = k.j0; j <= k.j1; j++) for (let i = k.i0; i <= k.i1; i++) { const p = at(i, j), n = farm.index(p.x, p.z); if (n >= 0 && !farm.cells[n * 4 + 1]) return false; }
  return true;
}

/** Ritorna [{ kind: 'dig'|'raise', x, z }]: al più un punto da scavare e qualche punto da alzare. */
export function battanHints(kh, farm) {
  const target = KIARE.find(k => !full(k, farm)), keep = new Set(), out = [];
  if (target) {
    const feeds = target.r ? [KIARE.find(k => k.c === target.c && !k.r), target] : [target];   // la kiara di sotto beve attraverso quella di testa
    let dig = null;
    for (const k of feeds) {
      let best = -1, open = false;
      for (let i = k.i0; i <= k.i1; i++) { const n = k.feed * KH.w + i; keep.add(n); if (kh.b[n] < OPEN) open = true; if (best < 0 || kh.b[n] < kh.b[best] - 1e-4) best = n; }
      if (!open && !dig) { const i = kh.b[best] < BATT - 1e-4 ? best % KH.w : (k.i0 + k.i1) >> 1; dig = { kind: 'dig', ...at(i, k.feed) }; }   // dove si è già cominciato a scavare, se no a metà
    }
    if (dig) out.push(dig);
  }
  const groups = [];
  for (let j = 3; j <= 50; j++) for (let i = 4; i <= 63; i++) {
    const n = j * KH.w + i; if (!isBatt(i, j) || keep.has(n) || kh.b[n] >= OPEN) continue;
    const g = groups.find(g => g.some(([a, b]) => Math.abs(a - i) <= 2 && Math.abs(b - j) <= 2));
    g ? g.push([i, j]) : groups.push([[i, j]]);
  }
  for (const g of groups.slice(0, 7)) { const i = g.reduce((s, c) => s + c[0], 0) / g.length, j = g.reduce((s, c) => s + c[1], 0) / g.length; out.push({ kind: 'raise', ...at(i, j) }); }
  return out;
}

export const HINT_COLOR = { dig: '#f2b705', raise: '#4fc3f7' };

/** Frecce e anelli che galleggiano sopra i punti: oro = scava (E), azzurro = alza (R). */
export class HintMarks {
  constructor(scene, n = 8) {
    const ring = new THREE.RingGeometry(0.32, 0.42, 24).rotateX(-Math.PI / 2), cone = new THREE.ConeGeometry(0.16, 0.38, 12).rotateX(Math.PI);
    const mat = k => new THREE.MeshBasicMaterial({ color: HINT_COLOR[k], transparent: true, opacity: 0.85, depthWrite: false, fog: false });
    this.mats = { dig: [mat('dig'), mat('dig')], raise: [mat('raise'), mat('raise')] };
    this.pool = Array.from({ length: n }, () => {
      const o = new THREE.Group(), r = new THREE.Mesh(ring, this.mats.dig[0]), a = new THREE.Mesh(cone, this.mats.dig[1]);
      r.position.y = 0.3; a.position.y = 1.1; o.add(r, a); o.visible = false; o.renderOrder = 2; scene.add(o); return o;
    });
  }
  set(list) {
    this.pool.forEach((o, i) => {
      const h = list?.[i]; o.visible = !!h; if (!h) return;
      o.position.set(h.x, 0, h.z); [o.children[0].material, o.children[1].material] = this.mats[h.kind];
    });
  }
  tick(t) { this.pool.forEach((o, i) => { if (o.visible) { o.children[1].position.y = 1.1 + Math.sin(t * 3 + i) * 0.12; o.children[0].scale.setScalar(1 + Math.sin(t * 2 + i) * 0.08); } }); }
}
