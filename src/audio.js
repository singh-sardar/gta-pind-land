// Suoni e musica sono sintetizzati; l'unica registrazione è il path del gurdwara (crediti nel README).
import { baniAt, reach, sources } from './path.js';
let ctx, master, noiseBuf;
const N = {};
const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };

function noise(type, freq, q = 1) { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(master); s.start(0, Math.random() * 2); return { f, g }; }

export const audio = {
  start() { if (!ctx) this.prepare(); return ctx.resume(); },
  /** Crea il grafo sospeso durante il caricamento: farlo al clic su Gioca bloccava il primo fotogramma per ~300 ms. */
  prepare() {
    if (ctx) return;
    ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = 0.7; const lim = ctx.createDynamicsCompressor(); master.connect(lim).connect(ctx.destination); for (const k of ['fx', 'veh']) { N[k] = ctx.createGain(); N[k].gain.value = 0.7; N[k].connect(lim); }
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    N.wind = noise('lowpass', 320); N.wind.g.gain.value = 0.035;
    N.rain = noise('highpass', 1800, 0.4); N.gust = noise('bandpass', 260, 0.7);
    N.leaf = noise('bandpass', 3200, 0.6); N.water = noise('bandpass', 1300, 0.5); N.waterLow = noise('lowpass', 420);
    // Motore diesel lento: onda quadra modulata + colpi di scarico.
    const g = ctx.createGain(); g.gain.value = 0; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), am = ctx.createGain();
    o1.type = 'sawtooth'; o2.type = 'square'; lfo.type = 'sawtooth'; lg.gain.value = 0.55; am.gain.value = 0.5; lfo.connect(lg).connect(am.gain); o1.connect(am); o2.connect(am); am.connect(lp).connect(g).connect(N.veh);
    const kn = noise('bandpass', 900, 1.2); lfo.connect(kn.g.gain); [o1, o2, lfo].forEach(o => o.start()); N.eng = { g, lp, o1, o2, lfo, kn };
    const m = ctx.createOscillator(), mg = ctx.createGain(); m.type = 'triangle'; m.frequency.value = 100; mg.gain.value = 0; m.connect(mg).connect(N.veh); m.start(); N.motor = mg;
    kn.g.disconnect(); const kg = ctx.createGain(); kg.gain.value = 0; kn.g.connect(kg).connect(N.veh); N.eng.kg = kg;
    // Grilli: un tono acuto spezzettato, più forte la sera.
    const c1 = ctx.createOscillator(), c2 = ctx.createOscillator(), c3 = ctx.createOscillator(), ca = ctx.createGain(), cb = ctx.createGain(), cg = ctx.createGain(); c1.frequency.value = 4300; c2.type = 'square'; c2.frequency.value = 23; c3.type = 'square'; c3.frequency.value = 1.7; ca.gain.value = 0.5; cb.gain.value = 0.5; cg.gain.value = 0; c2.connect(ca.gain); c3.connect(cb.gain); c1.connect(ca).connect(cb).connect(cg).connect(master); [c1, c2, c3].forEach(o => o.start()); N.cricket = cg;
    // Eco leggero dell'aria aperta.
    const dl = ctx.createDelay(1), fb = ctx.createGain(), dg = ctx.createGain(); dl.delayTime.value = 0.31; fb.gain.value = 0.32; dg.gain.value = 0.35; dl.connect(fb).connect(dl); dl.connect(dg).connect(master); N.echo = dl;
    N.music = ctx.createGain(); N.music.gain.value = 0; N.mtone = ctx.createBiquadFilter(); N.mtone.type = 'highpass'; N.mtone.frequency.value = 40; N.music.connect(N.mtone).connect(lim);
    this.bird(); setInterval(() => this.sequence(), 60);
  },
  /*  Natura: ogni verso è una piccola partitura [frequenza iniziale, finale, inizio, durata, volume].
      Colomba, passeri, corvo, pavone, koel, bulbul: gli uccelli che si sentono davvero in un pind. */
  bird() {
    if (ctx.state === 'running') {
      const s = this.scene ?? { rain: 0, wind: 0.3, season: 0, pond: 0, evening: 0 }, r = Math.random, jit = 1 + (r() - 0.5) * 0.08, quiet = 1 - Math.min(0.9, s.rain * 1.1 + Math.max(0, s.wind - 1) * 0.6);
      const kinds = { dove: 3, sparrow: 5, crow: 1.6, peacock: 0.9, bulbul: 2.5, koel: s.season === 2 ? 3 : 0, parrot: 1.4 }, tot = Object.values(kinds).reduce((x, y) => x + y, 0); let p = r() * tot, k = Object.keys(kinds).find(n => (p -= kinds[n]) <= 0) ?? 'sparrow';
      const song = {
        dove: [[520, 470, 0, 0.22, 0.5], [610, 560, 0.3, 0.34, 0.8], [500, 460, 0.72, 0.26, 0.6], [500, 460, 1.05, 0.26, 0.5]],
        sparrow: Array.from({ length: 4 + r() * 7 | 0 }, (_, i) => [3900 + r() * 900, 3100 + r() * 700, i * (0.13 + r() * 0.05), 0.05, 0.35]),
        crow: Array.from({ length: 2 + r() * 2 | 0 }, (_, i) => [760, 620, i * 0.52, 0.3, 0.5, 'sawtooth']),
        peacock: [[620, 1180, 0, 0.42, 0.6, 'sawtooth'], [1180, 700, 0.4, 0.5, 0.6, 'sawtooth'], [640, 1150, 1.15, 0.4, 0.45, 'sawtooth'], [1150, 680, 1.54, 0.5, 0.45, 'sawtooth']],
        koel: Array.from({ length: 5 }, (_, i) => [900 + i * 70, 1250 + i * 90, i * 0.62, 0.36, 0.3 + i * 0.09]),
        bulbul: [[2100, 2600, 0, 0.09, 0.5], [2700, 2300, 0.12, 0.09, 0.5], [2300, 2900, 0.25, 0.12, 0.6], [2500, 2000, 0.42, 0.14, 0.5]],
        parrot: Array.from({ length: 3 }, (_, i) => [2900, 2300, i * 0.19, 0.12, 0.3, 'sawtooth']),
      }[k];
      const pan = ctx.createStereoPanner(), far = ctx.createBiquadFilter(), dist = 0.25 + r() * 0.75; pan.pan.value = r() * 2 - 1; far.type = 'lowpass'; far.frequency.value = 9000 * dist; pan.connect(far).connect(master); if (N.echo) far.connect(N.echo);
      for (const [f0, f1, at, d, v, type] of quiet > 0.15 ? song : []) { const o = ctx.createOscillator(), g = ctx.createGain(), bp = ctx.createBiquadFilter(), t = ctx.currentTime + at; o.type = type ?? 'sine'; bp.type = type ? 'bandpass' : 'allpass'; bp.frequency.value = f0 * 1.6; bp.Q.value = 1.4; o.frequency.setValueAtTime(f0 * jit, t); o.frequency.exponentialRampToValueAtTime(f1 * jit, t + d); env(g, t, d * 0.2, v * 0.05 * dist * quiet, d); o.connect(bp).connect(g).connect(pan); o.start(t); o.stop(t + d * 1.4 + 0.1); }
      // Rane dopo la pioggia e vicino allo stagno; grilli la sera.
      if (r() < s.pond * 0.7 + s.rain * 0.2) for (let i = 0; i < 3 + r() * 5; i++) { const o = ctx.createOscillator(), am = ctx.createOscillator(), ag = ctx.createGain(), g = ctx.createGain(), t = ctx.currentTime + i * (0.3 + r() * 0.1); o.type = 'square'; o.frequency.value = 210 + r() * 90; am.frequency.value = 34; ag.gain.value = 0.02; am.connect(ag.gain); env(g, t, 0.02, 0.35, 0.16); o.connect(ag).connect(g).connect(master); [o, am].forEach(x => { x.start(t); x.stop(t + 0.3); }); }
    }
    setTimeout(() => this.bird(), 500 + Math.random() * 2600);
  },
  frame({ rpm, bike, tractorDist, pumpOn, pumpDist, crop, rain, wind, season, pond, evening, music, speaker }) {
    if (!ctx) return; this.scene = { rain, wind, season, pond, evening }; const t = ctx.currentTime, set = (p, v, k = 0.08) => p.setTargetAtTime(v, t, k), e = N.eng;
    const vol = rpm > 0.02 ? Math.min(1, 4 / Math.max(4, tractorDist)) : 0, f = bike ? 24 + rpm * 62 : 11 + rpm * 21;
    set(e.g.gain, vol * (0.16 + rpm * 0.14)); set(e.kg.gain, vol * 0.05); set(e.lfo.frequency, f); set(e.o1.frequency, f * 2); set(e.o2.frequency, f * 3.02); set(e.lp.frequency, 180 + rpm * 420);
    const w = pumpOn ? 1 / (1 + (pumpDist / 6) ** 2) : 0; set(N.water.g.gain, w * 0.16); set(N.waterLow.g.gain, w * 0.2); set(N.motor.gain, w * 0.05); set(N.leaf.g.gain, 0.004 + crop * 0.03 * Math.min(2, 0.4 + wind), 0.3); set(N.cricket.gain, 0.0035 + evening * 0.011, 0.6); set(N.music.gain, music * (this.volMusic ?? 1), 0.25); set(master.gain, 0.7 * (this.volNature ?? 1), 0.1); set(N.fx.gain, 0.7 * (this.volFx ?? 1), 0.1); set(N.veh.gain, 0.7 * (this.volVeh ?? 1), 0.1); set(N.mtone.frequency, speaker === 'phone' ? 700 : 40, 0.1); set(N.rain.g.gain, rain * 0.085, 0.5); set(N.gust.g.gain, Math.max(0, wind - 0.4) * 0.17, 0.4);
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
    const el = new Audio(), list = sources(k), b = { el, g: ctx.createGain(), lp: ctx.createBiquadFilter() }, hp = ctx.createBiquadFilter(), dl = ctx.createDelay(1), dg = ctx.createGain(); el.loop = true;
    const next = () => { const s = list.shift(); if (s) el.src = s; else b.none = true; }; el.addEventListener('error', next); next();
    b.g.gain.value = 0; hp.type = 'highpass'; hp.frequency.value = 320; b.lp.type = 'lowpass'; dl.delayTime.value = 0.23; dg.gain.value = 0.28;
    ctx.createMediaElementSource(el).connect(hp).connect(b.lp).connect(b.g).connect(ctx.destination); b.lp.connect(dl).connect(dg).connect(b.g); return b;
  },
  hit(freq, q, peak, dur, when = 0, type = 'bandpass', out = N.fx) { if (!ctx) return; const t = ctx.currentTime + when, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q; env(g, t, 0.004, peak, dur); s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 2, dur + 0.1); },
  step(run, ground = 'soil') { const [f, q, v, d] = { soil: [330, 0.7, 0.1, 0.1], grass: [1500, 0.5, 0.055, 0.13], hard: [900, 1.3, 0.08, 0.05], wet: [620, 0.6, 0.12, 0.14] }[ground], k = run ? 1.6 : 1; this.hit(f * (0.85 + Math.random() * 0.4), q, v * k, d); this.hit(f * 2.6, 0.8, v * 0.3 * k, d * 0.7, 0.05); },
  swish() { this.hit(3400, 0.7, 0.2, 0.16); this.hit(900, 0.7, 0.09, 0.2, 0.05); },
  splash() { this.hit(700, 0.4, 0.5, 0.7, 0, 'lowpass'); this.hit(2600, 0.5, 0.25, 0.9, 0.05); },
  /** Bagno alla motor (0 = fuori). Il getto sul corpo è cupo e batte a colpi irregolari; sull'acqua è più chiaro e frizzante. */
  bath(on, under = false, jet = 0) {
    if (!ctx) return; const t = ctx.currentTime, set = (p, v, k = 0.15) => p.setTargetAtTime(v, t, k);
    const B = N.bath ??= (() => { const b = { body: noise('bandpass', 480, 0.8), slap: noise('bandpass', 1700, 0.9), fizz: noise('highpass', 3800, 0.5), lfo: ctx.createOscillator(), lg: ctx.createGain() }; b.lg.gain.value = 0; b.lfo.connect(b.lg).connect(b.body.g.gain); b.lfo.start(); return b; })();
    const u = on * jet * (under ? 1 : 0), w = on * jet * (under ? 0.25 : 1);
    set(B.body.g.gain, u * 0.2 + on * 0.015); set(B.lg.gain, u * 0.09); set(B.lfo.frequency, 7 + Math.random() * 7, 0.4);
    set(B.slap.g.gain, w * 0.09 + u * 0.03); set(B.fizz.g.gain, (w + u) * 0.04); set(B.body.f.frequency, under ? 420 : 650, 0.3);
  },
  slosh(k = 1) { this.hit(380 + Math.random() * 200, 0.6, 0.22 * k, 0.45, 0, 'lowpass'); this.hit(1400, 0.7, 0.06 * k, 0.3, 0.06); },
  click() { this.hit(2400, 3, 0.35, 0.03); this.hit(300, 1, 0.3, 0.08, 0.03); },
  /** Motore del mezzo di passaggio più vicino: più grave se è un trattore, un camion o un bus. */
  engineAt(type, d, v) {
    if (!ctx) return; const e = N.pass ??= (() => { const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; g.gain.value = 0; o.connect(f).connect(g).connect(N.veh); o.start(); return { o, f, g }; })();
    const big = /tractor|ganna|grain|truck|bus/.test(type), on = /^(cycle|rikshaw)$/.test(type) ? 0 : 1, t = ctx.currentTime;
    e.o.frequency.setTargetAtTime((big ? 26 : 58) + v * (big ? 3 : 7), t, 0.25); e.f.frequency.setTargetAtTime(Math.max(120, (big ? 420 : 800) - d * 9), t, 0.2); e.g.gain.setTargetAtTime(on * 0.2 * Math.max(0, 1 / (1 + (d / 9) ** 2) - 0.02), t, 0.2);
  },
  /** Clacson a due toni tenuto (non un colpo che svanisce subito): più acuto sulla moto, più grave su trattore, camion, bus. */
  horn(kind = '') {
    if (!ctx) return; const t = ctx.currentTime, k = /bike|moto|scooter/.test(kind) ? 1.3 : /tractor|truck|bus|ganna|grain/.test(kind) ? 0.7 : 1, g = ctx.createGain(), bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1500 * k; bp.Q.value = 0.8; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.015); g.gain.setValueAtTime(0.5, t + 0.42); g.gain.linearRampToValueAtTime(0.0001, t + 0.5); bp.connect(g).connect(N.veh);
    for (const f of [415, 523]) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f * k; o.connect(bp); o.start(t); o.stop(t + 0.52); }
  },
  moo() { if (!ctx) return; const t = ctx.currentTime, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(95, t); o.frequency.linearRampToValueAtTime(140, t + 0.5); o.frequency.linearRampToValueAtTime(88, t + 1.5); f.type = 'bandpass'; f.frequency.setValueAtTime(280, t); f.frequency.linearRampToValueAtTime(620, t + 0.6); f.Q.value = 2.5; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.4, t + 0.3); g.gain.linearRampToValueAtTime(0.0001, t + 1.6); o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + 1.7); },
  pluck(f, when, v = 0.16, out = N.fx) { const t = ctx.currentTime + when, o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o2.type = 'sawtooth'; o.frequency.value = f; o2.frequency.value = f * 2.003; const g2 = ctx.createGain(); g2.gain.value = 0.25; env(g, t, 0.003, v, 0.32); o.connect(g); o2.connect(g2).connect(g); g.connect(out); o.start(t); o2.start(t); o.stop(t + 0.5); o2.stop(t + 0.5); },
  dhol(when, bass, out = N.fx) { const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(bass ? 105 : 290, t); o.frequency.exponentialRampToValueAtTime(bass ? 52 : 210, t + 0.12); env(g, t, 0.002, bass ? 0.5 : 0.16, bass ? 0.28 : 0.07); o.connect(g).connect(out); o.start(t); o.stop(t + 0.5); },
  /** Tuono a `dist` metri: più lontano è più cupo e lungo; sotto il chilometro prima lo schiocco secco. */
  thunder(delay, dist = 2000) {
    const k = Math.min(1, 900 / dist) ** 0.5, s = 1 + dist / 6000;   // il buffer di rumore dura 3 s: code lunghe a pezzi
    if (dist < 1000) { this.hit(2200, 0.6, 0.7 * k, 0.25, delay, 'highpass'); this.hit(500, 0.5, 0.8 * k, 0.6, delay + 0.02, 'lowpass'); }
    this.hit(90 / s, 0.5, 0.9 * k, 2.6, delay + 0.05, 'lowpass'); this.hit(220 / s, 0.4, 0.5 * k, 1.1 * s, delay + 0.17, 'lowpass'); this.hit(60, 0.5, 0.7 * k, 2.8, delay + 0.7 * s, 'lowpass');
    if (s > 1.3) this.hit(70, 0.5, 0.45 * k, 2.8, delay + 2.2 * s, 'lowpass');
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
  tone(f, when, d, v, type, vib) { const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = vib; lg.gain.value = f * 0.009; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + d * 1.3); } env(g, t, vib ? 0.05 : 0.008, v, d); o.connect(g).connect(N.music); o.start(t); o.stop(t + d * 1.3 + 0.1); },
  ui(kind) { if (!ctx) return; kind === 'good' ? (this.pluck(440, 0), this.pluck(660, 0.08)) : this.pluck(150, 0, 0.2); },
};
