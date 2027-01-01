import * as THREE from 'three';
import { LineBasicNodeMaterial, PointsNodeMaterial } from 'three/webgpu';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { Fn, attribute, cameraPosition, cameraViewMatrix, clamp, color, cos, floor, fract, instancedBufferAttribute, length, materialColor, materialRoughness, max, min, mix, mod, normalWorldGeometry, output, positionGeometry, positionWorld, screenDPR, sin, smoothstep, step, texture, uniform, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import { vnoise } from './tsl.js';
import { Lightning } from './lightning.js';
import { WORLD } from './layout.js';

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

/** Uniform condivisi da tutti i materiali sensibili al tempo (nodi TSL: .value resta come prima). */
export const sky = { uTime: uniform(0), uWet: uniform(0), uWind: uniform(0.35), uLodge: uniform(0), uLamp: uniform(0), uWindDir: uniform(new THREE.Vector2(0.95, 0.33)) };

/** Raffiche visibili: chiazze di vento che corrono sottovento sul terreno. gust(xz) → 0-1 (già scalato dal vento): da moltiplicare
    allo spostamento di erba, colture e stoffa. Stessa formula in gustAt() per la CPU. */
export const gust = Fn(([p]) => {
  const q = p.mul(0.035).sub(sky.uWindDir.mul(sky.uTime.mul(sky.uWind.mul(0.12).add(0.05))));
  return smoothstep(0.45, 0.85, vnoise(q).mul(0.65).add(vnoise(q.mul(2.3).add(7)).mul(0.35))).mul(sky.uWind);
}, { p: 'vec2', return: 'float' });

/** Superfici bagnate: albedo più scuro, ruvidità verso 0.3 sopra, rigagnoli sui muri. Da applicare al caricamento, prima dei cloni di gpucull. */
export function wet(m) {
  if (!m.isNodeMaterial) return m;
  const up = clamp(normalWorldGeometry.y, 0, 1), wall = up.oneMinus().mul(step(normalWorldGeometry.y.abs(), 0.5));
  const streak = smoothstep(0.55, 0.9, vnoise(vec2(positionWorld.x.add(positionWorld.z).mul(7), positionWorld.y.mul(0.35)))).mul(wall);
  const soak = sky.uWet.mul(up.mul(0.55).add(0.45).add(streak.mul(0.5))).clamp(0, 1);
  m.colorNode = (m.colorNode ?? materialColor).mul(vec4(vec3(soak.mul(-0.35).add(1)), 1));
  m.roughnessNode = mix(m.roughnessNode ?? materialRoughness, 0.3, soak.mul(up.mul(0.7).add(0.3)));
  m.outputNode = vec4(output.rgb, sky.uWet.mul(up).mul(up).mul(-0.35).add(1));   // alpha = 1 - riflettività per l'SSR
  return m;
}

/** Mappa dei tetti: altezza della superficie più alta vista dall'alto (0 = cielo aperto), per non far piovere sotto tetti e chiome. */
const ROOF = WORLD / 2, roofTex = texture(new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RedFormat, THREE.HalfFloatType));
const roofAt = p => roofTex.sample(vec2(p.x.add(ROOF).div(2 * ROOF), p.z.add(ROOF).div(2 * ROOF).oneMinus())).r;

/** Particelle: sprite istanziati di PointsNodeMaterial (WebGPU non ha punti più grandi di un pixel). */
function sprites(count, material) { const s = new THREE.Sprite(material); s.count = count; return s; }
const seeds = n => instancedBufferAttribute(new THREE.InstancedBufferAttribute(new Float32Array(n * 4).map(() => Math.random()), 4));

