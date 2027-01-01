// Pianta del pind (metri, x = est, z = sud). Solo dati e funzioni pure.
import { FIELD } from './farm.js';

export const WORLD = 1160, LIMIT = 555;                         // il pind vecchio sta al centro: prima il mondo era 640 m e il limite 300
export const POND = { x: 58, z: -104, rx: 21, rz: 15 };
export const CANAL = { x: -208, w: 6, bridge: -5 };                 // nehr nord-sud, si passa solo sul ponte
export const KHAAL = { x0: 88.2, x1: 121, z: 26.6 };           // canaletta tra tubewell e campo
export const PLACES = {
  haveli: { x: 57, z: 40, rot: 1 },                          // rot in quarti di giro: il cancello guarda a est, verso la phirni
  tubewell: { x: 85.4, z: 26.6, rot: 0 }, motor: { x: 85.5, z: 19.2, rot: 1 },
  gurdwara: { x: -25, z: -31, rot: 0 }, nishan: { x: -14.2, z: -20.5 }, langar: { x: -37.1, z: -34, rot: 1 },
  sarovar: { x: -8.8, z: -32, rot: 0 }, joda: { x: -25, z: -15.5, rot: 0 },   // sarovar a levante del gurdwara; jora ghar e rubinetti ai lati del sentiero d'ingresso
  mandi: { x: 32, z: 176, rot: 3 }, sath: { x: 0, z: 0 }, shop: { x: 8.6, z: 17.5, rot: 3 },
  tower: { x: -62, z: 52, rot: 0 }, tractorStart: { x: 69.5, z: 33, heading: 0 },
  shamiana: { x: 24, z: -114, rot: 0 },
  implements: { x: 86, z: 46 }, mustard: { x: -115, z: 22 },
};

/** Punto locale di un edificio ruotato di `rot` quarti di giro → mondo. */
export function toWorld(place, lx, lz) {
  const r = (place.rot ?? 0) & 3, [x, z] = r === 0 ? [lx, lz] : r === 1 ? [lz, -lx] : r === 2 ? [-lx, -lz] : [-lz, lx];
  return { x: place.x + x, z: place.z + z };
}

const seeded = seed => (s => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296)(seed);
let rnd = seeded(20261228);   // la parte nuova (in fondo) usa un altro seme: il pind vecchio resta identico

