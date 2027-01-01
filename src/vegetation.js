import * as THREE from 'three';
import { meshesOf, has } from './assets.js';
import { attribute, cameraViewMatrix, cos, float, floor, hash as tslHash, length, positionView, smoothstep, step, varying, vertexIndex, dFdx, dFdy, dot, log2, materialColor, materialOpacity, materialRoughness, max, mix, normalViewGeometry, normalize, positionGeometry, positionLocal, select, sin, texture, textureSize, uv, vec3, vec4 } from 'three/tsl';
import { sky } from './weather.js';
import { toNode } from './tsl.js';
import { fieldAt, trees, farTrees, CROPS } from './layout.js';
import { FIELD } from './farm.js';
import { cluster, pickLod, frustumOf, inView, thinCards } from './meshlets.js';
import { gpuCuller, fromStorage } from './gpucull.js';

/** Aggiunge il vento: il peso sta in uv1.x (0 = fermo, 1 = punta). Nodi TSL sul materiale della pianta.
    shortcut: la fase del vento usa la posizione del vertice nel mondo (dopo l'istanza) invece dell'origine dell'istanza;
    sulla chioma dà un'oscillazione appena meno rigida, va bene finché le piante sono di pochi metri. */
export function windy(material, amount, flat = false) {
  const m = material.isNodeMaterial ? material.clone() : toNode(material), T = sky.uTime, W = sky.uWind, w1 = attribute('uv1', 'vec2'), p = positionLocal, rest = positionGeometry;
  const gust = W.mul(sin(T.mul(0.6).sub(p.x.mul(0.05)).sub(p.z.mul(0.03))).mul(0.55).add(0.75)).add(0.25);   // raffiche che attraversano i campi
  const g = sin(T.mul(1.1).add(p.x.mul(0.13)).add(p.z.mul(0.09))).mul(0.6).add(sin(T.mul(2.7).add(p.x.mul(0.7)).add(p.z.mul(0.5)).add(rest.y)).mul(0.4)).add(W.mul(0.35)).mul(gust);
  let x = p.x.add(g.mul(w1.x).mul(amount)), y = p.y;
  if (flat) { const bend = sky.uLodge.mul(w1.x).mul(sin(p.x.mul(0.31).add(p.z.mul(0.17))).mul(0.5).add(0.5)); x = x.add(bend.mul(0.55)); y = y.mul(bend.mul(-0.55).add(1)); }
  m.positionNode = vec3(x, y, p.z.add(cos(T.mul(1.9).add(p.z.mul(0.3)).add(rest.x)).mul(gust).mul(w1.x).mul(amount * 0.5)));
  // uv1.y = occlusione cotta nella chioma: piena sulla luce indiretta, metà su quella diretta. Bagnato: più scuro e lucido.
  const occ = select(w1.y.greaterThan(0.01), w1.y, 1), half = mix(1, occ, 0.5);
  m.colorNode = materialColor.mul(vec4(vec3(half.mul(sky.uWet.mul(-0.22).add(1))), 1)); m.aoNode = occ.div(half);
  m.roughnessNode = mix(materialRoughness, 0.38, sky.uWet.mul(0.8));
  // L'alpha si rinforza con la distanza, altrimenti le foglie sottili spariscono.
  if (m.map) { const t = uv().mul(textureSize(texture(m.map), 0)), a = dFdx(t), b = dFdy(t); m.opacityNode = materialOpacity.mul(max(0, log2(max(dot(a, a), dot(b, b))).mul(0.5)).mul(0.6).add(1)); }
  // Near the camera (0.6-2.2 m) whole leaf cards drop out one by one (hash of the card: 4 vertices each), so the camera
  // among the branches sees the player; a per-pixel screen stipple here read as see-through foliage full of dots.
  if (m.map && /leaves/i.test(material.name) && !flat) m.opacityNode = m.opacityNode.mul(step(varying(tslHash(floor(float(vertexIndex).div(4)))), smoothstep(0.6, 2.2, length(positionView))));
  // Cut-out edges through MSAA coverage: smooth leaf and blade edges, solid inside, no sparkling holes.
  m.alphaToCoverage = m.alphaTest > 0;
  // Foglie a due facce: niente inversione della normale sul retro, altrimenti metà pianta diventa nera.
  m.normalNode = flat ? normalize(mix(normalViewGeometry, cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz, 0.8)) : normalViewGeometry;
  return m;
}

