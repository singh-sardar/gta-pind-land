// Stato del campo del giocatore: griglia di celle da 1 m. Nessuna dipendenza da three, così è testabile.
export const FIELD = { x: 90, z: 28, w: 30, h: 24 };
export const YIELD_Q = 42;      // quintali se tutto il campo è seminato e irrigato (2 killa a ~21 q)
export const MSP = 2610;        // ₹/quintale, grano, raccolto aprile 2027

const N = FIELD.w * FIELD.h;
export class Farm {
  constructor(saved, flat) {
    // 4 byte per cella: arato, bagnato, seminato, mietuto (0 o 255), pronti per una DataTexture RGBA.
    this.cells = new Uint8Array(N * 4);
    if (saved?.length === N * 4) this.cells.set(saved);
    this.flat = new Uint8Array(N);                                // trample channel: crop flattened by wheels (see trample below)
    if (flat?.length === N) this.flat.set(flat);
  }
  static CH = { till: 0, water: 1, sow: 2, cut: 3 };
  index(x, z) {
    const i = Math.floor(x - FIELD.x), j = Math.floor(z - FIELD.z);
    return i < 0 || j < 0 || i >= FIELD.w || j >= FIELD.h ? -1 : j * FIELD.w + i;
  }
  has(kind, x, z) { const i = this.index(x, z); return i >= 0 && this.cells[i * 4 + Farm.CH[kind]] > 0; }
  /** Applica una lavorazione entro r metri; rispetta l'ordine (si semina solo l'arato). Ritorna le celle cambiate. */
  work(kind, x, z, r) {
    const ch = Farm.CH[kind], needs = { sow: 0, water: 2, cut: 2 }[kind];
    let changed = 0;
    for (let j = Math.floor(z - r); j <= z + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) {
      if (Math.hypot(i + 0.5 - x, j + 0.5 - z) > r) continue;
      const k = this.index(i + 0.5, j + 0.5);
      if (k < 0 || this.cells[k * 4 + ch] || (needs !== undefined && !this.cells[k * 4 + needs])) continue;
      this.cells[k * 4 + ch] = 255;
      changed++;
    }
    return changed;
  }
  fraction(kind) { const ch = Farm.CH[kind]; let n = 0; for (let i = 0; i < N; i++) if (this.cells[i * 4 + ch]) n++; return n / N; }
  fillAll(kind) { for (let i = 0; i < N; i++) this.cells[i * 4 + Farm.CH[kind]] = 255; }
  clear(...kinds) { for (const k of kinds) for (let i = 0; i < N; i++) this.cells[i * 4 + Farm.CH[k]] = 0; }
  /** Raccolto in quintali: conta il seminato; senza acqua rende la metà. */
  harvest(health = 1) {
    let q = 0;
    for (let i = 0; i < N; i++) if (this.cells[i * 4 + 2]) q += (this.cells[i * 4 + 1] ? 1 : 0.5) * (1 - TRAMPLE_LOSS * this.flat[i] / 255);
    return Math.round(q / N * YIELD_Q * health * 10) / 10;
  }

  /* ---- Khaad: urea o gobar khad sparsa a mano sul grano già seminato. Canale a parte, fuori dalla texture RGBA. ---- */
  // shortcut: the feed channel is not saved, so a reload mid-spreading starts it over; save it with cells if spreading gets longer.
  feed = new Uint8Array(N);
  /** Sparge la khaad entro r metri, solo sul seminato. Ritorna le celle cambiate. */
  spread(x, z, r) {
    let changed = 0;
    for (let j = Math.floor(z - r); j <= z + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) {
      const k = Math.hypot(i + 0.5 - x, j + 0.5 - z) > r ? -1 : this.index(i + 0.5, j + 0.5);
      if (k < 0 || this.feed[k] || !this.cells[k * 4 + Farm.CH.sow]) continue;
      this.feed[k] = 255; changed++;
    }
    return changed;
  }
  fed() { let n = 0; for (let i = 0; i < N; i++) if (this.feed[i]) n++; return n / N; }
}

