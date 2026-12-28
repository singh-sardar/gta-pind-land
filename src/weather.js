import * as THREE from 'three';

/*  Meteo del Punjab. Ogni stato è un insieme di valori 0-1 verso cui la scena scivola dolcemente.
    cloud: copertura; fog: foschia aggiunta; rain; wind; dust: polvere (andhi). */
export const KINDS = {
  clear: { cloud: 0, fog: 0, rain: 0, wind: 0.35, dust: 0, name: ['Clear', 'ਸਾਫ਼ ਮੌਸਮ'] },
  breeze: { cloud: 0.15, fog: 0, rain: 0, wind: 0.9, dust: 0.08, name: ['Breezy', 'ਹਵਾ'] },
  haze: { cloud: 0.25, fog: 0.35, rain: 0, wind: 0.15, dust: 0.15, name: ['Hazy', 'ਧੁੰਦਲਾ'] },
  dhund: { cloud: 0.75, fog: 1, rain: 0, wind: 0.08, dust: 0, name: ['Dhund (winter fog)', 'ਧੁੰਦ'] },
  cloudy: { cloud: 0.75, fog: 0.08, rain: 0, wind: 0.5, dust: 0, name: ['Overcast', 'ਬੱਦਲਵਾਈ'] },
  drizzle: { cloud: 0.85, fog: 0.22, rain: 0.4, wind: 0.4, dust: 0, name: ['Light rain', 'ਕਿਣਮਿਣ'] },
  storm: { cloud: 1, fog: 0.25, rain: 1, wind: 1.6, dust: 0, name: ['Thunderstorm', 'ਗਰਜ ਤੇ ਮੀਂਹ'] },
  andhi: { cloud: 0.7, fog: 0.5, rain: 0, wind: 1.9, dust: 1, name: ['Andhi (dust storm)', 'ਹਨੇਰੀ'] },
};
// Tipi di giornata per stagione (novembre, gennaio, aprile): nebbia d'inverno, raccolto secco, loo e temporali d'aprile.
const CLIMATE = [
  { clear: 45, haze: 27, breeze: 16, cloudy: 8, fog: 4 },
  { fog: 45, clear: 25, cloudy: 15, rain: 15 },
  { clear: 55, breeze: 20, loo: 15, cloudy: 7, rain: 3 },
];
const STORM = [0.04, 0, 0.2];   // il massimo vale anche come soglia per "ieri": mai due temporali di fila
// Ogni giornata: [fine (ora), stato, forza]; l'inizio è la fine precedente.
const DAYS = {
  clear: [[24, 'clear']],
  haze: [[5, 'clear'], [10, 'haze', 0.8], [17, 'clear'], [24, 'haze', 0.6]],
  breeze: [[10, 'clear'], [17, 'breeze'], [24, 'clear']],
  cloudy: [[7, 'clear'], [19, 'cloudy'], [24, 'cloudy', 0.5]],
  fog: [[4, 'haze', 0.6], [8.5, 'dhund'], [10, 'dhund', 0.6], [11.5, 'haze', 0.7], [18, 'clear'], [24, 'haze', 0.5]],
  rain: [[9, 'cloudy', 0.6], [12, 'cloudy'], [16, 'drizzle'], [19, 'cloudy', 0.7], [24, 'clear']],
  loo: [[12, 'clear'], [15, 'breeze'], [17, 'andhi', 0.8], [19, 'breeze'], [24, 'clear']],
  storm: [[11, 'clear'], [13, 'cloudy', 0.6], [14, 'cloudy'], [15, 'andhi'], [18, 'storm'], [19, 'drizzle', 0.7], [24, 'clear']],
};
const hash = (day, salt) => { let h = Math.imul(day ^ Math.imul(salt, 0x9e3779b1), 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35); return ((h ^ h >>> 16) >>> 0) / 2 ** 32; };
/** Il piano del giorno: [{ from, to, kind, strength }] sulle 24 ore, sempre uguale per lo stesso giorno. */
export function forecast(day, season) {
  let type = 'clear';
  if (day > 1) {   // il primo giorno è bello
    if (hash(day, 1) < STORM[season] && hash(day - 1, 1) >= Math.max(...STORM)) type = 'storm';
    else { const c = Object.entries(CLIMATE[season]); let r = hash(day, 2) * c.reduce((a, [, n]) => a + n, 0); type = c.find(([, n]) => (r -= n) < 0)[0]; }
  }
  const shift = Math.floor(hash(day, 3) * 3) - 1, power = 0.85 + 0.15 * hash(day, 4);
  let from = 0;
  return DAYS[type].map(([end, kind, s = 1]) => {
    if (type === 'storm' && season !== 2 && kind === 'andhi') kind = 'breeze';   // niente polvere fuori dalla stagione calda
    const to = end < 24 ? end + shift * 0.5 : 24, block = { from, to, kind, strength: kind === 'storm' ? 1 : s * power };
    from = to; return block;
  });
}

