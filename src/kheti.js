// Kheti on bought plots: growth, harvest, mandi price, hired help and wages. Only data and pure functions, so it is testable.
// A plot is { crop, g, t, water, heap, task, round, wet }: g = growth 0..1 (-1 = bare or stubble), t = last in-game hour seen,
// heap = quintals cut and waiting at the field, task = { kind, left } work the hired hands are doing,
// round = pickings or cuttings done this crop, wet = hour of the last watering. Plots from older saves lack the last two.
import { CROPS } from './layout.js';

export const KILLA = 4047;                                       // m², one acre
/** Game seasons (save.season): 0 Kattak and 1 Poh are rabi, 2 Vaisakh opens the kharif sowing after the wheat harvest. */
export const RABI = [0, 1], KHARIF = [2];
/** Per crop: hours to ripen (watered), quintals per killa (per picking or cutting when it has rounds), ₹ a quintal in each season,
    the seasons it can be sown in, which mandi buys it, and its own way:
    rounds = pickings or cuttings before the field is bare, regrow = growth left after each one (it grows back from there),
    dries = hours the water stands before the field needs flooding again (paddy), how = the harvest work (estate.js texts). */
export const CROP_TABLE = {
  [CROPS.wheat]: { hours: 72, q: 21, price: [2600, 2650, 2425], sow: [0], mandi: 'dana', how: 'reap' },
  [CROPS.mustard]: { hours: 60, q: 8, price: [6200, 6300, 5950], sow: [0], mandi: 'dana', how: 'reap' },
  [CROPS.fodder]: { hours: 48, q: 80, price: [220, 180, 300], sow: [0, 1], mandi: 'sabzi', how: 'fodder', rounds: 3, regrow: 0.4 },
  [CROPS.ganna]: { hours: 120, q: 300, price: [401, 401, 380], sow: [0, 2], mandi: 'dana', how: 'cane' },
  [CROPS.aloo]: { hours: 72, q: 100, price: [900, 600, 800], sow: [0, 1], mandi: 'sabzi', how: 'dig' },
  [CROPS.gobhi]: { hours: 72, q: 90, price: [1200, 700, 1400], sow: [0, 1], mandi: 'sabzi', how: 'cut' },
  [CROPS.genda]: { hours: 60, q: 40, price: [2500, 1800, 1200], sow: [0, 2], mandi: 'sabzi', how: 'pick' },
  [CROPS.jhona]: { hours: 96, q: 28, price: [2369, 2400, 2500], sow: [2], mandi: 'dana', how: 'reap', dries: 24 },
  [CROPS.narma]: { hours: 96, q: 3, price: [7710, 7900, 8100], sow: [2], mandi: 'dana', how: 'cotton', rounds: 3, regrow: 0.75 },
  [CROPS.makki]: { hours: 72, q: 20, price: [2225, 2300, 2400], sow: [2], mandi: 'dana', how: 'cobs' },
  [CROPS.sunflower]: { hours: 72, q: 7, price: [6400, 6600, 6000], sow: [1], mandi: 'dana', how: 'heads' },
};
/** Can this crop be sown in this game season? */
export const inSeason = (crop, season) => CROP_TABLE[crop].sow.includes(season);
/** ₹ a quintal today at the mandi. */
export const rate = (crop, season = 0) => CROP_TABLE[crop].price[season] ?? CROP_TABLE[crop].price[0];
/** Crops a mandi ('dana' grain market, 'sabzi' vegetable market) buys. */
export const buys = mandi => Object.keys(CROP_TABLE).map(Number).filter(c => CROP_TABLE[c].mandi === mandi);
export const DRY = { grow: 0.5, yield: 0.75 };                   // unwatered: grows at half speed and gives 75%
/** ₹ a day for each hired hand on one plot. */
export const WAGES = { labour: 1800, sepi: 400, driver: 800 };   // labour = a team of four at ₹450
export const TASK_HOURS = { sow: 3, water: 2, cut: 4, haul: 3 };