/* ---- Campi: griglia di killa (60 x 67 m) attorno all'abitato ---- */
// Le rotazioni sono quelle vere: patata → mais primaverile, cavolfiore → girasole.
export const CROPS = { wheat: 0, mustard: 1, fodder: 2, ganna: 3, aloo: 4, gobhi: 5, genda: 6, orchard: 7, jhona: 8, narma: 9, makki: 10, sunflower: 11 };   // 8+ only grow on bought plots
export const CROP_NAMES = [['Wheat', 'ਕਣਕ'], ['Mustard', 'ਸਰ੍ਹੋਂ'], ['Berseem fodder', 'ਬਰਸੀਮ'], ['Sugarcane', 'ਗੰਨਾ'], ['Potato', 'ਆਲੂ'], ['Cauliflower', 'ਗੋਭੀ'], ['Marigold', 'ਗੇਂਦਾ'], ['Kinnow orchard', 'ਕਿੰਨੂ ਦਾ ਬਾਗ਼'], ['Paddy (jhona)', 'ਝੋਨਾ'], ['Cotton (narma)', 'ਨਰਮਾ'], ['Maize (makki)', 'ਮੱਕੀ'], ['Sunflower', 'ਸੂਰਜਮੁਖੀ']];
/** Far-canopy slot of a crop: the canopy (ground.js) only knows the first eight, so the new crops borrow a look-alike. */
export const canopySlot = c => c < 8 ? c : [CROPS.fodder, CROPS.aloo, CROPS.aloo, CROPS.gobhi][c - 8];
export const fields = [];
export const OPEN = [[-84, 66], [-146, -143], [146, -74], [-270, -5]];
{
  const xs = [-332, -270, -208, -146, -84, -7, 7, 84, 146, 208, 270, 332];
  const zs = [-350, -281, -212, -143, -74, -5, 66, 143, 212, 281, 350];
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    const [x0, x1, z0, z1] = [xs[i], xs[i + 1], zs[j], zs[j + 1]];
    const core = x0 >= -84 && x1 <= 84 && z0 >= -74 && z1 <= 66;
    const road = x0 === -7 && z0 >= 66;
    const pond = x0 === 7 && z0 === -143, mandi = x0 === 7 && z0 === 143, own = x0 === 84 && z0 === -5;
    const r = rnd();
    const open = OPEN.some(([a, b]) => a === x0 && b === z0);         // spazi comuni con i luoghi da scoprire
    if (core || road || pond || mandi || own || open) continue;
    let crop = r < 0.3 ? CROPS.wheat : r < 0.41 ? CROPS.mustard : r < 0.52 ? CROPS.fodder : r < 0.7 ? CROPS.ganna : r < 0.84 ? CROPS.aloo : r < 0.91 ? CROPS.gobhi : r < 0.95 ? CROPS.genda : CROPS.orchard;
    if (x0 === -146 && z0 === -5) crop = CROPS.mustard;       // la sarson di Shinda
    if (x0 === 84 && z0 === -74) crop = CROPS.ganna;
    if (x0 === 84 && z0 === 66) crop = CROPS.wheat; if (x0 === -146 && z0 === -74) crop = CROPS.orchard; if (x0 === -84 && z0 === 143) crop = CROPS.genda; if (x0 === 7 && z0 === 66) crop = CROPS.gobhi;
    fields.push({ x0: x0 + (x0 === CANAL.x ? 7 : 1.2), x1: x1 - (x1 === CANAL.x ? 7 : 1.2), z0: z0 + 1.2, z1: z1 - 1.2, crop });
  }
  fields.push({ x0: 124, x1: 144.8, z0: -3.8, z1: 64.8, crop: CROPS.mustard }, { x0: 91, x1: 121, z0: 55.5, z1: 64.8, crop: CROPS.fodder },
    { x0: 91, x1: 121, z0: -3.8, z1: 12, crop: CROPS.wheat });
}
/* ---- Luoghi da scoprire: modello (se da costruire), posizione, nome, curiosità ---- */
export const spots = [
  { id: 'sath', x: 0, z: 0, r: 12, name: ['The Sath', 'ਸੱਥ'], note: ['Elders meet under the bohar to play cards and settle the whole world’s problems.', 'ਬੋਹੜ ਹੇਠ ਬਜ਼ੁਰਗ ਤਾਸ਼ ਖੇਡਦੇ ਤੇ ਸਾਰੀ ਦੁਨੀਆ ਦੇ ਮਸਲੇ ਨਿਬੇੜਦੇ ਨੇ।'] },
  { id: 'gurdwara', x: -25, z: -22, r: 14, name: ['Gurdwara Sahib', 'ਗੁਰਦੁਆਰਾ ਸਾਹਿਬ'], note: ['Langar is open to everyone. Cover your head and leave your shoes outside.', 'ਲੰਗਰ ਸਭ ਲਈ ਖੁੱਲ੍ਹਾ ਹੈ। ਸਿਰ ਢਕੋ ਤੇ ਜੁੱਤੀ ਬਾਹਰ ਲਾਹੋ।'] },
  { id: 'chhauni', x: -67, z: -43, r: 9, name: ['The Nihang chhauni', 'ਨਿਹੰਗ ਸਿੰਘਾਂ ਦੀ ਛਾਉਣੀ'], note: ['The Nihang Singhs in blue bana keep gatka alive. It is taught for calm, never for anger.', 'ਨੀਲੇ ਬਾਣੇ ਵਾਲੇ ਨਿਹੰਗ ਸਿੰਘ ਗਤਕੇ ਨੂੰ ਜਿਉਂਦਾ ਰੱਖਦੇ ਨੇ। ਇਹ ਸਹਿਜ ਲਈ ਸਿਖਾਇਆ ਜਾਂਦਾ ਹੈ, ਗੁੱਸੇ ਲਈ ਨਹੀਂ।'] },
  { id: 'motor', x: 85.5, z: 22, r: 9, name: ['The Bhangal motor', 'ਭੰਗਲਾਂ ਦੀ ਮੋਟਰ'], note: ['In summer the tubewell tank is the best swimming pool in the pind.', 'ਗਰਮੀਆਂ ਵਿੱਚ ਮੋਟਰ ਦੀ ਹੌਦੀ ਪਿੰਡ ਦਾ ਸਭ ਤੋਂ ਵਧੀਆ ਸਵਿਮਿੰਗ ਪੂਲ ਹੈ।'] },
  { id: 'chhappar', x: 58, z: -104, r: 28, name: ['The Chhappar', 'ਛੱਪੜ'], note: ['The village pond: lotus, herons and buffaloes cooling off.', 'ਪਿੰਡ ਦਾ ਛੱਪੜ: ਕਮਲ, ਬਗਲੇ ਤੇ ਠੰਢੀਆਂ ਹੁੰਦੀਆਂ ਮੱਝਾਂ।'] },
  { id: 'mandi', x: 24, z: 176, r: 18, name: ['Dana Mandi', 'ਦਾਣਾ ਮੰਡੀ'], note: ['At Vaisakhi the whole yard disappears under golden wheat.', 'ਵਿਸਾਖੀ ਵੇਲੇ ਸਾਰੀ ਮੰਡੀ ਸੁਨਹਿਰੀ ਕਣਕ ਹੇਠ ਲੁਕ ਜਾਂਦੀ ਹੈ।'] },
  { id: 'nehr', model: 'canal_bridge', x: -208, z: -5, rot: 0, r: 12, name: ['The Nehr bridge', 'ਨਹਿਰ ਦਾ ਪੁਲ'], note: ['Doaba means “land of two waters”: it lies between the Beas and the Sutlej.', 'ਦੁਆਬਾ ਮਤਲਬ ਦੋ ਪਾਣੀਆਂ ਦੀ ਧਰਤੀ: ਬਿਆਸ ਤੇ ਸਤਲੁਜ ਦੇ ਵਿਚਕਾਰ।'] },
  { id: 'khuh', model: 'khuh', x: -236, z: 22, rot: 1, r: 12, name: ['The old Khuh', 'ਪੁਰਾਣਾ ਖੂਹ'], note: ['Before tubewells, oxen turned this Persian wheel to water the fields.', 'ਮੋਟਰਾਂ ਤੋਂ ਪਹਿਲਾਂ ਬਲਦ ਹਲਟ ਗੇੜ ਕੇ ਖੇਤਾਂ ਨੂੰ ਪਾਣੀ ਲਾਉਂਦੇ ਸੀ।'] },
  { id: 'machan', model: 'machan', x: -222, z: 50, rot: 2, r: 9, name: ['The Manha', 'ਮਨ੍ਹਾ'], note: ['A lookout for guarding the crop at night from wild boar and nilgai.', 'ਰਾਤ ਨੂੰ ਸੂਰਾਂ ਤੇ ਰੋਝਾਂ ਤੋਂ ਫ਼ਸਲ ਦੀ ਰਾਖੀ ਲਈ ਮਨ੍ਹਾ।'] },
  { id: 'akhara', model: 'akhara', x: -30, z: 94, rot: 0, r: 11, name: ['The Akhara', 'ਅਖਾੜਾ'], note: ['Every Doaba village loves its chhinj, the wrestling fair. Step in if you dare.', 'ਦੁਆਬੇ ਦੇ ਪਿੰਡਾਂ ਵਿੱਚ ਛਿੰਝ ਦਾ ਵੱਖਰਾ ਹੀ ਚਾਅ। ਹਿੰਮਤ ਹੈ ਤਾਂ ਆ ਜਾ।'] },
  { id: 'kabaddi', model: 'kabaddi_ground', x: -52, z: 116, rot: 0, r: 12, name: ['Kabaddi ground', 'ਕਬੱਡੀ ਦਾ ਮੈਦਾਨ'], note: ['One breath, one raid: “kabaddi, kabaddi, kabaddi…”', 'ਇੱਕ ਸਾਹ, ਇੱਕ ਰੇਡ: “ਕਬੱਡੀ, ਕਬੱਡੀ, ਕਬੱਡੀ…”'] },
  { id: 'school', model: 'school', x: -62, z: 88, rot: 1, r: 14, name: ['The village school', 'ਪਿੰਡ ਦਾ ਸਕੂਲ'], note: ['You carved your name on the last desk. Masterji still remembers.', 'ਅਖੀਰਲੇ ਡੈਸਕ ’ਤੇ ਤੂੰ ਆਪਣਾ ਨਾਂ ਖੁਣਿਆ ਸੀ। ਮਾਸਟਰ ਜੀ ਨੂੰ ਅਜੇ ਵੀ ਯਾਦ ਹੈ।'] },
  { id: 'dhaba', model: 'dhaba', x: 17, z: 206, rot: 3, r: 11, name: ['Highway Dhaba', 'ਢਾਬਾ'], note: ['Dal makhani, tandoori roti and tea strong enough to start a truck.', 'ਦਾਲ ਮੱਖਣੀ, ਤੰਦੂਰੀ ਰੋਟੀ ਤੇ ਟਰੱਕ ਸਟਾਰਟ ਕਰਨ ਜੋਗੀ ਕੜਕ ਚਾਹ।'] },
  { id: 'bus', model: 'bus_stop', x: 9.5, z: 149, rot: 3, r: 8, name: ['Bus adda', 'ਬੱਸ ਅੱਡਾ'], note: ['From this bench half of Doaba left for Canada, England and Italy.', 'ਇਸੇ ਅੱਡੇ ਤੋਂ ਅੱਧਾ ਦੁਆਬਾ ਕੈਨੇਡਾ, ਇੰਗਲੈਂਡ ਤੇ ਇਟਲੀ ਤੁਰ ਗਿਆ।'] },
  { id: 'bhatta', model: 'bhatta', x: -114, z: -108, rot: 0, r: 22, name: ['The Bhatta', 'ਭੱਠਾ'], note: ['Every house in the pind was born in this brick kiln.', 'ਪਿੰਡ ਦਾ ਹਰ ਘਰ ਇਸੇ ਭੱਠੇ ਦੀਆਂ ਇੱਟਾਂ ਤੋਂ ਬਣਿਆ।'] },
  { id: 'gur', model: 'gur_kulhari', x: 172, z: -34, rot: 0, r: 13, name: ['The Kulhari', 'ਕੁਲ੍ਹਾੜੀ'], note: ['Winter sugarcane juice is boiled into fresh, warm gur. Doaba is cane country.', 'ਸਿਆਲ ਵਿੱਚ ਗੰਨੇ ਦਾ ਰਸ ਕਾੜ੍ਹ ਕੇ ਤਾਜ਼ਾ ਗੁੜ ਬਣਦਾ ਹੈ। ਦੁਆਬਾ ਗੰਨੇ ਦਾ ਇਲਾਕਾ ਹੈ।'] },
  { id: 'dairy', model: 'dairy_shed', x: 190, z: -56, rot: 1, r: 14, name: ['The dairy', 'ਡੇਅਰੀ'], note: ['Morning milking starts at four. The cows do not accept excuses.', 'ਧਾਰਾਂ ਚਾਰ ਵਜੇ ਸ਼ੁਰੂ ਹੁੰਦੀਆਂ ਨੇ। ਗਾਵਾਂ ਬਹਾਨੇ ਨਹੀਂ ਸੁਣਦੀਆਂ।'] },
];