/** Uniform condivisi da tutti i materiali sensibili al tempo. */
export const sky = { uTime: { value: 0 }, uWet: { value: 0 }, uWind: { value: 0.35 }, uLodge: { value: 0 }, uLamp: { value: 0 } };

const particleVert = /* glsl */`
  attribute vec4 seed; uniform float uTime,uSize,uFall,uSwirl,uAmount,uTall; uniform vec3 uVel,uBox; varying float vA; varying float vS;
  void main(){ vec3 p=seed.xyz*uBox+uVel*uTime*(.75+.5*seed.w); p.y-=uFall*uTime*(.8+.4*seed.w);
    p+=vec3(sin(uTime*1.3+seed.w*40.),sin(uTime*.9+seed.x*50.)*.6,cos(uTime*1.1+seed.y*40.))*uSwirl;
    vec3 rel=mod(p-cameraPosition+uBox*.5,uBox)-uBox*.5; p=cameraPosition+rel; if(p.y<0.) p.y+=0.;
    vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; float d=-mv.z;
    vA=step(seed.w,uAmount)*smoothstep(uBox.x*.5,uBox.x*.3,length(rel))*smoothstep(.4,1.6,d)*step(0.,p.y); vS=seed.x; gl_PointSize=min(uSize*(.5+seed.w)*uTall/max(d,.5),240.); }`;

