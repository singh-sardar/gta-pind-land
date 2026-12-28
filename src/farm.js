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
  /** L'acqua avanza dal lato del khaal (z minimo): front in metri. */
  flood(front) {
    let changed = 0;
    for (let j = 0; j < Math.min(FIELD.h, front); j++) for (let i = 0; i < FIELD.w; i++) {
      const wobble = 1.5 * Math.sin(i * 0.7) + Math.sin(i * 0.31 + 2);
      const k = (j * FIELD.w + i) * 4 + 1;
      if (j + wobble < front - 2.5 && !this.cells[k]) { this.cells[k] = 255; changed++; }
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
}

/** Salute del grano (0.6-1.2) dopo dt secondi di questo meteo: la pioggia di gennaio aiuta, vento e temporali di aprile lo piegano. */
export function cropHealth(h, season, w, dt) {
  if (season === 0) return 1;
  const d = season === 1 ? w.rain * 0.0016 : -(Math.max(0, w.wind - 1) * 0.0022 + Math.max(0, w.rain - 0.3) * 0.0014);
  return Math.min(1.2, Math.max(0.6, h + d * dt));
}