/** Salute del grano (0.6-1.2) dopo dt secondi di questo meteo: la pioggia di gennaio aiuta, vento e temporali di aprile lo piegano. */
export function cropHealth(h, season, w, dt) {
  if (season === 0) return 1;
  const d = season === 1 ? w.rain * 0.0016 : -(Math.max(0, w.wind - 1) * 0.0022 + Math.max(0, w.rain - 0.3) * 0.0014);
  return Math.min(1.2, Math.max(0.6, h + d * dt));
}

/* ---- Vehicles in the khet ----
   Per-cell trample channel (Farm.flat) for the yield, a sparse wear mask for what the eye sees (wheel tracks, grazed patches),
   terrain friction coefficients and a sink-depth state machine for getting stuck in mud (fasna). No three.js: testable. */
export const TRAMPLE_LOSS = 0.6;                                 // a flattened cell gives 40% of its grain
/** Wheels flatten the standing crop within r metres: only sown, uncut cells. Returns the cells that changed. */
export function trample(farm, x, z, r) {
  let n = 0;
  for (let j = Math.floor(z - r); j <= z + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) {
    const k = farm.index(i + 0.5, j + 0.5);
    if (k < 0 || farm.flat[k] || !farm.cells[k * 4 + 2] || farm.cells[k * 4 + 3] || (Math.hypot(i + 0.5 - x, j + 0.5 - z) > r && k !== farm.index(x, z))) continue;
    farm.flat[k] = 255; n++;
  }
  return n;
}
/** What presses the standing crop and how hard: [half width of one wheel or hoof track in m, wear added per pass every 0.3 m].
    A cell that reaches 1 is flattened for good: it stays down until the season changes (see Wear.regrow keep) and costs yield in your khet. */
export const PRESS = {
  truck: [0.45, 1], bus: [0.45, 1], combine: [0.6, 1], tractor: [0.3, 1], delivery: [0.35, 1], pickup: [0.3, 0.9], tempu: [0.28, 0.8], van: [0.28, 0.8],
  car: [0.24, 0.8], jeep: [0.26, 0.9], suv: [0.26, 0.9], sports: [0.24, 0.7], auto: [0.2, 0.6], rikshaw: [0.1, 0.4],
  motorcycle: [0.12, 0.6], scooter: [0.1, 0.5], superbike: [0.12, 0.6], cycle: [0.07, 0.3],
  horse: [0.2, 0.35], buffalo: [0.22, 0.25], cow: [0.2, 0.22], goat: [0.1, 0.1], run: [0.12, 0.12], walk: [0.1, 0.03],
};
PRESS.ganna = PRESS.grain = PRESS.tractor;
export const press = kind => PRESS[kind] ?? PRESS.car;
/** Someone's crop spoiled by the player: true the first time for that field on that day, then quiet until the next day. */
export function complainOnce(log, id, day) { if (log.get(id) === day) return false; log.set(id, day); return true; }
/** Sparse 0.5 m mask, 0..1 per cell, that fades back to 0: wheel tracks in a crop, grass and crop bitten by animals. */
export class Wear {
  constructor(cell = 0.5) { this.cell = cell; this.m = new Map(); this.version = 0; }
  key(x, z) { return Math.floor(x / this.cell) * 65536 + Math.floor(z / this.cell); }
  at(x, z) { return this.m.get(this.key(x, z)) ?? 0; }
  /** Adds `amount` (capped at 1) to the cells within r, always including the one under the point. */
  mark(x, z, r, amount) {
    const c = this.cell, ci = Math.floor(x / c), cj = Math.floor(z / c); let hit = false;
    for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) {
      if (Math.hypot((i + 0.5) * c - x, (j + 0.5) * c - z) > r && (i !== ci || j !== cj)) continue;
      const k = i * 65536 + j, v = this.m.get(k) ?? 0; if (v >= 1) continue;
      this.m.set(k, Math.min(1, v + amount)); hit = true;
    }
    if (hit) this.version++;
    return hit;
  }
  /** Forgets the cells within r (the cultivator turns the ruts back into tilth). */
  erase(x, z, r) {
    const c = this.cell; let hit = false;
    for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++)
      if (Math.hypot((i + 0.5) * c - x, (j + 0.5) * c - z) <= r) hit = this.m.delete(i * 65536 + j) || hit;
    if (hit) this.version++;
    return hit;
  }
  /** Regrowth: every cell below `keep` loses `amount`; empty cells are forgotten. */
  regrow(amount, keep = Infinity) { let hit = false; for (const [k, v] of this.m) if (v >= keep) continue; else if (hit = true, v <= amount) this.m.delete(k); else this.m.set(k, v - amount); if (hit) this.version++; }
  clear() { this.m.clear(); this.version++; }
}
/** Terrain friction model. soft: 0 hard road or grass, ~0.5 standing crop, 1 fresh tilth; wet: 0 dry, 1 soaked or under water.
    grip = lateral/longitudinal friction coefficient, drag = top speed factor, wander = heading noise (rad/s), mud = how much it sucks a wheel in. */
