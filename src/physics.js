// Collisioni: rettangoli orientati, cerchi fissi e corpi mobili, in una griglia da 8 m. Nessuna dipendenza da three: testabile.
import { POND, LIMIT, CANAL } from './layout.js';

export const STEP = 0.32;                                          // gradino che si sale camminando
const CELL = 8, grid = new Map(), key = (i, j) => i * 100003 + j;
export const movers = new Set();                                   // { x, z, r, h, y, ref }: persone, animali, mezzi, oggetti spinti

function cells(c, fn) { const R = c.r ?? Math.hypot(c.hw, c.hd); for (let i = Math.floor((c.x - R) / CELL); i <= Math.floor((c.x + R) / CELL); i++) for (let j = Math.floor((c.z - R) / CELL); j <= Math.floor((c.z + R) / CELL); j++) fn(key(i, j)); }
function insert(c) { cells(c, k => { if (!grid.has(k)) grid.set(k, []); grid.get(k).push(c); }); return c; }
export function remove(c) { cells(c, k => { const a = grid.get(k), i = a?.indexOf(c) ?? -1; if (i >= 0) a.splice(i, 1); }); }
/** Rettangolo w × d alto h, ruotato di `a` come rotation.y in three. */
export const addBox = (x, z, w, d, h = 3, a = 0, ref = null) => insert({ x, z, hw: w / 2, hd: d / 2, h, c: Math.cos(a), s: Math.sin(a), ref });
/** Piano su cui si cammina ma sotto cui si passa. */
export const addDeck = (x, z, w, d, h, a = 0) => insert({ x, z, hw: w / 2, hd: d / 2, h, c: Math.cos(a), s: Math.sin(a), deck: true });
export const addCircle = (x, z, r, h = 3, ref = null) => insert({ x, z, r, h, ref });
const near = (x, z) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));

/** Spinta (px, pz) che porta il cerchio (x, z, r) fuori dal solido, o null. */
function push(c, x, z, r) {
  const dx = x - c.x, dz = z - c.z;
  if (c.r !== undefined) { const R = r + c.r, d2 = dx * dx + dz * dz; if (d2 >= R * R) return null; const d = Math.sqrt(d2) || 1e-4; return [dx / d * (R - d), dz / d * (R - d)]; }
  const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c, nx = Math.max(-c.hw, Math.min(lx, c.hw)), nz = Math.max(-c.hd, Math.min(lz, c.hd)); let ex = lx - nx, ez = lz - nz; const d2 = ex * ex + ez * ez;
  if (d2 >= r * r) return null;
  if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; ex *= k; ez *= k; } else if (c.hw - Math.abs(lx) < c.hd - Math.abs(lz)) { ex = (lx < 0 ? -1 : 1) * (c.hw - Math.abs(lx) + r); ez = 0; } else { ex = 0; ez = (lz < 0 ? -1 : 1) * (c.hd - Math.abs(lz) + r); }
  return [ex * c.c + ez * c.s, -ex * c.s + ez * c.c];
}
/** Porta p fuori da tutto ciò che è più alto di un gradino. Ritorna l'ultimo solido toccato (o null). `self` esclude i propri corpi. */
export function collide(p, r, y = 0, self = null, top = 1.8) {
  let hit = null;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    const tryIt = c => { if (c.deck || (c.y ?? 0) + c.h <= y + STEP || (c.y ?? 0) > y + top || (self && c.ref === self)) return; const v = push(c, p.x, p.z, r); if (v) { p.x += v[0]; p.z += v[1]; hit = c; moved = true; } };
    const seen = new Set(); for (const [ox, oz] of [[-r, -r], [r, -r], [-r, r], [r, r]]) for (const c of near(p.x + ox, p.z + oz) ?? []) if (!seen.has(c)) { seen.add(c); tryIt(c); }
    for (const m of movers) if (Math.abs(m.x - p.x) < 4 && Math.abs(m.z - p.z) < 4) tryIt(m);
    if (!moved) break;
  }
  const ex = (p.x - POND.x) / (POND.rx + r), ez = (p.z - POND.z) / (POND.rz + r), e = Math.hypot(ex, ez);
  if (e < 1.02) { hit ??= EDGE; p.x = POND.x + (p.x - POND.x) / e * 1.02; p.z = POND.z + (p.z - POND.z) / e * 1.02; }
  const w = CANAL.w / 2 + 0.5 + r; if (Math.abs(p.x - CANAL.x) < w && Math.abs(p.z - CANAL.bridge) > 2.3 - r * 0.5) { hit ??= EDGE; if (Math.abs(p.z - CANAL.bridge) < 2.6) p.z = CANAL.bridge + Math.sign(p.z - CANAL.bridge) * (2.3 - r * 0.5); else p.x = CANAL.x + (p.x < CANAL.x ? -w : w); }
  if (Math.abs(p.x) > LIMIT || Math.abs(p.z) > LIMIT) { hit ??= EDGE; p.x = Math.max(-LIMIT, Math.min(LIMIT, p.x)); p.z = Math.max(-LIMIT, Math.min(LIMIT, p.z)); }
  return hit;
}
const EDGE = { edge: true };
/** Altezza del piano raggiungibile da quota y. */
export function floorAt(x, z, y = 0, base = 0) {
  let h = base;
  for (const c of near(x, z) ?? []) { if (c.h > y + STEP || c.h <= h) continue; const dx = x - c.x, dz = z - c.z; if (c.r !== undefined ? dx * dx + dz * dz < c.r * c.r : Math.abs(dx * c.c - dz * c.s) < c.hw && Math.abs(dx * c.s + dz * c.c) < c.hd) h = c.h; }
  return h;
}
/** Distanza libera lungo un raggio, per la telecamera: conta solo i solidi alti. Con `o` diventa una sfera di raggio o.r
    (la telecamera non sfiora i muri), parte da o.start (fuori dal proprio mezzo) e conta anche i mezzi grandi, tranne o.self. */
