// Suoni e musica sono sintetizzati con nodi nativi Web Audio; l'unica registrazione è il path del gurdwara (crediti nel README).
import { baniAt, reach, sources } from './path.js';
import { PLACES, PHIRNI, PHIRNZ, KHAAL, trees } from './layout.js';
import { clearDistance } from './physics.js';

/* ---- Funzioni pure (test/audio.test.js) ---- */
/*  Motori: cilindri e tempi danno i colpi al secondo; idle/max in giri al minuto; body: risonanza dello scarico (Hz); knock: battito
    del diesel; top: velocità a fondo scala (m/s) su `gears` marce; ref: distanza (m) a volume pieno; cull: oltre questa non suona. */
export const ENGINES = {
  tractor: { cyl: 3, stroke: 4, idle: 750, max: 2300, body: 170, knock: 0.9, vol: 0.5, top: 8.5, gears: 3, ref: 4, cull: 110, tyre: 1.2, horn: 'tractor' },
  bullet: { cyl: 1, stroke: 4, idle: 950, max: 5200, body: 115, knock: 0.25, vol: 0.6, top: 19, gears: 4, ref: 3, cull: 90, tyre: 0.6, horn: 'bullet' },
  motorcycle: { cyl: 1, stroke: 4, idle: 1300, max: 8000, body: 230, knock: 0.1, vol: 0.35, top: 14, gears: 4, ref: 2.5, cull: 70, tyre: 0.6, horn: 'moto' },
  scooter: { cyl: 1, stroke: 2, idle: 1700, max: 7500, body: 420, knock: 0.05, vol: 0.28, top: 11, gears: 1, ref: 2.5, cull: 60, tyre: 0.5, horn: 'scooter' },
  auto: { cyl: 1, stroke: 2, idle: 1400, max: 5000, body: 300, knock: 0.35, vol: 0.4, top: 10, gears: 3, ref: 3, cull: 80, tyre: 0.7, horn: 'auto' },
  tempu: { cyl: 1, stroke: 4, idle: 900, max: 3000, body: 140, knock: 1, vol: 0.55, top: 11, gears: 3, ref: 4, cull: 100, tyre: 0.9, horn: 'car' },
  truck: { cyl: 6, stroke: 4, idle: 600, max: 2200, body: 105, knock: 0.7, vol: 0.6, top: 12, gears: 5, ref: 6, cull: 140, tyre: 1.5, whine: 28, horn: 'air' },
  bus: { cyl: 6, stroke: 4, idle: 620, max: 2300, body: 115, knock: 0.6, vol: 0.6, top: 13, gears: 5, ref: 6, cull: 140, tyre: 1.5, whine: 30, horn: 'air' },
  combine: { cyl: 6, stroke: 4, idle: 800, max: 2200, body: 100, knock: 0.8, vol: 0.7, top: 5, gears: 2, ref: 7, cull: 160, tyre: 1, whine: 18, horn: 'air' },
  jeep: { cyl: 4, stroke: 4, idle: 720, max: 4000, body: 150, knock: 0.45, vol: 0.42, top: 17, gears: 5, ref: 3.5, cull: 100, tyre: 1.3, horn: 'car' },
  pickup: { cyl: 4, stroke: 4, idle: 700, max: 3800, body: 135, knock: 0.6, vol: 0.45, top: 15, gears: 5, ref: 4, cull: 100, tyre: 1.2, horn: 'car' },
  car: { cyl: 4, stroke: 4, idle: 800, max: 6000, body: 200, knock: 0.1, vol: 0.3, top: 20, gears: 5, ref: 3, cull: 80, tyre: 1, horn: 'car' },
  sports: { cyl: 6, stroke: 4, idle: 900, max: 7500, body: 180, knock: 0.05, vol: 0.4, top: 30, gears: 6, ref: 3.5, cull: 110, tyre: 1.1, horn: 'car' },
  suv: { cyl: 4, stroke: 4, idle: 720, max: 4200, body: 140, knock: 0.5, vol: 0.42, top: 20, gears: 5, ref: 3.5, cull: 100, tyre: 1.3, horn: 'car' },
  van: { cyl: 4, stroke: 4, idle: 750, max: 4500, body: 160, knock: 0.3, vol: 0.38, top: 17, gears: 5, ref: 3.5, cull: 100, tyre: 1.2, horn: 'car' },
  delivery: { cyl: 4, stroke: 4, idle: 650, max: 3200, body: 120, knock: 0.7, vol: 0.5, top: 15, gears: 5, ref: 5, cull: 120, tyre: 1.4, horn: 'air' },
  superbike: { cyl: 4, stroke: 4, idle: 1400, max: 12000, body: 280, knock: 0, vol: 0.4, top: 33, gears: 6, ref: 3, cull: 100, tyre: 0.6, horn: 'moto' },
  cycle: { cyl: 0, vol: 0, ref: 1.5, cull: 25, tyre: 0.45, top: 6, gears: 1, horn: 'bell' },
  rikshaw: { cyl: 0, vol: 0, ref: 1.5, cull: 25, tyre: 0.55, top: 5, gears: 1, horn: 'bell' },
};
const ALIAS = { ganna: 'tractor', grain: 'tractor', bike: 'bullet', moto: 'motorcycle' };
export const profile = kind => ENGINES[ALIAS[kind] ?? kind] ?? ENGINES.car;
/** Colpi di scarico al secondo per giri 0-1 (0.2 = minimo; sotto il minimo il motore si sta spegnendo). */
export const firing = (p, r) => { const rpm = r < 0.2 ? p.idle * r / 0.2 : p.idle + (p.max - p.idle) * (Math.min(1, r) - 0.2) / 0.8; return rpm / 60 * p.cyl * 2 / p.stroke; };
/** Giri 0-1 dalla velocità: a dente di sega sulle marce (al cambio i giri cadono), il gas li alza un poco. */
export function rpmFor(p, speed, load = 0) {
  const s = Math.abs(speed); if (s < 0.3) return 0.2 + Math.max(0, load) * 0.1;
  const x = Math.min(0.999, s / p.top) * p.gears, g = Math.floor(x);
  return Math.min(1, 0.32 + 0.5 * (x - g) + 0.1 * g / p.gears + Math.max(0, load) * 0.08);
}
/** Effetto doppler: fattore di frequenza per sorgente in (dx, dz) dall'ascoltatore, velocità della sorgente e dell'ascoltatore. */
export function doppler(dx, dz, vx, vz, lx = 0, lz = 0) {
  const d = Math.hypot(dx, dz) || 1, away = ((vx - lx) * dx + (vz - lz) * dz) / d;
  return Math.min(1.5, Math.max(0.6, 343 / (343 + away)));
}
/** Voci ai mezzi più importanti (pri, poi i più vicini). Chi ha già una voce la tiene finché resta tra i primi `cap`: niente scatti. */
export function allocate(held, reqs, cap) {
  const top = [...reqs].sort((a, b) => (b.pri ?? 0) - (a.pri ?? 0) || a.d - b.d).slice(0, cap), keep = new Set(top.map(r => r.key)), out = new Map(), free = new Set(Array.from({ length: cap }, (_, i) => i));
  for (const [k, i] of held) if (keep.has(k) && free.has(i)) { out.set(k, i); free.delete(i); }
  for (const r of top) if (!out.has(r.key)) { const i = free.values().next().value; free.delete(i); out.set(r.key, i); }
  return out;
}
const bell = (h, c, w) => Math.exp(-(((h - c) / w) ** 2));
/** Luce del giorno 0-1 per l'ora, e la mezz'ora dell'alba quando cantano tutti. */
export const dayness = h => Math.min(1, Math.max(0, (h - 5.3) / 1.2)) * Math.min(1, Math.max(0, (20 - h) / 1.2));
export const dawn = h => bell(h, 6.1, 0.9);
/** Pesi degli uccelli e dei versi d'ambiente per ora, stagione (0 semina/monsone, 1 inverno, 2 Vaisakhi/estate) e pioggia. */
export function chorus(h, season, rain = 0) {
  const d = dayness(h), a = dawn(h), n = 1 - d, dusk = bell(h, 18.6, 0.8);
  return { sparrow: 5 * d + 4 * a + 3 * dusk, crow: 1.6 * d + 1.5 * a, dove: 3 * d, myna: 2.5 * d + 2 * a + 2 * dusk, bulbul: 2.5 * d + 2 * a, parrot: 1.4 * d + dusk,
    peacock: 0.9 * d + 1.5 * a + rain * 3 + (season === 0 ? 1 : 0), koel: season === 2 ? 3 * d + 3 * a : season === 0 ? d : 0, rooster: 4 * a + 0.12 * d, owl: 0.8 * n * (1 - a), dog: 0.25 + 0.9 * n };
}
/** Che posto è (per il letto d'ambiente): cortile del gurdwara, mandi, gali del pind o campi. */
export function placeAt(x, z) {
  const near = (p, r) => Math.hypot(x - p.x, z - p.z) < r;
  return near(PLACES.gurdwara, 20) ? 'gurdwara' : near(PLACES.mandi, 30) ? 'mandi' : Math.hypot(x / PHIRNI, z / PHIRNZ) < 1.05 ? 'street' : 'field';
}

