import * as THREE from 'three';
import { spawn } from './assets.js';
import { PLACES, plots, CROPS, CROP_NAMES } from './layout.js';
import { FIELD } from './farm.js';
import { ui } from './ui.js';
import { audio } from './audio.js';
import { t } from './i18n.js';
import { Actor } from './actors.js';
import { cast } from './people.js';
import { CROP_TABLE, WAGES, TASK_HOURS, RABI, now, newPlot, grow, ripe, sown, harvestQ, pay, rate, buys, inSeason, rounds, toRipe, finish, work, payday } from './kheti.js';

/* Casa e terre dei Bhangal: ampliamenti, campi da comprare, rendita a ogni raccolto. */
export const UPGRADES = [
  { price: 45000, name: ['Fresh paint, lamps and flowers', 'ਨਵਾਂ ਰੰਗ, ਬੱਤੀਆਂ ਤੇ ਫੁੱਲ'] },
  { price: 110000, name: ['Chaubara: a first floor with a balcony', 'ਚੁਬਾਰਾ: ਉੱਪਰਲੀ ਮੰਜ਼ਿਲ ਤੇ ਛੱਜਾ'] },
  { price: 190000, name: ['Tractor water tank and solar panels', 'ਟਰੈਕਟਰ ਵਾਲੀ ਟੈਂਕੀ ਤੇ ਸੋਲਰ'] },
];
const MANDI = { x: 14, z: 176 };                              // where the trolley parks at the mandi (quests.js MANDI)
/** The grain market south of the pind and the vegetable market at the Adda bazaar: where the trolley parks, the rates board, the trader. */
export const MANDIS = {
  dana: { at: MANDI, board: { x: 8, z: 165 }, who: ['Lala ji', 'ਲਾਲਾ ਜੀ'], name: ['Dana mandi', 'ਦਾਣਾ ਮੰਡੀ'], way: ['the Dana mandi, south along the main road', 'ਦਾਣਾ ਮੰਡੀ, ਵੱਡੀ ਸੜਕ ’ਤੇ ਦੱਖਣ ਵੱਲ'] },
  sabzi: { at: { x: 0, z: 478 }, board: { x: 3.4, z: 478 }, who: ['Sabzi mandi arhtiya', 'ਸਬਜ਼ੀ ਮੰਡੀ ਦਾ ਆੜ੍ਹਤੀਆ'], name: ['Sabzi mandi', 'ਸਬਜ਼ੀ ਮੰਡੀ'], way: ['the sabzi mandi at the Adda bazaar, far south on the pakki sarak', 'ਅੱਡਾ ਬਾਜ਼ਾਰ ਦੀ ਸਬਜ਼ੀ ਮੰਡੀ, ਪੱਕੀ ਸੜਕ ’ਤੇ ਦੂਰ ਦੱਖਣ'] },
};
const SEASON = [['Kattak', 'ਕੱਤਕ'], ['Poh', 'ਪੋਹ'], ['Vaisakh', 'ਵਿਸਾਖ']];
/** Each crop's own harvest: the prompt and the work as it passes. */
const HARVEST = {
  reap: [n => [`Harvest the ${n[0].toLowerCase()}`, `${n[1]} ਦੀ ਵਾਢੀ ਕਰੋ`], ['Daati in hand, row after row, until the sun is low…', 'ਹੱਥ ’ਚ ਦਾਤੀ, ਸਿਆੜ ਮਗਰੋਂ ਸਿਆੜ, ਸੂਰਜ ਢਲਣ ਤੱਕ…']],
  cane: [() => ['Cut the ganna with the daati', 'ਦਾਤੀ ਨਾਲ ਗੰਨਾ ਵੱਢੋ'], ['Daati in hand, cane after cane: stripped, topped and tied in bundles…', 'ਹੱਥ ’ਚ ਦਾਤੀ, ਗੰਨੇ ਮਗਰੋਂ ਗੰਨਾ: ਛਿੱਲਿਆ, ਆਗ ਲਾਹਿਆ ਤੇ ਭਰੀਆਂ ਬੰਨ੍ਹੀਆਂ…']],
  dig: [() => ['Dig up the potatoes', 'ਆਲੂ ਪੁੱਟੋ'], ['Kahi in hand, the potatoes come up out of the soft earth, row after row…', 'ਹੱਥ ’ਚ ਕਹੀ, ਨਰਮ ਮਿੱਟੀ ’ਚੋਂ ਆਲੂ ਨਿਕਲਦੇ, ਸਿਆੜ ਮਗਰੋਂ ਸਿਆੜ…']],
  cut: [() => ['Cut the cauliflowers', 'ਗੋਭੀ ਵੱਢੋ'], ['Knife in hand, the white heads are cut and stacked in crates…', 'ਹੱਥ ’ਚ ਛੁਰੀ, ਚਿੱਟੇ ਫੁੱਲ ਵੱਢ ਕੇ ਕਰੇਟਾਂ ’ਚ ਰੱਖੇ…']],
  pick: [() => ['Pick the marigolds', 'ਗੇਂਦੇ ਦੇ ਫੁੱਲ ਤੋੜੋ'], ['Basket on the hip, the orange flowers picked one by one…', 'ਢਾਕ ’ਤੇ ਟੋਕਰੀ, ਇੱਕ-ਇੱਕ ਕਰਕੇ ਗੇਂਦੇ ਦੇ ਫੁੱਲ ਤੋੜੇ…']],
  fodder: [() => ['Cut the berseem', 'ਬਰਸੀਮ ਵੱਢੋ'], ['The daati goes low over the berseem. It will grow back for another cutting.', 'ਦਾਤੀ ਬਰਸੀਮ ’ਤੇ ਨੀਵੀਂ ਚੱਲਦੀ। ਇਹ ਫੇਰ ਉੱਗ ਆਊ, ਅਗਲੀ ਕਟਾਈ ਲਈ।']],
  cotton: [() => ['Pick the cotton by hand', 'ਹੱਥੀਂ ਨਰਮਾ ਚੁਗੋ'], ['A cloth jholi on the shoulder, the white bolls picked by hand, plant by plant…', 'ਮੋਢੇ ’ਤੇ ਕੱਪੜੇ ਦੀ ਝੋਲੀ, ਬੂਟਾ-ਬੂਟਾ ਚਿੱਟੀਆਂ ਫੁੱਟੀਆਂ ਹੱਥੀਂ ਚੁਗੀਆਂ…']],
  cobs: [() => ['Break off the maize cobs', 'ਮੱਕੀ ਦੀਆਂ ਛੱਲੀਆਂ ਤੋੜੋ'], ['The cobs are snapped off by hand and thrown into sacks…', 'ਛੱਲੀਆਂ ਹੱਥੀਂ ਤੋੜ ਕੇ ਬੋਰੀਆਂ ’ਚ ਪਾਈਆਂ…']],
  heads: [() => ['Cut the sunflower heads', 'ਸੂਰਜਮੁਖੀ ਦੇ ਸਿਰ ਵੱਢੋ'], ['The heavy sunflower heads are cut and laid out in the sun to dry…', 'ਸੂਰਜਮੁਖੀ ਦੇ ਭਾਰੇ ਸਿਰ ਵੱਢ ਕੇ ਧੁੱਪੇ ਸੁਕਾਉਣ ਲਈ ਵਿਛਾਏ…']],
};
const HANDS = { labour: ['Labourers (sow and harvest)', 'ਦਿਹਾੜੀਦਾਰ (ਬਿਜਾਈ ਤੇ ਵਾਢੀ)'], sepi: ['Sepi (watering)', 'ਸੇਪੀ (ਪਾਣੀ)'], driver: ['Tractor driver (to the mandi)', 'ਟਰੈਕਟਰ ਡਰਾਈਵਰ (ਮੰਡੀ ਤੱਕ)'] };
const ANIM = { sow: 'sow_throw', water: 'water', cut: 'reap' };
const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');

