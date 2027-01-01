import * as THREE from 'three';
import { collide, movers } from './physics.js';
import { leanFor } from './bike.js';
import { FIRM } from './tractor.js';
import { sky } from './weather.js';
import { TYPES, HITCH, AXLE, BED } from './traffic.js';
import { parked } from './layout.js';
import { t } from './i18n.js';
import { hhmm } from './clock.js';
import { Actor } from './actors.js';
import { lightsOn } from './headlights.js';
import { has } from './assets.js';

/*  Ogni mezzo del gioco si può chiedere in prestito o prendere senza permesso. Conseguenze leggere: lamentele e fiducia del pind, mai violenza. */

/* ---- Funzioni pure ---- */
/** Fiducia del pind dopo una variazione: può scendere sotto zero (chiacchiere), mai oltre 100. */
export const bump = (trust, n) => Math.max(-30, Math.min(100, trust + n));
/** Risposta a chi chiede un mezzo: 'yes' (tre ore), 'evening' (entro le 19) o 'no'. roll in 0-1; bus, camion e trattori si prestano meno. */
const score = (trust, roll, big) => 30 + trust + roll * 40 - (big ? 30 : 0);
export function answer(trust, roll, big = false) { const s = score(trust, roll, big); return s >= 55 ? 'yes' : s >= 30 ? 'evening' : 'no'; }
/** Durate del prestito chiesto: need = punteggio minimo perché il padrone dica sì, days = giorni fino alle 19, d = fiducia alla restituzione puntuale, forget = ore di ritardo prima che se lo vada a riprendere. */
export const LOANS = {
  today: { need: 0, days: 0, d: 2, forget: 6, label: ['Just for today', 'ਬੱਸ ਅੱਜ ਲਈ'] },
  tomorrow: { need: 60, days: 1, d: 3, forget: 12, label: ['Until tomorrow evening', 'ਕੱਲ੍ਹ ਸ਼ਾਮ ਤੱਕ'] },
  three: { need: 70, days: 3, d: 4, forget: 24, label: ['For three days', 'ਤਿੰਨ ਦਿਨਾਂ ਲਈ'] },
  week: { need: 85, days: 7, d: 6, forget: 48, label: ['For a week', 'ਇੱਕ ਹਫ਼ਤੇ ਲਈ'] },
};
/** Il padrone presta il mezzo per questa durata? Stesso roll della risposta: chi ha detto "solo stasera" non dice "una settimana". */
export const lends = (trust, roll, len) => score(trust, roll, false) >= LOANS[len].need;
/** Ora assoluta (giorno·24 + ora) entro cui riportarlo. Preso senza permesso: il padrone lo rivuole entro due ore. Prestiti lunghi: alle 19 del giorno pattuito. */
export function due(day, clock, how, len = 'today') { const now = day * 24 + clock, n = LOANS[len].days; return n ? (day + n) * 24 + 19 : how === 'evening' ? day * 24 + Math.max(19, clock + 1.5) : now + (how === 'yes' ? 3 : 2); }
/** La scadenza a parole: solo l'ora se è oggi, altrimenti anche il giorno (come "Day 12" nelle statistiche). */
export const by = (due, day) => { const d = Math.floor(due / 24), h = hhmm(due % 24); return d === day ? [`by ${h}`, `${h} ਤੱਕ`, `${h} tak`] : [`by ${h} on day ${d}`, `ਦਿਨ ${d} ਨੂੰ ${h} ਤੱਕ`, `din ${d} nu ${h} tak`]; };   // en, ਪੰਜਾਬੀ, romanised
/** Uso minimo perché la restituzione conti: metri guidati e secondi alla guida. */
export const USE = { m: 250, s: 60 };
/** Fiducia guadagnata o persa alla restituzione. asked: con permesso; hits: urti forti; dist, secs: quanto lo si è davvero usato (riportarlo subito non vale niente). */
export function verdict({ asked, due, now, hits = 0, dist = 0, secs = 0, len = 'today' }) { const late = now > due, damaged = hits > 0, used = dist >= USE.m && secs >= USE.s; return { late, damaged, used, d: (late ? (asked ? -2 : -1) : used ? (asked ? LOANS[len].d : 1) : 0) - Math.min(3, hits) }; }
export const TAKE = -5, ABANDON = -4;   // preso senza chiedere; padrone che se lo va a riprendere (LOANS[len].forget ore dopo la scadenza)