/* ---- Grafo ---- */
let ctx, out, lim, nat, noiseBuf, pulse, live = 0;
const N = {}, CAP = 6, REQ = new Map(), ST = new Map(), voices = [];
let held = new Map();
const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
const gain = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };
const filt = (type, f, q = 1) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
const src = () => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(0, Math.random() * 2); return s; };
const lfo = (hz, depth, param, type = 'sine') => { const o = ctx.createOscillator(), g = gain(depth); o.type = type; o.frequency.value = hz; o.connect(g).connect(param); o.start(); return o; };
function noise(type, freq, q = 1, bus = nat) { const f = filt(type, freq, q), g = gain(0); src().connect(f).connect(g).connect(bus); return { f, g }; }
/** Sorgente 3D a (x, z): attenuazione inversa dalla distanza `ref`. Il pan "equalpower" costa quasi niente. */
function spot(p, bus, ref = 3) {
  const s = ctx.createPanner(); s.panningModel = 'equalpower'; s.distanceModel = 'inverse'; s.refDistance = ref; s.maxDistance = 1e4; s.rolloffFactor = 1;
  s.positionX.value = p.x; s.positionY.value = p.y ?? 1; s.positionZ.value = p.z; s.connect(bus); return s;
}
/** Motore + gomme di un mezzo: impulsi di scarico, risonanza, battito del diesel, turbo, rotolamento; poi occlusione e posizione. */
function engineVoice() {
  const v = { o: ctx.createOscillator(), body: filt('peaking', 150, 1.3), lp: filt('lowpass', 600, 0.7), eg: gain(), kn: filt('bandpass', 1800, 1.1), kam: gain(0), kg: gain(), wh: ctx.createOscillator(), wg: gain(), ty: filt('bandpass', 900, 0.6), tg: gain(), occ: filt('lowpass', 2e4, 0.5), pan: spot({ x: 0, z: 0 }, N.veh) };
  v.o.setPeriodicWave(pulse); v.body.gain.value = 10; lfo(0.7 + Math.random() * 0.5, 9, v.o.detune);   // il minimo non è mai perfetto
  v.o.connect(v.body).connect(v.lp).connect(v.eg).connect(v.occ); v.o.connect(v.kam.gain); src().connect(v.kn).connect(v.kam).connect(v.kg).connect(v.occ);
  v.wh.frequency.value = 900; v.wh.connect(v.wg).connect(v.occ); src().connect(v.ty).connect(v.tg).connect(v.occ); v.occ.connect(v.pan); v.o.start(); v.wh.start(); return v;
}

