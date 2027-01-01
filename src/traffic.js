import * as THREE from 'three';
import { Actor } from './actors.js';
import { spawn, has } from './assets.js';
import { movers } from './physics.js';
import { roads } from './layout.js';
import { leanFor, seatRider } from './bike.js';
import { addLights, lightsOn } from './headlights.js';

/*  Traffico vero di campagna: poco nel pind, di più tra i campi e sulla pakki sarak. Si tiene la sinistra e la phirni si gira
    in senso orario come una rotonda: tutte svolte a sinistra, nessun incrocio frontale. Sui kacche raah passa un verso alla volta. */
export const MAX = 14, IN_PIND = 2, HIDE = 118;                       // mezzi attivi, mezzi nei gali, distanza a cui possono apparire e sparire
export const HITCH = 1.72, AXLE = 2.9, BED = 4.6; const BRAKE = 1.8, GAP = 2.5;    // gancio, asse e lunghezza della tralli (tractor.js), frenata m/s², distanza da fermi

/* Mezzi: modello, semilarghezza, davanti e dietro l'origine, velocità su asfalto (m/s), clip di chi guida, giri che fa. */
const FAR = ['SE', 'ES', 'SW', 'WS', 'EW', 'WE'], LIGHT = ['SS', ...FAR, 'P1', 'P2'];
export const TYPES = {
  ganna: { model: 'tractor', load: 'ganna', hw: 1, f: 1.76, b: 1.76, v: 5.5, clip: 'drive', routes: [...FAR, 'SM'] },
  grain: { model: 'tractor', load: 'grain', hw: 1, f: 1.76, b: 1.76, v: 5.5, clip: 'drive', routes: ['SM', 'ES', 'WS', 'SM'] },
  tractor: { model: 'tractor', hw: 0.95, f: 1.76, b: 1.76, v: 7, clip: 'drive', routes: FAR },
  bus: { model: 'bus', hw: 1.25, f: 5, b: 5, v: 10, clip: 'drive', routes: ['SS'], stops: true },
  truck: { model: 'truck', hw: 1.2, f: 4, b: 4, v: 9, clip: 'drive', routes: ['SS'] },
  tempu: { model: 'tempu', hw: 0.85, f: 2.2, b: 2.2, v: 9, clip: 'drive', routes: ['SS', 'SM', 'SE', 'WS'] },
  auto: { model: 'auto', hw: 0.7, f: 1.4, b: 1.4, v: 8, clip: 'drive', routes: ['SS', 'SM', 'SS'], stops: true },
  motorcycle: { model: 'motorcycle', hw: 0.4, f: 1.04, b: 1.04, v: 11, clip: 'ride_bike', routes: LIGHT },
  scooter: { model: 'scooter', hw: 0.4, f: 0.95, b: 0.95, v: 9, clip: 'ride_bike', routes: LIGHT },
  cycle: { model: 'cycle', hw: 0.35, f: 0.94, b: 0.94, v: 4, clip: 'pedal_cycle', routes: LIGHT },
  car: { model: 'car', hw: 0.8, f: 1.96, b: 1.82, v: 12, clip: 'drive', routes: ['SS', 'SS', 'SE', 'ES', 'SW', 'WS', 'SM'] },
  jeep: { model: 'jeep', hw: 0.9, f: 2.24, b: 2.12, v: 12, clip: 'drive', routes: ['SS', 'SS', 'SE', 'ES', 'SW', 'WS'] },
  combine: { model: 'combine', hw: 1.15, f: 3.6, b: 3.2, v: 4.5, clip: 'drive', routes: FAR },
  pickup: { model: 'pickup', hw: 0.88, f: 2.47, b: 2.42, v: 11, clip: 'drive', routes: ['SS', 'SM', 'SE', 'ES', 'SW', 'WS'] },
  rikshaw: { model: 'rikshaw', hw: 0.6, f: 1.3, b: 1.3, v: 3.2, clip: 'pedal_cycle', routes: ['SS', 'P1', 'P2'] },
  // open source models (kit.glb, CREDITS.md): the fast ones keep to the asphalt; vans go to the mandi and the school road, exotic ones are rare (weight)
  sports: { model: 'sports', hw: 0.9, f: 2.12, b: 2.21, v: 14, clip: 'drive', routes: ['SS', 'SS', 'SE', 'ES', 'SW', 'WS'] },
  suv: { model: 'suv', hw: 0.9, f: 2.12, b: 2.46, v: 12, clip: 'drive', routes: ['SS', 'SS', 'SE', 'ES', 'SW', 'WS', 'SM'] },
  van: { model: 'van', hw: 0.9, f: 2.36, b: 2.45, v: 11, clip: 'drive', routes: ['SS', 'SM', 'SE', 'WS'] },
  delivery: { model: 'delivery', hw: 1.05, f: 2.66, b: 3.51, v: 10, clip: 'drive', routes: ['SS', 'SM'] },
  superbike: { model: 'superbike', hw: 0.4, f: 0.99, b: 1.08, v: 13, clip: 'ride_bike', routes: ['SS', 'SS', 'SE', 'ES', 'SW', 'WS'] },
};
const KIND = { asphalt: 1, dirt: 0.75, brick: 0.45 };