export class Weather {
  constructor(scene, audio) {
    this.audio = audio; this.now = { ...KINDS.clear }; this.kind = 'clear'; this.strength = 1; this.left = 0; this.flash = 0; this.season = 0; this.growl = 5; this.group = new THREE.Group(); scene.add(this.group);
    const rnd = Math.random, seeds = n => new Float32Array(n * 4).map(() => rnd());

    // Pioggia: 7000 righe che avvolgono la telecamera, tutte calcolate in GPU.
    const n = 7000, s = seeds(n), pos = new Float32Array(n * 6), sd = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) for (const e of [0, 1]) { pos[i * 6 + e * 3 + 1] = e; sd.set(s.subarray(i * 4, i * 4 + 4), i * 8 + e * 4); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); rg.setAttribute('seed', new THREE.BufferAttribute(sd, 4));
    this.rain = new THREE.LineSegments(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: sky.uTime, uAmount: { value: 0 }, uLean: { value: 0 } },
      vertexShader: /* glsl */`attribute vec4 seed; uniform float uTime,uAmount,uLean; varying float vA;
        void main(){ vec3 B=vec3(26.,15.,26.); float v=15.+5.*seed.w; vec3 p=seed.xyz*B; p.y-=uTime*v; p.x+=uTime*uLean*v; vec3 rel=mod(p-cameraPosition+B*.5,B)-B*.5; p=cameraPosition+rel;
          p+=vec3(-uLean,1.,0.)*position.y*(.35+.3*seed.w); vA=step(seed.w,uAmount)*step(0.,p.y)*(.10+.22*position.y)*smoothstep(13.,6.,length(rel.xz)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: 'varying float vA; void main(){ if(vA<.01) discard; gl_FragColor=vec4(.78,.84,.9,vA); }' }));
    // Schizzi a terra.
    const m = 1400, sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m * 3), 3)); sg.setAttribute('seed', new THREE.BufferAttribute(seeds(m), 4));
    this.splash = new THREE.Points(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: sky.uTime, uAmount: { value: 0 } },
      vertexShader: /* glsl */`attribute vec4 seed; uniform float uTime,uAmount; varying float vA;
        void main(){ float t=uTime*(2.6+seed.w)+seed.z*9., k=floor(t), f=fract(t); vec2 h=fract(sin(vec2(k*12.98+seed.x*91.,k*78.2+seed.y*57.))*43758.5); vec2 B=vec2(18.); vec2 q=h*B; vec2 rel=mod(q-cameraPosition.xz+B*.5,B)-B*.5;
          vec4 mv=viewMatrix*vec4(cameraPosition.x+rel.x,.03+.09*f*(1.-f)*4.,cameraPosition.z+rel.y,1.); gl_Position=projectionMatrix*mv; vA=step(seed.w,uAmount)*(1.-f)*.5; gl_PointSize=(16.+70.*f)/max(-mv.z,.6); }`,
      fragmentShader: 'varying float vA; void main(){ vec2 q=gl_PointCoord-.5; q.y*=2.; float r=length(q); float a=vA*smoothstep(.5,.4,r)*smoothstep(.18,.38,r); if(a<.01) discard; gl_FragColor=vec4(.85,.9,.95,a); }' }));
    const cloud = (count, color, o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(seeds(count), 4));
      return new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: particleVert, uniforms: { uTime: sky.uTime, uAmount: { value: 0 }, uTall: { value: 600 }, uSize: { value: o.size }, uFall: { value: o.fall }, uSwirl: { value: o.swirl }, uVel: { value: new THREE.Vector3(...o.vel) }, uBox: { value: new THREE.Vector3(...o.box) }, c: { value: new THREE.Color(color) } },
        fragmentShader: `uniform vec3 c; varying float vA; varying float vS; void main(){ float r=length(gl_PointCoord-.5); float a=vA*${o.alpha.toFixed(2)}*smoothstep(.5,${o.soft},r); if(a<.004) discard; gl_FragColor=vec4(c*(.75+.5*vS),a); }` })); };
    this.dust = cloud(420, '#b98f5c', { size: 3.4, fall: 0, swirl: 0.8, vel: [7, 0, 2.4], box: [46, 9, 46], alpha: 0.13, soft: '.0' });
    this.motes = cloud(260, '#fff2c8', { size: 0.014, fall: 0.03, swirl: 0.35, vel: [0.35, 0, 0.12], box: [16, 5, 16], alpha: 0.4, soft: '.1' });   // pulviscolo e insetti nella luce
    this.leaves = cloud(160, '#8c7a2e', { size: 0.075, fall: 0.5, swirl: 0.9, vel: [3.2, 0, 1.1], box: [30, 7, 30], alpha: 1, soft: '.42' });
    for (const o of [this.rain, this.splash, this.dust, this.motes, this.leaves]) { o.frustumCulled = false; o.renderOrder = 5; this.group.add(o); }
  }
  setSeason(s) { this.season = s; this.left = 0; this.snap = true; sky.uWet.value = s === 1 ? 0.25 : 0; }
  /** Forza un tempo (missioni, debug): dopo un paio di minuti si torna al piano del giorno. */
  go(kind, strength = 1) { this.hold(kind, strength); this.left = 75 + Math.random() * 90; }
  hold(kind, strength) { this.strength = strength; if (kind === this.kind) return; this.kind = kind; this.onChange?.(kind); }
  /** Percorre tutti gli stati (tasto T). */
  cycle() { const k = Object.keys(KINDS); this.go(k[(k.indexOf(this.kind) + 1) % k.length]); }
  update(dt, viewHeight, day, hour) {
    const planned = (this.left -= dt) <= 0;
    if (planned && day) { const b = forecast(day, this.season).find(b => hour < b.to); this.hold(b.kind, b.strength); }
    const w = this.now, t = KINDS[this.kind], k = this.snap ? 1 : Math.min(1, dt * (planned ? 0.1 : 0.28));
    if (day) this.snap = false;
    for (const p of ['cloud', 'fog', 'rain', 'wind', 'dust']) w[p] += (KINDS.clear[p] + (t[p] - KINDS.clear[p]) * this.strength - w[p]) * k;
    sky.uTime.value += dt;
    // Ci si bagna in fretta e ci si asciuga piano, prima con vento e sole.
    const wet = sky.uWet; wet.value = THREE.MathUtils.clamp(wet.value + dt * (w.rain > 0.05 ? w.rain * 0.05 : -0.006 * (1.3 - w.cloud) * (0.6 + w.wind)), 0, 1);
    const gust = 0.75 + 0.35 * Math.sin(sky.uTime.value * 0.37) + 0.2 * Math.sin(sky.uTime.value * 1.13); sky.uWind.value = w.wind * gust;
    sky.uLamp.value = THREE.MathUtils.smoothstep(w.cloud + w.fog * 0.3, 0.6, 1);
    this.rain.material.uniforms.uAmount.value = this.splash.material.uniforms.uAmount.value = w.rain; this.rain.material.uniforms.uLean.value = Math.min(0.45, w.wind * 0.2); this.rain.visible = this.splash.visible = w.rain > 0.02;
    this.dust.material.uniforms.uAmount.value = w.dust; this.dust.visible = w.dust > 0.05;
    this.motes.material.uniforms.uAmount.value = (1 - w.cloud) * 0.8; this.motes.visible = w.cloud < 0.6;
    this.leaves.material.uniforms.uAmount.value = Math.max(0, w.wind - 0.6) * 0.7; this.leaves.visible = w.wind > 0.65;
    for (const o of [this.dust, this.motes, this.leaves]) o.material.uniforms.uTall.value = viewHeight;
    // Fulmini e tuoni solo nel temporale.
    this.flash = Math.max(0, this.flash - dt * 3.2);
    if (this.kind === 'storm' && w.rain > 0.5 && (this.growl -= dt) < 0) { this.growl = 6 + Math.random() * 12; this.flash = 1; this.audio.thunder(0.4 + Math.random() * 2); }
    return w;
  }
}
