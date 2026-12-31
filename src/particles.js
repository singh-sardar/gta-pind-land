import * as THREE from 'three';
import { PointsNodeMaterial } from 'three/webgpu';
import { cameraViewMatrix, clamp, packNormalToRGB, exp, float, instancedBufferAttribute, int, length, materialColor, materialRoughness, max, min, mix, mrt, positionLocal, positionWorld, select, smoothstep, sqrt, texture, triplanarTexture, uniform, uniformArray, uv, vec2, vec3, vec4 } from 'three/tsl';
import { sky } from './weather.js';
import { loadBitmap } from './assets.js';
import { toNode } from './tsl.js';

/* Polvere, zolle, fango, pula, schizzi: un unico anello di particelle disegnato come sprite istanziati.
   Senza stato sulla GPU: la CPU scrive solo nascita, velocità e tipo nello slot libero; il vertex shader calcola
   dove si trova ogni particella in forma chiusa (gravità, attrito lineare, vento, si ferma a terra).
   Niente compute, così è uguale su WebGPU e sul ripiego WebGL, e costa zero CPU per particella viva. */

// g: gravità (negativa = sale), drag: attrito 1/s, grow: quanto si allarga, alpha, soft: 1 nuvola morbida, 0 pezzo solido,
// aspect: allungamento (pula), wind: quanto la porta il vento, size/life: intervalli casuali.
export const KINDS = {
  dust: { color: 0xc4ad88, g: -0.12, drag: 1.4, grow: 2.4, alpha: 0.42, soft: 1, aspect: 1, wind: 1, size: [0.7, 1.4], life: [1.8, 3] },
  smoke: { color: 0x2e2c2a, g: -1.6, drag: 2.2, grow: 2.6, alpha: 0.22, soft: 1, aspect: 1, wind: 1, size: [0.2, 0.34], life: [1.1, 1.7] },
  chimney: { color: 0x4a4a4a, g: -0.8, drag: 0.6, grow: 2.2, alpha: 0.28, soft: 1, aspect: 1, wind: 1, size: [1.6, 2.8], life: [3.5, 5.5] },
  clod: { color: 0x6a5238, g: 9.8, drag: 0.4, grow: 0, alpha: 1, soft: 0, aspect: 1, wind: 0, size: [0.04, 0.1], life: [1.4, 2.4] },
  mud: { color: 0x4d3a28, g: 9.8, drag: 0.5, grow: 0, alpha: 1, soft: 0, aspect: 1.3, wind: 0, size: [0.035, 0.08], life: [1.2, 2] },
  chaff: { color: 0xd9c27e, g: 0.5, drag: 2.6, grow: 0, alpha: 0.95, soft: 0, aspect: 3.5, wind: 1.2, size: [0.025, 0.05], life: [2.6, 4.2] },
  splash: { color: 0xb0a594, g: 9.8, drag: 0.6, grow: 0, alpha: 0.6, soft: 0.4, aspect: 1, wind: 0, size: [0.025, 0.05], life: [0.45, 0.8] },
  foot: { color: 0xc4ad88, g: -0.05, drag: 2.8, grow: 1.6, alpha: 0.3, soft: 1, aspect: 1, wind: 0.8, size: [0.22, 0.4], life: [0.8, 1.4] },
};
const NAMES = Object.keys(KINDS), MAX = 4096;
export const CAP = { low: 1024, medium: 2048, high: 4096 };

/** Anello di slot con l'intervallo da caricare sulla GPU in questo fotogramma (testabile senza three). */
export class Ring {
  constructor(n) { this.n = n; this.i = 0; this.lo = Infinity; this.hi = -1; }
  take() { const s = this.i; this.i = (this.i + 1) % this.n; this.lo = Math.min(this.lo, s); this.hi = Math.max(this.hi, s); return s; }
  /** [start, count] in slot, oppure null se niente è cambiato. Un giro dell'anello carica il tratto tra il primo e l'ultimo slot. */
  flush() { if (this.hi < 0) return null; const r = [this.lo, this.hi - this.lo + 1]; this.lo = Infinity; this.hi = -1; return r; }
  resize(n) { this.n = n; this.i %= n; }
}
/** Quante particelle emettere davvero per `n` richieste: in qualità bassa meno, frazione decisa a caso. */
export function amount(n, quality, rnd = Math.random) { const k = n * CAP[quality] / MAX; return Math.floor(k) + (rnd() < k % 1 ? 1 : 0); }