export const now = save => save.day * 24 + save.clock;
export const newPlot = (crop, t) => ({ crop, g: -1, t, water: false, heap: 0, task: null, round: 0, wet: t });
export const ripe = p => p.g >= 1;
export const sown = p => p.g >= 0;

/** Growth after the hours passed since p.t. Paddy's standing water dries up after `dries` hours, then it grows as if dry. */
export function grow(p, t) {
  const c = CROP_TABLE[p.crop], dh = Math.max(0, t - p.t);
  let wet = p.water ? (c.dries ? Math.max(0, Math.min(dh, (p.wet ?? p.t) + c.dries - p.t)) : dh) : 0;
  if (sown(p) && !ripe(p)) p.g = Math.min(1, p.g + (wet + (dh - wet) * DRY.grow) / c.hours);
  if (c.dries && p.water && t >= (p.wet ?? p.t) + c.dries) p.water = false;
  p.t = Math.max(p.t, t);
  return p;
}
/** Hours left until a sown plot is ripe (as it is watered now). */
export const toRipe = p => (1 - p.g) * CROP_TABLE[p.crop].hours / (p.water ? 1 : DRY.grow);
/** Quintals a ripe plot of `area` m² gives, to one decimal. Unwatered gives less; paddy pays for missed floods in time instead (its water always dries). */
export const harvestQ = (p, area) => Math.round(CROP_TABLE[p.crop].q * area / KILLA * (p.water || CROP_TABLE[p.crop].dries ? 1 : DRY.yield) * 10) / 10;
/** What the arhtiya pays for q quintals of this crop in this season. */
export const pay = (crop, q, season) => Math.round(rate(crop, season) * q);
/** Pickings or cuttings done and still to come. */
export const rounds = p => CROP_TABLE[p.crop].rounds ?? 1;

/** The work itself, the same whoever does it. Returns ₹ earned (only 'haul' earns, at the season's rate). */
export function finish(p, kind, area, season) {
  const c = CROP_TABLE[p.crop];
  if (kind === 'sow') { p.g = 0; p.water = false; p.round = 0; }
  else if (kind === 'water') { p.water = true; p.wet = p.t; }
  else if (kind === 'cut') {
    p.heap = Math.round((p.heap + harvestQ(p, area)) * 10) / 10; p.round = (p.round ?? 0) + 1;
    if (p.round < rounds(p)) p.g = c.regrow;                       // cotton waits for the next bolls, berseem grows back
    else { p.g = -1; p.water = false; p.round = 0; }
  }
  else if (kind === 'haul') { const r = pay(p.crop, p.heap, season); p.heap = 0; return r; }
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
export function work(p, h = {}, t, area, season) {
  const out = []; let dh = Math.max(0, t - p.t);
  while (dh > 0) {
    if (p.task && nextTask(p, h) !== p.task.kind) p.task = null;   // dismissed, or the player did it first
    if (!p.task) {
      const k = nextTask(p, h);
      if (!k) {                                                    // wait until there is work: the crop ripe for the labourers, the paddy dry for the sepi
        const c = CROP_TABLE[p.crop], growing = sown(p) && !ripe(p), w = Math.min(h.labour && growing ? toRipe(p) : Infinity, h.sepi && growing && c.dries && p.water ? (p.wet ?? p.t) + c.dries - p.t : Infinity);
        if (w === Infinity) break; const step = Math.min(dh, Math.max(0.01, w)); grow(p, p.t + step); dh -= step; continue;
      }
      p.task = { kind: k, left: TASK_HOURS[k] };
    }
    const step = Math.min(dh, p.task.left);
    grow(p, p.t + step); dh -= step; p.task.left -= step;
    if (p.task.left <= 1e-9) { const kind = p.task.kind; p.task = null; out.push({ kind, money: finish(p, kind, area, season) }); }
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