/* ---- Strade: [punti], larghezza, tipo ---- */
export const PHIRNI = 76, PHIRNZ = 66;
const ring = [];
for (let a = 0; a <= 64; a++) {                                 // rettangolo arrotondato (superellisse)
  const t = a / 64 * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t), k = (Math.abs(c) ** 7 + Math.abs(s) ** 7) ** (-1 / 7);
  ring.push([c * k * PHIRNI, s * k * PHIRNZ]);
}
export const roads = [
  { pts: ring, w: 5.6, kind: 'asphalt' },
  { pts: [[0, 66], [0, 340]], w: 6, kind: 'asphalt' },
  { pts: [[4, 176], [16, 176]], w: 14, kind: 'dirt' },
  { pts: [[-76, 0], [76, 0]], w: 4.4, kind: 'brick' },
  { pts: [[0, -66], [0, 66]], w: 4.8, kind: 'brick' },
  { pts: [[38, 0], [38, 66]], w: 3.2, kind: 'brick' }, { pts: [[-38, -66], [-38, 66]], w: 3.2, kind: 'brick' }, { pts: [[38, -66], [38, 0]], w: 3.2, kind: 'brick' },
  { pts: [[76, 40], [89, 40]], w: 5, kind: 'dirt' }, { pts: [[78, 20], [87, 20]], w: 5, kind: 'dirt' }, { pts: [[87, 17], [87, 53]], w: 3.4, kind: 'dirt' },
  { pts: [[64, 40], [76, 40]], w: 7, kind: 'dirt' }, { pts: [[69, 28], [69, 52]], w: 6, kind: 'dirt' },
  { pts: [[-76, 6], [-86, 6]], w: 4, kind: 'dirt' }, { pts: [[40, -66], [50, -88]], w: 5, kind: 'dirt' },
  { pts: [[84, -3], [84, 66]], w: 2.4, kind: 'dirt' }, { pts: [[-84, -74], [-84, 66]], w: 2.4, kind: 'dirt' },
  { pts: [[84, 66], [84, 340]], w: 2, kind: 'dirt' }, { pts: [[-84, 66], [-84, 340]], w: 2, kind: 'dirt' }, { pts: [[84, -5], [330, -5]], w: 2.4, kind: 'dirt' }, { pts: [[-330, -5], [-84, -5]], w: 3.4, kind: 'dirt' }, { pts: [[0, 104], [-24, 100], [-44, 104], [-54, 96]], w: 3.4, kind: 'dirt' }, { pts: [[-84, -74], [-100, -96], [-112, -98]], w: 3.6, kind: 'dirt' }, { pts: [[166, -5], [168, -26], [184, -44]], w: 3.4, kind: 'dirt' }, { pts: [[-216, -5], [-226, 12], [-228, 44]], w: 2.6, kind: 'dirt' },
];

/* ---- Case lungo i gali: una fila di edifici con muri nei vuoti ---- */
// d kacha di fango, e Nanakshahi di mattoni sottili, f kothi a due piani, g casa-bottega, h dera con dalaan
export const DIM = { house_a: [10, 8], house_b: [12, 9], house_c: [8, 6], house_d: [9.2, 8.4], house_e: [9.4, 7.8], house_f: [12.2, 10], house_g: [8.6, 8.6], house_h: [13.2, 9] };
const MIX = ['house_a', 'house_b', 'house_c', 'house_d', 'house_e', 'house_f', 'house_g', 'house_a', 'house_e', 'house_g', 'house_b', 'house_h'];
const PASTEL = ['#e9d9b8', '#cfe0d2', '#e6bfae', '#b9d3dc', '#f0e2c0', '#d9c7dd', '#ead0a0', '#dfe5e0'];
export const houses = [], walls = [];
function row(axis, line, from, to, side, mix = MIX) {
  // axis 'x': la fila corre lungo x a z = line; side = verso in cui stanno le case. Il fronte guarda il gali.
  let p = from;
  const rot = axis === 'x' ? (side < 0 ? 0 : 2) : (side < 0 ? 1 : 3);
  while (p < to - 4) {
    const gap = 1 + rnd() * 3.5, kind = mix[Math.floor(rnd() * mix.length)];
    const [w, d] = DIM[kind];
    if (p + gap + w > to) { wall(p, to); break; }
    wall(p, p + gap);
    const c = p + gap + w / 2, off = line + side * (d / 2 + 0.4 + rnd() * 1.2);
    houses.push({ kind, x: axis === 'x' ? c : off, z: axis === 'x' ? off : c, rot, tint: PASTEL[Math.floor(rnd() * PASTEL.length)] });
    p += gap + w;
  }
  function wall(a, b) {
    if (b - a < 0.8) return;
    walls.push({ side, x: axis === 'x' ? (a + b) / 2 : line + side * 0.4, z: axis === 'x' ? line + side * 0.4 : (a + b) / 2, rot: axis === 'x' ? 0 : 1, len: b - a, plaster: rnd() < 0.5 });
  }
}
row('x', -2.9, 13, 36, -1); row('x', -2.9, 40, 72, -1); row('x', -2.9, -72, -40, -1);
row('x', 2.9, 13, 36, 1); row('x', 2.9, 40, 72, 1); row('x', 2.9, -36, -13, 1); row('x', 2.9, -72, -40, 1);
row('z', 3.2, 22, 60, 1); row('z', -3.2, 14, 60, -1); row('z', 3.2, -60, -14, 1);
row('z', 36, 20, 60, -1); row('z', 36, -60, -18, -1); row('z', -36, 18, 60, -1 * -1);
row('z', -40, 18, 44, -1); row('z', -40, -60, -18, -1); row('z', 40, -60, -18, 1);
houses.push({ kind: 'house_h', x: -261, z: 8.5, rot: 2, tint: PASTEL[4] }, { kind: 'house_h', x: 154, z: -14.5, rot: 0, tint: PASTEL[0] });   // dere tra i campi, il dalaan verso la strada

