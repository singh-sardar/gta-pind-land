import { houses, spots, toWorld, PLACES } from './layout.js';
import { route } from './nav.js';

/*  Lavori ripetibili per guadagnare. Un lavoro è solo dati, così si salva: { kind, stops: [{x, z, r}], n, left, pay, tip }. */
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const shuffle = a => a.map(v => [Math.random(), v]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
/** Davanti alla porta di una casa, sul gali. */
export const door = h => ({ ...toWorld(h, 0, 7), r: 2.6 });
/** Giro del latte: quattro porte vicine a casa, una dopo l'altra. */
export function milkRound() {
  const near = [...houses].sort((a, b) => dist(a, PLACES.haveli) - dist(b, PLACES.haveli)).slice(0, 14), stops = []; let at = PLACES.haveli;
  const left = shuffle(near).slice(0, 4).map(door); while (left.length) { left.sort((a, b) => dist(a, at) - dist(b, at)); stops.push(at = left.shift()); }
  return { kind: 'milk', stops, n: 0, left: 330, pay: 60, tip: 100 };
}
/** Consegna dalla bottega a un luogo del pind: la paga cresce con la strada. */
export function parcel(from) {
  const to = shuffle(spots.filter(s => dist(s, from) > 45))[0], m = route(from, to).length;
  return { kind: 'parcel', stops: [{ x: to.x, z: to.z, r: Math.min(to.r, 8), id: to.id }], n: 0, left: Math.round(m / 2 + 45), pay: Math.round((60 + m * 0.6) / 10) * 10, tip: Math.round(m * 0.03) * 10 };
}
export const target = j => j && j.stops[j.n];
/** Consegna alla tappa attuale: ritorna quanto si incassa e se il lavoro è finito. */
export function deliver(j) { j.n++; const over = j.n >= j.stops.length; return { over, money: j.pay + (over && j.left > 0 ? j.tip : 0), inTime: j.left > 0 }; }