const CAM = [];
export function clearDistance(from, dir, max, o = null) {
  const r = o?.r ?? 0.14, self = o?.self, big = CAM; big.length = 0;
  if (o) for (const m of movers) if (m.ref !== self && m.r > 0.8 && Math.abs(m.x - from.x) < max + 3 && Math.abs(m.z - from.z) < max + 3) big.push(m);
  for (let t = o?.start ?? 0.3; t < max; t += 0.12) {
    const x = from.x + dir.x * t, y = from.y + dir.y * t, z = from.z + dir.z * t;
    if (y < 0.2) return Math.max(0.3, t - 0.15);
    for (const c of near(x, z) ?? []) if (!c.deck && c.h > 1.5 && y < c.h + r * 0.5 && !(c.r < 0.6) && push(c, x, z, r)) return Math.max(0.35, t - 0.2);
    for (const m of big) if (y < (m.y ?? 0) + Math.max(m.h, 2.6) && push(m, x, z, r)) return Math.max(0.35, t - 0.2);
  }
  return max;
}
/** Chi si trova davanti: corpi mobili e solidi entro `reach` e nel cono di vista. Il più vicino vince. */
export function inFront(x, z, a, reach, self) {
  let best = null, bd = 1e9; const fx = Math.sin(a), fz = Math.cos(a);
  const test = c => { if (!c.ref || c.ref === self) return; const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz), R = c.r ?? 0.3, gap = d - R; if (gap < reach && gap < bd && (dx * fx + dz * fz) / (d || 1) > 0.45) { bd = gap; best = c; } };
  for (const m of movers) test(m); for (const c of near(x + fx * reach * 0.6, z + fz * reach * 0.6) ?? []) if (c.r === undefined && c.ref) { if (push(c, x + fx * reach * 0.8, z + fz * reach * 0.8, 0.3) && bd > reach * 0.7) { bd = reach * 0.7; best = c; } } else test(c);
  return best;
}