/* ---- Alberi ---- */
const toSeg = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * k, z - az - dz * k); };
const offRoad = (x, z, m) => roads.every(r => r.pts.every((p, i) => !i || toSeg(x, z, r.pts[i - 1], p) > r.w / 2 + m));
export const trees = [{ kind: 'bohar', x: 0, z: 0, s: 1, r: 1.2 }];
const clear = (x, z) => spots.every(s => !s.model || Math.abs(x - s.x) > 12 || Math.abs(z - s.z) > 12) && Math.abs(x - CANAL.x) > 5 && (Math.abs(x - PLACES.shamiana.x) > 11 || Math.abs(z - PLACES.shamiana.z) > 11) && Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz) > 1.12
  && !(x > FIELD.x - 1 && x < FIELD.x + FIELD.w + 1 && z > FIELD.z - 2.5 && z < FIELD.z + FIELD.h + 1);
const tree = (kind, x, z, s = 0.85 + rnd() * 0.35) => { if (clear(x, z) && offRoad(x, z, 0.5)) trees.push({ kind, x, z, s, a: rnd() * 6.28, r: 0.35 }); };
for (let z = 78; z < 330; z += 9) { tree('safeda', -6 + rnd(), z + rnd() * 3); if (z < 150 || z > 205) tree('safeda', 6 - rnd(), z + 4 + rnd() * 3); }
for (const f of fields) {                                       // alberi sui bordi dei campi
  const n = 1 + Math.floor(rnd() * 3), kind = ['kikkar', 'tahli', 'kikkar', 'neem'][Math.floor(rnd() * 4)];
  for (let i = 0; i < n; i++) tree(kind, f.x0 - 0.6, f.z0 + rnd() * (f.z1 - f.z0));
  if (rnd() < 0.18) for (let x = f.x0; x < f.x1; x += 5) tree('safeda', x + rnd(), f.z0 - 0.5);
}
tree('tahli', 81.4, 24.4, 1.05); tree('neem', 82.4, 15.2, 1.05); tree('kikkar', 88.6, 15.4);
tree('neem', 47.6, 52, 0.8); tree('neem', -43, -20, 0.95); tree('tahli', 66.5, 54); tree('neem', 20, 64.2); tree('tahli', -20, -62.5); tree('neem', -66, 40);
for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; tree(i % 3 ? 'kikkar' : 'tahli', POND.x + Math.cos(a) * 27, POND.z + Math.sin(a) * 20); }
export const farTrees = [];
for (let i = 0; i < 620; i++) {                                 // orizzonte alberato oltre il mondo esplorabile
  const a = rnd() * 6.283, d = 340 + rnd() ** 0.7 * 560;
  farTrees.push({ kind: ['safeda', 'tahli', 'neem', 'kikkar', 'safeda'][Math.floor(rnd() * 5)], x: Math.cos(a) * d, z: Math.sin(a) * d, s: 0.9 + rnd() * 0.6, a: rnd() * 6.28 });
}

/* ---- Verde del pind: alberi nei cortili, vasi, rampicanti, siepi, frutteti, canneti ---- */
const offBuildings = (x, z, m) => houses.every(h => { const [w, d] = DIM[h.kind], odd = h.rot & 1; return Math.abs(x - h.x) > (odd ? d : w) / 2 + m || Math.abs(z - h.z) > (odd ? w : d) / 2 + m; })
  && [[PLACES.haveli, 12, 11], [PLACES.gurdwara, 13, 13], [PLACES.nishan, 2, 2], [PLACES.motor, 4, 4], [PLACES.tubewell, 4, 4], [PLACES.shop, 5, 5], [PLACES.tower, 5, 5], [PLACES.sath, 9, 9], [PLACES.mandi, 20, 24], [PLACES.shamiana, 11, 11], ...spots.filter(s => s.model).map(s => [s, 13, 13])].every(([p, a, b]) => Math.abs(x - p.x) > a || Math.abs(z - p.z) > b);
const plant = (kind, x, z, a = rnd() * 6.28, s = 0.8 + rnd() * 0.4, r = 0, y = 0) => { if (kind !== 'shrub' || x < -72.5 || x > -56.5 || z < -51.5 || z > -34.5) trees.push({ kind, x, z, a, s, r, y }); };   // niente cespugli dentro il muro della chhauni
for (let i = 0, n = 0; i < 1600 && n < 130; i++) {
  const x = (rnd() - 0.5) * 146, z = (rnd() - 0.5) * 128;
  if (!offRoad(x, z, 1.6) || !offBuildings(x, z, 1.7) || trees.some(t => t.r && Math.hypot(t.x - x, t.z - z) < 4.2)) continue;
  const kind = ['neem', 'amrood', 'kela', 'tahli', 'amrood', 'kinnow', 'neem', 'kela'][Math.floor(rnd() * 8)];
  plant(kind, x, z, rnd() * 6.28, 0.7 + rnd() * 0.35, 0.3); n++;
}
for (let i = 0, n = 0; i < 3000 && n < 420; i++) { const x = (rnd() - 0.5) * 190, z = (rnd() - 0.5) * 170; if (offRoad(x, z, 0.7) && offBuildings(x, z, 0.6) && clear(x, z)) { plant('shrub', x, z, rnd() * 6.28, 0.5 + rnd() * 0.7); n++; } }
for (const [ox, oz] of OPEN) for (let i = 0, n = 0; i < 400 && n < 34; i++) { const x = ox + 3 + rnd() * 60, z = oz + 3 + rnd() * 62; if (!offRoad(x, z, 2) || !offBuildings(x, z, 1) || !clear(x, z) || trees.some(t => t.r && Math.hypot(t.x - x, t.z - z) < 5)) continue; plant(n % 3 ? 'shrub' : ['tahli', 'kikkar', 'neem', 'amrood'][Math.floor(rnd() * 4)], x, z, rnd() * 6, n % 3 ? 0.6 + rnd() * 0.7 : 0.8 + rnd() * 0.4, n % 3 ? 0 : 0.35); n++; }
for (const h of houses) {
  const [w, d] = DIM[h.kind], out = (lx, lz) => [[lx, lz], [lz, -lx], [-lx, -lz], [-lz, lx]][h.rot];
  for (const k of [-1, 1]) { if (rnd() < 0.25) continue; const [x, z] = out(k * (w / 2 - 0.7), d / 2 + 0.3); plant(rnd() < 0.35 ? 'tulsi_pot' : 'flower_pot', h.x + x, h.z + z, rnd() * 6, 0.9 + rnd() * 0.3); }
}
for (const w of walls) if (w.len > 1.6 && rnd() < 0.62) { const a = w.rot ? -w.side * Math.PI / 2 : w.side < 0 ? 0 : Math.PI; plant(rnd() < 0.7 ? 'bougainvillea' : 'bel', w.x + Math.sin(a) * 0.14, w.z + Math.cos(a) * 0.14, a, 0.8 + rnd() * 0.3); }
for (const k of [-1, 1]) for (let i = 0; i < 5; i++) plant('hedge', PLACES.gurdwara.x + k * (3.2 + i * 2), PLACES.gurdwara.z + 13, 0, 1);
for (let i = 0; i < 7; i++) plant('kela', 80.6 + rnd() * 2, 34 + i * 2.3, rnd() * 6, 0.8 + rnd() * 0.4, 0.3);
for (const [x, z] of [[50.4, 50.6], [54, 51], [58, 50.8], [62, 51]]) plant('kinnow', x, z, rnd() * 6, 0.85, 0.3);
for (const f of fields) if (f.crop === CROPS.orchard) for (let x = f.x0 + 3; x < f.x1 - 2; x += 5.2) for (let z = f.z0 + 3; z < f.z1 - 2; z += 5.2) plant('kinnow', x + rnd() * 0.5, z + rnd() * 0.5, rnd() * 6, 0.85 + rnd() * 0.3, 0.3);
for (let i = 0; i < 210; i++) { const a = rnd() * 6.28, k = 0.99 + rnd() * 0.13; if (Math.sin(a) > 0.55 && Math.abs(Math.cos(a)) < 0.55) continue; plant('reeds', POND.x + Math.cos(a) * POND.rx * k, POND.z + Math.sin(a) * POND.rz * k, rnd() * 6, 0.8 + rnd() * 0.5, 0, -0.35); }
for (let i = 0; i < 44; i++) { const a = rnd() * 6.28, k = 0.45 + rnd() * 0.45; plant('lotus', POND.x + Math.cos(a) * POND.rx * k, POND.z + Math.sin(a) * POND.rz * k, rnd() * 6, 0.8 + rnd() * 0.5, 0, -0.31); }