export function soil(soft, wet) {
  const mud = soft * wet;
  return { grip: (1 - 0.25 * soft) * (1 - wet * (0.3 + 0.4 * soft)), drag: 1 - 0.35 * soft - 0.45 * mud, wander: 0.22 * soft * (1 + wet), mud };
}
/** Sink-depth state machine for the tractor in mud (fasna). Spinning the wheels at low speed digs them in; once depth reaches 1
    it is stuck, and only rocking (reversing the throttle, W/S in turns) climbs out. Dry or fast ground lets the depth fade. */
export function sink(s, mud, gas, speed, dt) {
  const dir = Math.sign(gas);
  if (s.stuck) {
    if (dir && s.last && dir !== s.last) s.depth -= 0.22;       // a rock: the tyres climb a little of the rut
    s.depth -= dt * (mud < 0.3 ? 0.5 : 0.02);
    if (s.depth < 0.35) s.stuck = false;
  } else {
    if (mud > 0.45 && dir && Math.abs(speed) < 2.5) s.depth += dt * mud * 0.3 * Math.abs(gas);
    else s.depth -= dt * (mud > 0.45 ? 0.05 : 0.4) * (1 + Math.abs(speed) * 0.2);
    if (s.depth >= 1) s.stuck = true;
  }
  s.depth = Math.min(1, Math.max(0, s.depth));
  if (dir) s.last = dir;
  return s;
}

/* ---- Khala: l'acqua scorre davvero sul campo ----
   Shallow water a "tubi virtuali" (O'Brien-Hodgins, Mei 2007) su celle da 0.5 m: ogni cella ha un fondo b (terra) e una
   profondità d; tra celle vicine scorre un flusso spinto dalla differenza di livello. Battan = celle alte, la kahi abbassa o alza b. */