/* Guida per tipo: velocità massima (m/s), accelerazione, frenata, passo (m), sterzo massimo (rad), distanza della telecamera. */
export const HANDLING = {
  motorcycle: { top: 17, acc: 5.5, brake: 11, wb: 1.36, steer: 0.62, cam: 4.6, two: true, mount: 'bike', clip: 'ride_bike' },
  scooter: { top: 13, acc: 4.5, brake: 9, wb: 1.25, steer: 0.62, cam: 4.4, two: true, mount: 'bike', clip: 'ride_bike' },
  cycle: { top: 6.5, acc: 1.8, brake: 5, wb: 1.06, steer: 0.6, cam: 4, two: true, pedal: true, mount: 'cycle', clip: 'pedal_cycle' },
  rikshaw: { top: 4.2, acc: 1, brake: 4, wb: 1.6, steer: 0.55, cam: 5, pedal: true, clip: 'pedal_cycle' },
  auto: { top: 10, acc: 2.6, brake: 6, wb: 1.9, steer: 0.6, cam: 5.5, clip: 'drive' },
  tempu: { top: 11, acc: 2.2, brake: 6, wb: 2, steer: 0.55, cam: 6.5, clip: 'drive' },
  tractor: { top: 8.5, acc: 1.9, brake: 6, wb: 2.05, steer: 0.62, cam: 7, mount: 'tractor', clip: 'drive' },
  truck: { top: 13, acc: 1.3, brake: 4.5, wb: 4.2, steer: 0.5, cam: 12, big: true, clip: 'drive' },
  bus: { top: 13, acc: 1.2, brake: 4.5, wb: 5, steer: 0.48, cam: 13, big: true, clip: 'drive' },
  car: { top: 19, acc: 3.6, brake: 8, wb: 2.2, steer: 0.58, cam: 6, clip: 'drive' },
  jeep: { top: 17, acc: 3.2, brake: 7.5, wb: 2.45, steer: 0.55, cam: 6.5, x4: true, clip: 'drive' },   // x4: fango e campi la frenano meno
  combine: { top: 5, acc: 0.9, brake: 3, wb: 3.2, steer: 0.55, cam: 14, big: true, rear: true, clip: 'drive' },   // rear: sterza con le ruote dietro
  pickup: { top: 15, acc: 2.6, brake: 7, wb: 2.9, steer: 0.52, cam: 7.5, clip: 'drive' },
  // kit.glb; hi: share of the steering left at top speed (default 0.35, two wheels 0.12), lower on the fast ones so they stay calm
  sports: { top: 30, acc: 6.5, brake: 10, wb: 2.24, steer: 0.5, hi: 0.2, cam: 6.2, clip: 'drive' },
  suv: { top: 20, acc: 3.6, brake: 7.5, wb: 2.24, steer: 0.55, cam: 6.8, x4: true, clip: 'drive' },
  van: { top: 17, acc: 2.8, brake: 7, wb: 2.66, steer: 0.52, cam: 7.2, clip: 'drive' },
  delivery: { top: 15, acc: 2, brake: 6, wb: 3.08, steer: 0.5, cam: 9, clip: 'drive' },
  superbike: { top: 33, acc: 8, brake: 12, wb: 1.4, steer: 0.6, hi: 0.07, cam: 4.8, two: true, mount: 'bike', clip: 'ride_bike' },
};
const ALIAS = { ganna: 'tractor', grain: 'tractor' };
export const handling = kind => HANDLING[ALIAS[kind] ?? kind] ?? HANDLING.tempu;
export const NAMES = { motorcycle: ['motorcycle', 'ਮੋਟਰਸਾਈਕਲ'], scooter: ['scooter', 'ਸਕੂਟਰ'], cycle: ['cycle', 'ਸਾਈਕਲ'], rikshaw: ['rickshaw', 'ਰਿਕਸ਼ਾ'], auto: ['auto', 'ਆਟੋ'], tempu: ['tempo', 'ਟੈਂਪੂ'], tractor: ['tractor', 'ਟਰੈਕਟਰ'], ganna: ['tractor', 'ਟਰੈਕਟਰ'], grain: ['tractor', 'ਟਰੈਕਟਰ'], truck: ['truck', 'ਟਰੱਕ'], bus: ['bus', 'ਬੱਸ'], car: ['car', 'ਕਾਰ'], jeep: ['jeep', 'ਜੀਪ'], pickup: ['pickup', 'ਪਿਕਅੱਪ'], combine: ['combine', 'ਕੰਬਾਈਨ'], sports: ['sports car', 'ਸਪੋਰਟਸ ਕਾਰ'], suv: ['SUV', 'ਐੱਸਯੂਵੀ'], van: ['van', 'ਵੈਨ'], delivery: ['delivery van', 'ਡਿਲਿਵਰੀ ਵੈਨ'], superbike: ['sports bike', 'ਸਪੋਰਟਸ ਬਾਈਕ'] };
NAMES.horse = ['horse', 'ਘੋੜਾ'];   // chhauni horses (horse.js): borrowed from Baba Bir Singh like any vehicle
/** The word a villager says in romanised lines (gaddi, ghoda), and which ones are feminine (di/meri, ਦੀ/ਮੇਰੀ). Loanwords like tractor, bus, truck stay. */
const SAY = { horse: 'ghoda', car: 'gaddi', suv: 'gaddi', sports: 'sports gaddi', cycle: 'saikal' }, FEM = new Set(['car', 'suv', 'sports', 'cycle', 'jeep', 'bus', 'van', 'delivery', 'combine', 'scooter']);
export const roman = kind => SAY[kind] ?? NAMES[kind][0];
/** da/di, mera/meri in romanised and Gurmukhi. */
export const of = kind => FEM.has(kind) ? ['di', 'ਦੀ', 'meri', 'ਮੇਰੀ', 'ਆਪਣੀ'] : ['da', 'ਦਾ', 'mera', 'ਮੇਰਾ', 'ਆਪਣਾ'];
/* Padroni dei mezzi parcheggiati (stanno in casa lì vicino) e come si chiamano gli autisti del traffico. */
const CALL = { kisaan: ['Chacha ji', 'ਚਾਚਾ ਜੀ', 'Chacha ji'], bapu: ['Bapu ji', 'ਬਾਪੂ ਜੀ', 'Bapu ji'], yaar: ['Veere', 'ਵੀਰੇ', 'Veere'], munda: ['Veere', 'ਵੀਰੇ', 'Veere'], taya: ['Taya ji', 'ਤਾਇਆ ਜੀ', 'Taya ji'], bhaji: ['Bhaji', 'ਭਾਜੀ', 'Bhaji'] };
const MODEL = { kisaan: 'kisaan', taya: 'bapu', yaar: 'munda', bhaji: 'munda', bapu: 'bapu' };   // modelli già usati dagli autisti del traffico
const OWNERS = [[['Gurmeet chacha', 'ਗੁਰਮੀਤ ਚਾਚਾ'], 'kisaan'], [['Jaswant taya', 'ਜਸਵੰਤ ਤਾਇਆ'], 'taya'], [['Kulwinder veera', 'ਕੁਲਵਿੰਦਰ ਵੀਰਾ'], 'yaar'], [['Sukhjit bhaji', 'ਸੁਖਜੀਤ ਭਾਜੀ'], 'bhaji'], [['Harbhajan bapu', 'ਹਰਭਜਨ ਬਾਪੂ'], 'bapu']];
const line = (who, roman, en, gur, choices) => ({ who, roman, en, gur, choices });
const YOU = ['You', 'ਤੁਸੀਂ'];
const norm = a => Math.atan2(Math.sin(a), Math.cos(a));
/** The owner waits on the far side from where the player gets on and off (stepOff in main.js), 1.6 m out, towards the front, facing the vehicle. */
function aside(a, r) { const f = r.fwd, k = -(r.T.hw + 1.6), o = r.T.f * 0.4; a.pos.set(r.pos.x + f.z * k + f.x * o, 0, r.pos.z - f.x * k + f.z * o); a.root.rotation.y = r.heading + Math.PI / 2; }

