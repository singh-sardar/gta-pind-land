// Stato del campo del giocatore: griglia di celle da 1 m. Nessuna dipendenza da three, così è testabile.
export const FIELD = { x: 90, z: 28, w: 30, h: 24 };
export const YIELD_Q = 42;      // quintali se tutto il campo è seminato e irrigato (2 killa a ~21 q)
export const MSP = 2610;        // ₹/quintale, grano, raccolto aprile 2027

const N = FIELD.w * FIELD.h;
export class Farm {
  constructor(saved) {
    // 4 byte per cella: arato, bagnato, seminato, mietuto (0 o 255), pronti per una DataTexture RGBA.
    this.cells = new Uint8Array(N * 4);
    if (saved?.length === N * 4) this.cells.set(saved);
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
    for (let i = 0; i < N; i++) if (this.cells[i * 4 + 2]) q += this.cells[i * 4 + 1] ? 1 : 0.5;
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