export const audio = {
  start() { if (!ctx) this.prepare(); return ctx.resume(); },
  /** Crea il grafo sospeso durante il caricamento: farlo al clic su Gioca bloccava il primo fotogramma per ~300 ms. */
  prepare() {
    if (ctx) return;
    ctx = new AudioContext(); out = gain(1); lim = ctx.createDynamicsCompressor(); lim.connect(out).connect(ctx.destination); nat = gain(0.7); nat.connect(lim);
    for (const k of ['fx', 'veh', 'ani']) { N[k] = gain(0.7); N[k].connect(lim); }
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Un colpo di scarico: treno di impulsi con gli acuti che calano, come il "tuc" di ogni scoppio.
    const H = 72, re = new Float32Array(H), im = new Float32Array(H); for (let k = 1; k < H; k++) re[k] = Math.exp(-k / 20) * (1 + 0.4 * Math.sin(k * 0.9)); pulse = ctx.createPeriodicWave(re, im);
    // Natura: vento basso, raffiche, foglie, colture, pioggia su terra, foglie e lamiera, acqua di motor, khaal e stagno.
    N.wind = noise('lowpass', 320); N.gust = noise('bandpass', 260, 0.7); N.leaf = noise('bandpass', 3400, 0.6); N.crop = noise('bandpass', 1900, 0.8);
    lfo(0.23, 260, N.gust.f.frequency); lfo(0.61, 900, N.leaf.f.frequency);
    N.rain = noise('highpass', 1800, 0.4); N.rainLeaf = noise('bandpass', 5200, 0.7); N.tin = noise('bandpass', 2700, 4);
    N.water = noise('bandpass', 1300, 0.5); N.waterLow = noise('lowpass', 420); N.gurgle = noise('bandpass', 650, 3); lfo(2.3, 260, N.gurgle.f.frequency); lfo(5.1, 120, N.gurgle.f.frequency, 'triangle');
    N.lap = noise('lowpass', 380); const lapAm = gain(0); N.lap.g.disconnect(); N.lap.g.connect(lapAm).connect(nat); lfo(0.35, 0.6, lapAm.gain); N.lapAm = lapAm;
    // Motore elettrico della motor: ronzio a 100 Hz con armoniche e un fischio dei cuscinetti.
    const mw = ctx.createPeriodicWave(new Float32Array([0, 0.25, 1, 0.5, 0.35, 0.15, 0.2]), new Float32Array(7)); N.hum = ctx.createOscillator(); N.hum.setPeriodicWave(mw); N.hum.frequency.value = 8; N.motor = gain(0); N.hum.connect(N.motor).connect(N.veh); N.hum.start(); N.pumpOn = false;
    // Grilli: un tono acuto spezzettato, più forte la notte.
    const c1 = ctx.createOscillator(), ca = gain(0.5), cb = gain(0.5); c1.frequency.value = 4300; lfo(23, 0.5, ca.gain, 'square'); lfo(1.7, 0.5, cb.gain, 'square'); N.cricket = gain(0); c1.connect(ca).connect(cb).connect(N.cricket).connect(N.ani); c1.start();
    // Brusio di gente (gali, mandi): rumore formantico che sale e scende a ritmo di sillabe.
    N.murmur = gain(0); for (const [f, q] of [[480, 1.2], [1300, 1.5]]) { const b = filt('bandpass', f, q), a = gain(0.5); lfo(3.1 + f / 900, 0.45, a.gain); lfo(0.37, f * 0.15, b.frequency); src().connect(b).connect(a).connect(N.murmur); } N.murmur.connect(N.ani);
    // Eco leggero dell'aria aperta.
    const dl = ctx.createDelay(1), fb = gain(0.32), dg = gain(0.35); dl.delayTime.value = 0.31; dl.connect(fb).connect(dl); dl.connect(dg).connect(lim); N.echo = dl;
    for (let i = 0; i < CAP; i++) voices.push(engineVoice());
    N.music = gain(0); N.mtone = filt('highpass', 40, 0.7); N.music.connect(N.mtone).connect(lim);
    this.bird(); setInterval(() => this.sequence(), 60);
  },
  /** Una voce breve. Note: [f0, f1, inizio, durata, volume, onda, formante (Hz o [da, a]), Q, vibrato Hz]. p: {x, z} 3D, oppure null (pan casuale, lontano). */
  voice(notes, p, bus = N.ani, k = 1) {
    if (!ctx || ctx.state !== 'running' || live > 24 || !notes.length) return;
    const r = Math.random, end = Math.max(...notes.map(n => n[2] + n[3])) + 0.4, dist = p ? 1 : 0.25 + r() * 0.75, jit = 1 + (r() - 0.5) * 0.08;
    let head; if (p) head = spot(p, bus, 4); else { head = ctx.createStereoPanner(); head.pan.value = r() * 2 - 1; const far = filt('lowpass', 9000 * dist, 0.7); head.connect(far).connect(bus); far.connect(N.echo); }
    live++; setTimeout(() => live--, end * 1000);
    for (const [f0, f1, at, d, v, type, fm, q, vib] of notes) {
      const o = ctx.createOscillator(), g = gain(0), t = ctx.currentTime + at; o.type = type ?? 'sine'; o.frequency.setValueAtTime(f0 * jit, t); o.frequency.exponentialRampToValueAtTime(f1 * jit, t + d);
      if (vib) { const l = ctx.createOscillator(), lg = gain(f0 * 0.05); l.frequency.value = vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + d + 0.1); }
      let tail = o; if (fm) { const b = filt('bandpass', Array.isArray(fm) ? fm[0] : fm, q ?? 2); if (Array.isArray(fm)) { b.frequency.setValueAtTime(fm[0], t); b.frequency.linearRampToValueAtTime(fm[1], t + d); } o.connect(b); tail = b; }
      env(g, t, Math.min(0.06, d * 0.2), v * 0.05 * dist * k * (fm ? 2.5 : 1), d); tail.connect(g).connect(head); o.start(t); o.stop(t + d * 1.4 + 0.1);
    }
  },
  /** Versi: ognuno una piccola partitura; gli uccelli sono quelli che si sentono davvero in un pind. */
  song(k) {
    const r = Math.random, A = (n, f) => Array.from({ length: n }, (_, i) => f(i));
    return {
      dove: [[520, 470, 0, 0.22, 0.5], [610, 560, 0.3, 0.34, 0.8], [500, 460, 0.72, 0.26, 0.6], [500, 460, 1.05, 0.26, 0.5]],
      sparrow: A(4 + r() * 7 | 0, i => [3900 + r() * 900, 3100 + r() * 700, i * (0.13 + r() * 0.05), 0.05, 0.35]),
      crow: A(2 + r() * 2 | 0, i => [740, 610, i * 0.5, 0.3, 0.5, 'sawtooth', 1150, 3, 11]),
      myna: A(4 + r() * 5 | 0, i => r() < 0.3 ? [900, 700, i * 0.2, 0.12, 0.35, 'sawtooth', 1400, 2] : [1400 + r() * 1500, 1200 + r() * 1800, i * 0.2, 0.1 + r() * 0.08, 0.4]),
      peacock: [[620, 1180, 0, 0.42, 0.6, 'sawtooth', 1300, 1.5], [1180, 700, 0.4, 0.5, 0.6, 'sawtooth', 1300, 1.5], [640, 1150, 1.15, 0.4, 0.45, 'sawtooth', 1300, 1.5], [1150, 680, 1.54, 0.5, 0.45, 'sawtooth', 1300, 1.5]],
      koel: A(5, i => [900 + i * 70, 1250 + i * 90, i * 0.62, 0.36, 0.3 + i * 0.09]),
      bulbul: [[2100, 2600, 0, 0.09, 0.5], [2700, 2300, 0.12, 0.09, 0.5], [2300, 2900, 0.25, 0.12, 0.6], [2500, 2000, 0.42, 0.14, 0.5]],
      parrot: A(3 + r() * 3 | 0, i => [2700, 3300, i * 0.17, 0.1, 0.35, 'sawtooth', 3000, 2]),
      owl: A(6 + r() * 5 | 0, i => [2400, 1900, i * 0.09, 0.06, 0.3, 'sawtooth', 2300, 2]),
      rooster: [[420, 560, 0, 0.14, 0.8, 'sawtooth', 1500, 2], [560, 720, 0.18, 0.16, 0.9, 'sawtooth', 1600, 2], [720, 690, 0.38, 0.28, 1, 'sawtooth', 1700, 2], [690, 470, 0.7, 0.8, 0.9, 'sawtooth', 1500, 2, 7]],
      dog: A(1 + r() * 3 | 0, i => [500, 320, i * 0.28, 0.13, 1, 'sawtooth', 1000, 1.6]),
      whine: [[800, 1150, 0, 0.35, 0.35, 'sine', 0, 0, 6]],
      cow: [[105, 150, 0, 0.45, 1, 'sawtooth', [380, 700], 3, 4], [150, 92, 0.45, 1.1, 1, 'sawtooth', [700, 420], 3, 4]],
      buffalo: [[80, 112, 0, 0.6, 1, 'sawtooth', [300, 560], 3, 3], [112, 70, 0.6, 1.3, 1, 'sawtooth', [560, 320], 3, 3]],
      goat: [[330 + r() * 80, 360, 0, 0.55, 1, 'sawtooth', [700, 1100], 4, 9]],
      egret: [[380, 300, 0, 0.25, 0.6, 'sawtooth', 900, 3]],
    }[k];
  },
  /*  Natura di sottofondo: chi canta dipende da ora, stagione e tempo. Di notte gufetti, cani lontani, rane. */
  bird() {
    const s = this.scene ?? { rain: 0, wind: 0.3, season: 0, pond: 0, hour: 9, place: 'field' }, r = Math.random, h = s.hour ?? 9, quiet = 1 - Math.min(0.9, s.rain * 1.1 + Math.max(0, s.wind - 1) * 0.6);
    const act = 0.25 + 0.75 * dayness(h) + 2.2 * dawn(h);
    if (ctx?.state === 'running' && quiet > 0.15) {
      const w = chorus(h, s.season, s.rain); if (s.place === 'gurdwara') w.dove *= 3; if (s.place !== 'field') w.peacock *= 0.3;
      const tot = Object.values(w).reduce((x, y) => x + y, 0); let p = r() * tot; const k = Object.keys(w).find(n => (p -= w[n]) <= 0) ?? 'sparrow';
      this.voice(this.song(k), null, N.ani, quiet * (k === 'dog' || k === 'rooster' ? 0.35 : 1));
      // Rane dopo la pioggia, vicino allo stagno e nelle notti del monsone.
      if (r() < s.pond * 0.7 + s.rain * 0.2 + (s.season === 0 ? 0.25 : 0) * (1 - dayness(h))) this.voice(Array.from({ length: 3 + r() * 5 | 0 }, (_, i) => [230 + r() * 70, 190 + r() * 50, i * (0.3 + r() * 0.1), 0.14, 0.8, 'square', 600, 2, 34]), null);
    }
    setTimeout(() => this.bird(), (500 + Math.random() * 2600) / act);
  },
  /** Chiamata dal traffico ogni fotogramma (traffic.js): ogni mezzo chiede la sua voce; suonano i più vicini. */
  vehicles(list) {
    this.seen = ctx?.currentTime ?? 0;
    for (const v of list) {
      const k = v.path?.k?.[Math.floor(v.s)] ?? 1;
      this.engine(v, v.kind, v.pos.x, v.pos.z, v.v, { heading: v.a, soft: k > 0.9 ? 0 : k > 0.6 ? 0.8 : 0.3, run: true, trolley: !!v.load, pri: v.held ? 1 : 0 });
    }
  },
  /** Un mezzo che vuole suonare in questo fotogramma. o: { rpm, load, soft, wet, brake, heading, pri, run (già acceso), trolley }. */
  engine(key, kind, x, z, speed, o = {}) { if (ctx) REQ.set(key, { key, kind, x, z, v: speed, ...o }); },
  /** Vecchia chiamata del traffico (solo distanza): vale finché traffic.js non chiama vehicles(). */
  engineAt(type, d, v) { if (!ctx || ctx.currentTime - (this.seen ?? -9) < 0.5 || !this.L || d > 200) return; this.engine('pass', type, this.L.x + this.L.fx * d, this.L.z + this.L.fz * d, v, { run: true }); },
  /** Ascoltatore sulla telecamera e tutti i mezzi. */
  listen(cam, dt) {
    const e = cam.matrixWorld.elements, L = this.L ??= { x: 0, z: 0, vx: 0, vz: 0 }, l = ctx.listener, k = Math.min(1, dt * 4);
    L.vx += ((e[12] - L.x) / Math.max(dt, 1e-3) - L.vx) * k; L.vz += ((e[14] - L.z) / Math.max(dt, 1e-3) - L.vz) * k; L.x = e[12]; L.z = e[14]; L.fx = -e[8]; L.fz = -e[10];
    if (l.positionX) { l.positionX.value = e[12]; l.positionY.value = e[13]; l.positionZ.value = e[14]; l.forwardX.value = -e[8]; l.forwardY.value = -e[9]; l.forwardZ.value = -e[10]; l.upX.value = e[4]; l.upY.value = e[5]; l.upZ.value = e[6]; }
    else { l.setPosition(e[12], e[13], e[14]); l.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); }
  },
  drive(dt) {
    const t = ctx.currentTime, L = this.L, set = (p, v, c = 0.06) => p.setTargetAtTime(v, t, c), R = Math.random, reqs = [];
    for (const r of REQ.values()) { const p = profile(r.kind); r.p = p; r.d = Math.hypot(r.x - L.x, r.z - L.z); if (r.d < p.cull) reqs.push(r); }
    held = allocate(held, reqs, CAP); const used = new Set(held.values());
    voices.forEach((v, i) => { if (!used.has(i)) { set(v.eg.gain, 0, 0.15); set(v.kg.gain, 0, 0.15); set(v.wg.gain, 0, 0.15); set(v.tg.gain, 0, 0.15); v.key = null; } });
    this.occT = ((this.occT ?? 0) + 1) % CAP;
    for (const r of reqs) {
      const i = held.get(r.key), v = voices[i], p = r.p, st = ST.get(r.key) ?? { on: !!r.run, v0: r.v, br: false, occ: 0 }; ST.set(r.key, st); st.t = t;
      const s = Math.abs(r.v), acc = (s - Math.abs(st.v0)) / Math.max(dt, 1e-3); st.v0 = r.v;
      const load = r.load ?? Math.min(1, Math.max(0, 0.35 + acc * 0.4)), rpm = r.rpm ?? rpmFor(p, s, load), soft = r.soft ?? 0, wet = r.wet ?? 0, at = { x: r.x, z: r.z, y: 0.8 };
      // Accensione e spegnimento dei mezzi del giocatore; freni; aria dei freni di bus e camion; colpi sulle buche.
      if (!st.on && rpm > 0.12 && p.cyl) { st.on = true; this.starter(p, at); } else if (st.on && rpm < 0.1 && !r.run) { st.on = false; if (p.cyl) this.hit(90, 0.7, 0.25, 0.4, 0, 'lowpass', spot(at, N.veh, p.ref)); }
      if (r.brake && !st.br && s > 2.5) this.brake(p, at, soft); st.br = !!r.brake && s > 0.5;
      if (p.horn === 'air' && s < 0.4 && st.fast) this.hit(3500, 0.6, 0.18, 0.8, 0, 'highpass', spot(at, N.veh, p.ref)); st.fast = s > 1.5 ? true : s < 0.4 ? false : st.fast;
      if (R() < dt * s * (0.04 + soft * 0.35) * (r.trolley ? 2.5 : 1) && r.d < 40) { const b = spot(at, N.veh, p.ref); this.hit(110 + R() * 60, 0.8, 0.12 * p.tyre, 0.18, 0, 'lowpass', b); if (r.trolley) this.hit(1200 + R() * 600, 6, 0.06, 0.12, 0.03, 'bandpass', b); }
      if (soft * wet > 0.4 && R() < dt * s * 0.5) this.hit(300, 0.8, 0.12, 0.25, 0, 'lowpass', spot(at, N.veh, p.ref), 120);
      if (!v) continue;
      if (v.key !== r.key) { v.key = r.key; v.pan.refDistance = p.ref; v.body.frequency.value = p.body ?? 150; v.kn.frequency.value = p.cyl ? 1800 : 3600; }
      const dop = doppler(r.x - L.x, r.z - L.z, Math.sin(r.heading ?? 0) * r.v, Math.cos(r.heading ?? 0) * r.v, L.vx, L.vz), on = st.on || r.run ? 1 : 0;
      v.pan.positionX.value = r.x; v.pan.positionY.value = 0.8; v.pan.positionZ.value = r.z;
      if (p.cyl) {
        const f = Math.max(1, firing(p, on ? Math.max(0.2, rpm) : rpm)) * dop, idle = Math.min(1, rpm / 0.2);
        set(v.o.frequency, f); set(v.lp.frequency, 220 + (p.body ?? 150) * 1.2 + load * 1400 + rpm * 900); set(v.eg.gain, p.vol * 2 * (0.45 + 0.55 * load) * idle * on);
        set(v.kg.gain, p.vol * p.knock * 0.7 * (0.3 + 0.7 * load) * idle * on); set(v.wh.frequency, f * (p.whine ?? 0)); set(v.wg.gain, p.whine ? p.vol * 0.025 * rpm * rpm * on : 0);
      } else { set(v.o.frequency, 3 + s * 5); set(v.eg.gain, 0); set(v.kg.gain, Math.min(1, s / 3) * 0.04); set(v.wg.gain, 0); }   // bici: catena e ruota libera
      set(v.ty.frequency, (1000 - 650 * soft) * (wet > 0.5 && soft < 0.3 ? 1.8 : 1) * dop); set(v.ty.Q, 0.6 + soft * 0.6); set(v.tg.gain, Math.min(1, s / 14) ** 1.3 * 0.35 * p.tyre * (1 + wet * 0.6));
      // Occlusione: una voce a fotogramma guarda se una casa sta in mezzo; l'aria toglie gli acuti da lontano.
      if (i === this.occT && r.d > 3 && r.d < 70) st.occ = clearDistance({ x: L.x, y: 1.4, z: L.z }, { x: (r.x - L.x) / r.d, y: 0, z: (r.z - L.z) / r.d }, r.d - 2) < r.d - 2.5 ? 1 : 0;
      set(v.occ.frequency, Math.min(2e4, 2e4 * 25 / Math.max(25, r.d)) * (st.occ ? 0.05 : 1), 0.12);
    }
    for (const [k, s] of ST) if (t - s.t > 5) ST.delete(k);
    REQ.clear();
  },
  /** Motorino d'avviamento: tre giri faticosi, poi il motore prende. */
  starter(p, at) {
    const b = spot(at, N.veh, p.ref), t = ctx.currentTime, o = ctx.createOscillator(), g = gain(0), f = filt('bandpass', 400, 1.5); o.type = 'sawtooth'; o.frequency.setValueAtTime(p.cyl > 1 ? 9 : 14, t); o.frequency.linearRampToValueAtTime(p.cyl > 1 ? 13 : 20, t + 0.6);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.05); g.gain.setValueAtTime(0.3, t + 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75); o.connect(f).connect(g).connect(b); o.start(t); o.stop(t + 0.8);
    this.hit(150, 0.8, 0.3, 0.2, 0.62, 'lowpass', b);
  },
  brake(p, at, soft) {
    const b = spot(at, N.veh, p.ref); if (soft > 0.4) return this.hit(700, 0.6, 0.18, 0.5, 0, 'lowpass', b);   // sullo sterrato scivola e basta
    if (p.top > 9) { const o = ctx.createOscillator(), g = gain(0), t = ctx.currentTime; o.frequency.setValueAtTime(2600 + Math.random() * 600, t); o.frequency.linearRampToValueAtTime(2400, t + 0.6); env(g, t, 0.05, 0.04, 0.6); o.connect(g).connect(b); o.start(t); o.stop(t + 0.8); }
    this.hit(1800, 0.7, 0.12, 0.45, 0, 'bandpass', b);
  },
  /** Animali veri del pind (herd.js) e lo stormo di pappagalli: versi 3D, solo entro 45 m. */
  beasts(list, flock, dt, h, rain) {
    const L = this.L, R = Math.random, day = 0.25 + 0.75 * dayness(h);
    for (const a of list) {
      const p = a.pos, d = Math.hypot(p.x - L.x, p.z - L.z); if (d > 45) continue;
      const n = a.name, at = { x: p.x, z: p.z, y: (a.k?.h ?? 1) * 0.8 }, big = n === 'cow' || n === 'buffalo', chance = per => R() < dt / per;
      if (big) { if (chance(45 / day)) this.voice(this.song(n), at); if (d < 6 && chance(7)) this.hit(260, 0.6, 0.12, 0.6, 0, 'lowpass', spot(at, N.ani, 1.5), 140); if (a.v > 0.3 && chance(0.8)) this.ring(1150 + R() * 300, at); }
      else if (n === 'goat' && chance(30 / day)) this.voice(this.song('goat'), at);
      else if (n === 'dog') { const hello = a.friend > 21.6 && !a.barked; a.barked = a.friend > 0; if (hello || chance(a.friend > 0 ? 12 : 40)) { const s = this.song(a.friend > 0 && R() < 0.4 ? 'whine' : 'dog'); this.voice(s, at); if (s[0][5] === 'sawtooth') for (const x of s) this.hit(900, 1.2, 0.12, 0.08, x[2], 'bandpass', spot(at, N.ani, 3)); } }
      else if (n === 'rooster' && chance(dawn(h) > 0.3 ? 12 : 300)) this.voice(this.song('rooster'), at);
      else if (n === 'peacock' && chance(70 / (1 + rain * 3))) this.voice(this.song('peacock'), at);
      else if (n === 'egret' && chance(a.air ? 4 : 200)) this.voice(this.song('egret'), at);
    }
    const b = flock?.birds?.[0]; if (b?.root.visible && Math.hypot(b.pos.x - L.x, b.pos.z - L.z) < 80 && R() < dt / 3) this.voice(this.song('parrot'), b.pos);
  },
  /** Campanella di metallo: parziali non armoniche che si spengono (campane del bestiame, bici). */
  ring(f, at, n = 1, gap = 0.04, peak = 0.05, out = N.ani) {
    if (!ctx) return; const b = at ? spot(at, out, 2) : out;
    for (let j = 0; j < n; j++) for (const [m, a, d] of [[1, 1, 0.5], [2.76, 0.5, 0.3], [5.4, 0.25, 0.18]]) { const o = ctx.createOscillator(), g = gain(0), t = ctx.currentTime + j * gap; o.frequency.value = f * m; env(g, t, 0.002, peak * a, d); o.connect(g).connect(b); o.start(t); o.stop(t + d + 0.1); }
  },
  frame({ cam, dt = 1 / 60, hour = 12, tractor, bike, soft, wet = 0, animals, flock, pumpOn, pumpAt, khaal = 0, crop, rain, wind, windNow = wind, season, pond, evening = 0, music, speaker }) {
    if (!ctx) return; const t = ctx.currentTime, set = (p, v, k = 0.08) => p.setTargetAtTime(v, t, k), L = cam ? (this.listen(cam, dt), this.L) : this.L;
    const place = L ? placeAt(L.x, L.z) : 'field', night = 1 - dayness(hour); this.scene = { rain, wind, season, pond, hour, place };
    if (L) {
      for (const [m, kind] of [[tractor, 'tractor'], [bike, 'bike']]) if (m && (m.driven || m.rpm > 0.01)) this.engine(m, kind, m.pos.x, m.pos.z, m.speed, { rpm: m.rpm, load: Math.abs(m.gas ?? 0) * 0.7 + (m.lowered && m.attached?.name !== 'trolley' ? 0.3 : 0) + (m.mire?.stuck ? 0.4 : 0), brake: m.braking, heading: m.heading, soft: soft?.(m.pos.x, m.pos.z) ?? 0, wet, trolley: m.attached?.name === 'trolley', pri: m.driven ? 2 : 1 });
      this.drive(dt); if (animals) this.beasts(animals, flock, dt, hour, rain);
      if ((this.treeT = (this.treeT ?? 0) - dt) < 0) { this.treeT = 0.5; let best = 1e9; for (const q of trees) best = Math.min(best, Math.hypot(q.x - L.x, q.z - L.z)); this.tree = Math.max(0, 1 - best / 30); }
    }
    const tree = this.tree ?? 0.3, roof = place === 'street' || place === 'mandi' || place === 'gurdwara' ? 1 : 0;
    // Tubewell: all'accensione il motore sale di giri e l'acqua arriva un attimo dopo.
    const pd = pumpAt && L ? Math.hypot(pumpAt.x - L.x, pumpAt.z - L.z) : 99, w = pumpOn ? 1 / (1 + (pd / 6) ** 2) : 0;
    if (pumpOn !== N.pumpOn) { N.pumpOn = pumpOn; N.hum.frequency.setTargetAtTime(pumpOn ? 50 : 8, t, pumpOn ? 0.6 : 1.2); N.waterAt = t + (pumpOn ? 1.6 : 0); }
    const flow = t > (N.waterAt ?? 0) ? w : 0; set(N.water.g.gain, flow * 0.16, 0.6); set(N.waterLow.g.gain, flow * 0.2, 0.6); set(N.motor.gain, (pumpOn ? 1 : 0) / (1 + (pd / 8) ** 2) * 0.05, 0.5);
    const kd = L ? Math.hypot(Math.max(KHAAL.x0 - L.x, 0, L.x - KHAAL.x1), L.z - KHAAL.z) : 99; set(N.gurgle.g.gain, Math.min(1, khaal * 20) * 0.05 / (1 + (kd / 4) ** 2), 0.4); set(N.lap.g.gain, pond * 0.05, 0.5);
    // Vento negli alberi e nelle colture: segue le raffiche.
    set(N.wind.g.gain, 0.02 + windNow * 0.03, 0.3); set(N.wind.f.frequency, 240 + windNow * 260, 0.3); set(N.gust.g.gain, Math.max(0, windNow - 0.4) * 0.17, 0.4);
    set(N.leaf.g.gain, (0.003 + tree * 0.03) * Math.min(2, 0.3 + windNow), 0.3); set(N.crop.g.gain, crop * 0.025 * Math.min(2, 0.3 + windNow), 0.3);
    // Pioggia su terra, foglie e lamiera; gocce che battono sui tetti di latta nei gali.
    set(N.rain.g.gain, rain * 0.075, 0.5); set(N.rainLeaf.g.gain, rain * tree * 0.05, 0.5); set(N.tin.g.gain, rain * roof * 0.04, 0.5);
    if (rain > 0.05 && roof && Math.random() < dt * rain * 14) this.hit(2500 + Math.random() * 3000, 9, 0.04 * rain, 0.08, 0, 'bandpass', nat);
    // Notte: grilli (poco d'inverno), brusio di gente nei gali e alla mandi solo di giorno.
    set(N.cricket.gain, (0.003 + Math.max(night, evening) * 0.011) * (season === 1 ? 0.3 : 1) * (1 - rain * 0.7), 0.6);
    set(N.murmur.gain, ({ mandi: 0.05, street: 0.015, gurdwara: 0.006 }[place] ?? 0) * (1 - night * 0.85) * (1 - rain * 0.6), 1.2);
    set(N.music.gain, music * (this.volMusic ?? 1), 0.25); set(N.mtone.frequency, speaker === 'phone' ? 700 : 40, 0.1);
    set(out.gain, this.volMaster ?? 1, 0.1); set(nat.gain, 0.7 * (this.volNature ?? 1), 0.1); set(N.fx.gain, 0.7 * (this.volFx ?? 1), 0.1); set(N.veh.gain, 0.7 * (this.volVeh ?? 1), 0.1); set(N.ani.gain, 0.7 * (this.volAnimals ?? 1), 0.1);
  },
  /** Altoparlanti del gurdwara. Riprende da dove si era fermato il giorno prima. Ritorna la bani che sta suonando. */
  path(h, dist, on) {
    if (!ctx) return null; const k = on ? baniAt(h) : null, all = this.bani ??= {};
    for (const n in all) if (n !== k && !all[n].el.paused) { all[n].g.gain.setTargetAtTime(0, ctx.currentTime, 0.8); if ((all[n].off = (all[n].off ?? performance.now())) < performance.now() - 3500) all[n].el.pause(); }
    if (!k) return null; const b = all[k] ??= this.horns(k); b.off = undefined; if (b.none) return null;
    if (b.el.paused && !b.wait) { b.wait = true; b.el.play().catch(() => {}).finally(() => setTimeout(() => { b.wait = false; }, 1500)); }
    const r = reach(dist), t = ctx.currentTime; b.g.gain.setTargetAtTime(r.gain * 0.55 * (this.volPath ?? 1), t, 0.7); b.lp.frequency.setTargetAtTime(r.tone, t, 0.3); return b.el.paused ? null : k;
  },
  /** Trombe da esterno: banda stretta e un'eco leggera delle case. */
  horns(k) {
    const el = new Audio(), list = sources(k), b = { el, g: gain(0), lp: filt('lowpass', 2000) }, hp = filt('highpass', 320), dl = ctx.createDelay(1), dg = gain(0.28); el.loop = true;
    const next = () => { const s = list.shift(); if (s) el.src = s; else b.none = true; }; el.addEventListener('error', next); next();
    dl.delayTime.value = 0.23; ctx.createMediaElementSource(el).connect(hp).connect(b.lp).connect(b.g).connect(out); b.lp.connect(dl).connect(dg).connect(b.g); return b;
  },
  /** Colpo di rumore filtrato; `to`: il filtro scivola fino a questa frequenza (risucchio del fango, tonfi). */
  hit(freq, q, peak, dur, when = 0, type = 'bandpass', dest = N.fx, to) { if (!ctx) return; const t = ctx.currentTime + when, s = ctx.createBufferSource(), f = filt(type, freq, q), g = gain(0); s.buffer = noiseBuf; if (to) { f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); } env(g, t, 0.004, peak, dur); s.connect(f).connect(g).connect(dest); s.start(t, Math.random() * 2, dur + 0.1); },
  /** Passi: tallone e strisciata per terreno; nel fango il risucchio, nell'acqua lo schizzo. soft: ground.softAt. */
  step(run, ground = 'soil', soft = 0.5) {
    const k = run ? 1.6 : 1, j = 0.85 + Math.random() * 0.4;
    if (ground === 'water') return this.hit(900 * j, 0.5, 0.18 * k, 0.35, 0, 'bandpass', N.fx, 400), this.hit(2800, 0.6, 0.08 * k, 0.3, 0.04);
    if (ground === 'wet' && soft > 0.5) return this.hit(500 * j, 0.7, 0.16 * k, 0.2, 0, 'lowpass', N.fx, 150), this.hit(260, 1.5, 0.08 * k, 0.12, 0.12, 'bandpass', N.fx, 700);
    const [f, q, v, d] = { soil: [330, 0.7, 0.1, 0.1], grass: [1500, 0.5, 0.055, 0.13], hard: [900, 1.3, 0.08, 0.05], wet: [620, 0.6, 0.12, 0.14] }[ground] ?? [330, 0.7, 0.1, 0.1];
    this.hit(f * j, q, v * k, d); this.hit(f * 2.6, 0.8, v * 0.3 * k, d * 0.7, 0.05);
    if (ground === 'soil' && soft > 0.3) this.hit(2600 * j, 1.4, 0.03 * k, 0.05, 0.02); if (ground === 'wet') this.hit(3200, 0.8, 0.03 * k, 0.12, 0.03);
  },
  swish() { this.hit(3400, 0.7, 0.2, 0.16); this.hit(900, 0.7, 0.09, 0.2, 0.05); },
  splash() { this.hit(700, 0.4, 0.5, 0.7, 0, 'lowpass'); this.hit(2600, 0.5, 0.25, 0.9, 0.05); },
  /** Bagno alla motor (0 = fuori). Il getto sul corpo è cupo e batte a colpi irregolari; sull'acqua è più chiaro e frizzante. */
  bath(on, under = false, jet = 0) {
    if (!ctx) return; const t = ctx.currentTime, set = (p, v, k = 0.15) => p.setTargetAtTime(v, t, k);
    const B = N.bath ??= (() => { const b = { body: noise('bandpass', 480, 0.8), slap: noise('bandpass', 1700, 0.9), fizz: noise('highpass', 3800, 0.5), lfo: ctx.createOscillator(), lg: gain(0) }; b.lfo.connect(b.lg).connect(b.body.g.gain); b.lfo.start(); return b; })();
    const u = on * jet * (under ? 1 : 0), w = on * jet * (under ? 0.25 : 1);
    set(B.body.g.gain, u * 0.2 + on * 0.015); set(B.lg.gain, u * 0.09); set(B.lfo.frequency, 7 + Math.random() * 7, 0.4);
    set(B.slap.g.gain, w * 0.09 + u * 0.03); set(B.fizz.g.gain, (w + u) * 0.04); set(B.body.f.frequency, under ? 420 : 650, 0.3);
  },
  slosh(k = 1) { this.hit(380 + Math.random() * 200, 0.6, 0.22 * k, 0.45, 0, 'lowpass'); this.hit(1400, 0.7, 0.06 * k, 0.3, 0.06); },
  click() { this.hit(2400, 3, 0.35, 0.03); this.hit(300, 1, 0.3, 0.08, 0.03); },
  /** Clacson diverso per ogni mezzo: due toni del trattore, Bullet, scooter, auto, trombe ad aria di bus e camion, campanello della bici. */
  horn(kind = '', at) {
    if (!ctx) return; const type = profile(kind).horn, b = at ? spot(at, N.veh, 5) : N.veh, t = ctx.currentTime;
    if (type === 'bell') return this.ring(3100, at, 5, 0.045, 0.09, N.veh);
    const [tones, wave, bp, len, beeps, att] = { tractor: [[290, 366], 'square', 1050, 0.5, 1, 0.015], bullet: [[400], 'square', 1900, 0.35, 1, 0.01], moto: [[470], 'square', 2000, 0.3, 1, 0.01], scooter: [[620], 'square', 2200, 0.16, 2, 0.008],
      auto: [[760], 'sawtooth', 1800, 0.12, 2, 0.008], car: [[415, 523], 'square', 1500, 0.45, 1, 0.015], air: [[233, 277, 349], 'sawtooth', 700, 0.95, 1, 0.09] }[type] ?? [[415, 523], 'square', 1500, 0.45, 1, 0.015];
    for (let i = 0; i < beeps; i++) {
      const s = t + i * (len + 0.08), g = gain(0), f = filt('bandpass', bp, 0.8); g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(0.35, s + att); g.gain.setValueAtTime(0.35, s + len - 0.08); g.gain.linearRampToValueAtTime(0.0001, s + len); f.connect(g).connect(b);
      for (const hz of tones) { const o = ctx.createOscillator(); o.type = wave; o.frequency.setValueAtTime(hz * (type === 'air' ? 0.92 : 1), s); o.frequency.linearRampToValueAtTime(hz, s + att * 2); o.connect(f); o.start(s); o.stop(s + len + 0.02); }
    }
  },
  /** Muggito: vicino all'ascoltatore se non si sa dove (interazioni), 3D se `at`. */
  moo(at, kind = 'cow') { if (ctx) this.voice(this.song(kind), at ?? (this.L ? { x: this.L.x + this.L.fx * 2, z: this.L.z + this.L.fz * 2, y: 1.2 } : null)); },
  pluck(f, when, v = 0.16, dest = N.fx) { const t = ctx.currentTime + when, o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = gain(0); o.type = 'triangle'; o2.type = 'sawtooth'; o.frequency.value = f; o2.frequency.value = f * 2.003; const g2 = gain(0.25); env(g, t, 0.003, v, 0.32); o.connect(g); o2.connect(g2).connect(g); g.connect(dest); o.start(t); o2.start(t); o.stop(t + 0.5); o2.stop(t + 0.5); },
  dhol(when, bass, dest = N.fx) { const t = ctx.currentTime + when, o = ctx.createOscillator(), g = gain(0); o.frequency.setValueAtTime(bass ? 105 : 290, t); o.frequency.exponentialRampToValueAtTime(bass ? 52 : 210, t + 0.12); env(g, t, 0.002, bass ? 0.5 : 0.16, bass ? 0.28 : 0.07); o.connect(g).connect(dest); o.start(t); o.stop(t + 0.5); },
  /** Tuono a `dist` metri: più lontano è più cupo e lungo; sotto il chilometro prima lo schiocco secco. */
  thunder(delay, dist = 2000) {
    const k = Math.min(1, 900 / dist) ** 0.5, s = 1 + dist / 6000;   // il buffer di rumore dura 3 s: code lunghe a pezzi
    if (dist < 1000) { this.hit(2200, 0.6, 0.7 * k, 0.25, delay, 'highpass', nat); this.hit(500, 0.5, 0.8 * k, 0.6, delay + 0.02, 'lowpass', nat); }
    this.hit(90 / s, 0.5, 0.9 * k, 2.6, delay + 0.05, 'lowpass', nat); this.hit(220 / s, 0.4, 0.5 * k, 1.1 * s, delay + 0.17, 'lowpass', nat); this.hit(60, 0.5, 0.7 * k, 2.8, delay + 0.7 * s, 'lowpass', nat);
    if (s > 1.3) this.hit(70, 0.5, 0.45 * k, 2.8, delay + 2.2 * s, 'lowpass', nat);
  },
  /*  Musica originale a ritmo di bhangra, suonata da un sequencer: tumbi, dhol, basso, algoza. Si sente solo da telefono, mezzi e festa. */
  songs: [
    { name: ['Bhangal Beat', 'ਭੰਗਲ ਬੀਟ'], bpm: 100, root: 220, tumbi: [0, 0, 7, 5, 3, 5, 3, 0, 0, 0, 7, 10, 7, 5, 3, 5], bass: [0, , , 0, , , 5, , 3, , , 3, , 5, , ], dhol: 'B..tB.Bt.tBtB.tt', flute: null },
    { name: ['Khetan di Shaam', 'ਖੇਤਾਂ ਦੀ ਸ਼ਾਮ'], bpm: 82, root: 196, tumbi: [0, , 3, , 5, , 3, , 0, , -2, , 0, , , ], bass: [0, , , , , , , , 5, , , , 3, , , ], dhol: 'B...t.B...t.B.t.', flute: [12, , , 10, 12, , 15, , 12, , 10, , 7, , , , 10, , , 7, 5, , 7, , 3, , 5, , 0, , , ] },
    { name: ['Viah da Dhol', 'ਵਿਆਹ ਦਾ ਢੋਲ'], bpm: 100, root: 247, tumbi: [0, 3, 5, 3, 7, 5, 3, 0, 5, 7, 8, 7, 5, 3, 5, 0], bass: [0, , 0, , 5, , 5, , 3, , 3, , 0, , 0, ], dhol: 'BttBtBttBttBtBtB', flute: null },
  ],
  playing: -1, tick16: 0, nextT: 0,
  /** Istante audio e battito della canzone in corso, per il ballo. */
  get beat() { const s = this.songs[this.playing]; return s && ctx ? (this.tick16 - (this.nextT - ctx.currentTime) / (15 / s.bpm)) / 4 : 0; },
  playSong(i) { this.playing = i; this.tick16 = 0; if (ctx) this.nextT = ctx.currentTime + 0.12; },
  sequence() {
    const s = this.songs[this.playing]; if (!s || !ctx || ctx.state !== 'running') return; const b = 15 / s.bpm; if (this.nextT < ctx.currentTime - 0.3) this.nextT = ctx.currentTime + 0.05;
    while (this.nextT < ctx.currentTime + 0.2) {
      const i = this.tick16, k = i % 16, w = this.nextT - ctx.currentTime + (k % 2 ? b * 0.18 : 0), bar = Math.floor(i / 16) % 8, hz = n => s.root * 2 ** (n / 12);   // terzina leggera: lo swing del dhol
      const n = s.tumbi[k]; if (n != null && bar !== 7) this.pluck(hz(n + (bar % 4 === 3 && k > 11 ? 2 : 0)), w, 0.13, N.music);
      const d = s.dhol[k]; if (d === 'B') this.dhol(w, true, N.music); if (d !== '.') this.dhol(w, false, N.music); if (bar === 7 && k > 7) this.dhol(w + b / 2, false, N.music);
      const lo = s.bass[k]; if (lo != null && bar > 1) this.tone(hz(lo) / 4, w, b * 2.4, 0.2, 'triangle');
      const f = s.flute?.[i % 32]; if (f != null && bar > 1) { this.tone(hz(f) * 2, w, b * 3, 0.055, 'sine', 5.4); this.tone(hz(f) * 2.01, w, b * 3, 0.03, 'triangle', 5.4); }
      if (s.bpm > 90 && k % 8 === 4 && bar > 3) this.hit(1500, 0.9, 0.12, 0.1, w, 'bandpass', N.music);
      this.tick16++; this.nextT += b;
    }
  },
  tone(f, when, d, v, type, vib) { const t = ctx.currentTime + when, o = ctx.createOscillator(), g = gain(0); o.type = type; o.frequency.value = f; if (vib) { const l = ctx.createOscillator(), lg = gain(f * 0.009); l.frequency.value = vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + d * 1.3); } env(g, t, vib ? 0.05 : 0.008, v, d); o.connect(g).connect(N.music); o.start(t); o.stop(t + d * 1.3 + 0.1); },
  ui(kind) { if (!ctx) return; kind === 'good' ? (this.pluck(440, 0), this.pluck(660, 0.08)) : this.pluck(150, 0, 0.2); },
};
