// Mappa del campo mentre si lavora: copertura del lavoro in corso, righe avanti e indietro come un robot aspirapolvere, prossimo checkpoint.
// Solo logica, niente DOM: il disegno sta in ui.fieldMap.
import { Farm, FIELD } from './farm.js';

export const LANE = 3, LANES = FIELD.h / LANE, DONE = 0.9;   // righe da 3 m (la passata della seminatrice), fatta al 90%
const CH = { till: 'till', sow: 'sow', khala: 'water', cut: 'cut' };   // lavoro a mano o col trattore → canale della Farm

/** Quota fatta di ogni riga per il canale ch. */
export function lanes(farm, ch) {
  const c = Farm.CH[ch], out = [];
  for (let l = 0; l < LANES; l++) {
    let n = 0;
    for (let j = l * LANE; j < (l + 1) * LANE; j++) for (let i = 0; i < FIELD.w; i++) if (farm.cells[(j * FIELD.w + i) * 4 + c]) n++;
    out.push(n / (LANE * FIELD.w));
  }
  return out;
}

/** Prossimo checkpoint: la prima riga non fatta, nel suo verso (pari verso est, dispari verso ovest), alla prima cella da fare. */
export function next(farm, ch, done = lanes(farm, ch)) {
  const l = done.findIndex(v => v < DONE); if (l < 0) return null;
  const c = Farm.CH[ch], east = l % 2 === 0;
  for (let s = 0; s < FIELD.w; s++) {
    const i = east ? s : FIELD.w - 1 - s;
    for (let j = l * LANE; j < (l + 1) * LANE; j++) if (!farm.cells[(j * FIELD.w + i) * 4 + c]) return { lane: l, east, x: FIELD.x + i + 0.5, z: FIELD.z + l * LANE + LANE / 2 };
  }
  return { lane: l, east, x: FIELD.x + (east ? FIELD.w : 0), z: FIELD.z + l * LANE + LANE / 2 };
}

/** Lavoro chiesto dal passo di missione: `field` se il passo lo dice, se no il canale che il suo tick/progress misura (anche minificato). */
export function stepJob(step) {
  const ch = step?.field ?? /fraction\(["'`](till|sow|water|cut)["'`]\)/.exec(String(step?.tick) + String(step?.progress))?.[1];
  return ch === 'water' ? 'khala' : ch ?? null;
}

/** Segue il lavoro: `update` ritorna lo stato da disegnare, o null quando non si lavora il campo. */
export class FieldMap {
  constructor() { this.job = null; this.idle = 0; this.trail = []; }
  /** auto: lavoro della missione in corso, apre il pannello da solo quando si è nel khet o lì vicino (a piedi o su un mezzo). */
  update(dt, farm, job, x, z, auto) {
    const near = x > FIELD.x - 8 && x < FIELD.x + FIELD.w + 8 && z > FIELD.z - 8 && z < FIELD.z + FIELD.h + 8;
    if (!job && near) job = auto;
    if (job && CH[job]) { if (CH[job] !== CH[this.job]) this.trail = []; this.job = job; this.idle = 0; }
    else if ((this.idle += dt) > 6 || !near) this.job = null;   // resta qualche secondo fra una passata e l'altra
    if (!this.job) return null;
    const last = this.trail.at(-1);
    if (!last || Math.hypot(x - last[0], z - last[1]) > 0.6) { this.trail.push([x, z]); if (this.trail.length > 600) this.trail.shift(); }
    const ch = CH[this.job], done = lanes(farm, ch);
    return { job: this.job, ch, cells: farm.cells, pct: farm.fraction(ch), lanes: done, next: next(farm, ch, done), trail: this.trail };
  }
}