/* ---- Funzioni pure: quanti e quali ---- */
const bell = (h, c, w) => Math.exp(-(((h - c) / w) ** 2));
/** Traffico da 0 a 1: pieno al mattino e alla sera, quasi niente di notte. */
export const density = h => Math.min(1, 0.04 + 0.92 * bell(h, 8, 1.8) + 0.96 * bell(h, 17.3, 1.8) + 0.5 * bell(h, 12.6, 3));
export const target = h => Math.round(MAX * density(h));
/** Peso di un tipo nella stagione (0 semina, 1 inverno, 2 Vaisakhi): d'inverno ganna, a Vaisakhi kanak. */
export const weight = (type, season) => ({ ganna: [3, 7, 1], grain: [0.6, 0.2, 7], tractor: [2, 1, 2], bus: [1.4, 1.4, 1.4], truck: [1, 1.2, 2], combine: [0.5, 0, 1.6] }[type]?.[season] ?? { motorcycle: 2, cycle: 1.6, sports: 0.35, superbike: 0.4, suv: 0.5, van: 1.2, delivery: 1 }[type] ?? 1);

/* ---- Percorsi: vertici sull'asse stradale, spostati a sinistra, arrotondati e campionati ogni metro ---- */
const S = [0, 574], E = [574, -5], W = [-574, -5], T = [0, 66], RE = [76, -5], RW = [-76, 6], ring = roads[0].pts;
const nearest = p => ring.reduce((b, q, i) => Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(ring[b][0] - p[0], ring[b][1] - p[1]) ? i : b, 0);
/** Tratto di phirni in senso orario da p a q, senza i punti vicini agli incroci. Ogni vertice: [x, z, scarto a sinistra, larghezza, fondo] del tratto che ci arriva. */
function arc(p, q) {
  const out = [], i = nearest(p); let j = nearest(q); if (j <= i) j += 64;
  for (let k = i + 1; k < j; k++) { const v = ring[k % 64]; if (Math.hypot(v[0] - p[0], v[1] - p[1]) > 11 && Math.hypot(v[0] - q[0], v[1] - q[1]) > 11) out.push([...v, 1, 5.6, 'asphalt']); }
  return [...out, [...q, 1, 5.6, 'asphalt']];
}
const main = p => [...p, 1.5, 6, 'asphalt'], lane = (x, z, w = 3.2) => [x, z, 0.5, w, 'brick'], kaccha = (x, z, w = 2.4, o = 0) => [x, z, o, w, 'dirt'];   // le file di safeda stanno sul bordo sud: si passa 80 cm più a nord
const toE = [[84, -5, 1.2, 5, 'dirt'], kaccha(...E, 2.4, 0.8)], fromE = [kaccha(84, -5, 2.4, -0.8), [...RE, 1.2, 5, 'dirt']], toW = [[-84, 6, 0.9, 4, 'dirt'], kaccha(-84, -5), kaccha(...W, 3.4, -0.8)], fromW = [kaccha(-84, -5, 3.4, 0.8), kaccha(-84, 6), [...RW, 0.9, 4, 'dirt']];
const PLAN = {
  SS: [S, main(T), ...arc(T, T), main(S)],
  SM: [S, main(T), ...arc(T, T), main([0, 171]), [13, 171, 0, 14, 'dirt'], [13, 181, 0, 14, 'dirt'], [0, 181, 0, 14, 'dirt'], main(S)],
  SE: [S, main(T), ...arc(T, RE), ...toE], ES: [E, ...fromE, ...arc(RE, T), main(S)],
  SW: [S, main(T), ...arc(T, RW), ...toW], WS: [W, ...fromW, ...arc(RW, T), main(S)],
  EW: [E, ...fromE, ...arc(RE, RW), ...toW], WE: [W, ...fromW, ...arc(RW, RE), ...toE],
  P1: [S, main(T), ...arc(T, [-38, 66]), lane(-38, 0), lane(-76, 0, 4.4), ...arc([-76, 0], T), main(S)],
  P2: [S, main(T), ...arc(T, [76, 0]), lane(38, 0, 4.4), lane(38, 66), ...arc([38, 66], T), main(S)],
};
/* Zone a precedenza: chi arriva prima passa, gli altri aspettano alla riga. `one`: kaccha raah, un verso alla volta. */
const ZONES = [
  { one: true, in: (x, z) => x > 80 && z < 40 }, { one: true, in: (x, z) => x < -82 && z < 40 },
  ...[[0, 66, 10], [76, -3, 10], [-76, 3, 10], [38, 66, 7], [-38, 66, 6], [0, 179, 7]].map(([x0, z0, r]) => ({ in: (x, z) => Math.hypot(x - x0, z - z0) < r })),
];
const STOPS = [[-1.5, 84], [1.5, 149]];                              // ingresso del pind (verso nord) e bus adda, vicino alla mandi (verso sud)
const norm = a => Math.atan2(Math.sin(a), Math.cos(a));