/* ---- Terreni in vendita: campi vicini alla motor dei Bhangal ---- */
const near = (x, z) => fields.find(f => x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1);
export const plots = [[106, 60, 106, 54.7], [106, 4, 106, 12.9], [134, 30, 122.6, 34], [115, 100, 90, 65.6], [115, -40, 92, -4.6], [177, 30, 145.8, 40]]
  .map(([x, z, bx, bz], id) => { const f = near(x, z); return { id, field: f, board: { x: bx, z: bz }, area: (f.x1 - f.x0) * (f.z1 - f.z0) }; })
  .map(p => ({ ...p, price: Math.round(p.area * 60 / 1000) * 1000 }));

/* ---- Oggetti sparsi: [modello, x, z, angolo] ---- */
export const props = [
  ['manji', 55.05, 37.4, Math.PI / 2],   // veranda of the haveli, along the back wall (haveli local 2.6, -1.95)
  ['manji', 4.9, -3.6, 0.5], ['manji', -4.9, 3.4, 2.4], ['nalka', -8.4, 7.6, 2.2],
  ['manji', 82.6, 30.2, 0.2], ['manji', -61.6, -45.2, 1.2], ['kahi', 87.2, 17.6, 1], ['transformer', 80.4, 11.5, 1.57],
  ['gohara', 30, -84, 0], ['gohara', 34.5, -86, 1], ['gohara', 27, -88, 2], ['tuuri_kup', 20, -92, 0], ['tuuri_kup', 26, -98, 1], ['tuuri_kup', 64.6, 58, 0],
  ['bricks_pile', -46, -62, 0.3], ['bricks_pile', 82.5, 60, 1.2], ['toka', 66.4, 47.4, -1.6],
  ['signboard', 5.4, 72, 0], ['sack_pile', 27, 168, 0], ['sack_pile', 27, 184, 1.57], ['sack_pile', 38, 187, 0.4], ['grain_heap', 33, 170, 0], ['grain_heap', 37, 178, 1], ['grain_heap', 30, 179, 2],
];
/** Mezzi parcheggiati: si chiedono al padrone o si prendono senza permesso (borrow.js). Off the roads, on the verge: the Adda ones on the north side of its gali, facing east. */
export const parked = [['cycle', -7.7, -5.6, 0.2], ['cycle', 40.3, 9.6, Math.PI + 0.05], ['motorcycle', -34.3, 10.8, -1.3], ['tempu', 24, 490.9, Math.PI / 2], ['scooter', -16, 490.4, Math.PI / 2],
  ['car', 34, 490.8, Math.PI / 2], ['jeep', 8.5, 200, 0], ['pickup', 20.5, 170, 0], ['combine', 201, 352.8, Math.PI / 2, [['Jeeta', 'ਜੀਤਾ'], 'yaar']],
  // kit.glb, each with its owner and what he says about it: the Adda show-off and the youth with the bike, the school van, the shop goods van,
  // and the SUV Gurdev Kaur's son bought when he came home from Canada (story.js: her son lives there)
  ['sports', -28, 490.9, Math.PI / 2, [['Bunty', 'ਬੰਟੀ'], 'munda', ['Sunn engine di awaaz! Poore Adde nu pata lagda jad main aunda haan.', 'Hear that engine! The whole Adda knows when I arrive.', 'ਸੁਣ ਇੰਜਣ ਦੀ ਆਵਾਜ਼! ਪੂਰੇ ਅੱਡੇ ਨੂੰ ਪਤਾ ਲੱਗਦਾ ਜਦ ਮੈਂ ਆਉਂਦਾ ਹਾਂ।']]],
  ['superbike', -35, 490.4, Math.PI / 2, [['Sunny', 'ਸੰਨੀ'], 'munda', ['Bike hawa naal gallan kardi ae. Pind vich hauli, sarak te khulli.', 'This bike talks to the wind. Slow in the pind, open it up on the road.', 'ਬਾਈਕ ਹਵਾ ਨਾਲ ਗੱਲਾਂ ਕਰਦੀ ਏ। ਪਿੰਡ ਵਿੱਚ ਹੌਲੀ, ਸੜਕ ’ਤੇ ਖੁੱਲ੍ਹੀ।']]],
  ['van', -62, 490.9, Math.PI / 2, [['Master Gurnam', 'ਮਾਸਟਰ ਗੁਰਨਾਮ'], 'taya', ['Savere te dupehre bachean nu school chhadda haan. Vichkaar van vehli ae.', 'Mornings and afternoons I run the children to school. In between the van is free.', 'ਸਵੇਰੇ ਤੇ ਦੁਪਹਿਰੇ ਬੱਚਿਆਂ ਨੂੰ ਸਕੂਲ ਛੱਡਦਾ ਹਾਂ। ਵਿਚਕਾਰ ਵੈਨ ਵਿਹਲੀ ਏ।']]],
  ['delivery', 66, 491.1, Math.PI / 2, [['Pinka', 'ਪਿੰਕਾ'], 'yaar', ['Adde diyan hattan layi saaman launda haan: atta, sabun, biscuit, sab kuch.', 'I bring stock for the Adda shops: flour, soap, biscuits, everything.', 'ਅੱਡੇ ਦੀਆਂ ਹੱਟਾਂ ਲਈ ਸਾਮਾਨ ਲਿਆਉਂਦਾ ਹਾਂ: ਆਟਾ, ਸਾਬਣ, ਬਿਸਕੁਟ, ਸਭ ਕੁਝ।']]],
  ['suv', 8.5, 192.5, 0, [['Rajinder', 'ਰਾਜਿੰਦਰ'], 'bhaji', ['Eh Gurdev Kaur de munde di gaddi ae. Pichhle siyaale Canada ton aaya taan laiyi si. Agli vaari tak main chalaunda haan.', 'This is Gurdev Kaur’s son’s car. He bought it when he came from Canada last winter. Until his next visit I keep it running.', 'ਇਹ ਗੁਰਦੇਵ ਕੌਰ ਦੇ ਮੁੰਡੇ ਦੀ ਗੱਡੀ ਏ। ਪਿਛਲੇ ਸਿਆਲੇ ਕੈਨੇਡਾ ਤੋਂ ਆਇਆ ਤਾਂ ਲਈ ਸੀ। ਅਗਲੀ ਵਾਰੀ ਤੱਕ ਮੈਂ ਚਲਾਉਂਦਾ ਹਾਂ।']]]];   // Jeeta’s combine at his dera (quests.js)   // utilitaria all'adda, jeep davanti al dhaba, pickup che carica alla mandi   // posti liberi: niente cespugli, scale o muri attorno, si parte subito

