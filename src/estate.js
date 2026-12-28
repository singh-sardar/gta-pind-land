import * as THREE from 'three';
import { spawn } from './assets.js';
import { PLACES, plots, CROPS, CROP_NAMES } from './layout.js';
import { ui } from './ui.js';
import { audio } from './audio.js';
import { t } from './i18n.js';

/* Casa e terre dei Bhangal: ampliamenti, campi da comprare, rendita a ogni raccolto. */
export const UPGRADES = [
  { price: 45000, name: ['Fresh paint, lamps and flowers', 'ਨਵਾਂ ਰੰਗ, ਬੱਤੀਆਂ ਤੇ ਫੁੱਲ'] },
  { price: 110000, name: ['Chaubara: a first floor with a balcony', 'ਚੁਬਾਰਾ: ਉੱਪਰਲੀ ਮੰਜ਼ਿਲ ਤੇ ਛੱਜਾ'] },
  { price: 190000, name: ['Tractor water tank and solar panels', 'ਟਰੈਕਟਰ ਵਾਲੀ ਟੈਂਕੀ ਤੇ ਸੋਲਰ'] },
];
const RATE = { [CROPS.wheat]: 24, [CROPS.ganna]: 30, [CROPS.aloo]: 28, [CROPS.genda]: 26, [CROPS.fodder]: 18 };   // ₹ per m² a raccolto
const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');

export function face(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; draw(g, w, h);
  const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.flipY = false; x.anisotropy = 8; return x;
}
export const paintFace = (root, name, map) => root.traverse(o => { if (!o.isMesh) return; const f = m => { if (m.name !== name) return m; const c = m.clone(); c.map = map; c.color.set(0xffffff); return c; }; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); });
const GUR = '"Gurmukhi MN","Mukta Mahee",sans-serif', LAT = '"Avenir Next",sans-serif';