function build(id, plan) {
  // Linee spostate a sinistra e loro intersezioni.
  const seg = plan.slice(1).map((q, i) => { const p = plan[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = (q[0] - p[0]) / l, dz = (q[1] - p[1]) / l; return { x: p[0] + dz * q[2], z: p[1] - dx * q[2], ex: q[0] + dz * q[2], ez: q[1] - dx * q[2], dx, dz, q }; });
  const V = [[seg[0].x, seg[0].z]];
  for (let i = 1; i < seg.length; i++) { const a = seg[i - 1], b = seg[i], c = a.dx * b.dz - a.dz * b.dx; if (Math.abs(c) < 0.02) { if (Math.abs(a.q[2] - b.q[2]) < 0.05) V.push([b.x, b.z, i - 1, i]); else V.push([a.ex - a.dx * 4, a.ez - a.dz * 4, i - 1, i - 1], [b.x + b.dx * 4, b.z + b.dz * 4, i, i]); } else { const t = ((b.x - a.x) * b.dz - (b.z - a.z) * b.dx) / c; V.push([a.x + a.dx * t, a.z + a.dz * t, i - 1, i]); } }
  V.push([seg.at(-1).ex, seg.at(-1).ez]);
  // Angoli arrotondati: curva quadratica tra i due punti di tangenza.
  const P = [[...V[0], 0]];
  for (let i = 1; i < V.length - 1; i++) {
    const p = V[i], u = V[i - 1], w = V[i + 1], a = Math.hypot(p[0] - u[0], p[1] - u[1]), b = Math.hypot(w[0] - p[0], w[1] - p[1]), t = Math.min(a * 0.48, b * 0.48, Math.min(seg[p[2]].q[3], seg[p[3]].q[3]) < 4.5 ? 3.6 : 6.5);
    for (let k = 0; k <= 8; k++) { const h = k / 8, g = 1 - h, m = (j, c, l) => p[j] + (c[j] - p[j]) * t / l; P.push([0, 1].map(j => g * g * m(j, u, a) + 2 * g * h * p[j] + h * h * m(j, w, b)).concat(p[k < 5 ? 2 : 3])); }
  }
  P.push([...V.at(-1), seg.length - 1]);
  const X = [], Z = [], G = []; let left = 0;
  for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz, g] = P[i], l = Math.hypot(bx - ax, bz - az); let d = left; for (; d < l; d++) { X.push(ax + (bx - ax) * d / l); Z.push(az + (bz - az) * d / l); G.push(g); } left = d - l; }
  const n = X.length, path = { id, n, x: Float32Array.from(X), z: Float32Array.from(Z), w: Float32Array.from(G, g => seg[g].q[3]), lo: Float32Array.from(G, g => seg[g].q[2]), k: Float32Array.from(G, g => KIND[seg[g].q[4]]), cap: new Float32Array(n).fill(99), inner: id[0] === 'P' };
  const dir = i => Math.atan2(X[Math.min(n - 1, i + 1)] - X[Math.max(0, i - 1)], Z[Math.min(n - 1, i + 1)] - Z[Math.max(0, i - 1)]);
  for (let i = 2; i < n - 2; i++) path.cap[i] = Math.max(1.6, Math.sqrt(1.3 / Math.max(1e-3, Math.abs(norm(dir(i + 2) - dir(i - 2))) / 4)));
  for (let i = n - 2; i >= 0; i--) path.cap[i] = Math.min(path.cap[i], Math.sqrt(path.cap[i + 1] ** 2 + 2 * 1.2));
  path.zones = ZONES.flatMap((zone, id) => { const out = []; for (let i = 0; i < n; i++) if (zone.in(X[i], Z[i])) { const o = out.at(-1); if (o && i <= o.out + 3) o.out = i; else out.push({ zone, id, in: i, out: i }); } return out; });
  // Chi entra nel kaccha raah chiede via libera già prima dell'incrocio, per non fermarsi in mezzo.
  for (const a of path.zones) if (a.zone.one) for (const b of path.zones) if (!b.zone.one && b.in < a.in && b.out >= a.in - 3) a.in = b.in;
  path.zones.sort((a, b) => a.in - b.in || a.id - b.id);
  for (const z of path.zones) z.key = Math.round(X[z.in] / 5) * 1000 + Math.round(Z[z.in] / 5);
  path.stops = STOPS.map(([x, z]) => X.findIndex((q, i) => Math.hypot(q - x, Z[i] - z) < 0.8)).filter(i => i > 0).sort((a, b) => a - b);
  return path;
}
export const PATHS = Object.fromEntries(Object.entries(PLAN).map(([k, p]) => [k, build(k, p)]));