export class Weather {
  constructor(scene, audio) {
    this.audio = audio; this.now = { ...KINDS.clear }; this.kind = 'clear'; this.strength = 1; this.left = 0; this.flash = 0; this.season = 0; this.growl = 5; this.group = new THREE.Group(); scene.add(this.group);
    const T = sky.uTime, u = this.u = { rain: uniform(0), lean: uniform(0), splash: uniform(0), tall: uniform(600), light: uniform(new THREE.Color(1, 1, 1)) };   // light: luce di sole e cielo sulle particelle (main.js), se no di notte e nel temporale brillano da sole

    // Pioggia: 7000 righe che avvolgono la telecamera, tutte calcolate in GPU.
    const n = 7000, pos = new Float32Array(n * 6), sd = new Float32Array(n * 8), s = new Float32Array(n * 4).map(() => Math.random());
    for (let i = 0; i < n; i++) for (const e of [0, 1]) { pos[i * 6 + e * 3 + 1] = e; sd.set(s.subarray(i * 4, i * 4 + 4), i * 8 + e * 4); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); rg.setAttribute('seed', new THREE.BufferAttribute(sd, 4));
    {
      const seed = attribute('seed', 'vec4'), B = vec3(26, 15, 26), v = seed.w.mul(5).add(15), y = positionGeometry.y;
      const p = seed.xyz.mul(B).add(vec3(T.mul(u.lean).mul(v), T.mul(v).negate(), 0)), rel = mod(p.sub(cameraPosition).add(B.mul(0.5)), B).sub(B.mul(0.5));
      const wp = cameraPosition.add(rel).add(vec3(u.lean.negate(), 1, 0).mul(y).mul(seed.w.mul(0.3).add(0.35)));
      const m = new LineBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
      m.positionNode = wp; m.colorNode = vec3(0.78, 0.84, 0.9);
      m.opacityNode = varying(step(seed.w, u.rain).mul(step(0, wp.y)).mul(step(roofAt(wp), wp.y.add(0.05))).mul(y.mul(0.22).add(0.10)).mul(smoothstep(13, 6, length(rel.xz)))); m.alphaTest = 0.01;
      this.rain = new THREE.LineSegments(rg, m);
    }
    // Schizzi a terra.
    {
      const seed = seeds(1400), t = T.mul(seed.w.add(2.6)).add(seed.z.mul(9)), k = floor(t), f = fract(t), B = vec2(18);
      const h = fract(sin(vec2(k.mul(12.98).add(seed.x.mul(91)), k.mul(78.2).add(seed.y.mul(57)))).mul(43758.5)), rel = mod(h.mul(B).sub(cameraPosition.xz).add(B.mul(0.5)), B).sub(B.mul(0.5));
      const wp = vec3(cameraPosition.x.add(rel.x), f.mul(f.oneMinus()).mul(0.36).add(0.03), cameraPosition.z.add(rel.y)), dz = cameraViewMatrix.mul(vec4(wp, 1)).z.negate();
      const m = new PointsNodeMaterial({ transparent: true, depthWrite: false, fog: false, sizeAttenuation: false });
      const q = uv().sub(0.5).mul(vec2(1, 2)), r = length(q);
      m.positionNode = wp; m.sizeNode = f.mul(70).add(16).div(max(dz, 0.6)).div(screenDPR); m.colorNode = vec3(0.85, 0.9, 0.95);
      m.opacityNode = varying(step(seed.w, u.splash).mul(step(roofAt(wp), 0.45)).mul(f.oneMinus()).mul(0.5)).mul(smoothstep(0.5, 0.4, r)).mul(smoothstep(0.18, 0.38, r)); m.alphaTest = 0.01;
      this.splash = sprites(1400, m);
    }
    const cloud = (count, hex, o) => {
      const seed = seeds(count), amount = uniform(0), box = vec3(...o.box);
      let p = seed.xyz.mul(box).add(vec3(...o.vel).mul(T).mul(seed.w.mul(0.5).add(0.75))).sub(vec3(0, T.mul(o.fall).mul(seed.w.mul(0.4).add(0.8)), 0));
      p = p.add(vec3(sin(T.mul(1.3).add(seed.w.mul(40))), sin(T.mul(0.9).add(seed.x.mul(50))).mul(0.6), cos(T.mul(1.1).add(seed.y.mul(40)))).mul(o.swirl));
      const rel = mod(p.sub(cameraPosition).add(box.mul(0.5)), box).sub(box.mul(0.5)), wp = cameraPosition.add(rel), d = cameraViewMatrix.mul(vec4(wp, 1)).z.negate();
      const m = new PointsNodeMaterial({ transparent: true, depthWrite: false, fog: false, sizeAttenuation: false });
      m.positionNode = wp; m.sizeNode = min(seed.w.add(0.5).mul(o.size).mul(u.tall).div(max(d, 0.5)), o.max ?? 200);   // u.tall: altezza della vista in px CSS
      m.colorNode = color(new THREE.Color(hex)).mul(varying(seed.x.mul(0.5).add(0.75))).mul(u.light);
      if (o.aspect) m.rotationNode = seed.y.mul(6.283).add(T.mul(seed.z.sub(0.5).mul(7)));   // foglie: ellissi che ruzzolano, non dischi   // attributi d'istanza: nel fragment solo tramite varying
      m.opacityNode = varying(step(seed.w, amount).mul(smoothstep(o.box[0] * 0.5, o.box[0] * 0.3, length(rel))).mul(smoothstep(0.4, 1.6, d)).mul(step(0, wp.y)).mul(o.low ? smoothstep(cameraPosition.y.add(0.3), cameraPosition.y.sub(0.4), wp.y) : 1)).mul(o.alpha).mul(smoothstep(0.5, o.soft, length(uv().sub(0.5).mul(vec2(1, o.aspect ?? 1))))); m.alphaTest = 0.004;
      const sp = sprites(count, m); sp.amount = amount; return sp;
    };
    this.dust = cloud(420, '#b98f5c', { size: 3.4, fall: 0, swirl: 0.8, vel: [7, 0, 2.4], box: [46, 9, 46], alpha: 0.13, soft: 0 });
    this.motes = cloud(260, '#fff2c8', { size: 0.014, fall: 0.03, swirl: 0.35, vel: [0.35, 0, 0.12], box: [16, 5, 16], alpha: 0.4, soft: 0.1, low: true });   // low: none above the eye, against the sky they read as daytime stars · pulviscolo e insetti nella luce
    this.leaves = cloud(160, '#5f5a26', { size: 0.035, max: 28, aspect: 2.6, fall: 0.5, swirl: 0.9, vel: [3.2, 0, 1.1], box: [30, 7, 30], alpha: 1, soft: 0.4 });
    for (const o of [this.rain, this.splash, this.dust, this.motes, this.leaves]) { o.frustumCulled = false; o.renderOrder = 5; o.raycast = () => {}; this.group.add(o); }
    this.bolt = new Lightning(this.group); this.flashDir = this.bolt.dir; this.warm = 4;
  }
  /** Disegna una volta la mappa dei tetti: mesh fisse della scena (quelle cotte con matrixAutoUpdate false) e chiome degli alberi. */
  roofs(renderer, scene, trees, spawn, has) {
    const rs = new THREE.Scene(), mat = new MeshBasicNodeMaterial({ side: THREE.DoubleSide }), box = new THREE.Box3(), size = new THREE.Vector3(), crown = {};
    mat.colorNode = vec3(positionWorld.y, 0, 0); mat.fog = false; mat.lights = false;
    scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.matrixAutoUpdate || this.group === o.parent) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      if (o.geometry.boundingSphere.radius > 200) return;   // il terreno
      const p = new THREE.Mesh(o.geometry, mat); p.matrixAutoUpdate = false; p.matrix.copy(o.matrixWorld); p.matrixWorld.copy(o.matrixWorld); rs.add(p);
    });
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 10);
    for (const t of trees) {
      if (/hedge|pot|reeds|lotus|shrub|bel/.test(t.kind)) continue;
      crown[t.kind] ??= (box.setFromObject(spawn(has(`${t.kind}_lod1`) ? `${t.kind}_lod1` : t.kind)).getSize(size), size.y > 1.5 ? [Math.max(size.x, size.z) * 0.38, size.y] : null);
      const c = crown[t.kind]; if (!c) continue;
      const p = new THREE.Mesh(cyl, mat), s = t.s ?? 1; p.scale.set(c[0] * s, c[1] * s * 0.45, c[0] * s); p.position.set(t.x, (t.y ?? 0) + c[1] * s * 0.72, t.z); rs.add(p);
    }
    const rt = new THREE.RenderTarget(2048, 2048, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: true }), cam = new THREE.OrthographicCamera(-ROOF, ROOF, ROOF, -ROOF, 1, 400);
    cam.position.set(0, 300, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), was = renderer.getRenderTarget();
    renderer.setClearColor(0x000000, 1); renderer.setRenderTarget(rt); renderer.render(rs, cam); renderer.setRenderTarget(was); renderer.setClearColor(clear, alpha);
    roofTex.value = rt.texture; this.roofRT = rt; mat.dispose(); cyl.dispose();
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
    for (const p of ['cloud', 'fog', 'rain', 'wind', 'dust']) w[p] += (KINDS.clear[p] + (t[p] - KINDS.clear[p]) * this.strength - w[p]) * (p === 'dust' && !this.snap && t.dust > w.dust ? k * 0.3 : k);   // l'andhi arriva come un muro in circa un minuto
    if (day) this.snap = false;
    sky.uTime.value += dt;
    // Ci si bagna in fretta e ci si asciuga piano, prima con vento e sole.
    const wet = sky.uWet; wet.value = THREE.MathUtils.clamp(wet.value + dt * (w.rain > 0.05 ? w.rain * 0.05 : -0.006 * (1.3 - w.cloud) * (0.6 + w.wind)), 0, 1);
    const gust = 0.75 + 0.35 * Math.sin(sky.uTime.value * 0.37) + 0.2 * Math.sin(sky.uTime.value * 1.13); sky.uWind.value = w.wind * gust;
    sky.uLamp.value = THREE.MathUtils.smoothstep(w.cloud + w.fog * 0.3, 0.6, 1);
    this.u.rain.value = this.u.splash.value = w.rain; this.u.lean.value = Math.min(0.45, w.wind * 0.2 * (0.6 + gust * 0.5)); const warm = this.warm > 0 && this.warm--;   // i primi fotogrammi (schermata del titolo) tutto acceso e trasparente: il primo cambio di tempo non compila più shader (fps a metà per secondi)
    this.rain.visible = this.splash.visible = w.rain > 0.02 || warm;
    this.dust.amount.value = w.dust; this.dust.visible = w.dust > 0.05 || warm;
    this.motes.amount.value = (1 - w.cloud) * 0.8; this.motes.visible = w.cloud < 0.6 || warm;
    this.leaves.amount.value = Math.max(0, w.wind - 0.6) * 0.7; this.leaves.visible = w.wind > 0.65 || warm;
    this.u.tall.value = viewHeight;
    // Fulmini e tuoni solo nel temporale: il tuono arriva dopo distanza / 343 m/s.
    if (this.kind === 'storm' && w.rain > 0.5 && this.camera && (this.growl -= dt) < 0) { this.growl = 6 + Math.random() * 12; this.strike(); }
    this.flash = this.bolt.update(dt);
    return w;
  }
  /** Un fulmine sopravvento: a terra fra 0.5 e 2.2 km (il canale si vede), tra le nubi fino a 6 km. */
  strike(ground = Math.random() < 0.4, camera = this.camera) {
    const d = ground ? 500 + Math.random() * 1700 : 600 + Math.random() * 5400, w = sky.uWindDir.value;
    this.bolt.strike(camera, Math.atan2(-w.y, -w.x) + (Math.random() - 0.5) * 2.4, d, ground);
    this.audio.thunder(d / 343, d);
  }
}