/* Oggetti leggeri: si spingono, si sollevano, si rompono. [tipo, x, z, angolo] */
export const loose = [
  ['matka', 5.9, -5, 0], ['matka', 81.2, 31.6, 0], ['matka', 50.2, 45.6, 0], ['matka', -24, 3.9, 0], ['matka', 42.2, -12, 0], ['matka', -41.5, 26, 0],
  ['tyre_tractor', 83.4, 57.6, 0], ['tyre_small', 82.2, 55.4, 0], ['tyre_small', 81.4, 56.2, 0], ['tyre_small', 12.2, 21.4, 0], ['tyre_small', 11.6, 22, 0], ['tyre_small', -52, -61.6, 0], ['tyre_small', 74.6, 66.4, 0], ['tyre_small', 31, -80, 0],
  ['crate', 11.6, 15.4, 0.3], ['crate', 11.8, 16.2, 0], ['crate', 24.6, 167, 0.5], ['crate', 24.2, 168, 0], ['crate', 24.8, 169.1, 0.8], ['crate', 60.4, 46, 0.4], ['crate', -100, -36, 0.2], ['crate', -101, -35.2, 0.9],
  ['drum', 82.6, 21.2, 0], ['drum', 82.7, 22, 0], ['drum', 13, 24, 0], ['drum', 44.2, 21, 0], ['drum', -14.4, 5.2, 0],
  ['hay_bale', 62.9, 54.9, 0.2], ['hay_bale', 61.7, 55.3, 1.4], ['hay_bale', 63.1, 53.6, 0.9], ['hay_bale', 23, -93, 0.1], ['hay_bale', 24.2, -94, 0.8], ['hay_bale', 22, -95, 1.2],
  ['sack', 26, 166, 0], ['sack', 40, 184, 0.7], ['sack', 80.9, 18.4, 0.2],
];

/* ---- Pali della luce: linee di punti, i cavi collegano i vicini ---- */
export const poleLines = [
  [], [],
];
for (let z = 60; z < 330; z += 38) poleLines[0].push([9.4, z]);
for (let x = -70; x <= 82; x += 38) poleLines[1].push([x, -69.6]);
poleLines.push([[72, 62], [72, 24], [72, -12], [72, -46]], [[72, 24], [80.4, 13.4]], [[3, 60], [3, 21], [-3, -13], [-3, -46]]);

/* ---- Il pind cresce: un anello nuovo attorno a quello vecchio (che resta com'era, stessi semi) ----
   Basti a nord, Nawan Pind a nord-est, l'adda con il bazaar sulla pakki sarak a sud, dere tra i campi, kacche raah che chiudono il giro. */
rnd = seeded(20261231);
export const SETTLEMENTS = [
  { id: 'basti', x0: -146, x1: -7, z0: -488, z1: -350 }, { id: 'nawan', x0: 332, x1: 456, z0: -488, z1: -350 }, { id: 'adda', x0: -84, x1: 84, z0: 419, z1: 557 },
];
const DERAS = [[-456, -212], [-456, 212], [394, 143], [332, 419], [-394, -488], [146, 350]];
const newRoads = [
  { pts: [[0, 340], [0, 578]], w: 6, kind: 'asphalt' },
  { pts: [[330, -5], [578, -5]], w: 2.4, kind: 'dirt' }, { pts: [[-578, -5], [-330, -5]], w: 3.4, kind: 'dirt' },
  { pts: [[394, -5], [394, -350]], w: 2.4, kind: 'dirt' }, { pts: [[394, -5], [394, 557]], w: 2.4, kind: 'dirt' }, { pts: [[-84, -350], [394, -350]], w: 2.4, kind: 'dirt' },
  { pts: [[-84, -74], [-84, -350]], w: 2.4, kind: 'dirt' }, { pts: [[-394, -557], [-394, 557]], w: 2.4, kind: 'dirt' },
  { pts: [[3, 350], [394, 350]], w: 2.4, kind: 'dirt' }, { pts: [[-202, 350], [-3, 350]], w: 2.4, kind: 'dirt' }, { pts: [[84, 338], [84, 350]], w: 2, kind: 'dirt' }, { pts: [[-84, 338], [-84, 350]], w: 2, kind: 'dirt' },
];
roads.push(...newRoads);
// Le vecchie piante che ora starebbero su una strada nuova se ne vanno (pochi alberi di bordo campo lungo i nuovi kacche raah).
for (let i = trees.length; i--;) { const t = trees[i]; if (newRoads.some(r => r.pts.some((p, k) => k && toSeg(t.x, t.z, r.pts[k - 1], p) < r.w / 2 + 0.5))) trees.splice(i, 1); }
for (let i = trees.length; i--;) { const t = trees[i]; if ([[PLACES.sarovar, 6, 8], [PLACES.joda, 6, 3.4]].some(([p, a, b]) => Math.abs(t.x - p.x) < a && Math.abs(t.z - p.z) < b)) trees.splice(i, 1); }   // dopo: gli altri restano dove erano
for (let i = farTrees.length; i--;) if (Math.max(Math.abs(farTrees[i].x), Math.abs(farTrees[i].z)) < 600) farTrees.splice(i, 1);