/* ---- Simulazione senza grafica ---- */
const Q = { x: 0, z: 0 }, R = { x: 0, z: 0 }, near = [];
/** Punto a distanza s, spostato di `off` a sinistra. */
function at(p, s, off, o) {
  const c = Math.max(0, Math.min(p.n - 1.001, s)), i = Math.floor(c), f = c - i, dx = p.x[i + 1] - p.x[i], dz = p.z[i + 1] - p.z[i], l = Math.hypot(dx, dz) || 1, over = s - c;
  o.x = p.x[i] + dx * f + dz / l * off + dx / l * over; o.z = p.z[i] + dz * f - dx / l * off + dz / l * over; return o;
}
export class Traffic {
  /** can(type): il modello esiste. rnd: generatore casuale (fisso nei test). */
  constructor(can = () => true, rnd = Math.random) { this.can = can; this.rnd = rnd; this.list = []; this.zones = ZONES.map(() => ({ key: 0, n: 0, wait: 0, asked: 0 })); this.wait = 0; this.fresh = true; }
  /** Fuori dagli occhi del giocatore: lontano, oppure dietro la telecamera. */
  hidden(x, z, me) { const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz); return d > HIDE || (d > 70 && dx * me.dx + dz * me.dz < -0.3 * d); }
  choose(season) {
    const inner = this.list.filter(v => v.path.inner).length, names = Object.keys(TYPES).filter(this.can); let k = this.rnd() * names.reduce((s, n) => s + weight(n, season), 0);
    const type = names.find(n => (k -= weight(n, season)) < 0); if (!type) return null;
    const r = TYPES[type].routes, id = r[Math.floor(this.rnd() * r.length)]; return PATHS[id].inner && inner >= IN_PIND ? null : [type, id];
  }
  spawn(type, id, s, me) {
    const T = TYPES[type], path = PATHS[id], tail = T.b + (T.load ? BED + 0.3 : 0); s ??= tail + 1; at(path, s, 0, Q);
    if (!this.hidden(Q.x, Q.z, me) || this.list.some(v => Math.hypot(v.pos.x - Q.x, v.pos.z - Q.z) < 30) || path.zones.some(z => s + T.f + 12 > z.in && s - tail < z.out && (!z.zone.one || z.in > 0 || this.zones[z.id].wait > 15 || (this.zones[z.id].n && this.zones[z.id].key !== z.key)))) return null;
    const v = { type: T.model, kind: type, load: T.load ?? null, T, path, s, off: 0, offT: 0, v: 0, a: 0, ta: 0, slip: 0, lean: 0, tail, pos: { x: Q.x, y: 0, z: Q.z }, tx: 0, tz: 0, driver: null, held: false, wait: 0, still: 0, skip: 0, past: 0, dwell: 0, honk: false, beep: 0, by: null, pass: null, jam: false, rev: 0, tries: 0, force: false, yield: false, stop: 0, has: path.zones.map(() => false) };
    while (path.stops[v.stop] < s + T.f + 5) v.stop++;
    path.zones.forEach((z, i) => { if (z.in <= s + T.f && z.out > s) { v.has[i] = true; const q = this.zones[z.id]; q.key = z.key; q.n++; } });
    const body = (o, t) => ({ o, t, x: Q.x, z: Q.z, px: Q.x, pz: Q.z, r: T.hw, h: t ? 1.9 : 1.6, ref: v }), row = (from, to, t) => { const n = Math.max(1, Math.ceil((from - to) / (T.hw * 1.2))); return Array.from({ length: n + 1 }, (_, i) => body(from + (to - from) * i / n, t)); };
    v.bodies = [...row(T.f - T.hw, Math.min(T.f - T.hw - 0.01, T.hw - T.b), false), ...(T.load ? row(-T.hw, T.hw - BED, true) : [])];
    this.place(v, 0); v.ta = v.a; this.place(v, 0); for (const b of v.bodies) movers.add(b); this.list.push(v); return v;
  }
  drop(v) { for (const b of v.bodies) movers.delete(b); this.list.splice(this.list.indexOf(v), 1); this.gone?.(v); }
  /** Per chi vorrà fermarlo o prenderlo in prestito. */
  stop(v, on = true) { v.held = on; }
  /** Strada libera davanti al muso (m), spostandosi verso `off`. Ricorda chi blocca. */
  free(v, off, look, pad = 0.3) {
    const { T, path } = v, s0 = v.s + T.f - T.hw, sx = Math.sin(v.a), cz = Math.cos(v.a); at(path, s0, v.off, Q); const fx = Q.x, fz = Q.z; near.length = 0; v.by = null;
    for (const m of movers) { if (m.ref === v) continue; const dx = m.x - fx, dz = m.z - fz, L = look + m.r + 3; if (dx * dx + dz * dz < L * L && dx * sx + dz * cz > -0.1) near.push(m); }
    if (near.length) for (let d = 0; d <= look; d += 0.7) {
      const o = v.off + Math.max(-0.65 * d, Math.min(0.65 * d, off - v.off)); at(path, s0 + d, o, Q);
      for (const m of near) { const dx = m.x - Q.x, dz = m.z - Q.z, r = T.hw + m.r + (m.ref?.path ? (m.t ? 0.5 : 0.08) : pad); if (dx * dx + dz * dz < r * r) { v.by = m.ref ?? m; return d; } }
    }
    return look;
  }
  /** Cerca di lato un varco libero, a destra o a sinistra come in Punjab; sull'asfalto e sul kaccha si va con le ruote sulla banchina,
      moto e scooter s'infilano negli spazi stretti. Chi sorpassa in corsa vuole strada libera più lunga e nessuno che arriva di fronte. */
  dodge(v, by, near = false) {
    const { T, path } = v, i = Math.min(path.n - 1, Math.floor(v.s + T.f)), lo = path.lo[i], bike = T.hw < 0.5 && !near;   // near: dentro o vicino a un incrocio, solo il passo di lato prudente di prima
    const room = near && path.w[i] <= 8 ? path.w[i] / 2 - T.hw + (path.k[i] === 1 ? 0.6 : 0) : this.room(v, i), long = 13 + (v.v > 1 && !near ? v.v * 3 + 8 : 0), pad = bike ? 0.3 : 0.5, step = bike ? 0.2 : 0.35;
    for (let j = 1; Math.ceil(j / 2) * step < 2.9; j++) {   // mai più di una corsia di lato
      const o = (j & 1 ? -1 : 1) * (near ? -1 : 1) * Math.ceil(j / 2) * step; if (Math.abs(lo + o) <= room && (near || !this.crowded(v, o, true)) && this.free(v, o, long, pad) >= long) { v.offT = o; v.wait = 0; v.past = 0; v.pass = by; return true; } }
    return false;
  }
  /** Quanto ci si può spostare dall'asse del percorso al punto j: banchina sui rettilinei d'asfalto e di kaccha, niente nelle curve e nei gali; nel piazzale della mandi (largo 14 m solo per girare) si resta sulla traccia. */
  room(v, j) { const { path, T } = v, k = path.k[j]; return path.w[j] > 8 ? 0 : path.w[j] / 2 - T.hw + (path.cap[j] < 9 ? -0.6 : k === 1 ? Math.min(0.9, T.hw + 0.25) : k === KIND.dirt ? 0.5 : 0); }
  /** Nella fascia dove si vuole andare (spostamento `o` a sinistra) arriva qualcuno di fronte, o (back) sta salendo qualcuno più veloce da dietro? Solo i mezzi in lista. */
  crowded(v, o, back) {
    const sx = Math.sin(v.a), cz = Math.cos(v.a), want = o - v.off;
    for (const m of this.list) {
      if (m === v) continue; const dx = m.pos.x - v.pos.x, dz = m.pos.z - v.pos.z, ahead = dx * sx + dz * cz;
      if (Math.abs(ahead) > 60 || Math.abs(dx * cz - dz * sx - want) > v.T.hw + m.T.hw + 0.5) continue;
      if (Math.cos(m.a - v.a) < -0.3 ? ahead > 0 && ahead < 12 + (v.v + m.v) * (v.v > 1 ? 4 : 2.5) : back && ahead < 0 && ahead > -(v.tail + m.T.f + 4) && m.v > v.v + 0.3) return true;
    }
    return false;
  }
  /** Spazio libero dietro per fare un pezzo di retromarcia. */
  clearBehind(v) {
    const sx = Math.sin(v.a), cz = Math.cos(v.a);
    for (const m of movers) { if (m.ref === v) continue; const dx = m.x - v.pos.x, dz = m.z - v.pos.z, back = -(dx * sx + dz * cz); if (back > 0 && back < v.T.b + 3 && Math.abs(dx * cz - dz * sx) < v.T.hw + m.r + 0.3) return false; }
    return true;
  }
  /** C'è qualcuno di fianco, dal lato verso cui ci si sposta? */
  beside(v, side) {
    const lx = Math.cos(v.a) * side, lz = -Math.sin(v.a) * side;
    for (const m of movers) { if (m.ref === v || Math.abs(m.x - v.pos.x) + Math.abs(m.z - v.pos.z) > 16) continue; for (const b of v.bodies) { const dx = m.x - b.x, dz = m.z - b.z, r = b.r + m.r + 0.4 + 0.1 * v.tail; if (dx * dx + dz * dz < r * r && dx * lx + dz * lz > 0) return true; } }
    return false;
  }
  /** Un fianco o la tralli sta per toccare una persona, un animale o un altro mezzo del giocatore? */
  touches(v) {   // ogni cerchio si muove per conto suo (px, pz prima del passo): in curva la tralli spazza di lato
    for (const m of movers) { if (m.ref === v || m.ref?.path || Math.abs(m.x - v.pos.x) + Math.abs(m.z - v.pos.z) > 16) continue; for (const b of v.bodies) { const x = m.x - b.x, z = m.z - b.z, r = b.r + m.r + 0.1; if (x * x + z * z < r * r && x * (b.x - b.px) + z * (b.z - b.pz) > 0) return true; } }
    return false;
  }
  /** Posizione, direzione (corda tra i due assi) e tralli al seguito. */
  place(v, ds) {
    const { T, path } = v, a0 = v.a; at(path, v.s + T.f * 0.6, v.off, Q); at(path, v.s - T.b * 0.6, v.off, R); const k = T.b / (T.f + T.b);
    v.pos.x = R.x + (Q.x - R.x) * k; v.pos.z = R.z + (Q.z - R.z) * k; v.a = Math.atan2(Q.x - R.x, Q.z - R.z) + v.slip; v.turn = norm(v.a - a0);
    if (T.load) { v.ta += ds / AXLE * Math.sin(norm(v.a - v.ta)); v.tx = v.pos.x - Math.sin(v.a) * HITCH; v.tz = v.pos.z - Math.cos(v.a) * HITCH; }
    for (const b of v.bodies) { const a = b.t ? v.ta : v.a; b.x = (b.t ? v.tx : v.pos.x) + Math.sin(a) * b.o; b.z = (b.t ? v.tz : v.pos.z) + Math.cos(a) * b.o; }
  }
  drive(v, dt, me) {
    const { T, path } = v, front = v.s + T.f, i = Math.max(0, Math.min(path.n - 1, Math.floor(v.s))), reach = v.v * v.v / (2 * BRAKE) + 4; let want = Math.min(T.v * path.k[i], path.cap[i]), room = 99, queue = false;
    // Precedenze: tutte quelle vicine, in ordine; alla prima occupata ci si ferma alla riga.
    for (let k = 0; k < path.zones.length; k++) {
      const z = path.zones[k], q = this.zones[z.id]; if (v.has[k] || z.out < front) continue; if (z.in - front > reach) break;
      if (!q.n || (q.key === z.key && q.wait < 15)) { v.has[k] = true; q.key = z.key; q.n++; q.wait = 0; }
      else { if (q.key !== z.key) q.asked = 0.5; room = z.in - 0.5 - front; queue = true; break; }
    }
    let toZone = 99; for (let k = 0; k < path.zones.length; k++) { const z = path.zones[k]; if (v.has[k] && v.s - v.tail > z.out) { v.has[k] = false; this.zones[z.id].n--; } if (z.out > front) toZone = Math.min(toZone, z.in - front); }   // quanto manca al prossimo incrocio
    if (T.stops && path.stops[v.stop] !== undefined) { const d = path.stops[v.stop] - front; if (d < room) room = Math.max(0, d); if (d < 0.6 && v.v < 0.3 && (v.dwell += dt) > 9) { v.dwell = 0; v.stop++; } }
    const end = path.n - 1 - front; if (end < 25) { at(path, path.n - 1, 0, Q); if (!this.hidden(Q.x, Q.z, me)) room = Math.min(room, end); else if (end < 1) return this.drop(v); }
    // Chi è davanti: mezzi, persone, animali, trattore del giocatore.
    // Rientro: quando la corsia davanti è libera e si è guadagnata la propria lunghezza su chi si sorpassa. Chi arriva di fronte fa rientrare subito.
    if (v.offT) { v.past = this.free(v, 0, 13, 0.5) < 13 ? 0 : v.past + Math.max(0.3, v.v - (v.pass?.v ?? 0)) * dt; if (v.past > v.tail + T.f + 2 + (T.load ? 6 : 0) || (v.pass?.v > 0.3 && ((this.crowded(v, v.offT) && this.crowded(v, v.off)) || (toZone < 25 && !v.force)))) { v.offT = 0; v.force = false; } }
    if (v.rev > 0) { v.rev -= dt; v.v = 0; if (this.clearBehind(v)) { v.s -= 1.2 * dt; this.place(v, -1.2 * dt); } return; }   // un pezzo di retromarcia per avere lo spazio di girare attorno
    const look = reach + 5 + v.v, d = this.free(v, v.offT, look), by = v.by, mate = !!by?.path; if (d < look) room = Math.min(room, d - (mate ? GAP : GAP + 1));
    if (T.hw > 0.9) for (const o of this.list) if (o !== v && o.T.hw > 0.9 && Math.abs(o.pos.x - v.pos.x) < 18 && Math.abs(o.pos.z - v.pos.z) < 18 && Math.cos(o.a - v.a) < -0.7) want = Math.min(want, 4);   // due larghi che s'incontrano
    if (v.held) room = 0;
    if (v.yield) want = Math.min(want, v.pass?.v * 0.6 || 0);   // rientro bloccato da chi si voleva sorpassare: si rallenta e ci si rimette dietro
    want = room < 0.15 ? 0 : Math.min(want, Math.sqrt(2 * BRAKE * room)); v.v += Math.max(-(d < 3 ? 9 : 3.5) * dt, Math.min(1.3 * dt, want - v.v)); if (d < 0.8) v.v = 0; if (v.v < 0.02 && !want) v.v = 0;
    // Punjab: chi sta fermo o va piano davanti si suona e si sorpassa, da un lato o dall'altro. Si aspetta solo la fila a un incrocio (jam).
    v.jam = queue || (mate && by.jam && v.v < 0.3 && Math.cos(by.a - v.a) > 0.3); v.honk = false; v.beep -= dt;
    const stuck = by && v.v < 0.3 && !v.jam && !v.held, slow = mate && !T.load && !by.jam && d < look && by.v > 0.3 && by.v < 0.6 * Math.min(T.v * path.k[i], path.cap[i]) && T.v > by.T.v * 1.25 && Math.cos(by.a - v.a) > 0.3 && toZone > 150;   // in corsa solo sui rettilinei lunghi, mai verso un incrocio
    if (stuck || (slow && !v.offT)) {
      v.wait += dt; if (v.wait > 0.6 && v.beep < 0) { v.honk = true; v.beep = 5; }
      // Vicino a un incrocio si gira attorno solo a chi non è in fila con noi (chi incrocia, chi è fuori dal traffico o trattenuto): fermi dalla parte sbagliata alla riga ci si incastrerebbe.
      const ok = toZone > 45 || (v.wait > 8 && (!mate || by.held || Math.cos(by.a - v.a) < 0.3));
      if (v.wait > (T.hw < 0.5 ? 0.6 : stuck ? 1.8 : 2.5) && ok) { if (this.dodge(v, by, toZone <= 45)) { v.tries = 0; v.force = toZone <= 45; } else { v.wait -= 0.6; if (stuck && !T.load && ++v.tries > 7 && d < 4) { v.tries = 0; v.rev = 1.5; } } }
    } else v.wait = 0;
    if (v.offT && !v.force) { const j = Math.min(path.n - 1, Math.floor(v.s + T.f)), lim = toZone < 2 ? 0 : this.room(v, j) - path.lo[j] * Math.sign(v.offT); if (Math.abs(v.offT) > lim) v.offT = Math.sign(v.offT) * Math.max(0, lim); }   // la strada si stringe, gira o entra in un incrocio: si rientra quanto serve
    const side = v.offT - v.off, wide = side && this.beside(v, side); v.yield = wide && !v.offT && v.pass?.v > 0.3; const step = side && !wide ? Math.max(-0.65 * v.v * dt, Math.min(0.65 * v.v * dt, side)) : 0; v.off += step; v.slip += ((v.v > 0.1 ? Math.atan(step / (v.v * dt)) * Math.min(0.6, 2.4 / (T.f + T.b)) : v.slip) - v.slip) * Math.min(1, dt * 3);
    const { s, ta } = v; for (const b of v.bodies) { b.px = b.x; b.pz = b.z; } v.s += v.v * dt; this.place(v, v.v * dt);
    if (v.v > 0 && this.touches(v)) { v.s = s; v.off -= step; v.ta = ta; v.v = 0; this.place(v, 0); } v.lean += (leanFor(v.v, v.turn / Math.max(dt, 1e-3)) - v.lean) * Math.min(1, dt * 5);
    v.still = v.v < 0.05 ? v.still + dt : 0; if (v.still > 60 && !v.held && !queue && this.hidden(v.pos.x, v.pos.z, me)) this.drop(v);
  }
  /** me: { x, z, dx, dz } posizione del giocatore e sguardo. */
  tick(dt, me, hour, season) {
    for (const z of this.zones) { z.n = 0; z.wait = (z.asked -= dt) > 0 ? z.wait + dt : 0; }
    for (const v of this.list) for (let k = 0; k < v.has.length; k++) if (v.has[k]) this.zones[v.path.zones[k].id].n++;
    for (let i = this.list.length - 1; i >= 0; i--) { const v = this.list[i]; v.skip += dt; if (v.skip < 0.15 && Math.abs(v.pos.x - me.x) + Math.abs(v.pos.z - me.z) > 170) continue; const t = v.skip; v.skip = 0; this.drive(v, t, me); }
    const goal = target(hour);
    if (this.fresh) { this.fresh = false; for (let i = 0; i < 80 && this.list.length < goal; i++) { const c = this.choose(season); if (c) this.spawn(...c, 12 + this.rnd() * (PATHS[c[1]].n - 40), me); } }
    if ((this.wait -= dt) < 0 && this.list.length < goal) { this.wait = 2 + this.rnd() * 5; const c = this.choose(season); if (c) this.spawn(...c, undefined, me); }
  }
}

