// Kheti on bought plots: growth, harvest, mandi price, hired help and wages. Only data and pure functions, so it is testable.
// A plot is { crop, g, t, water, heap, task }: g = growth 0..1 (-1 = bare or stubble), t = last in-game hour seen,
// heap = quintals cut and waiting at the field, task = { kind, left } work the hired hands are doing.
import { CROPS } from './layout.js';

export const KILLA = 4047;                                       // m², one acre
/** Per crop: hours to ripen (watered), quintals per killa, ₹ per quintal at the mandi. */
export const CROP_TABLE = {
  [CROPS.wheat]: { hours: 72, q: 21, price: 2610 },
  [CROPS.mustard]: { hours: 60, q: 8, price: 6200 },
  [CROPS.fodder]: { hours: 48, q: 180, price: 200 },
  [CROPS.ganna]: { hours: 120, q: 300, price: 401 },
  [CROPS.aloo]: { hours: 72, q: 100, price: 700 },
  [CROPS.gobhi]: { hours: 72, q: 90, price: 800 },
  [CROPS.genda]: { hours: 60, q: 40, price: 1500 },
};
export const DRY = { grow: 0.5, yield: 0.75 };                   // unwatered: grows at half speed and gives 75%
/** ₹ a day for each hired hand on one plot. */
export const WAGES = { labour: 1800, sepi: 400, driver: 800 };   // labour = a team of four at ₹450
export const TASK_HOURS = { sow: 3, water: 2, cut: 4, haul: 3 };

export const now = save => save.day * 24 + save.clock;
export const newPlot = (crop, t) => ({ crop, g: -1, t, water: false, heap: 0, task: null });
export const ripe = p => p.g >= 1;
export const sown = p => p.g >= 0;

/** Growth after the hours passed since p.t. */
export function grow(p, t) {
  const dh = Math.max(0, t - p.t); p.t = t;
  if (sown(p) && !ripe(p)) p.g = Math.min(1, p.g + dh / CROP_TABLE[p.crop].hours * (p.water ? 1 : DRY.grow));
  return p;
}
/** Hours left until a sown plot is ripe. */
export const toRipe = p => (1 - p.g) * CROP_TABLE[p.crop].hours / (p.water ? 1 : DRY.grow);
/** Quintals a ripe plot of `area` m² gives, to one decimal. */
export const harvestQ = (p, area) => Math.round(CROP_TABLE[p.crop].q * area / KILLA * (p.water ? 1 : DRY.yield) * 10) / 10;
/** What the arhtiya pays for q quintals of this crop. */
export const pay = (crop, q) => Math.round(CROP_TABLE[crop].price * q);

/** The work itself, the same whoever does it. Returns ₹ earned (only 'haul' earns). */
export function finish(p, kind, area) {
  if (kind === 'sow') { p.g = 0; p.water = false; }
  else if (kind === 'water') p.water = true;
  else if (kind === 'cut') { p.heap += harvestQ(p, area); p.g = -1; p.water = false; }
  else if (kind === 'haul') { const r = pay(p.crop, p.heap); p.heap = 0; return r; }
  return 0;
}
/** Next job for the hands hired on this plot ({ labour, sepi, driver }), or null. */
export function nextTask(p, h = {}) {
  if (h.labour && ripe(p)) return 'cut';
  if (h.driver && p.heap > 0) return 'haul';
  if (h.sepi && sown(p) && !ripe(p) && !p.water) return 'water';
  if (h.labour && !sown(p) && p.crop != null) return 'sow';
  return null;
}
/** Hired hands work for the hours passed. Returns the finished tasks with what they earned: [{ kind, money }]. */
export function work(p, h = {}, t, area) {
  const out = []; let dh = Math.max(0, t - p.t);
  while (dh > 0) {
    if (p.task && nextTask(p, h) !== p.task.kind) p.task = null;   // dismissed, or the player did it first
    if (!p.task) {
      const k = nextTask(p, h);
      if (!k) { if (!sown(p) || ripe(p) || !h.labour) break; const w = Math.min(dh, toRipe(p)); grow(p, p.t + w); dh -= w; continue; }   // wait for the crop to ripen, then cut it
      p.task = { kind: k, left: TASK_HOURS[k] };
    }
    const step = Math.min(dh, p.task.left);
    grow(p, p.t + step); dh -= step; p.task.left -= step;
    if (p.task.left <= 1e-9) { const kind = p.task.kind; p.task = null; out.push({ kind, money: finish(p, kind, area) }); }
  }
  grow(p, t);
  return out;
}
/** Daily wage of everyone hired: hired = { plotId: { labour, sepi, driver } }. */
export const wageBill = hired => Object.values(hired).reduce((n, h) => n + Object.keys(WAGES).reduce((m, k) => m + (h[k] ? WAGES[k] : 0), 0), 0);
/** Pays the wages for every day from paid+1 to day. Stops (and lets everyone go) on the first day the money is short.
    Returns { money, paid, days, stopped }. */
export function payday(hired, money, paid, day) {
  const bill = wageBill(hired); let days = 0;
  if (!bill) return { money, paid: day, days, stopped: false };
  while (paid < day) { if (money < bill) return { money, paid: day, days, stopped: true }; money -= bill; paid++; days++; }
  return { money, paid, days, stopped: false };
}