export class Estate {
  constructor(scene, g) {
    this.g = g; g.save.land ??= {}; g.save.house ??= 0;
    this.house = UPGRADES.map((_, i) => { const o = spawn(`haveli_up${i + 1}`); o.position.set(PLACES.haveli.x, 0, PLACES.haveli.z); o.rotation.y = PLACES.haveli.rot * Math.PI / 2; scene.add(o); return o; });
    const plate = face(768, 288, (c, w, h) => { c.fillStyle = '#5a1420'; c.fillRect(0, 0, w, h); c.strokeStyle = c.fillStyle = '#e9c46a'; c.lineWidth = 9; c.strokeRect(16, 16, w - 32, h - 32); c.font = `700 118px ${GUR}`; c.fillText('ਭੰਗਲ ਨਿਵਾਸ', w / 2, 112); c.font = `600 62px ${LAT}`; c.fillText('BHANGAL FARM', w / 2, 220); });
    this.house.forEach(o => paintFace(o, 'name_face', plate));
    this.boards = plots.map(p => { const o = spawn('for_sale'); o.position.set(p.board.x, 0, p.board.z); o.rotation.y = Math.atan2(90 - p.board.x || -1, 30 - p.board.z); scene.add(o); return o; });
    for (const p of plots) if (this.owned(p)) p.field.crop = g.save.land[p.id];
    this.refresh();
  }
  owned(p) { return this.g.save.land[p.id] != null; }
  refresh() {
    this.house.forEach((o, i) => { o.visible = i < this.g.save.house; });
    plots.forEach((p, i) => { const mine = this.owned(p); paintFace(this.boards[i], 'sale_face', face(512, 358, (c, w, h) => {
      c.fillStyle = mine ? '#0f5a34' : '#f3ead2'; c.fillRect(0, 0, w, h); c.fillStyle = mine ? '#fff' : '#a3201c'; c.font = `700 84px ${GUR}`; c.fillText(mine ? 'ਭੰਗਲ' : 'ਵਿਕਾਊ', w / 2, 100); c.font = `700 56px ${LAT}`; c.fillText(mine ? 'BHANGAL' : 'FOR SALE', w / 2, 195); c.font = `600 52px ${LAT}`; c.fillText(mine ? '' : inr(p.price), w / 2, 290); })); });
  }
  pay(n) { const s = this.g.save; if (s.money < n) { ui.toast(t([`You need ${inr(n)}. Sell a harvest first.`, `${inr(n)} ਚਾਹੀਦੇ ਨੇ। ਪਹਿਲਾਂ ਫ਼ਸਲ ਵੇਚ।`])); audio.ui('bad'); return false; } s.money -= n; this.g.refreshStats(); audio.ui('good'); return true; }
  async visit(p) {
    const mine = this.owned(p), who = ['Land', 'ਜ਼ਮੀਨ'], opts = Object.keys(RATE).map(k => [[`${CROP_NAMES[k][0]} (${inr(RATE[k] * p.area)} a harvest)`, `${CROP_NAMES[k][1]} (${inr(RATE[k] * p.area)} ਪ੍ਰਤੀ ਫ਼ਸਲ)`], +k]);
    if (!mine) {
      const ok = await ui.say([{ who, roman: 'Zameen vikau ae.', en: `This field costs ${inr(p.price)}. Workers will farm it and you earn at every harvest.`, gur: `ਇਹ ਖੇਤ ${inr(p.price)} ਦਾ ਹੈ। ਕਾਮੇ ਵਾਹੁਣਗੇ ਤੇ ਹਰ ਫ਼ਸਲ ’ਤੇ ਕਮਾਈ ਹੋਊ।`, choices: [[['Buy it', 'ਖ਼ਰੀਦ ਲਓ'], 1], [['Not now', 'ਹਾਲੇ ਨਹੀਂ'], 0]] }]);
      if (!ok || !this.pay(p.price)) return;
    }
    const crop = await ui.say([{ who, roman: 'Ki beejiye?', en: 'What shall we grow here?', gur: 'ਇੱਥੇ ਕੀ ਬੀਜੀਏ?', choices: opts }]);
    this.g.save.land[p.id] = p.field.crop = crop; this.refresh(); this.g.cropsChanged(p.field);
    if (!mine) ui.toast(t(['The Bhangal land grows. Bapu will be proud.', 'ਭੰਗਲਾਂ ਦੀ ਜ਼ਮੀਨ ਵਧ ਗਈ। ਬਾਪੂ ਖ਼ੁਸ਼ ਹੋਊ।']), 5000);
    this.g.persist();
  }
  async build() {
    const lv = this.g.save.house, u = UPGRADES[lv], who = ['Mistri', 'ਮਿਸਤਰੀ'];
    if (!u) return ui.toast(t(['The finest kothi in Doaba is already yours.', 'ਦੁਆਬੇ ਦੀ ਸਭ ਤੋਂ ਸੋਹਣੀ ਕੋਠੀ ਤੇਰੀ ਹੀ ਹੈ।']));
    const ok = await ui.say([{ who, roman: 'Kothi hor vadhaiye, Bhangal saab?', en: `Next for the house: ${u.name[0]}. ${inr(u.price)}.`, gur: `ਕੋਠੀ ਲਈ ਅਗਲਾ ਕੰਮ: ${u.name[1]}। ${inr(u.price)}।`, choices: [[['Start the work', 'ਕੰਮ ਸ਼ੁਰੂ ਕਰੋ'], 1], [['Later', 'ਬਾਅਦ ਵਿੱਚ'], 0]] }]);
    if (!ok || !this.pay(u.price)) return;
    await ui.fade(t(['Bricks, cement, endless cups of tea…\nA few weeks later the work is done.', 'ਇੱਟਾਂ, ਸੀਮਿੰਟ ਤੇ ਚਾਹ ਦੇ ਅਣਗਿਣਤ ਕੱਪ…\nਕੁਝ ਹਫ਼ਤਿਆਂ ਬਾਅਦ ਕੰਮ ਪੂਰਾ।']), () => { this.g.save.house++; this.refresh(); }, 2400);
    this.g.persist();
  }
  /** Rendita dei campi comprati, in ₹. */
  income(health = 1) { return Math.round(plots.reduce((n, p) => n + (this.owned(p) ? (RATE[this.g.save.land[p.id]] ?? 20) * p.area : 0), 0) * health); }
}
