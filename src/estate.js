import * as THREE from 'three';
import { spawn } from './assets.js';
import { PLACES, plots, CROPS, CROP_NAMES } from './layout.js';
import { ui } from './ui.js';
import { audio } from './audio.js';
import { t } from './i18n.js';
import { Actor } from './actors.js';
import { cast } from './people.js';
import { CROP_TABLE, WAGES, TASK_HOURS, now, newPlot, grow, ripe, sown, harvestQ, pay, finish, work, payday } from './kheti.js';

/* Casa e terre dei Bhangal: ampliamenti, campi da comprare, rendita a ogni raccolto. */
export const UPGRADES = [
  { price: 45000, name: ['Fresh paint, lamps and flowers', 'ਨਵਾਂ ਰੰਗ, ਬੱਤੀਆਂ ਤੇ ਫੁੱਲ'] },
  { price: 110000, name: ['Chaubara: a first floor with a balcony', 'ਚੁਬਾਰਾ: ਉੱਪਰਲੀ ਮੰਜ਼ਿਲ ਤੇ ਛੱਜਾ'] },
  { price: 190000, name: ['Tractor water tank and solar panels', 'ਟਰੈਕਟਰ ਵਾਲੀ ਟੈਂਕੀ ਤੇ ਸੋਲਰ'] },
];
const MANDI = { x: 14, z: 176 };                              // where the trolley parks at the mandi (quests.js MANDI)
const HANDS = { labour: ['Labourers (sow and harvest)', 'ਦਿਹਾੜੀਦਾਰ (ਬਿਜਾਈ ਤੇ ਵਾਢੀ)'], sepi: ['Sepi (watering)', 'ਸੇਪੀ (ਪਾਣੀ)'], driver: ['Tractor driver (to the mandi)', 'ਟਰੈਕਟਰ ਡਰਾਈਵਰ (ਮੰਡੀ ਤੱਕ)'] };
const ANIM = { sow: 'sow_throw', water: 'water', cut: 'reap' };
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
    const k = g.save.kheti ??= { plots: {}, hired: {}, paid: g.save.day, load: null };
    for (const p of plots) if (this.owned(p)) { k.plots[p.id] ??= { ...newPlot(g.save.land[p.id], now(g.save)), g: 1 }; p.field.crop = k.plots[p.id].crop; p.field.grow = k.plots[p.id].g; }   // fields bought in older saves: ready to harvest
    this.hands = ['kisaan', 'chachi', 'kisaan', 'munda'].map(n => { const a = new Actor(cast(n), scene); a.root.visible = false; return a; });   // hired hands at work, made before the shaders warm up
    this.refresh(); this.tick = 0;
  }
  get k() { return this.g.save.kheti; }
  mine() { return plots.filter(p => this.owned(p)); }
  name(p) { return t(CROP_NAMES[this.k.plots[p.id].crop]); }
  trolleyAt(x, z, r) { const tr = this.g.tractor, o = tr.tools.trolley.obj.position; return tr.attached?.name === 'trolley' && Math.hypot(o.x - x, o.z - z) < r; }
  canSell() { return !!this.k.load && this.trolleyAt(MANDI.x, MANDI.z, 16); }
  /** Hours of work pass on the clock (sowing, watering, cutting by hand). */
  pass(h) { const s = this.g.save; s.clock += h; while (s.clock >= 24) { s.clock -= 24; s.day++; } this.g.refreshStats(); }
  label(p) {
    if (!this.owned(p)) return t([`Buy this field, ${inr(p.price)}`, `ਇਹ ਖੇਤ ਖ਼ਰੀਦੋ, ${inr(p.price)}`]);
    const f = this.k.plots[p.id];
    if (f.heap) return t([`${f.heap} q of ${this.name(p)} waiting: load the trolley`, `${f.heap} ਕੁਇੰਟਲ ${this.name(p)} ਪਈ: ਟਰਾਲੀ ਭਰੋ`]);
    if (ripe(f)) return t([`Harvest the ${this.name(p)}`, `${this.name(p)} ਦੀ ਵਾਢੀ ਕਰੋ`]);
    if (sown(f)) return t([`${this.name(p)}: ${Math.floor(f.g * 100)}% grown` + (f.water ? '' : ', needs water'), `${this.name(p)}: ${Math.floor(f.g * 100)}% ਪੱਕੀ` + (f.water ? '' : ', ਪਾਣੀ ਚਾਹੀਦਾ')]);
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
    const s = this.g.save, who = ['Land', 'ਜ਼ਮੀਨ'];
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
      ui.toast(t(['Loaded. Drive the trolley to the mandi, south along the main road.', 'ਲੱਦ ਲਿਆ। ਟਰਾਲੀ ਮੰਡੀ ਲੈ ਜਾ, ਵੱਡੀ ਸੜਕ ’ਤੇ ਦੱਖਣ ਵੱਲ।']), 5000);
    } else if (ripe(f)) {
      await ui.fade(t(['Daati in hand, row after row, until the sun is low…', 'ਹੱਥ ’ਚ ਦਾਤੀ, ਸਿਆੜ ਮਗਰੋਂ ਸਿਆੜ, ਸੂਰਜ ਢਲਣ ਤੱਕ…']), () => { finish(f, 'cut', p.area); this.pass(TASK_HOURS.cut); this.show(p); }, 2200);
      ui.toast(t([`${f.heap} quintals cut. Bring the trolley to load them.`, `${f.heap} ਕੁਇੰਟਲ ਵੱਢੀ। ਲੱਦਣ ਲਈ ਟਰਾਲੀ ਲਿਆ।`]), 5000);
    } else if (sown(f)) {
      if (f.water) return ui.toast(this.label(p));
      const ok = await ui.say([{ who, roman: 'Paani laaiye?', en: `The ${this.name(p)} is ${Math.floor(f.g * 100)}% grown. Dry, it grows slowly and gives less.`, gur: `${this.name(p)} ${Math.floor(f.g * 100)}% ਪੱਕੀ ਹੈ। ਸੁੱਕੀ ਹੌਲੀ ਵਧਦੀ ਤੇ ਘੱਟ ਦਿੰਦੀ ਹੈ।`, choices: [[['Open the nakka and water it', 'ਨੱਕਾ ਖੋਲ੍ਹ ਕੇ ਪਾਣੀ ਲਾਓ'], 1], [['Later', 'ਬਾਅਦ ਵਿੱਚ'], 0]] }]);
      if (ok) await ui.fade(t(['The water runs down the khaal, kiara by kiara.', 'ਪਾਣੀ ਖਾਲ ’ਚੋਂ ਕਿਆਰੀ-ਕਿਆਰੀ ਤੁਰਦਾ।']), () => { finish(f, 'water', p.area); this.pass(TASK_HOURS.water); }, 1800);
    } else {
      const opts = Object.keys(CROP_TABLE).map(c => { const v = pay(+c, harvestQ({ crop: +c, water: true }, p.area)); return [[`${CROP_NAMES[c][0]} (~${inr(v)}, ${CROP_TABLE[c].hours / 24} days)`, `${CROP_NAMES[c][1]} (~${inr(v)}, ${CROP_TABLE[c].hours / 24} ਦਿਨ)`], +c]; });
      const crop = await ui.say([{ who, roman: 'Ki beejiye?', en: 'What shall we grow here?', gur: 'ਇੱਥੇ ਕੀ ਬੀਜੀਏ?', choices: [...opts, [['Nothing for now', 'ਹਾਲੇ ਕੁਝ ਨਹੀਂ'], -1]] }]);
      if (crop < 0) return this.g.persist();
      await ui.fade(t(['Seed in the jhola, a long morning of sowing…', 'ਝੋਲੇ ’ਚ ਬੀਜ, ਬਿਜਾਈ ਦੀ ਲੰਮੀ ਸਵੇਰ…']), () => { s.land[p.id] = f.crop = p.field.crop = crop; finish(f, 'sow', p.area); this.pass(TASK_HOURS.sow); this.show(p); }, 2000);
    }
    this.g.persist();
  }
  /** Lala ji weighs the trolley load and pays by quantity and crop. */
  async sell() {
    const l = this.k.load, v = pay(l.crop, l.q), c = CROP_NAMES[l.crop], who = ['Lala ji', 'ਲਾਲਾ ਜੀ'];
    await ui.say([{ who, roman: `Aao ji! ${l.q} quintal ${c[0]}, ${CROP_TABLE[l.crop].price} rupaye quintal.`, en: `Come ji! ${l.q} quintals of ${c[0].toLowerCase()} at ₹${CROP_TABLE[l.crop].price} a quintal: ${inr(v)}. Straight to your account.`, gur: `ਆਓ ਜੀ! ${l.q} ਕੁਇੰਟਲ ${c[1]}, ₹${CROP_TABLE[l.crop].price} ਕੁਇੰਟਲ: ${inr(v)}। ਸਿੱਧੇ ਖਾਤੇ ’ਚ।` }]);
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
  /** What the crop looks like: growth for the plants up close, the far canopy only once it stands tall. */
  show(p) { p.field.grow = this.k.plots[p.id].g; p.field.shown = Math.round(p.field.grow * 20); this.g.cropsChanged(p.field); }
  /** Grain on the trolley for the quest or for a field's load; ganna shows the cane load instead. */
  loaded() { return !!this.k.load && this.k.load.crop !== CROPS.ganna; }
  trolley() { if (!this.g.tractor) return; this.g.loadTrolley(); if (this.cane) this.cane.visible = this.k.load?.crop === CROPS.ganna; }
  /** Every half second: wages at each new day, the hired hands' work, the growing crop and the hands in the field. */
  update(dt, cam) {
    for (const a of this.hands) if (a.root.visible) a.updateAt(dt, a.pos.distanceTo(cam));
    if ((this.tick -= dt) > 0) return; this.tick = 0.5;
    const s = this.g.save, k = this.k, T = now(s), busy = [];
    if (!this.cane && this.g.tractor) { this.cane = spawn('ganna_load'); this.cane.visible = false; this.g.tractor.tools.trolley.obj.add(this.cane); this.trolley(); }   // same model and material the traffic trolleys use, already warmed up
    if (s.day > (k.paid ?? s.day)) {
      const r = payday(k.hired, s.money, k.paid, s.day);
      if (r.days) { s.money = r.money; this.g.refreshStats(); }
      if (r.stopped) { k.hired = {}; ui.toast(t(['The hands came for their wage, but the purse is empty. “No worry ji, call us when the crop is sold.”', 'ਕਾਮੇ ਦਿਹਾੜੀ ਲੈਣ ਆਏ, ਪਰ ਜੇਬ ਖ਼ਾਲੀ ਸੀ। “ਕੋਈ ਨਾ ਜੀ, ਫ਼ਸਲ ਵਿਕੀ ਤਾਂ ਬੁਲਾ ਲਿਓ।”']), 7000); }
      k.paid = r.paid;
    }
    for (const p of this.mine()) {
      const f = k.plots[p.id]; if (!f) continue;
      for (const d of work(f, k.hired[p.id], T, p.area)) if (d.money) { s.money += d.money; this.g.refreshStats(); audio.ui('good'); ui.toast(t([`The driver sold the harvest of field ${p.id + 1} at the mandi: +${inr(d.money)}`, `ਡਰਾਈਵਰ ਨੇ ਖੇਤ ${p.id + 1} ਦੀ ਫ਼ਸਲ ਮੰਡੀ ਵੇਚੀ: +${inr(d.money)}`]), 5000); }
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