/** Un mezzo che il giocatore può guidare: stessa interfaccia di Bike (pos, fwd, heading, speed, obj, driven, update). */
export class Ride {
  constructor(kind, view, audio) {
    const T = TYPES[kind]; this.kind = kind; this.T = T; this.H = handling(kind); this.view = view; this.obj = view.root; this.seat = view.seat ?? view.root; this.audio = audio;
    Object.assign(this, { heading: 0, speed: 0, steer: 0, lean: 0, rpm: 0, gas: 0, driven: false, hits: 0, ta: 0 }); this.soft = () => 0; this.obj.rotation.order = 'YXZ'; this.obj.visible = true; if (view.tr) view.tr.visible = true;
    if (view.lo) { view.lo.visible = false; view.hi.visible = true; }
    this.front = this.H.two ? [] : view.wheels.filter(({ w }) => (this.H.rear ? /_wheel_r/ : /_wheel_f/).test(w.name)); for (const { w } of this.front) w.rotation.order = 'YXZ';   // ruote davanti che sterzano (prima il giro, poi la sterzata)
    const n = Math.max(1, Math.ceil((T.f + T.b - 2 * T.hw) / (T.hw * 1.2)));   // cerchi lungo il mezzo, come nel traffico
    this.offs = Array.from({ length: n + 1 }, (_, i) => T.f - T.hw - (T.f + T.b - 2 * T.hw) * i / n);
    this.bodies = [...this.offs.map(o => ({ o })), ...(view.tr ? [-T.hw, -BED / 2, T.hw - BED].map(o => ({ o, t: true })) : [])].map(b => ({ ...b, x: 0, z: 0, r: T.hw, h: 1.6, ref: this }));
    for (const b of this.bodies) movers.add(b);
  }
  get pos() { return this.obj.position; }
  get fwd() { return new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading)); }
  place(x, z, a) { this.obj.position.set(x, 0, z); this.heading = this.ta = a; this.speed = 0; this.sync(0); }
  /** Posa: in piega le due ruote, sul cavalletto da fermi; tralli al seguito; corpi per le collisioni. */
  sync(ds) {
    const p = this.pos, v = this.view, two = this.H.two; this.obj.rotation.set(0, this.heading, two ? (this.driven ? -this.lean : 0.08) : 0);
    if (v.tr) { this.ta += ds / AXLE * Math.sin(norm(this.heading - this.ta)); v.tr.position.set(p.x - Math.sin(this.heading) * HITCH, 0.45, p.z - Math.cos(this.heading) * HITCH); v.tr.rotation.y = this.ta; }
    for (const b of this.bodies) { const a = b.t ? this.ta : this.heading, q = b.t ? v.tr.position : p; b.x = q.x + Math.sin(a) * b.o; b.z = q.z + Math.cos(a) * b.o; }
    this.obj.updateMatrixWorld(true);
  }
  update(dt, input, ground = FIRM) {
    const H = this.H, gas = this.driven ? input.y : 0, max = H.top * (H.x4 ? Math.sqrt(ground.drag) : ground.drag); this.gas = gas; this.braking = this.driven && !!input.brake; this.hit = null;
    if (gas) { const goal = gas > 0 ? max : -2.2, k = Math.sign(goal) !== Math.sign(this.speed) && Math.abs(this.speed) > 0.3 ? H.brake : H.acc * (1 - 0.6 * Math.abs(this.speed) / H.top); this.speed += THREE.MathUtils.clamp(goal * Math.abs(gas) - this.speed, -k * dt, k * dt); }
    if (!gas || input.brake) this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), (input.brake ? H.brake : this.driven ? 1.4 : 6) * dt);
    const v = Math.abs(this.speed), lim = THREE.MathUtils.lerp(H.steer, H.steer * (H.hi ?? (H.two ? 0.12 : 0.35)), Math.min(1, v / H.top));
    this.steer = THREE.MathUtils.damp(this.steer, (this.driven ? input.x : 0) * lim, H.big ? 2.5 : 5, dt);
    const yaw = this.speed * Math.tan(this.steer) / H.wb * (0.3 + 0.7 * (H.x4 ? Math.sqrt(ground.grip) : ground.grip)); this.lean = THREE.MathUtils.damp(this.lean, H.two ? leanFor(this.speed, yaw) : 0, 5, dt);
    if (v > 0.01) {
      this.heading += yaw * dt; const f = this.fwd, p = this.pos; p.addScaledVector(f, this.speed * dt);
      for (const o of this.offs) {
        const c = { x: p.x + f.x * o, z: p.z + f.z * o }, x = c.x, z = c.z, h = collide(c, this.T.hw, 0, this, 2.4); if (!h) continue;
        const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz) || 1, into = Math.max(0, -(dx * f.x + dz * f.z) / d * Math.sign(this.speed)); p.x += dx; p.z += dz;
        this.hit = { c: h, x: c.x - dx / d * this.T.hw, z: c.z - dz / d * this.T.hw, dx: -dx / d, dz: -dz / d, speed: v * into }; if (!h.ref?.thing) { if (v * into > 3) this.hits++; this.speed *= 1 - into * 0.9; }
      }
    }
    for (const { w, r } of this.view.wheels) w.rotation.x += this.speed * dt / r; for (const { w } of this.front) w.rotation.y = this.H.rear ? -this.steer : this.steer; if (this.view.reel) this.view.reel.rotation.x += Math.abs(this.speed) * dt * 0.9;
    this.rpm = THREE.MathUtils.damp(this.rpm, this.driven ? 0.25 + 0.6 * Math.min(1, v / H.top) + Math.abs(gas) * 0.15 : 0, 4, dt);
    this.sync(this.speed * dt); const lit = this.driven && lightsOn(), w = this.view; if (w.glow) w.glow.visible = lit; if (w.trGlow) w.trGlow.visible = lit;   // motore acceso, col buio
    if (this.driven) this.audio?.engine(this, this.kind, this.pos.x, this.pos.z, this.speed, { load: Math.abs(gas) * 0.7, brake: this.braking, heading: this.heading, soft: this.soft(this.pos.x, this.pos.z), wet: sky.uWet.value, trolley: !!this.view.tr, pri: 2 });
  }
  remove() { for (const b of this.bodies) movers.delete(b); }
}