/* Paesi: due gali a croce, case su tutti e due i lati; in un angolo la sath con il bohar, in un altro la tankī o una bottega. */
const KACHA = ['house_d', 'house_a', 'house_c', 'house_d', 'house_e', 'house_b', 'house_c', 'house_h'], BAZAAR = ['house_g', 'house_g', 'house_e', 'house_g', 'house_f', 'house_g', 'house_b'], DERA = ['house_h', 'house_d', 'house_h', 'house_a', 'house_d'];
export const extras = [];
const houses0 = houses.length, walls0 = walls.length;
function chowk(cx, cz, ax, az, mix, skip = []) {
  roads.push({ pts: [[cx, cz - az - 2], [cx, cz + az + 2]], w: 4.4, kind: 'brick' }, { pts: [[cx - ax - 2, cz], [cx + ax + 2, cz]], w: 3.2, kind: 'brick' });
  const A = 16;
  for (const s of [-1, 1]) {
    row('z', cx + s * 2.9, cz - az, cz - A, s, mix); row('z', cx + s * 2.9, cz + A, cz + az, s, mix);
    for (const [a, b] of [[cx - ax, cx - A], [cx + A, cx + ax]]) if (!skip.some(([k, x0, x1]) => k === s && x0 === a)) row('x', cz + s * 2, a, b, s, mix);
  }
}
// Nawan Pind: il gurdwara del paese guarda la gali di levante.
chowk(394, -419, 58, 65, MIX, [[-1, 410, 452]]); row('x', -421, 410, 426, -1);
extras.push(['gurdwara', { x: 438, z: -434, rot: 0 }], ['nishan_sahib', { x: 448.8, z: -423.6, rot: 0 }], ['sath_platform', { x: 403, z: -410, rot: 0 }], ['water_tower', { x: 385, z: -428, rot: 0 }], ['shop', { x: 386, z: -410, rot: 1 }]);
trees.push({ kind: 'bohar', x: 403, z: -410, s: 0.9, r: 1.1 });
// Basti a nord: il kaccha raah di ponente diventa la sua gali.
chowk(-84, -419, 56, 65, KACHA);
extras.push(['sath_platform', { x: -75, z: -428, rot: 0 }], ['shop', { x: -93, z: -410, rot: 1 }]);
trees.push({ kind: 'bohar', x: -75, z: -428, s: 0.85, r: 1.1 });
// Adda: botteghe lungo la pakki sarak, una gali di traverso e due gali dietro.
roads.push({ pts: [[-82, 488], [82, 488]], w: 3.2, kind: 'brick' }, { pts: [[44, 421], [44, 555]], w: 3.2, kind: 'brick' }, { pts: [[-44, 421], [-44, 555]], w: 3.2, kind: 'brick' });
for (const s of [-1, 1]) for (const [a, b] of [[421, 484], [492, 555]]) { row('z', s * 3.6, a, b, s, BAZAAR); row('z', s * 46, a, b, s); }
// Dere: tre o quattro case lungo il raah, con il cortile verso i campi.
row('z', -396, -205, -160, -1, DERA); row('z', -396, 220, 262, -1, DERA); row('z', 396.2, 150, 192, 1, DERA); row('z', 391.8, 425, 466, -1, DERA); row('z', -391.8, -480, -440, 1, DERA); row('x', 352, 152, 194, 1, DERA);

/* Campi nuovi: stessa griglia di killa, fino al bordo del mondo. Le strade nuove corrono sui confini. */
{
  const xs = [-580, -518, -456, -394, -332, -270, -208, -146, -84, -7, 7, 84, 146, 208, 270, 332, 394, 456, 518, 580];
  const zs = [-557, -488, -419, -350, -281, -212, -143, -74, -5, 66, 143, 212, 281, 350, 419, 488, 557];
  const inS = (x0, z0) => SETTLEMENTS.some(s => x0 >= s.x0 && x0 < s.x1 && z0 >= s.z0 && z0 < s.z1);
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    const [x0, x1, z0, z1] = [xs[i], xs[i + 1], zs[j], zs[j + 1]];
    if (x0 >= -332 && x1 <= 332 && z0 >= -350 && z1 <= 350) continue;    // il vecchio anello
    if ((x0 === -7 && z0 >= 350) || inS(x0, z0) || DERAS.some(([a, b]) => a === x0 && b === z0)) continue;
    const r = rnd();
    const crop = r < 0.34 ? CROPS.wheat : r < 0.46 ? CROPS.mustard : r < 0.57 ? CROPS.fodder : r < 0.75 ? CROPS.ganna : r < 0.88 ? CROPS.aloo : r < 0.94 ? CROPS.gobhi : r < 0.97 ? CROPS.genda : CROPS.orchard;
    fields.push({ x0: x0 + (x0 === CANAL.x ? 7 : 1.2), x1: x1 - (x1 === CANAL.x ? 7 : 1.2), z0: z0 + 1.2, z1: z1 - 1.2, crop });
  }
}
const fields0 = fields.findIndex(f => f.x0 < -333 || f.x1 > 333 || f.z0 < -351 || f.z1 > 351);

/* Alberi e verde della parte nuova */
for (let z = 352; z < 576; z += 9) if (z < 414 || z > 560) { tree('safeda', -6 + rnd(), z + rnd() * 3); tree('safeda', 6 - rnd(), z + 4 + rnd() * 3); }
for (const f of fields.slice(fields0)) {
  const n = 1 + Math.floor(rnd() * 3), kind = ['kikkar', 'tahli', 'kikkar', 'neem'][Math.floor(rnd() * 4)];
  for (let i = 0; i < n; i++) tree(kind, f.x0 - 0.6, f.z0 + rnd() * (f.z1 - f.z0));
  if (rnd() < 0.18) for (let x = f.x0; x < f.x1; x += 5) tree('safeda', x + rnd(), f.z0 - 0.5);
  if (f.crop === CROPS.orchard) for (let x = f.x0 + 3; x < f.x1 - 2; x += 5.2) for (let z = f.z0 + 3; z < f.z1 - 2; z += 5.2) plant('kinnow', x + rnd() * 0.5, z + rnd() * 0.5, rnd() * 6, 0.85 + rnd() * 0.3, 0.3);
}
for (let i = 0; i < 9; i++) tree('tahli', -204.5 + rnd(), -540 + i * 60 + rnd() * 20);   // sulla riva della nehr a nord
const offExtras = (x, z, m) => extras.every(([n, p]) => Math.abs(x - p.x) > (n === 'gurdwara' ? 11 : 5) + m || Math.abs(z - p.z) > (n === 'gurdwara' ? 11 : 5) + m);
const yards = [...SETTLEMENTS, ...DERAS.map(([x0, z0]) => ({ x0, x1: x0 + 62, z0, z1: z0 + 69, dera: true }))];
for (const s of yards) {
  const w = s.x1 - s.x0, d = s.z1 - s.z0, at = () => [s.x0 + 2 + rnd() * (w - 4), s.z0 + 2 + rnd() * (d - 4)];
  for (let i = 0, n = 0; i < 900 && n < (s.dera ? 7 : 26); i++) {
    const [x, z] = at(); if (!offRoad(x, z, 1.6) || !offBuildings(x, z, 1.7) || !offExtras(x, z, 1) || trees.some(t => t.r && Math.hypot(t.x - x, t.z - z) < 4.2)) continue;
    plant(['neem', 'amrood', 'kela', 'tahli', 'amrood', 'kinnow', 'neem', 'kela', 'safeda'][Math.floor(rnd() * 9)], x, z, rnd() * 6.28, 0.7 + rnd() * 0.35, 0.3); n++;
  }
  for (let i = 0, n = 0; i < 900 && n < (s.dera ? 12 : 50); i++) { const [x, z] = at(); if (offRoad(x, z, 0.7) && offBuildings(x, z, 0.6) && offExtras(x, z, 0.5)) { plant('shrub', x, z, rnd() * 6.28, 0.5 + rnd() * 0.7); n++; } }
}
for (const h of houses.slice(houses0)) {
  const [w, d] = DIM[h.kind], out = (lx, lz) => [[lx, lz], [lz, -lx], [-lx, -lz], [-lz, lx]][h.rot];
  for (const k of [-1, 1]) { if (rnd() < 0.3) continue; const [x, z] = out(k * (w / 2 - 0.7), d / 2 + 0.3); plant(rnd() < 0.35 ? 'tulsi_pot' : 'flower_pot', h.x + x, h.z + z, rnd() * 6, 0.9 + rnd() * 0.3); }
}
for (const w of walls.slice(walls0)) if (w.len > 1.6 && rnd() < 0.5) { const a = w.rot ? -w.side * Math.PI / 2 : w.side < 0 ? 0 : Math.PI; plant(rnd() < 0.7 ? 'bougainvillea' : 'bel', w.x + Math.sin(a) * 0.14, w.z + Math.cos(a) * 0.14, a, 0.8 + rnd() * 0.3); }
for (let i = 0; i < 700; i++) {                                 // orizzonte alberato oltre il nuovo bordo
  const a = rnd() * 6.283, d = 610 + rnd() ** 0.7 * 760;
  farTrees.push({ kind: ['safeda', 'tahli', 'neem', 'kikkar', 'safeda'][Math.floor(rnd() * 5)], x: Math.cos(a) * d, z: Math.sin(a) * d, s: 0.9 + rnd() * 0.6, a: rnd() * 6.28 });
}