export const KH = { x: 88, z: 26, w: 66, h: 52, s: 0.5 };       // dal khaal (nord, righe 1-2) al fondo del campo (righe 4-51)
export const BATT = 0.22, LEVEL = 0.07, WET = 0.01;              // cima delle battan, piano del campo, acqua che bagna (m)
const TICK = 1 / 30, C = 9.81 * KH.s, AREA = KH.s * KH.s, SOAK = 0.0001, DIRS = [1, -1, KH.w, -KH.w];
export class Khala {
  constructor(rand = Math.random) {
    const n = KH.w * KH.h; this.rand = rand; this.b = new Float32Array(n); this.d = new Float32Array(n); this.f = new Float32Array(n * 4); this.solid = new Uint8Array(n);
    this.t = 0; this.broke = []; this.edited = true;
    for (let j = 0; j < KH.h; j++) for (let i = 0; i < KH.w; i++) {
      const k = j * KH.w + i, field = i >= 4 && i <= 63 && j >= 4, khaal = (j === 1 || j === 2) && i <= 64;
      this.solid[k] = !field && !khaal && !(j === 3 && i >= 4 && i <= 63) ? 1 : 0;
      this.b[k] = khaal ? 0.02 * (1 - i / 64)                     // il khaal scende piano verso est
        : field && !(i === 4 || i === 63 || j === 51 || i === 25 || i === 45 || j === 29) ? LEVEL - j * 0.0004 : BATT;   // 6 kiare, il campo pende verso sud
    }
    for (const i of [10, 11]) this.b[3 * KH.w + i] = LEVEL;      // primo nakka già aperto nella prima kiara
  }
  cell(x, z) { const i = Math.floor((x - KH.x) / KH.s), j = Math.floor((z - KH.z) / KH.s); return i < 0 || j < 0 || i >= KH.w || j >= KH.h ? -1 : j * KH.w + i; }
  /** Avanza di dt secondi a passi fissi; inflow in m³/s entra in testa al khaal, dalla hauddi. */
  step(dt, inflow) {
    this.t = Math.min(this.t + dt, TICK * 4);
    while (this.t >= TICK) { this.t -= TICK; this.tick(TICK, inflow); }
  }
  tick(dt, inflow) {
    const { b, d, f, solid } = this, n = b.length, w = KH.w;
    for (const k of [w, 2 * w]) d[k] += inflow * dt / 2 / AREA;
    for (let k = 0; k < n; k++) {
      if (solid[k]) continue;
      const hk = b[k] + d[k], i = k % w; let out = 0;
      for (let q = 0; q < 4; q++) {
        const m = k + DIRS[q];
        if ((q === 0 && i === w - 1) || (q === 1 && i === 0) || m < 0 || m >= n || solid[m]) { f[k * 4 + q] = 0; continue; }
        out += f[k * 4 + q] = Math.max(0, f[k * 4 + q] * 0.985 + dt * C * (hk - b[m] - d[m]));   // 0.985: attrito sul fondo
      }
      if (out * dt > d[k] * AREA) { const s = d[k] * AREA / (out * dt); for (let q = 0; q < 4; q++) f[k * 4 + q] *= s; }   // non esce più acqua di quella che c'è
    }
    for (let k = 0; k < n; k++) {
      if (solid[k]) continue;
      let v = 0;
      for (let q = 0; q < 4; q++) { const m = k + DIRS[q]; v -= f[k * 4 + q]; if (m >= 0 && m < n) v += f[m * 4 + (q ^ 1)]; }
      d[k] = Math.max(0, d[k] + v * dt / AREA - (d[k] > 0 ? SOAK * dt : 0));
      if (b[k] > BATT - 0.03 && this.rand() < dt * this.strain(k)) { b[k] = LEVEL - 0.01; this.edited = true; this.broke.push(k); }   // la batt cede
    }
  }
  /** Probabilità al secondo che una batt ceda: piccola se l'acqua spinge, alta se sta per tracimare. */
  strain(k) {
    let top = 0; for (const q of DIRS) { const m = k + q; if (m >= 0 && m < this.b.length && !this.solid[m] && this.d[m] > WET) top = Math.max(top, this.b[m] + this.d[m]); }
    return top > this.b[k] - 0.02 ? 0.25 : top - LEVEL > 0.6 * (this.b[k] - LEVEL) ? 0.0004 : 0;
  }
  /** Colpo di kahi: up = alza la batt (mitti), altrimenti scava (apre il nakka, fa la khala). */
  shape(x, z, up) {
    let n = 0;
    for (const [ox, oz] of [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) {
      const k = this.cell(x + ox, z + oz); if (k < 0 || this.solid[k]) continue;
      const v = Math.fround(Math.min(BATT, Math.max(0, this.b[k] + (up ? 0.03 : -0.03)))); if (v !== this.b[k]) { this.b[k] = v; n++; }
    }
    if (n) this.edited = true;
    return n;
  }
  volume() { let v = 0; for (let k = 0; k < this.d.length; k++) v += this.d[k]; return v * AREA; }
  /** Bagna le celle da 1 m del campo dove arriva l'acqua (anche mezzo metro accanto: la terra la tira su). Ritorna le celle cambiate. */
  soak(farm) {
    let changed = 0;
    for (let fj = 0; fj < FIELD.h; fj++) for (let fi = 0; fi < FIELD.w; fi++) {
      const c = (fj * FIELD.w + fi) * 4 + 1; if (farm.cells[c]) continue;
      let wet = false;
      for (let s = 0; s < 4 && !wet; s++) { const k = (4 + fj * 2 + (s >> 1)) * KH.w + 4 + fi * 2 + (s & 1); for (const q of [0, ...DIRS]) if (this.d[k + q] > WET) { wet = true; break; } }
      if (wet) { farm.cells[c] = 255; changed++; }
    }
    return changed;
  }
}