/** Prestiti in corso: mezzi parcheggiati con il loro padrone, traffico da fermare, restituzione con il segno sulla mappa. */
export class Lend {
  /** g: stato del gioco (save, ui, trust, persist, player); traffic: TrafficView. */
  constructor(g, traffic, audio) {
    this.g = g; this.traffic = traffic; this.audio = audio; this.deal = null; this.waving = null;
    this.rides = parked.filter(([k]) => traffic.can(k)).map(([kind, x, z, a, who], i) => { const r = new Ride(kind, traffic.make(kind, false), audio); r.place(x, z, a); const [name, c, say] = who ?? OWNERS[i % OWNERS.length]; r.owner = { name, x, z, call: CALL[c], say, actor: this.person(c, r) }; return r; });
    const s = g.save.lend, r = this.rides[s?.i];
    if (r && r.kind === s.kind) { r.place(s.x, s.z, s.a); this.deal = { ride: r, owner: r.owner, actor: null, body: null, view: null, asked: !!s.asked, len: LOANS[s.len] ? s.len : 'today', due: s.due, dist: s.dist ?? 0, secs: s.secs ?? 0 }; }   // un mezzo parcheggiato resta in prestito anche dopo aver chiuso il gioco
    else if (s) { g.save.lend = null; this.note = s; }   // uno del traffico torna al padrone, con una nota
  }
  now() { return this.g.save.day * 24 + this.g.save.clock; }
  /** Il padrone in piedi accanto al suo mezzo parcheggiato, dove aspetta anche che glielo si riporti. Creato all'avvio: i materiali si scaldano col resto. */
  person(c, r) {
    const who = [MODEL[c], 'munda', 'yaar', 'player'].find(has); if (!who) return null;
    const a = new Actor(who, this.traffic.scene); aside(a, r); a.root.visible = false;
    collide(a.pos, 0.3, 0, null); movers.add({ x: a.pos.x, z: a.pos.z, r: 0.3, h: 1.7, ref: { person: a } }); return a;
  }
  /** Da chiamare ogni fotogramma; current: il mezzo che il giocatore guida ora (null a piedi). */
  update(dt, current, player) {
    const { g } = this;
    if (this.note && g.ui) { const s = this.note, late = this.now() > s.due; this.note = null; g.ui.toast(t([`While you were away, ${s.owner[0]} took the ${NAMES[s.kind][0]} back.`, `ਤੁਹਾਡੇ ਪਿੱਛੋਂ ${s.owner[1]} ${of(s.kind)[4]} ${NAMES[s.kind][1]} ਲੈ ਗਿਆ।`]), 6000); if (late) setTimeout(() => g.trust(-2), 6500); }
    for (const r of this.rides) { if (r !== current) r.update(dt, { x: 0, y: 0 }); const a = r.owner.actor; if (!a) continue; const k = a.pos.distanceTo(player.pos); a.root.visible = k < 70; if (k < 70) { a.updateAt(dt, k); if (k < 7) a.turnTo(player.pos.x, player.pos.z, dt); } }
    const d = this.deal; if (d && d.ride === current && Math.abs(current.speed) > 0.5) { d.dist += Math.abs(current.speed) * dt; d.secs += dt; }
    if (d?.actor) { const a = d.actor, k = a.pos.distanceTo(player.pos); a.updateAt(dt, k); if (k < 7) a.turnTo(player.pos.x, player.pos.z, dt); }
    if (this.waving) { const v = this.waving; if (!this.traffic.list.includes(v) || player.pos.distanceTo(v.pos) > 14) { this.traffic.stop(v, false); this.waving = null; } else if (v.v < 0.05 && !g.ui.talking) { this.waving = null; this.ask(null, v); } }
    if (!d) return;
    const late = this.now() - d.due;
    if (late > 0 && !d.warned) { d.warned = true; g.ui.toast(t([`${d.owner.name[0]} is waiting for the ${NAMES[d.ride.kind][0]}!`, `${d.owner.name[1]} ${NAMES[d.ride.kind][1]} ਉਡੀਕ ਰਿਹਾ ਹੈ!`]), 5000); }
    if (late > LOANS[d.len].forget && d.ride !== current) { g.ui.toast(t([`${d.owner.name[0]} came and took the ${NAMES[d.ride.kind][0]} back himself. Word spreads in the pind.`, `${d.owner.name[1]} ਆਪ ਆ ਕੇ ${NAMES[d.ride.kind][1]} ਲੈ ਗਿਆ। ਪਿੰਡ ’ਚ ਗੱਲ ਫੈਲ ਗਈ।`]), 6000); this.close(); g.trust(ABANDON); }
  }
  /** Segno sulla mappa: dove riportarlo. */
  stop() { const d = this.deal, o = d?.owner; return o ? { x: o.x, z: o.z, r: 9, name: [`Return the ${NAMES[d.ride.kind][0]}`, `${NAMES[d.ride.kind][1]} ਮੋੜੋ`] } : null; }
  /** Riga sotto il tachimetro mentre lo si guida. */
  hud(ride) { const d = this.deal; if (d?.ride !== ride) return ''; const late = this.now() > d.due; return `<br><span style="font-size:13px${late ? ';color:#ff8a70' : ''}">${t((w => [`Back to ${d.owner.name[0]} ${w[0]}`, `${w[1]} ${d.owner.name[1]} ਨੂੰ ਮੋੜੋ`])(by(d.due, this.g.save.day)))}${late ? t([' · late', ' · ਲੇਟ']) : ''}</span>`; }
  /** Interazioni (E) a piedi. mount(ride): sale sul mezzo (main.js). */
  actions(mount, idle) {
    this.mount = mount; const self = this;
    const g = this.g, P = () => g.player.pos, list = () => [...this.rides.filter(r => r !== this.deal?.ride), ...this.traffic.list.filter(v => v.view?.driver)];
    // Punto del mezzo più vicino al giocatore, lungo il suo asse: un bus si prende dalla porta, non dal centro.
    const edge = o => { const a = o.heading ?? o.a, T = o.T, sx = Math.sin(a), cz = Math.cos(a), k = Math.max(-T.b, Math.min(T.f, (P().x - o.pos.x) * sx + (P().z - o.pos.z) * cz)); return { x: o.pos.x + sx * k, z: o.pos.z + cz * k }; };
    const near = () => list().reduce((b, o) => { const e = edge(o), d = Math.hypot(e.x - P().x, e.z - P().z) - o.T.hw; return d < b[1] ? [o, d] : b; }, [null, 1e9])[0];
    const busy = d => t([`Return ${d.owner.name[0]}’s ${NAMES[d.ride.kind][0]} first`, `ਪਹਿਲਾਂ ${d.owner.name[1]} ${of(d.ride.kind)[1]} ${NAMES[d.ride.kind][1]} ਮੋੜੋ`]);   // un prestito alla volta
    const name = o => NAMES[o.kind], big = o => name(o)[0][0].toUpperCase() + name(o)[0].slice(1);
    const back = () => { const d = this.deal, a = d?.actor ?? d?.owner.actor; return a ? a.pos : d ? { x: d.owner.x, z: d.owner.z } : { x: 1e4, z: 0 }; };
    return [
      // Returning is its own choice, by the owner: getting off never ends a loan. Horses are tied back at their stall (horse.js).
      { at: back, r: 2.6, label: () => t([`Return the ${name(this.deal.ride)[0]} to ${this.deal.owner.name[0]}`, `${name(this.deal.ride)[1]} ${this.deal.owner.name[1]} ਨੂੰ ਮੋੜੋ`]), when: () => !!this.deal && !this.deal.ride.lead && idle() && !g.ui.talking && this.home(this.deal.ride), act: () => this.give(this.deal.ride) },
      { at: () => this.deal ? edge(this.deal.ride) : { x: 1e4, z: 0 }, get r() { return 1.6 + (self.deal?.ride.T.hw ?? 0.5); }, label: () => t([`Get on the ${name(this.deal.ride)[0]}`, `${name(this.deal.ride)[1]} ’ਤੇ ਬੈਠੋ`]), when: () => !!this.deal && idle(), act: () => mount(this.deal.ride) },
      { at: () => { const o = near(); return o ? edge(o) : { x: 1e4, z: 0 }; }, get r() { return 1.8 + (near()?.T.hw ?? 0.5); }, when: () => !this.waving && idle() && !g.ui.talking,
        label: () => { const o = near(), d = this.deal; if (d) return busy(d); return o.path ? t([`Wave down the ${name(o)[0]}`, `${name(o)[1]} ਨੂੰ ਰੁਕਵਾਓ`]) : t([`${big(o)} of ${o.owner.name[0]}`, `${o.owner.name[1]} ${of(o.kind)[1]} ${name(o)[1]}`]); },
        act: () => { const o = near(); if (this.deal) return g.ui.toast(busy(this.deal)); if (!o.path) return this.ask(o); this.waving = o; this.traffic.stop(o); g.ui.toast(t(['You raise a hand: it slows down.', 'ਹੱਥ ਦਿੱਤਾ: ਹੌਲੀ ਹੋ ਰਿਹਾ।'])); } },
    ];
  }
  /** Il dialogo col padrone: chiedere, prendere senza chiedere o lasciar stare. ride: parcheggiato; v: mezzo del traffico fermato. */
  async ask(ride, v) {
    const g = this.g, ui = g.ui, kind = ride?.kind ?? v.kind, veh = NAMES[kind], who = v ? v.view.who : null, call = v ? CALL[who] ?? CALL.yaar : ride.owner.call, owner = ride ? ride.owner.name : [call[0], call[1]], rv = roman(kind), gen = of(kind);
    const duty = v && handling(kind).big;   // bus e camion con l'autista in servizio: si può solo chiedere
    const choices = [[[`Ask to borrow the ${veh[0]}`, `${veh[1]} ਮੰਗੋ`], 'ask'], ...(duty ? [] : [[['Take it without asking', 'ਬਿਨਾਂ ਪੁੱਛੇ ਲੈ ਜਾਓ'], 'take']]), [['Never mind', 'ਰਹਿਣ ਦਿਓ'], 'no']];
    const pick = await ui.say([...(ride?.owner.say ? [line(owner, ...ride.owner.say)] : []), v ? line(owner, 'Haan ji, ki gall ae?', 'Yes, what is it?', 'ਹਾਂ ਜੀ, ਕੀ ਗੱਲ ਏ?', choices) : line(YOU, `Eh ${owner[0]} ${gen[0]} ${rv} ae.`, `This is ${owner[0]}’s ${veh[0]}.`, `ਇਹ ${owner[1]} ${gen[1]} ${veh[1]} ਏ।`, choices)]);
    const release = () => { if (v) this.traffic.stop(v, false); };
    if (pick === 'ask') {
      const roll = Math.random(), a = answer(g.save.trust, roll, handling(kind).big);
      await ui.say([line(YOU, `${call[2]}, ${rv} de do thodi der layi?`, `${call[0]}, could I borrow your ${veh[0]} for a while?`, `${call[1]}, ${veh[1]} ਦੇ ਦਿਓ ਥੋੜ੍ਹੀ ਦੇਰ ਲਈ?`)]);
      // Solo i mezzi parcheggiati si tengono per giorni: chi passa in strada ha da andare, e bus e camion sono in servizio.
      const len = a === 'no' || v ? 'today' : await ui.say([line(owner, 'Haan, par kinni der layi?', 'Yes, but for how long?', 'ਹਾਂ, ਪਰ ਕਿੰਨੀ ਦੇਰ ਲਈ?', Object.entries(LOANS).map(([k, l]) => [l.label, k]))]);
      if (len !== 'today') {
        const ok = lends(g.save.trust, roll, len), w = by(due(g.save.day, g.save.clock, a, len), g.save.day);
        await ui.say([ok ? line(owner, `Theek ae, rakh lai. Bas dhyaan naal chalayin, te ${w[2]} mod dayin.`, `All right, keep it. Just ${handling(kind).two || handling(kind).pedal || kind === 'horse' ? 'ride' : 'drive'} carefully, and bring it back ${w[0]}.`, `ਠੀਕ ਏ, ਰੱਖ ਲੈ। ਬੱਸ ਧਿਆਨ ਨਾਲ ਚਲਾਈਂ, ਤੇ ${w[1]} ਮੋੜ ਦੇਈਂ।`)
          : line(owner, 'Enne din nahi puttar. Aj layi lai ja, baaki fer dekhange.', 'Not for that long. Take it for today, we’ll see about more another time.', 'ਇੰਨੇ ਦਿਨ ਨਹੀਂ ਪੁੱਤਰ। ਅੱਜ ਲਈ ਲੈ ਜਾ, ਬਾਕੀ ਫੇਰ ਵੇਖਾਂਗੇ।')]);
        if (ok) return this.open(ride, v, owner, true, a, len);
      }
      await ui.say([{
        yes: line(owner, 'Lai ja puttar, par dhyaan naal. Teen ghante ch mod dayin.', 'Take it, but carefully. Bring it back within three hours.', 'ਲੈ ਜਾ ਪੁੱਤਰ, ਪਰ ਧਿਆਨ ਨਾਲ। ਤਿੰਨ ਘੰਟੇ ’ਚ ਮੋੜ ਦੇਈਂ।'),
        evening: line(owner, 'Lai ja, par shaam nu sat vaje tak wapas kar dayin.', 'Take it, but have it back by seven this evening.', 'ਲੈ ਜਾ, ਪਰ ਸ਼ਾਮ ਨੂੰ ਸੱਤ ਵਜੇ ਤੱਕ ਵਾਪਸ ਕਰ ਦੇਈਂ।'),
        no: line(owner, 'Na puttar, aj mainu aap lorh ae. Fer kade.', 'No, I need it myself today. Another time.', 'ਨਾ ਪੁੱਤਰ, ਅੱਜ ਮੈਨੂੰ ਆਪ ਲੋੜ ਏ। ਫੇਰ ਕਦੇ।') }[a]]);
      return a === 'no' ? release() : this.open(ride, v, owner, true, a);
    }
    if (pick === 'take') {
      await ui.say([line(owner, `Oye! ${gen[2][0].toUpperCase() + gen[2].slice(1)} ${rv}? Puchh ta lainda!`, `Hey! My ${veh[0]}? You could at least ask!`, `ਓਏ! ${gen[3]} ${veh[1]}? ਪੁੱਛ ਤਾਂ ਲੈਂਦਾ!`), line(owner, 'Chal lai ja, par do ghante ch wapas. Te eh gall saare pind ch jaugi.', 'Fine, take it, but back in two hours. And the whole pind will hear about this.', 'ਚੱਲ ਲੈ ਜਾ, ਪਰ ਦੋ ਘੰਟੇ ’ਚ ਵਾਪਸ। ਤੇ ਇਹ ਗੱਲ ਸਾਰੇ ਪਿੰਡ ’ਚ ਜਾਊ।')]);
      g.save.complaints = (g.save.complaints ?? 0) + 1; g.trust(TAKE); return this.open(ride, v, owner, false, 'take');
    }
    release();
  }
  /** Comincia il prestito: il mezzo del traffico esce dal traffico e chi guidava scende e aspetta lì. */
  open(ride, v, name, asked, how, len = 'today') {
    const g = this.g; let owner, actor = null, body = null;
    if (v) {
      const view = this.traffic.take(v); ride = new Ride(v.kind, view, this.audio); ride.place(v.pos.x, v.pos.z, v.a); actor = view.driver; view.driver = null;
      aside(actor, ride); actor.root.rotation.x = actor.root.rotation.z = 0; actor.play('idle', 0.3); actor.root.visible = true;
      body = { x: actor.pos.x, z: actor.pos.z, r: 0.3, h: 1.7, ref: { person: actor } }; movers.add(body); owner = { name, x: actor.pos.x, z: actor.pos.z };
    } else owner = ride.owner;
    this.deal = { ride, owner, actor, body, view: v ? ride.view : null, asked, len, due: due(g.save.day, g.save.clock, how, len), dist: 0, secs: 0 };
    this.keep(); const w = by(this.deal.due, g.save.day);
    g.ui.toast(t([`Bring it back to ${name[0]} ${w[0]}. Marked on the map (M).`, `${w[1]} ${name[1]} ਨੂੰ ਮੋੜ ਦਿਓ। ਨਕਸ਼ੇ ’ਤੇ ਲੱਗ ਗਿਆ (M)।`]), 6000);
    if (ride.lead) ride.lead(); else this.mount?.(ride); return ride;   // a horse: the reins first (horse.js)
  }
  /** Salva il prestito; per un mezzo parcheggiato anche dove lo si è lasciato, così sopravvive alla chiusura del gioco. */
  keep() { const d = this.deal, r = d.ride, i = d.view ? null : this.rides.indexOf(r); this.g.save.lend = { kind: r.kind, owner: d.owner.name, due: d.due, asked: d.asked, len: d.len, i, x: r.pos.x, z: r.pos.z, a: r.heading, dist: d.dist, secs: d.secs }; this.g.persist(); }
  /** Got off: the loan goes on, wherever it is parked (only give() returns it). */
  parked(ride) { if (this.deal?.ride === ride) this.keep(); }
  /** Parked near enough to the owner to hand it back? */
  home(ride) { const o = this.deal?.owner; return !!o && Math.hypot(ride.pos.x - o.x, ride.pos.z - o.z) <= 9; }
  /** Hands it back on purpose (the return action, or tying the horse at its stall): the owner's verdict and the trust. */
  async give(ride) {
    const d = this.deal, g = this.g; if (d?.ride !== ride) return; if (!this.home(ride)) return this.keep();
    const r = verdict({ asked: d.asked, due: d.due, now: this.now(), hits: ride.hits, dist: d.dist, secs: d.secs, len: d.len }), o = d.owner.name;
    await g.ui.say([...(d.asked ? [] : [line(YOU, 'Maafi ji, galti ho gayi. Agge ton puchh ke lavanga.', 'Sorry ji, my mistake. Next time I’ll ask first.', 'ਮਾਫ਼ੀ ਜੀ, ਗ਼ਲਤੀ ਹੋ ਗਈ। ਅੱਗੇ ਤੋਂ ਪੁੱਛ ਕੇ ਲਵਾਂਗਾ।')]),
      r.late ? line(o, 'Bada late kar ditta, main udeekda hi reh gaya.', 'Very late. I was left waiting.', 'ਬੜਾ ਲੇਟ ਕਰ ਦਿੱਤਾ, ਮੈਂ ਉਡੀਕਦਾ ਹੀ ਰਹਿ ਗਿਆ।') : !r.used ? line(o, 'Hune hi mod laya? Chal, koi gall nahi.', 'Back already? Well, no matter.', 'ਹੁਣੇ ਹੀ ਮੋੜ ਲਿਆਇਆ? ਚੱਲ, ਕੋਈ ਗੱਲ ਨਹੀਂ।') : line(o, 'Shabash, vele sir mod ditta. Fer lorh hove taan das dayin.', 'Well done, back on time. Ask again whenever you need it.', 'ਸ਼ਾਬਾਸ਼, ਵੇਲੇ ਸਿਰ ਮੋੜ ਦਿੱਤਾ। ਫੇਰ ਲੋੜ ਹੋਵੇ ਤਾਂ ਦੱਸ ਦੇਈਂ।'),
      ...(r.damaged ? [line(o, 'Te eh chot kithon laggi? Dhyaan rakhya kar.', 'And where did this dent come from? Be more careful.', 'ਤੇ ਇਹ ਸੱਟ ਕਿੱਥੋਂ ਲੱਗੀ? ਧਿਆਨ ਰੱਖਿਆ ਕਰ।')] : [])]);
    const view = d.view; this.close(view ? () => g.ui.fade(t([`${o[0]} goes on his way.`, `${o[1]} ਆਪਣੇ ਰਾਹ ਤੁਰ ਪਿਆ।`]), () => this.shelve(d), 900) : null);
    if (r.d) g.trust(r.d);
  }
  /** Chiude il prestito; il mezzo del traffico torna nel pool (con una dissolvenza se c'è). */
  close(fade) {
    const d = this.deal; if (!d) return; this.deal = null; this.g.save.lend = null; this.g.persist();
    if (!d.view) { d.ride.hits = 0; if (Math.hypot(d.ride.pos.x - d.owner.x, d.ride.pos.z - d.owner.z) > 9) d.ride.place(d.owner.x, d.owner.z, d.ride.heading); return; }
    if (fade) fade(); else this.shelve(d);
  }
  shelve(d) { d.ride.remove(); if (d.body) movers.delete(d.body); const view = d.view; view.driver = d.actor; this.traffic.shelve(view, d.ride.kind); }
}