/* Luoghi nuovi, pali, terre in vendita, animali */
spots.push(
  { id: 'nawan', x: 403, z: -410, r: 16, name: ['Nawan Pind', 'ਨਵਾਂ ਪਿੰਡ'], note: ['The neighbouring village. Every family here has a relative in yours.', 'ਗੁਆਂਢੀ ਪਿੰਡ। ਇੱਥੇ ਹਰ ਟੱਬਰ ਦਾ ਕੋਈ ਨਾ ਕੋਈ ਤੁਹਾਡੇ ਪਿੰਡ ਵਿੱਚ ਹੈ।'] },
  { id: 'basti', x: -75, z: -428, r: 16, name: ['The north basti', 'ਉੱਤਰ ਵਾਲੀ ਬਸਤੀ'], note: ['A newer mohalla among the fields: brick lanes, buffalo sheds and loud cricket matches.', 'ਖੇਤਾਂ ਵਿਚਕਾਰ ਨਵਾਂ ਮੁਹੱਲਾ: ਇੱਟਾਂ ਦੀਆਂ ਗਲੀਆਂ, ਮੱਝਾਂ ਦੇ ਵਾੜੇ ਤੇ ਕ੍ਰਿਕਟ ਦਾ ਰੌਲਾ।'] },
  { id: 'adda', x: 0, z: 488, r: 16, name: ['The Adda bazaar', 'ਅੱਡਾ ਬਾਜ਼ਾਰ'], note: ['Shops on both sides of the pakki sarak: tyres, sweets, seeds and phone recharge.', 'ਪੱਕੀ ਸੜਕ ਦੇ ਦੋਵੇਂ ਪਾਸੇ ਦੁਕਾਨਾਂ: ਟਾਇਰ, ਮਠਿਆਈ, ਬੀਜ ਤੇ ਫ਼ੋਨ ਰੀਚਾਰਜ।'] },
  { id: 'dera', x: -400, z: -182, r: 14, name: ['Dera across the nehr', 'ਨਹਿਰੋਂ ਪਾਰ ਦਾ ਡੇਰਾ'], note: ['Families who moved out to their fields. Quiet nights and barking dogs.', 'ਖੇਤਾਂ ਵਿੱਚ ਜਾ ਵੱਸੇ ਟੱਬਰ। ਸ਼ਾਂਤ ਰਾਤਾਂ ਤੇ ਭੌਂਕਦੇ ਕੁੱਤੇ।'] },
);
poleLines[0].push([9.4, 364], [9.4, 402]);
poleLines.push(Array.from({ length: 9 }, (_, i) => [397.6, -30 - i * 40]), Array.from({ length: 7 }, (_, i) => [-81.4, -100 - i * 40]));
plots.push(...[[425, -40, 396.6, -40], [362, 30, 391.6, 30]].map(([x, z, bx, bz], k) => { const f = near(x, z), area = (f.x1 - f.x0) * (f.z1 - f.z0); return { id: plots.length + k, field: f, board: { x: bx, z: bz }, area, price: Math.round(area * 60 / 1000) * 1000 }; }));
export const animals = [
  ['buffalo', 418, 162, 1], ['cow', 418, 172, 2.2], ['dog', 401, 196, 0.4], ['buffalo', -418, -180, 2], ['goat', -420, -192, 0], ['goat', -422, -189, 1.4],
  ['dog', 394, -396, 3], ['rooster', 403, -427, 1], ['goat', -75, -440, 2], ['goat', -73, -441, 0.3], ['dog', -84, -396, 1], ['dog', 20, 489, 2],
  ['egret', -204, -300, 1], ['egret', -204, -420, 2], ['peacock', -380, 300, 1], ['peacock', 470, -200, 2], ['buffalo', -414, 238, 1], ['cow', 160, 356, 0.5],
];

// Griglia di ricerca da 1 m: 0 = niente, n = campo n-1.
const grid = new Uint16Array(WORLD * WORLD);
fields.forEach((f, n) => {
  for (let z = Math.ceil(f.z0); z < f.z1; z++) for (let x = Math.ceil(f.x0); x < f.x1; x++) {
    const i = x + WORLD / 2, j = z + WORLD / 2;
    if (i >= 0 && j >= 0 && i < WORLD && j < WORLD) grid[j * WORLD + i] = n + 1;
  }
});
export function fieldAt(x, z) {
  const i = Math.floor(x + WORLD / 2), j = Math.floor(z + WORLD / 2);
  return i < 0 || j < 0 || i >= WORLD || j >= WORLD ? null : fields[grid[j * WORLD + i] - 1] ?? null;
}

/** Where Rani runs off to: a random khet 40–120 m from the shed, one with a crop she likes if there is one. rnd: () => 0..1.
    Returns { x, z, crop, dir } with dir 'n' | 's' | 'e' | 'w' as seen from the middle of the pind (x = east, z = south). */
export function strayField(shed, rnd = Math.random, min = 40, max = 120) {
  const c = f => ({ x: (f.x0 + f.x1) / 2, z: (f.z0 + f.z1) / 2 }), d = f => Math.hypot(c(f).x - shed.x, c(f).z - shed.z);
  const near = fields.filter(f => d(f) >= min && d(f) <= max), liked = near.filter(f => [CROPS.wheat, CROPS.mustard, CROPS.fodder].includes(f.crop));
  const list = liked.length ? liked : near.length ? near : [fields.reduce((a, b) => d(a) < d(b) ? a : b)], f = list[Math.floor(rnd() * list.length) % list.length], p = c(f);
  return { ...p, crop: f.crop, dir: Math.abs(p.x) > Math.abs(p.z) ? (p.x > 0 ? 'e' : 'w') : (p.z > 0 ? 's' : 'n') };
}