export class Particles {
  constructor(scene, quality = 'medium') {
    const attr = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.a = attr(); this.b = attr(); this.c = attr();   // a: nascita xyz + ora, b: velocità + tipo, c: quota del suolo, taglia, vita, seme
    this.a.array.fill(-1e6);                             // tutti morti: nati prima di sempre
    this.ring = new Ring(CAP[quality]); this.quality = quality; this.rain = 0;
    this.uLight = uniform(new THREE.Color(1, 1, 1));
    const K = NAMES.map(n => KINDS[n]);
    const P0 = uniformArray(K.map(k => new THREE.Vector4(k.g, Math.max(k.drag, 0.05), k.grow, k.wind)), 'vec4');
    const P1 = uniformArray(K.map(k => new THREE.Vector4(k.alpha, k.soft, k.aspect, 0)), 'vec4');
    const COL = uniformArray(K.map(k => new THREE.Color(k.color)), 'color');
    const A = instancedBufferAttribute(this.a), B = instancedBufferAttribute(this.b), C = instancedBufferAttribute(this.c);
    const k = int(B.w), p0 = P0.element(k), p1 = P1.element(k), g = p0.x, kd = p0.y;
    const age = sky.uTime.sub(A.w), u = age.div(C.z), alive = age.greaterThanEqual(0).and(u.lessThan(1));
    // Quando tocca terra (senza attrito, abbastanza vicino): da lì in poi resta ferma dov'è caduta.
    const gg = max(g, 0.01), h = max(A.y.sub(C.x), 0), land = select(g.greaterThan(0.5), B.y.add(sqrt(B.y.mul(B.y).add(gg.mul(h).mul(2)))).div(gg), float(1e4));
    const te = min(age, land), e = exp(kd.mul(te).negate()).oneMinus().div(kd);
    const vT = vec3(1, 0, 0.35).mul(sky.uWind.mul(1.6).mul(p0.w)).add(vec3(0, g.negate().div(kd), 0));   // velocità limite: vento e caduta (o salita)
    const size = C.y.mul(u.mul(p0.z).add(1));
    const q0 = A.xyz.add(vT.mul(te)).add(B.xyz.sub(vT).mul(e)), p = vec3(q0.x, max(q0.y, C.x.add(size.mul(mix(0.25, 0.45, p1.y)))), q0.z);   // shortcut: niente fade sulla profondità (soft particles), la nuvola sta sollevata; con un pass di profondità separato si può fare
    // L'alpha della scena è 1 - riflettività per l'SSR (post.js): le particelle non la toccano.
    const m = new PointsNodeMaterial({ transparent: true, depthWrite: false, sizeAttenuation: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    m.mrtNode = mrt({ normal: packNormalToRGB(cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz) });   // shortcut: le MRT secondarie non si fondono (post.js), quindi scriviamo la normale del suolo, non quella dello sprite (GTAO la scurirebbe); meglio mrt.setBlendMode('normal') in post.js
    m.positionNode = select(alive, p, vec3(0, -1e4, 0));
    m.sizeNode = select(alive, size, 0);
    m.rotationNode = C.w.mul(6.283).add(age.mul(C.w.sub(0.5)).mul(mix(9, 0.6, p1.y)));   // i pezzi solidi ruzzolano, le nuvole girano piano
    const fade = mix(smoothstep(1, 0.75, u), u.oneMinus().mul(u.oneMinus()).mul(min(age.mul(6), 1)), p1.y);
    const q = uv().sub(0.5).mul(vec2(1, p1.z)), r = length(q);
    m.colorNode = COL.element(k).mul(this.uLight).mul(C.w.mul(0.3).add(0.85));
    m.opacityNode = p1.x.mul(fade).mul(smoothstep(0.5, mix(0.4, 0, p1.y), r)); m.alphaTest = 0.003;
    this.sprite = new THREE.Sprite(m); this.sprite.count = this.ring.n; this.sprite.frustumCulled = false; this.sprite.renderOrder = 4; this.sprite.raycast = () => {};
    scene.add(this.sprite);
  }
  /**
   * Emette n particelle di un tipo a (x, y, z) con velocità (vx, vy, vz).
   * o.spread: raggio di posizione casuale (m), o.jitter: variazione della velocità (frazione + m/s), o.floor: quota del suolo.
   */
  emit(kind, x, y, z, vx = 0, vy = 0, vz = 0, { n = 1, spread = 0.2, jitter = 0.4, floor = 0 } = {}) {
    const K = KINDS[kind], ki = NAMES.indexOf(kind), now = sky.uTime.value, A = this.a.array, B = this.b.array, C = this.c.array, R = Math.random;
    for (let c = amount(n, this.quality); c > 0; c--) {
      const s = this.ring.take() * 4, j = jitter * (1 + Math.hypot(vx, vy, vz) * 0.5);
      A[s] = x + (R() - 0.5) * 2 * spread; A[s + 1] = y + (R() - 0.5) * spread * 0.5; A[s + 2] = z + (R() - 0.5) * 2 * spread; A[s + 3] = now;
      B[s] = vx + (R() - 0.5) * j; B[s + 1] = vy + (R() - 0.5) * j * 0.6; B[s + 2] = vz + (R() - 0.5) * j; B[s + 3] = ki;
      C[s] = floor; C[s + 1] = K.size[0] + R() * (K.size[1] - K.size[0]); C[s + 2] = K.life[0] + R() * (K.life[1] - K.life[0]); C[s + 3] = R();
    }
  }
  /** Una volta per fotogramma: carica solo gli slot nuovi, luce dal sole e dal cielo. */
  update(w, sunColor, env, quality) {
    this.rain = w.rain;
    if (quality !== this.quality) { this.quality = quality; this.ring.resize(CAP[this.quality]); this.sprite.count = this.ring.n; }
    this.uLight.value.copy(sunColor).multiplyScalar(0.55).addScalar(0.22 * env);
    const r = this.ring.flush(); if (!r) return;
    for (const at of [this.a, this.b, this.c]) { at.clearUpdateRanges(); at.addUpdateRange(r[0] * 4, r[1] * 4); at.needsUpdate = true; }
  }
}

/* Fango che si accumula sulla parte bassa di un mezzo (gomme, parafanghi, attrezzi): brown_mud_02 in triplanare
   sulle coordinate locali (resta attaccato mentre il mezzo si muove), più fitto in basso, a chiazze. uDirt 0 pulito, 1 infangato. */
let mudTex = null;
function mudTexture() {
  if (mudTex) return mudTex;
  mudTex = new THREE.Texture(); mudTex.wrapS = mudTex.wrapT = THREE.RepeatWrapping; mudTex.colorSpace = THREE.SRGBColorSpace;
  loadBitmap('textures/brown_mud_02/diff.jpg').then(b => { mudTex.image = b; mudTex.needsUpdate = true; });
  return mudTex;
}
/** Ritorna una copia del materiale con il fango; top = quota (m, mondo) sopra cui non arriva. */
export function dirt(mat, uDirt, top = 1.1) {
  const m = toNode(mat).clone(), base = m.colorNode ?? materialColor, rough = m.roughnessNode ?? materialRoughness;
  const mud = triplanarTexture(texture(mudTexture()), null, null, float(0.8), positionLocal);
  const low = smoothstep(top, top * 0.15, positionWorld.y), blot = mud.g.mul(2.2);   // la texture stessa fa le chiazze
  const cover = clamp(low.mul(uDirt).mul(1.8).sub(blot.oneMinus().mul(0.5)), 0, 1);
  m.colorNode = mix(base.rgb, mud.rgb.mul(0.8), cover);
  m.roughnessNode = mix(rough, 0.95, cover);
  m.name = `${mat.name}_dirt`;
  return m;
}
/** Applica dirt() a tutte le mesh di un oggetto (materiali condivisi: una sola copia ciascuno). */
export function dirtAll(obj, uDirt, top) {
  const done = new Map();
  obj.traverse(o => { if (!o.isMesh || Array.isArray(o.material) || o.material.transparent) return; if (!done.has(o.material)) done.set(o.material, dirt(o.material, uDirt, top)); o.material = done.get(o.material); });
}