/* ---- Grafica: modelli in pool, autista seduto, ruote che girano ---- */
const PASSENGERS = ['bebe', 'yaar', 'bapu', 'munda', 'kudi', 'kisaan'], BUS_SEATS = [[0.85, 0.28], [-0.92, -0.44], [0.29, -1.16], [0.85, -1.88], [-0.92, -2.6], [0.85, -3.32]];   // [x, y] dei sedili in traffic.py
const DRIVERS = ['yaar', 'munda', 'kisaan', 'bapu'], SEAT_DROP = 0.5, LOD = 45, dir = new THREE.Vector3(), box = new THREE.Box3(), size = new THREE.Vector3();
export class TrafficView extends Traffic {
  constructor(scene, { audio } = {}) {
    super(k => has(TYPES[k].model) && (!TYPES[k].load || has('trolley')) && (k !== 'ganna' || has('ganna_load')));
    this.scene = scene; this.audio = audio; this.pool = {}; this.me = { x: 0, z: 0, dx: 0, dz: 1 }; this.made = 0;
    this.gone = v => { if (v.view) this.shelve(v.view, v.kind); v.view = v.driver = null; };
  }
  /** Rimette un modello nel pool (anche quello restituito dal giocatore, borrow.js). */
  shelve(g, kind) { g.root.visible = false; if (g.tr) g.tr.visible = false; if (g.driver) { g.driver.root.visible = false; g.driver.play(TYPES[kind].clip, 0); } (this.pool[kind] ??= []).push(g); }
  /** Il giocatore si prende il mezzo: esce dal traffico, il modello resta suo finché non lo restituisce. */
  take(v) { const g = v.view; v.view = null; this.drop(v); return g; }
  /** rider: false per i mezzi parcheggiati, senza nessuno in sella. */
  make(kind, rider = true) {
    const T = TYPES[kind], root = new THREE.Group(), hi = spawn(T.model), g = { root, hi, wheels: [] }; root.rotation.order = 'YXZ'; root.add(hi);
    if (has(`${T.model}_lod1`)) { g.lo = spawn(`${T.model}_lod1`); g.lo.visible = false; root.add(g.lo); }
    if (T.load) { g.tr = spawn('trolley'); if (T.load === 'ganna') g.tr.add(spawn('ganna_load')); const h = g.tr.getObjectByName('trolley_grain'); if (h) h.visible = T.load === 'grain'; g.tr.position.y = 0.45; this.scene.add(g.tr); }
    for (const o of [hi, g.tr]) o?.traverse(w => { if (/wheel/.test(w.name) && !/steer|lod/.test(w.name) && !/wheel/.test(w.parent?.name ?? '')) g.wheels.push({ w, r: Math.max(0.15, box.setFromObject(w).getSize(size).y / 2) }); if (!g.seat && /(^|_)seat$/.test(w.name)) g.seat = w; if (/_reel$/.test(w.name)) g.reel = w; });
    const who = rider && g.seat && [DRIVERS[this.made++ % DRIVERS.length], 'yaar', 'player'].find(has); if (who) { g.who = who; g.driver = new Actor(who, this.scene); g.driver.play(T.clip, 0); }
    if (rider && kind === 'bus' && g.seat) g.riders = this.passengers(g);
    g.glow = addLights(root, T.model); if (g.tr) g.trGlow = addLights(g.tr, 'trolley');   // luci col buio (headlights.js)
    this.scene.add(root); return g;
  }
  /** Passeggeri seduti nel bus, visti dai finestrini: posa ferma (una sola volta nel mixer), versione leggera da lontano, niente ombre.
      Sedili in traffic.py (Blender: x di lato, y in avanti); il sedile dell'autista (.62, 2.70) dice come sono girati gli assi. */
  passengers(g) {
    g.root.updateMatrixWorld(true); const s = g.root.worldToLocal(g.seat.getWorldPosition(new THREE.Vector3())), kx = Math.sign(s.x) || 1, kz = Math.sign(s.z) || 1;
    return BUS_SEATS.map(([x, y], i) => {
      const who = [PASSENGERS[(this.made + i) % PASSENGERS.length], 'yaar', 'player'].find(has); if (!who) return null;
      const n = new Actor(who, this.scene); g.root.add(n.root); n.pos.set(kx * x, s.y - SEAT_DROP, kz * y); n.root.rotation.set(0, 0, 0);
      for (const k of ['sit_chair', 'sit', 'drive']) if (!n.current?.startsWith('sit')) n.play(k, 0); n.mixer.update(0.4 + i * 0.37); n.far = null; for (const m of [...n.hi, ...n.lo]) m.castShadow = false; n.root.visible = false; return n;
    }).filter(Boolean);
  }
  update(dt, player, camera, hour, season) {
    const me = this.me, lit = lightsOn(); camera.getWorldDirection(dir); me.x = camera.position.x; me.z = camera.position.z; me.dx = dir.x; me.dz = dir.z; this.tick(Math.min(dt, 0.1), me, hour, season);
    for (const v of this.list) {
      const g = v.view ??= this.pool[v.kind]?.pop() ?? this.make(v.kind), p = v.pos, d = Math.hypot(p.x - camera.position.x, p.z - camera.position.z), roll = v.v * dt, show = d < 260; v.driver = g.driver ?? null;
      g.root.visible = show; if (g.tr) g.tr.visible = show; if (g.driver) g.driver.root.visible = d < 90; if (!show) continue;
      if (g.glow) g.glow.visible = lit; if (g.trGlow) g.trGlow.visible = lit;
      g.root.position.set(p.x, 0, p.z); g.root.rotation.set(0, v.a, v.T.hw < 0.5 ? -v.lean : 0); if (g.tr) { g.tr.position.x = v.tx; g.tr.position.z = v.tz; g.tr.rotation.y = v.ta; }
      if (g.lo) { const far = d > LOD; g.lo.visible = far; g.hi.visible = !far; }
      if (d < 70) { for (const { w, r } of g.wheels) w.rotation.x += roll / r; if (g.reel) g.reel.rotation.x += roll * 0.9; }
      if (g.riders) for (const n of g.riders) { n.root.visible = d < 45; const far = d > 14; if (n.root.visible && n.far !== far) { n.far = far; for (const m of n.hi) if (!m.userData.off) m.visible = !far; for (const m of n.lo) m.visible = far; } }
      if (g.driver && d < 90) { g.root.updateMatrixWorld(true); seatRider(g.driver, g.seat, g.root, SEAT_DROP); g.driver.speed(v.T.clip === 'pedal_cycle' ? v.v / 3.5 : 1); g.driver.updateAt(dt, d); }
      if (v.honk && d < 35) this.audio?.horn(v.kind, v.pos);
    }
    this.audio?.vehicles?.(this.list);
  }
}