const E = new THREE.Euler(0, 0, 0, 'YXZ'), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** Un insieme di InstancedMesh che condividono le stesse posizioni (es. corteccia + foglie). */
class Pool {
  constructor(name, capacity, scene, { layer = 0, amount = 0, shadow = false, flat = false, windOn = /leaves|far/i, thin = 0, gpu = null } = {}) {
    this.n = 0; this.capacity = capacity; this.gpu = gpu;
    this.parts = meshesOf(name).map(({ geometry, material }) => {
      const leaf = windOn.test(material.name);
      if (thin && /leaves/.test(material.name)) geometry = thinCards(geometry, thin);   // livello di mezzo: metà delle foglie, più grandi
      if (leaf && !geometry.attributes.uv1) geometry.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 2), 2));
      if (gpu) {   // istanze scelte e compattate dal compute (gpucull.js): una Mesh con disegno indiretto
        const m = new THREE.Mesh(gpu.cull.indirect(geometry, gpu.pool), fromStorage(leaf ? windy(material, amount, flat) : material, gpu.cull.matrices, gpu.cull.base(gpu.pool)));
        m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; m.layers.set(layer); m.userData.soft = leaf;
        scene.add(m); return m;
      }
      const im = new THREE.InstancedMesh(geometry, leaf ? windy(material, amount, flat) : material, capacity);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false; im.castShadow = shadow; im.receiveShadow = true; im.count = 0; im.userData.soft = leaf;   // leaf and crop cards: no contact shadows, light AO (post.js)
      im.layers.set(layer);
      scene.add(im);
      return im;
    });
  }
  begin() { this.was = this.n; this.n = 0; }
  add(x, y, z, a, sx, sy, tilt = 0) {
    if (this.n >= this.capacity) return;
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(tilt, a, 0)), S.set(sx, sy, sx));
    if (this.gpu) { const { cull, sphere: b } = this.gpu, i = cull.bases[this.gpu.pool] + this.n++, k = Math.max(sx, sy); M.toArray(cull.W, i * 16); cull.B.set([x, y + b.center.y * sy, z, b.radius * k + 0.3], i * 4); return; }   // +0.3: il vento piega le punte
    for (const p of this.parts) M.toArray(p.instanceMatrix.array, this.n * 16);
    this.n++;
  }
  end() {
    if (this.gpu) { const { cull, pool } = this.gpu, b = cull.bases[pool]; for (let i = this.n; i < this.was; i++) cull.B[(b + i) * 4 + 3] = -1e9; cull.flush(b, b + Math.max(this.n, this.was)); return; }   // vuoti: raggio negativo, mai visibili
    if (this.n || this.was) for (const p of this.parts) { p.count = this.n; p.instanceMatrix.clearUpdateRanges(); p.instanceMatrix.addUpdateRange(0, this.n * 16); p.instanceMatrix.needsUpdate = true; } }
}

/** Sfera che contiene tutte le parti del modello (nello spazio del modello). */
const sphereOf = name => { const b = new THREE.Box3(); for (const { geometry } of meshesOf(name)) { geometry.computeBoundingBox(); b.union(geometry.boundingBox); } return b.getBoundingSphere(new THREE.Sphere()); };