export function face(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; draw(g, w, h);
  const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.flipY = false; x.anisotropy = 8; return x;
}
export const paintFace = (root, name, map) => root.traverse(o => { if (!o.isMesh) return; const f = m => { if (m.name !== name) return m; const c = m.clone(); c.map = map; c.color.set(0xffffff); return c; }; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); });
const HOME = { x0: FIELD.x, x1: FIELD.x + FIELD.w, z0: FIELD.z, z1: FIELD.z + FIELD.h };
const GUR = '"Gurmukhi MN","Mukta Mahee",sans-serif', LAT = '"Avenir Next",sans-serif';

export class Estate {
  constructor(scene, g) {
    this.g = g; g.save.land ??= {}; g.save.house ??= 0;
    this.house = UPGRADES.map((_, i) => { const o = spawn(`haveli_up${i + 1}`); o.position.set(PLACES.haveli.x, 0, PLACES.haveli.z); o.rotation.y = PLACES.haveli.rot * Math.PI / 2; scene.add(o); return o; });
    const plate = face(768, 288, (c, w, h) => { c.fillStyle = '#5a1420'; c.fillRect(0, 0, w, h); c.strokeStyle = c.fillStyle = '#e9c46a'; c.lineWidth = 9; c.strokeRect(16, 16, w - 32, h - 32); c.font = `700 118px ${GUR}`; c.fillText('ਭੰਗਲ ਨਿਵਾਸ', w / 2, 112); c.font = `600 62px ${LAT}`; c.fillText('BHANGAL FARM', w / 2, 220); });
    this.house.forEach(o => paintFace(o, 'name_face', plate));
    this.boards = plots.map(p => { const o = spawn('for_sale'); o.position.set(p.board.x, 0, p.board.z); o.rotation.y = Math.atan2(90 - p.board.x || -1, 30 - p.board.z); scene.add(o); return o; });
    const k = g.save.kheti ??= { plots: {}, hired: {}, paid: g.save.day, load: null };
    for (const p of plots) if (this.owned(p)) { k.plots[p.id] ??= { ...newPlot(g.save.land[p.id], now(g.save)), g: 1 }; p.field.crop = k.plots[p.id].crop; p.field.grow = k.plots[p.id].g; }   // fields bought in older saves: ready to harvest
    this.rates = Object.fromEntries(Object.entries(MANDIS).map(([k, m]) => { const o = spawn('for_sale'); o.position.set(m.board.x, 0, m.board.z); o.rotation.y = Math.atan2(m.at.x - m.board.x, m.at.z - m.board.z); scene.add(o); return [k, o]; }));   // today's rates, repainted when the season turns
    this.hands = ['kisaan', 'chachi', 'kisaan', 'munda'].map(n => { const a = new Actor(cast(n), scene); a.root.visible = false; return a; });   // hired hands at work, made before the shaders warm up
    this.refresh(); this.paintRates(); this.tick = 0; this.worked = null;
  }
  get k() { return this.g.save.kheti; }
  mine() { return plots.filter(p => this.owned(p)); }
  name(p) { return t(CROP_NAMES[this.k.plots[p.id].crop]); }
  trolleyAt(x, z, r) { const tr = this.g.tractor, o = tr.tools.trolley.obj.position; return tr.attached?.name === 'trolley' && Math.hypot(o.x - x, o.z - z) < r; }
  /** The mandi that buys this load. */
  mandiOf(crop) { return MANDIS[CROP_TABLE[crop].mandi]; }
  canSell() { const m = this.k.load && this.mandiOf(this.k.load.crop).at; return !!m && this.trolleyAt(m.x, m.z, 16); }
  sellLabel() { return t([`Sell the trolley load to ${this.mandiOf(this.k.load.crop).who[0]}`, `ਟਰਾਲੀ ਦਾ ਮਾਲ ${this.mandiOf(this.k.load.crop).who[1]} ਨੂੰ ਵੇਚੋ`]); }
  /** Rows of today's board at one mandi: [name, ₹ a quintal]. */
  rateRows(mandi) { return buys(mandi).map(c => [CROP_NAMES[c], rate(c, this.g.save.season)]); }
  paintRates() {
    const season = this.season = this.g.save.season;
    for (const [k, o] of Object.entries(this.rates)) {
      const rows = this.rateRows(k), m = MANDIS[k];
      paintFace(o, 'sale_face', face(1024, 716, (c, w, h) => {
        c.fillStyle = '#1d3b2a'; c.fillRect(0, 0, w, h); c.strokeStyle = c.fillStyle = '#f3ead2'; c.lineWidth = 8; c.strokeRect(14, 14, w - 28, h - 28);
        c.font = `700 56px ${GUR}`; c.fillText(`${m.name[1]} · ਅੱਜ ਦੇ ਭਾਅ`, w / 2, 70); c.font = `600 40px ${LAT}`; c.fillText(`${m.name[0].toUpperCase()} · TODAY'S RATES · ${SEASON[season][0].toUpperCase()}`, w / 2, 130);
        const dy = Math.min(70, (h - 230) / rows.length);
        rows.forEach(([n, r], i) => { const y = 190 + dy * (i + 0.5); c.textAlign = 'left'; c.font = `600 44px ${GUR}`; c.fillText(n[1], 50, y); c.font = `600 38px ${LAT}`; c.fillText(n[0].split(' (')[0], 330, y); c.textAlign = 'right'; c.font = `700 46px ${LAT}`; c.fillText(`${inr(r)}/q`, w - 50, y); });
      }));
    }
  }
  /** Read today's rates at a mandi board. */
  async readRates(k) {
    const rows = this.rateRows(k), m = MANDIS[k], s = this.g.save.season, list = l => rows.map(([n, r]) => `${n[l]} ${inr(r)}`).join(', ');
    const other = k === 'dana' ? ['Vegetables, berseem and flowers go to the sabzi mandi at the Adda bazaar.', 'ਸਬਜ਼ੀ, ਬਰਸੀਮ ਤੇ ਫੁੱਲ ਅੱਡਾ ਬਾਜ਼ਾਰ ਦੀ ਸਬਜ਼ੀ ਮੰਡੀ ਜਾਂਦੇ ਨੇ।'] : ['Grain, cane, cotton and oilseeds go to the Dana mandi.', 'ਅਨਾਜ, ਗੰਨਾ, ਨਰਮਾ ਤੇ ਤੇਲ ਬੀਜ ਦਾਣਾ ਮੰਡੀ ਜਾਂਦੇ ਨੇ।'];
    await ui.say([{ who: m.name, roman: `Ajj de bhaa, ${SEASON[s][0]}.`, en: `Today's rates a quintal, ${SEASON[s][0]}: ${list(0)}. ${other[0]}`, gur: `ਅੱਜ ਦੇ ਭਾਅ ਪ੍ਰਤੀ ਕੁਇੰਟਲ, ${SEASON[s][1]}: ${list(1)}। ${other[1]}` }]);
  }
  /** Hours of work pass on the clock (sowing, watering, cutting by hand). */
  pass(h) { const s = this.g.save; s.clock += h; while (s.clock >= 24) { s.clock -= 24; s.day++; } this.g.refreshStats(); }
  label(p) {
    if (!this.owned(p)) return t([`Buy this field, ${inr(p.price)}`, `ਇਹ ਖੇਤ ਖ਼ਰੀਦੋ, ${inr(p.price)}`]);
    const f = this.k.plots[p.id];
    if (f.heap) return t([`${f.heap} q of ${this.name(p)} waiting: load the trolley`, `${f.heap} ਕੁਇੰਟਲ ${this.name(p)} ਪਈ: ਟਰਾਲੀ ਭਰੋ`]);
    const c = CROP_TABLE[f.crop], n = rounds(f) > 1 ? ` (${f.round + 1}/${rounds(f)})` : '';
    if (ripe(f)) return t(HARVEST[c.how][0](CROP_NAMES[f.crop])) + n;
    if (sown(f)) return t([`${this.name(p)}: ${Math.floor(f.g * 100)}% grown` + (f.water ? '' : c.dries ? ', needs flooding' : ', needs water'), `${this.name(p)}: ${Math.floor(f.g * 100)}% ਪੱਕੀ` + (f.water ? '' : c.dries ? ', ਪਾਣੀ ਭਰੋ' : ', ਪਾਣੀ ਚਾਹੀਦਾ')]);
    return t(['Sow the field', 'ਖੇਤ ਬੀਜੋ']);
  }
  owned(p) { return this.g.save.land[p.id] != null; }
  refresh() {
    this.house.forEach((o, i) => { o.visible = i < this.g.save.house; });
    plots.forEach((p, i) => { const mine = this.owned(p); paintFace(this.boards[i], 'sale_face', face(512, 358, (c, w, h) => {
      c.fillStyle = mine ? '#0f5a34' : '#f3ead2'; c.fillRect(0, 0, w, h); c.fillStyle = mine ? '#fff' : '#a3201c'; c.font = `700 84px ${GUR}`; c.fillText(mine ? 'ਭੰਗਲ' : 'ਵਿਕਾਊ', w / 2, 100); c.font = `700 56px ${LAT}`; c.fillText(mine ? 'BHANGAL' : 'FOR SALE', w / 2, 195); c.font = `600 52px ${LAT}`; c.fillText(mine ? '' : inr(p.price), w / 2, 290); })); });
  }
  pay(n) { const s = this.g.save; if (s.money < n) { ui.toast(t([`You need ${inr(n)}. Sell a harvest first.`, `${inr(n)} ਚਾਹੀਦੇ ਨੇ। ਪਹਿਲਾਂ ਫ਼ਸਲ ਵੇਚ।`])); audio.ui('bad'); return false; } s.money -= n; this.g.refreshStats(); audio.ui('good'); return true; }
  async visit(p) {
    const s = this.g.save, who = ['Munshi ji', 'ਮੁਨਸ਼ੀ ਜੀ'];   // the haveli munshi keeps the land accounts
    if (!this.owned(p)) {
      const ok = await ui.say([{ who, roman: 'Zameen vikau ae.', en: `This field costs ${inr(p.price)}. Sow it, harvest it and sell at the mandi, or hire hands at the haveli gate.`, gur: `ਇਹ ਖੇਤ ${inr(p.price)} ਦਾ ਹੈ। ਬੀਜੋ, ਵੱਢੋ ਤੇ ਮੰਡੀ ਵੇਚੋ, ਜਾਂ ਹਵੇਲੀ ਦੇ ਦਰਵਾਜ਼ੇ ’ਤੇ ਕਾਮੇ ਰੱਖੋ।`, choices: [[['Buy it', 'ਖ਼ਰੀਦ ਲਓ'], 1], [['Not now', 'ਹਾਲੇ ਨਹੀਂ'], 0]] }]);
      if (!ok || !this.pay(p.price)) return;
      s.land[p.id] = p.field.crop; this.k.plots[p.id] = newPlot(p.field.crop, now(s)); this.show(p); this.refresh();
      ui.toast(t(['The Bhangal land grows. Bapu will be proud.', 'ਭੰਗਲਾਂ ਦੀ ਜ਼ਮੀਨ ਵਧ ਗਈ। ਬਾਪੂ ਖ਼ੁਸ਼ ਹੋਊ।']), 5000);
    }
    const f = grow(this.k.plots[p.id], now(s));
    if (f.heap) {
      if (this.k.load) return ui.toast(t(['The trolley is already full. Sell that load at the mandi first.', 'ਟਰਾਲੀ ਪਹਿਲਾਂ ਹੀ ਭਰੀ ਹੈ। ਪਹਿਲਾਂ ਮੰਡੀ ਵੇਚ ਕੇ ਆ।']));
      if (!this.trolleyAt(p.board.x, p.board.z, 16)) return ui.toast(t(['Bring the tractor with the trolley here to load the harvest.', 'ਫ਼ਸਲ ਲੱਦਣ ਲਈ ਟਰਾਲੀ ਵਾਲਾ ਟਰੈਕਟਰ ਇੱਥੇ ਲਿਆ।']), 4500);
      await ui.fade(t(['Sack after sack goes up into the trolley…', 'ਬੋਰੀ ਮਗਰੋਂ ਬੋਰੀ ਟਰਾਲੀ ’ਚ…']), () => { this.k.load = { crop: f.crop, q: f.heap }; f.heap = 0; this.pass(1); this.trolley(); }, 1600);
      const m = this.mandiOf(this.k.load.crop); ui.toast(t([`Loaded. Drive the trolley to ${m.way[0]}.`, `ਲੱਦ ਲਿਆ। ਟਰਾਲੀ ਲੈ ਜਾ: ${m.way[1]}।`]), 5000);
    } else if (ripe(f)) {
      const cb = this.g.lend?.deal?.ride, fast = cb?.kind === 'combine' && CROP_TABLE[f.crop].how === 'reap' && Math.hypot(cb.pos.x - p.board.x, cb.pos.z - p.board.z) < 35;   // the borrowed combine parked at the field: one hour instead of four
      await ui.fade(t(fast ? ['The combine roars up and down the field, the grain tank filling…', 'ਕੰਬਾਈਨ ਖੇਤ ’ਚ ਉੱਤੇ-ਥੱਲੇ ਗੂੰਜਦੀ, ਦਾਣਿਆਂ ਦੀ ਟੈਂਕੀ ਭਰਦੀ…'] : HARVEST[CROP_TABLE[f.crop].how][1]), () => { finish(f, 'cut', p.area); this.pass(fast ? 1 : TASK_HOURS.cut); this.show(p); }, 2200);
      const d = Math.ceil(toRipe(f) / 24), more = sown(f) ? [` The next ${CROP_TABLE[f.crop].how === 'cotton' ? 'picking' : 'cutting'} is ready in about ${d} day${d > 1 ? 's' : ''}.`, ` ਅਗਲੀ ${CROP_TABLE[f.crop].how === 'cotton' ? 'ਚੁਗਾਈ' : 'ਕਟਾਈ'} ਕੋਈ ${d} ਦਿਨਾਂ ’ਚ।`] : ['', ''];
      ui.toast(t([`${f.heap} quintals ready. Bring the trolley to load them.${more[0]}`, `${f.heap} ਕੁਇੰਟਲ ਤਿਆਰ। ਲੱਦਣ ਲਈ ਟਰਾਲੀ ਲਿਆ।${more[1]}`]), 6000);
    } else if (sown(f)) {
      if (f.water) return ui.toast(this.label(p));
      const paddy = CROP_TABLE[f.crop].dries, why = paddy ? [`Jhona wants standing water. One flooding stands for about a day, then the kiara dries and it grows slowly.`, `ਝੋਨੇ ਨੂੰ ਖੜ੍ਹਾ ਪਾਣੀ ਚਾਹੀਦਾ। ਇੱਕ ਵਾਰ ਭਰਿਆ ਪਾਣੀ ਕੋਈ ਇੱਕ ਦਿਨ ਖੜ੍ਹਦਾ, ਫੇਰ ਕਿਆਰੀ ਸੁੱਕ ਜਾਂਦੀ ਤੇ ਹੌਲੀ ਵਧਦਾ।`] : ['Dry, it grows slowly and gives less.', 'ਸੁੱਕੀ ਹੌਲੀ ਵਧਦੀ ਤੇ ਘੱਟ ਦਿੰਦੀ ਹੈ।'];
      const ok = await ui.say([{ who, roman: 'Paani laaiye?', en: `The ${this.name(p)} is ${Math.floor(f.g * 100)}% grown. ${why[0]}`, gur: `${this.name(p)} ${Math.floor(f.g * 100)}% ਪੱਕੀ ਹੈ। ${why[1]}`, choices: [[paddy ? ['Open the nakka and flood the kiare', 'ਨੱਕਾ ਖੋਲ੍ਹ ਕੇ ਕਿਆਰੇ ਭਰੋ'] : ['Open the nakka and water it', 'ਨੱਕਾ ਖੋਲ੍ਹ ਕੇ ਪਾਣੀ ਲਾਓ'], 1], [['Later', 'ਬਾਅਦ ਵਿੱਚ'], 0]] }]);
      if (ok) await ui.fade(t(['The water runs down the khaal, kiara by kiara.', 'ਪਾਣੀ ਖਾਲ ’ਚੋਂ ਕਿਆਰੀ-ਕਿਆਰੀ ਤੁਰਦਾ।']), () => { finish(f, 'water', p.area); this.pass(TASK_HOURS.water); }, 1800);
    } else {
      const all = Object.keys(CROP_TABLE).map(Number), now_ = all.filter(c => inSeason(c, s.season)), later = all.filter(c => !inSeason(c, s.season));
      const opts = now_.map(c => { const k = CROP_TABLE[c], v = Math.round(pay(c, harvestQ({ crop: c, water: true }, p.area) * (k.rounds ?? 1), s.season) / 100) * 100,   // an estimate: to the nearest ₹100
        x = k.rounds ? [`, ${k.rounds} ${k.how === 'cotton' ? 'pickings' : 'cuttings'}`, `, ${k.rounds} ਵਾਰ`] : ['', '']; return [[`${CROP_NAMES[c][0]} (~${inr(v)}, ${k.hours / 24} days${x[0]})`, `${CROP_NAMES[c][1]} (~${inr(v)}, ${k.hours / 24} ਦਿਨ${x[1]})`], c]; });
      const off = later.map(c => { const k = CROP_TABLE[c], kind = k.sow.every(n => RABI.includes(n)) ? ['rabi', 'ਹਾੜ੍ਹੀ'] : k.sow.some(n => RABI.includes(n)) ? ['rabi or kharif', 'ਹਾੜ੍ਹੀ ਜਾਂ ਸਾਉਣੀ'] : ['kharif', 'ਸਾਉਣੀ']; return [[`${CROP_NAMES[c][0]}: ${kind[0]}, sow in ${k.sow.map(n => SEASON[n][0]).join(' or ')}`, `${CROP_NAMES[c][1]}: ${kind[1]}, ${k.sow.map(n => SEASON[n][1]).join(' ਜਾਂ ')} ’ਚ ਬੀਜੋ`], null, true]; });
      const intro = RABI.includes(s.season) ? [`It is ${SEASON[s.season][0]}, the rabi season. What shall we grow here?`, `${SEASON[s.season][1]} ਹੈ, ਹਾੜ੍ਹੀ ਦੀ ਰੁੱਤ। ਇੱਥੇ ਕੀ ਬੀਜੀਏ?`] : [`It is ${SEASON[s.season][0]}: the wheat is in and the kharif sowing begins. What shall we grow here?`, `${SEASON[s.season][1]} ਹੈ: ਕਣਕ ਸਾਂਭ ਲਈ, ਸਾਉਣੀ ਦੀ ਬਿਜਾਈ ਸ਼ੁਰੂ। ਇੱਥੇ ਕੀ ਬੀਜੀਏ?`];
      const crop = await ui.say([{ who, roman: 'Ki beejiye?', en: intro[0], gur: intro[1], choices: [...opts, [['Nothing for now', 'ਹਾਲੇ ਕੁਝ ਨਹੀਂ'], -1], ...off] }]);
      if (crop == null || crop < 0) return this.g.persist();
      await ui.fade(t(['Seed in the jhola, a long morning of sowing…', 'ਝੋਲੇ ’ਚ ਬੀਜ, ਬਿਜਾਈ ਦੀ ਲੰਮੀ ਸਵੇਰ…']), () => { s.land[p.id] = f.crop = p.field.crop = crop; finish(f, 'sow', p.area); this.pass(TASK_HOURS.sow); this.show(p); }, 2000);
      this.birds(p);
    }
    this.g.persist();
  }
  /** Lala ji weighs the trolley load and pays by quantity and crop. */
  async sell() {
    const l = this.k.load, s = this.g.save.season, r = rate(l.crop, s), v = pay(l.crop, l.q, s), c = CROP_NAMES[l.crop], who = this.mandiOf(l.crop).who;
    await ui.say([{ who, roman: `Aao ji! ${l.q} quintal ${c[0]}, ${r} rupaye quintal.`, en: `Come ji! ${l.q} quintals of ${c[0].toLowerCase()} at today's ${SEASON[s][0]} rate of ${inr(r)} a quintal: ${inr(v)}. Straight to your account.`, gur: `ਆਓ ਜੀ! ${l.q} ਕੁਇੰਟਲ ${c[1]}, ਅੱਜ ਦਾ ${SEASON[s][1]} ਦਾ ਭਾਅ ${inr(r)} ਕੁਇੰਟਲ: ${inr(v)}। ਸਿੱਧੇ ਖਾਤੇ ’ਚ।` }]);
    this.k.load = null; this.g.save.money += v; this.trolley(); this.g.refreshStats(); audio.ui('good'); ui.toast(`+${inr(v)}`, 5000); this.g.persist();
  }
  /** At the haveli gate: hire or let go the hands of one field, for a daily wage. */
  async hire() {
    const who = ['Munshi', 'ਮੁਨਸ਼ੀ'], list = this.mine();
    const p = list.length === 1 ? list[0] : plots[await ui.say([{ who, roman: 'Kehde khet layi?', en: 'For which field?', gur: 'ਕਿਹੜੇ ਖੇਤ ਲਈ?', choices: [...list.map(q => [[`Field ${q.id + 1}: ${CROP_NAMES[this.k.plots[q.id].crop][0]}`, `ਖੇਤ ${q.id + 1}: ${CROP_NAMES[this.k.plots[q.id].crop][1]}`], q.id]), [['Never mind', 'ਰਹਿਣ ਦਿਓ'], -1]] }])];
    if (!p) return;
    const h = this.k.hired[p.id] ??= {};
    const k = await ui.say([{ who, roman: 'Kaame chahide ne?', en: `Hands for field ${p.id + 1}. Wages are paid every morning; if the money runs out they go home.`, gur: `ਖੇਤ ${p.id + 1} ਲਈ ਕਾਮੇ। ਦਿਹਾੜੀ ਹਰ ਸਵੇਰ; ਪੈਸੇ ਮੁੱਕੇ ਤਾਂ ਘਰ ਚਲੇ ਜਾਣਗੇ।`, choices: [...Object.keys(WAGES).map(n => [h[n] ? [`Let the ${HANDS[n][0].split(' (')[0].toLowerCase()} go`, `${HANDS[n][1].split(' (')[0]} ਨੂੰ ਛੁੱਟੀ ਦਿਓ`] : [`Hire: ${HANDS[n][0]}, ${inr(WAGES[n])} a day`, `ਰੱਖੋ: ${HANDS[n][1]}, ${inr(WAGES[n])} ਦਿਹਾੜੀ`], n]), [['Never mind', 'ਰਹਿਣ ਦਿਓ'], null]] }]);
    if (!k) return;
    if (h[k]) { delete h[k]; ui.toast(t(['Paid in full, with thanks. “Call us again, ji.”', 'ਪੂਰੀ ਦਿਹਾੜੀ ਤੇ ਧੰਨਵਾਦ। “ਫੇਰ ਬੁਲਾ ਲਿਓ ਜੀ।”'])); }
    else if (this.pay(WAGES[k])) { h[k] = 1; this.k.paid = Math.max(this.k.paid ?? 0, this.g.save.day); ui.toast(t(['“Sat Sri Akal ji, we start right away.” Today’s wage is paid.', '“ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਜੀ, ਹੁਣੇ ਸ਼ੁਰੂ ਕਰਦੇ ਹਾਂ।” ਅੱਜ ਦੀ ਦਿਹਾੜੀ ਦੇ ਦਿੱਤੀ।']), 4500); }
    this.g.persist();
  }
  /** Egrets on a freshly sown bought plot, until the crop is up. */
  birds(p) { const f = this.k.plots[p.id]; this.g.herd?.field.land(p.field, () => sown(f) && f.g < 0.3); }
  /** What the crop looks like: growth for the plants up close, the far canopy only once it stands tall. */
  show(p) { p.field.grow = this.k.plots[p.id].g; p.field.shown = Math.round(p.field.grow * 20); this.g.cropsChanged(p.field); }
  /** Grain on the trolley for the quest or for a field's load; ganna shows the cane load instead. */
  loaded() { return !!this.k.load && this.k.load.crop !== CROPS.ganna; }
  trolley() { if (!this.g.tractor) return; this.g.loadTrolley(); if (this.cane) this.cane.visible = this.k.load?.crop === CROPS.ganna; }
  /** Every half second: wages at each new day, the hired hands' work, the growing crop and the hands in the field. */
  update(dt, cam) {
    for (const a of this.hands) if (a.root.visible) a.updateAt(dt, a.pos.distanceTo(cam));
    if ((this.tick -= dt) > 0) return; this.tick = 0.5;
    for (const o of [...this.boards, ...Object.values(this.rates)]) o.visible = Math.hypot(o.position.x - cam.x, o.position.z - cam.z) < 90;   // a board is 4 draws; unreadable past 90 m
    const s = this.g.save, k = this.k, T = now(s), busy = [];
    if (this.season !== s.season) this.paintRates();
    const farm = this.g.farm, worked = farm ? farm.fraction('till') + farm.fraction('sow') : 0, season = s.season;   // the home khet being ploughed or sown: egrets come behind the plough
    if (this.worked != null && worked > this.worked + 1e-3) this.g.herd?.field.land(HOME, () => this.g.save.season === season && farm.fraction('till') + farm.fraction('sow') > 0.02);
    this.worked = worked;
    if (!this.cane && this.g.tractor) { this.cane = spawn('ganna_load'); this.cane.visible = false; this.g.tractor.tools.trolley.obj.add(this.cane); this.trolley(); }   // same model and material the traffic trolleys use, already warmed up
    if (s.day > (k.paid ?? s.day)) {
      const r = payday(k.hired, s.money, k.paid, s.day);
      if (r.days) { s.money = r.money; this.g.refreshStats(); }
      if (r.stopped) { k.hired = {}; ui.toast(t(['The hands came for their wage, but the purse is empty. “No worry ji, call us when the crop is sold.”', 'ਕਾਮੇ ਦਿਹਾੜੀ ਲੈਣ ਆਏ, ਪਰ ਜੇਬ ਖ਼ਾਲੀ ਸੀ। “ਕੋਈ ਨਾ ਜੀ, ਫ਼ਸਲ ਵਿਕੀ ਤਾਂ ਬੁਲਾ ਲਿਓ।”']), 7000); }
      k.paid = r.paid;
    }
    for (const p of this.mine()) {
      const f = k.plots[p.id]; if (!f) continue;
      for (const d of work(f, k.hired[p.id], T, p.area, s.season)) if (d.kind === 'sow') this.birds(p); else if (d.money) { s.money += d.money; this.g.refreshStats(); audio.ui('good'); ui.toast(t([`The driver sold the harvest of field ${p.id + 1} at the mandi: +${inr(d.money)}`, `ਡਰਾਈਵਰ ਨੇ ਖੇਤ ${p.id + 1} ਦੀ ਫ਼ਸਲ ਮੰਡੀ ਵੇਚੀ: +${inr(d.money)}`]), 5000); }
      if (Math.round(f.g * 20) !== p.field.shown) this.show(p);
      if (f.task && ANIM[f.task.kind] && Math.hypot(cam.x - p.board.x, cam.z - p.board.z) < 90) busy.push([p, f.task.kind]);
    }
    let i = 0;
    for (const [p, kind] of busy) {
      const f = p.field, cx = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2, d = Math.hypot(cx - p.board.x, cz - p.board.z), ux = (cx - p.board.x) / d, uz = (cz - p.board.z) / d;
      for (let n = 0; n < (kind === 'water' ? 1 : 2) && i < this.hands.length; n++, i++) {
        const a = this.hands[i]; a.root.visible = true; a.pos.set(p.board.x + ux * (6 + n * 3) - uz * (n * 2.5 - 1), 0, p.board.z + uz * (6 + n * 3) + ux * (n * 2.5 - 1)); a.root.rotation.y = Math.atan2(ux, uz) + n * 0.6; a.play(ANIM[kind]);
      }
    }
    for (; i < this.hands.length; i++) this.hands[i].root.visible = false;
  }
  async build() {
    const lv = this.g.save.house, u = UPGRADES[lv], who = ['Mistri', 'ਮਿਸਤਰੀ'];
    if (!u) return ui.toast(t(['The finest kothi in Doaba is already yours.', 'ਦੁਆਬੇ ਦੀ ਸਭ ਤੋਂ ਸੋਹਣੀ ਕੋਠੀ ਤੇਰੀ ਹੀ ਹੈ।']));
    const ok = await ui.say([{ who, roman: 'Kothi hor vadhaiye, Bhangal saab?', en: `Next for the house: ${u.name[0]}. ${inr(u.price)}.`, gur: `ਕੋਠੀ ਲਈ ਅਗਲਾ ਕੰਮ: ${u.name[1]}। ${inr(u.price)}।`, choices: [[['Start the work', 'ਕੰਮ ਸ਼ੁਰੂ ਕਰੋ'], 1], [['Later', 'ਬਾਅਦ ਵਿੱਚ'], 0]] }]);
    if (!ok || !this.pay(u.price)) return;
    await ui.fade(t(['Bricks, cement, endless cups of tea…\nA few weeks later the work is done.', 'ਇੱਟਾਂ, ਸੀਮਿੰਟ ਤੇ ਚਾਹ ਦੇ ਅਣਗਿਣਤ ਕੱਪ…\nਕੁਝ ਹਫ਼ਤਿਆਂ ਬਾਅਦ ਕੰਮ ਪੂਰਾ।']), () => { this.g.save.house++; this.refresh(); }, 2400);
    this.g.persist();
  }
}