const hash = (x, z) => { let h = Math.imul(x * 8 | 0, 374761393) + Math.imul(z * 8 | 0, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// Cosa cresce in ogni stagione, per tipo di campo (ordine di CROPS).
const SEASON_CROPS = [
  ['wheat_sprout', 'berseem', 'berseem', 'ganna_crop', 'aloo', 'gobhi', 'genda', 'grass_tall'],
  ['wheat_green', 'mustard', 'berseem', 'ganna_crop', 'aloo', 'gobhi', 'genda', 'grass_tall'],
  ['wheat_gold', 'makki', 'berseem', 'ganna_crop', 'makki', 'sunflower', 'genda', 'grass_tall'],
];
/** Bought plots (estate.js): stubble when bare, then the crop grows; ripe wheat turns gold, the others show their flowering model. */
const BOUGHT = ['wheat', 'mustard', 'berseem', 'ganna_crop', 'aloo', 'gobhi', 'genda', 'grass_tall', 'wheat', 'narma', 'makki', 'sunflower'];   // by CROPS id; paddy looks like young then golden wheat
const growing = f => f.grow < 0 ? 'wheat_stubble' : usable(BOUGHT[f.crop] === 'wheat' ? (f.grow >= 1 ? 'wheat_gold' : f.grow < 0.35 ? 'wheat_sprout' : 'wheat_green') : BOUGHT[f.crop]);
const STAND_IN = { grass_tall: 'grass_tuft' };             // finché un modello non esiste
const usable = n => has(n) ? n : STAND_IN[n] ?? 'wheat_green';
const RINGS = [{ cell: 0.5, from: 0, to: 12 }, { cell: 1, from: 12, to: 30 }, { cell: 2, from: 30, to: 58 }];
// Anelli annidati: le piante dei passi grossi sono un sottoinsieme di quelle fini (stesso punto del mondo). Ogni pianta fine se ne va
// alla sua distanza (dal suo hash), così il diradamento è sparso e non un cerchio che segue la camera; le grosse crescono piano
// su molti metri, così i ricalcoli ogni 0.6 m non fanno pulsare un anello.
const ss = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);
/** Livello di una pianta a (x, z) relativi a un centro pari: 2 se sta anche sul passo di 2 m, 1 su quello di 1 m, 0 solo fine. h: hash della pianta 0-1. Fattori { v: visibile 0-1, grow } alla distanza d. */
export function ringBlend(x, z, d, h = 0.5) {
  const lvl = x % 2 === 0 && z % 2 === 0 ? 2 : x % 1 === 0 && z % 1 === 0 ? 1 : 0, g = 1 + 0.8 * ss(d, 4, 24);
  const cut = [7 + 4 * h, 23 + 6 * h, 49 + 8 * h][lvl];   // dentro il bordo del proprio anello (12, 30, 58 m meno lo scatto di 1 m)
  return { v: 1 - ss(d, cut - 0.8, cut), grow: lvl === 0 ? 1 : lvl === 1 ? g : g + 0.3 * ss(d, 22, 40) };
}

export class CropScatter {
  constructor(scene, farm, grassAt, renderer) {
    this.farm = farm; this.grassAt = grassAt; this.season = 0; this.dirty = true;
    this.pools = {};
    const names = [...new Set(['wheat_green', 'wheat_stubble', 'grass_tuft', 'grass_dry', 'grass_tall', ...SEASON_CROPS.flat(), ...BOUGHT.filter(n => n !== 'wheat')].map(usable))], CAP = 5200;
    // WebGPU: la CPU sceglie le piantine come prima, il compute (gpucull.js) scarta quelle fuori dall'inquadratura e niente copie delle matrici per il motion blur
    const cull = this.gpu = renderer?.backend.isWebGPUBackend && !location.search.includes('cpucull') && gpuCuller(renderer, names.flatMap((_, p) => Array.from({ length: CAP }, () => ({ matrix: M, center: P, radius: -1e9, max: [1e9], pools: [p] }))), names.map(() => CAP));
    names.forEach((n, p) => { this.pools[n] = new Pool(n, CAP, scene, { layer: 1, amount: n.includes('stubble') ? 0 : 0.12, windOn: /./, flat: true, gpu: cull && { cull, pool: p, sphere: sphereOf(n) } }); });
    if (cull) cull.done();
    this.last = new THREE.Vector4(1e9);
  }
  own(x, z) {
    const f = this.farm;
    if (this.season === 0) return f.has('till', x, z) ? null : 'wheat_stubble';
    if (!f.has('sow', x, z)) return f.has('till', x, z) ? null : 'wheat_stubble';
    if (f.has('cut', x, z)) return 'wheat_stubble';
    return this.season === 1 ? 'wheat_green' : 'wheat_gold';
  }
  update(camera, focus) {
    if (this.gpu) { camera.updateMatrixWorld(); this.gpu.update(frustumOf(camera, this.frustum ??= new THREE.Frustum()), camera.position); }
    const yaw = Math.atan2(...(() => { const d = camera.getWorldDirection(P); return [d.x, d.z]; })());
    const l = this.last, cp = camera.position;
    const ver = (this.tracks?.version ?? 0) + (this.grazed?.version ?? 0), now = performance.now();
    if (ver !== this.ver && now - (this.verT ?? 0) > 250) { this.ver = ver; this.verT = now; this.dirty = true; }   // new tracks or bites, at most 4 rebuilds a second
    if (!this.dirty && Math.hypot(l.x - cp.x, l.z - cp.z) < 0.6 && Math.abs(Math.atan2(Math.sin(l.y - yaw), Math.cos(l.y - yaw))) < 0.06) return;
    this.dirty = false; l.set(cp.x, yaw, cp.z, 0);
    const cx = Math.round(cp.x / 2) * 2, cz = Math.round(cp.z / 2) * 2, dx = Math.sin(yaw), dz = Math.cos(yaw);
    const cosHalf = Math.cos(THREE.MathUtils.degToRad(Math.min(88, camera.fov * camera.aspect * 0.5 + 12)));
    const names = SEASON_CROPS[this.season].map(usable), tall = usable('grass_tall'), pools = this.pools;
    for (const k in pools) pools[k].begin();
    for (const { cell, from, to } of RINGS) for (let z = -to; z < to; z += cell) for (let x = -to; x < to; x += cell) {
      if (from && x >= -from && x < from && z >= -from && z < from) { x = from - cell; continue; }
      const wx = cx + x + 0.25, wz = cz + z + 0.25, vx = wx - cp.x, vz = wz - cp.z, d = Math.hypot(vx, vz);
      if (d > 5 && (vx * dx + vz * dz) / d < cosHalf) continue;
      const h = hash(wx, wz), { v, grow } = ringBlend(x, z, d, hash(wz - 13, wx + 7)); if (v < 0.04) continue;
      let fade = v;
      let name, sx = grow, sy = 0.86 + h * 0.28, a = h > 0.5 ? Math.PI : 0, tilt = 0;
      if (wx > FIELD.x && wx < FIELD.x + FIELD.w && wz > FIELD.z && wz < FIELD.z + FIELD.h) { name = this.own(wx, wz); a += Math.PI / 2; } else {
        const f = fieldAt(wx, wz);
        if (f?.grow !== undefined) { name = growing(f); sy *= 0.25 + 0.75 * Math.max(0, Math.min(1, f.grow)); }   // a bought plot: its own growth, not the season
        else if (f) { name = names[f.crop]; if (name === 'wheat_green' && f.crop !== CROPS.wheat) sy *= 0.62; if (f.crop === CROPS.orchard && h > 0.6) continue; } else {
          const g = this.grassAt(wx, wz);
          if (g < 0.2 || h > g * 1.05) continue;
          const h2 = hash(wz + 91, wx - 37);
          name = h2 < [0.06, 0.03, 0.14][this.season] ? 'grass_dry' : h2 > 0.62 && g > 0.7 ? tall : 'grass_tuft'; a = h2 * 40; sx = Math.min(grow, 1.7) * (0.8 + h2 * 0.5); sy = 0.45 + h2 * 0.75;
          fade *= 1 - ss(d, 40, 48);   // l'erba lontana sfuma prima delle colture
        }
      }
      if (name && name !== 'wheat_stubble') {                // wear masks (farm.js Wear): wheels lay the crop down, animals bite it off
        const t = this.tracks?.at(wx, wz) ?? 0, e = this.grazed?.at(wx, wz) ?? 0;
        if (e > 0.85) continue;
        if (t >= 1) { if (h < 0.45 || h > 0.8) continue; name = 'wheat_stubble'; }   // flattened for good: bare earth and a few broken brown stalks
        if (t > 0.1) { tilt = Math.min(1.35, 0.3 + 1.2 * t) * (0.7 + 0.6 * hash(wx + 5, wz - 3)); a += (hash(wz - 9, wx + 2) - 0.5) * 1.4; }   // laid down, not just shorter
        sy *= (1 - 0.45 * Math.min(1, t)) * (1 - e); sx *= 1 - 0.6 * e;
      }
      if (name === 'sunflower') a = 0;                      // i girasoli guardano tutti dalla stessa parte
      if (name && fade > 0.04) pools[name].add(wx + (h - 0.5) * 0.05, 0, wz, a, sx * fade, sy * fade, tilt);
    }
    for (const k in pools) pools[k].end();
  }
}

// Livelli di dettaglio: [modello, distanza massima, vento, ombra, foglie diradate]. Distanze ampie: le piante ci sono già prima di arrivarci.
// Oltre 80 m gli alberi non proiettano più ombra: la cascata lontana è comunque morbida e costava metà del passaggio delle ombre.
const SPECIES = {
  ...Object.fromEntries(['bohar', 'neem', 'tahli', 'safeda', 'kikkar'].map(k => [k, [[`${k}_lod0`, k === 'bohar' ? 75 : 40, k === 'safeda' ? 0.35 : 0.18, true], [`${k}_lod1`, 80, 0.18, true], [`${k}_lod1`, 170, 0.18, false], [`${k}_far`, 1e9, 0, false]]])),
  kinnow: [['kinnow', 32, 0.1, true], ['kinnow_lod1', 90, 0.1, true], ['kinnow_lod1', 220, 0.1, true, 2]],
  kela: [['kela', 110, 0.35, true]], amrood: [['amrood', 45, 0.14, true], ['amrood', 120, 0.14, true, 2]], shrub: [['shrub', 30, 0.1, false], ['shrub', 70, 0.1, false, 2]], bougainvillea: [['bougainvillea', 120, 0.08, true]], bel: [['bel', 90, 0.05, false]],
  hedge: [['hedge', 130, 0.02, true]], flower_pot: [['flower_pot', 60, 0.05, false]], tulsi_pot: [['tulsi_pot', 60, 0.05, false]], reeds: [['reeds', 150, 0.3, false]], lotus: [['lotus', 130, 0, false]],
};
const PAD = 22;                                             // altezza degli alberi + ombre che entrano da fuori campo
export class Forest {
  constructor(scene, renderer) {
    const all = [...trees, ...farTrees.map(t => ({ ...t, far: true }))], count = {};
    for (const t of all) count[t.kind] = (count[t.kind] ?? 0) + 1;
    this.frustum = new THREE.Frustum();
    if (renderer?.backend.isWebGPUBackend && !location.search.includes('cpucull')) { this.gpu = this.onGpu(scene, renderer, all, count); return; }
    this.pools = {}; this.max = {};
    for (const k in SPECIES) {
      this.pools[k] = SPECIES[k].map(([name, , amount, shadow, thin]) => new Pool(name, count[k] ?? 1, scene, { amount, shadow, thin, windOn: k in { reeds: 1, shrub: 1 } ? /./ : /leaves|far|flower|crop|fruit/i }));
      this.max[k] = SPECIES[k].map(l => l[1]);
    }
    this.clusters = cluster(all, 32);
    this.pos = new THREE.Vector3(1e9, 0, 0); this.dir = new THREE.Vector3();
  }
  /** Stesse specie e livelli, ma scelta e culling per istanza in un compute shader a ogni fotogramma. */
  onGpu(scene, renderer, all, count) {
    const sizes = [], levels = {};
    for (const k in SPECIES) levels[k] = SPECIES[k].map(() => (sizes.push(count[k] ?? 1), sizes.length - 1));
    const sphere = {};   // centro e raggio del modello più grande della specie
    for (const k in SPECIES) sphere[k] = sphereOf(SPECIES[k][0][0]);
    const cull = gpuCuller(renderer, all.map(t => {
      const s = sphere[t.kind], lv = SPECIES[t.kind], far = t.far ? lv.length - 1 : -1;
      M.compose(P.set(t.x, t.y ?? 0, t.z), Q.setFromAxisAngle(UP, t.a ?? 0), S.set(t.s, t.s, t.s));
      return { matrix: M.clone(), center: new THREE.Vector3(t.x, (t.y ?? 0) + s.center.y * t.s, t.z), radius: s.radius * t.s + PAD,
        max: far >= 0 ? [1e9] : lv.map(l => l[1]), pools: far >= 0 ? [levels[t.kind][far]] : levels[t.kind] };
    }), sizes);
    for (const k in SPECIES) SPECIES[k].forEach(([name, , amount, shadow, thin], l) => new Pool(name, 0, scene, { amount, shadow, thin, windOn: k in { reeds: 1, shrub: 1 } ? /./ : /leaves|far|flower|crop|fruit/i, gpu: { cull, pool: levels[k][l] } }));
    cull.done();
    return cull;
  }
  update(camera) {
    if (this.gpu) { camera.updateMatrixWorld(); this.gpu.update(frustumOf(camera, this.frustum), camera.position); return; }
    const c = camera.position, dir = camera.getWorldDirection(P);
    if (this.pos.distanceToSquared(c) < 9 && this.dir.dot(dir) > 0.998) return;
    this.pos.copy(c); this.dir.copy(dir);
    camera.updateMatrixWorld(); const fr = frustumOf(camera, this.frustum);
    for (const k in this.pools) for (const p of this.pools[k]) p.begin();
    for (const k of this.clusters) {
      if (!inView(fr, k, PAD)) continue;
      for (const t of k.items) {
        const pools = this.pools[t.kind], i = t.far ? pools.length - 1 : (t.lod = pickLod(Math.hypot(t.x - c.x, t.z - c.z), this.max[t.kind], t.lod));
        pools[i]?.add(t.x, t.y ?? 0, t.z, t.a ?? 0, t.s, t.s);
      }
    }
    for (const k in this.pools) for (const p of this.pools[k]) p.end();
  }
}
