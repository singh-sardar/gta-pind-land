import * as THREE from 'three';
import { meshesOf, has } from './assets.js';
import { sky } from './weather.js';
import { fieldAt, trees, farTrees, CROPS } from './layout.js';
import { FIELD } from './farm.js';
import { cluster, pickLod, frustumOf, inView, thinCards } from './meshlets.js';

/** Aggiunge il vento: il peso sta in uv1.x (0 = fermo, 1 = punta). */
export function windy(material, amount, flat = false) {
  const m = material.clone();
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: sky.uTime, uWind: sky.uWind, uLodge: sky.uLodge, uWet: sky.uWet });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime,uWind,uLodge;\n#ifndef USE_UV1\nattribute vec2 uv1;\n#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip = instanceMatrix[3].xyz;
      #else
        vec3 ip = modelMatrix[3].xyz;
      #endif
      float g = sin(uTime*1.1 + ip.x*.13 + ip.z*.09)*.6 + sin(uTime*2.7 + ip.x*.7 + ip.z*.5 + position.y)*.4;
      float gust = .25 + uWind*(.75 + .55*sin(uTime*.6 - ip.x*.05 - ip.z*.03));          // raffiche che attraversano i campi
      ${flat ? 'float bend = uLodge*uv1.x*(.5+.5*sin(ip.x*.31+ip.z*.17)); transformed.x += bend*.55; transformed.y *= 1.-bend*.55;' : ''}
      g = (g + .35*uWind)*gust; transformed.x += g*uv1.x*${amount.toFixed(3)}; transformed.z += cos(uTime*1.9 + ip.z*.3 + position.x)*gust*uv1.x*${(amount * 0.5).toFixed(3)};`);
    // uv1.y = occlusione cotta nella chioma; l'alpha si rinforza con la distanza, altrimenti le foglie sottili spariscono.
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vOcc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOcc = uv1.y > .01 ? uv1.y : 1.;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOcc;')
      .replace('#include <alphatest_fragment>', '{vec2 t=vMapUv*vec2(textureSize(map,0)),a=dFdx(t),b=dFdy(t);diffuseColor.a*=1.+.6*max(0.,.5*log2(max(dot(a,a),dot(b,b))));}\n#include <alphatest_fragment>')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90=mix(.1,.6,uWet); material.specularColor*=.4;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=vOcc; reflectedLight.directDiffuse*=mix(1.,vOcc,.5);');
    if (flat) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(mix(objectNormal, vec3(0.,1.,0.), .8));');
    // Bagnato: più scuro e lucido.
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWet;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\ndiffuseColor.rgb *= 1.-.22*uWet; roughnessFactor = mix(roughnessFactor, .38, uWet*.8);');
    // Foglie a due facce: niente inversione della normale sul retro, altrimenti metà pianta diventa nera.
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
  };
  m.customProgramCacheKey = () => 'wind' + amount + flat;
  return m;
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** Un insieme di InstancedMesh che condividono le stesse posizioni (es. corteccia + foglie). */
class Pool {
  constructor(name, capacity, scene, { layer = 0, amount = 0, shadow = false, flat = false, windOn = /leaves|far/i, thin = 0 } = {}) {
    this.n = 0; this.capacity = capacity;
    this.parts = meshesOf(name).map(({ geometry, material }) => {
      const leaf = windOn.test(material.name);
      if (thin && /leaves/.test(material.name)) geometry = thinCards(geometry, thin);   // livello di mezzo: metà delle foglie, più grandi
      if (leaf && !geometry.attributes.uv1) geometry.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 2), 2));
      const im = new THREE.InstancedMesh(geometry, leaf ? windy(material, amount, flat) : material, capacity);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false; im.castShadow = shadow; im.receiveShadow = true; im.count = 0;
      im.layers.set(layer);
      scene.add(im);
      return im;
    });
  }
  begin() { this.was = this.n; this.n = 0; }
  add(x, y, z, a, sx, sy) {
    if (this.n >= this.capacity) return;
    M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, a), S.set(sx, sy, sx));
    for (const p of this.parts) M.toArray(p.instanceMatrix.array, this.n * 16);
    this.n++;
  }
  end() { if (this.n || this.was) for (const p of this.parts) { p.count = this.n; p.instanceMatrix.clearUpdateRanges(); p.instanceMatrix.addUpdateRange(0, this.n * 16); p.instanceMatrix.needsUpdate = true; } }
}

const hash = (x, z) => { let h = Math.imul(x * 8 | 0, 374761393) + Math.imul(z * 8 | 0, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// Cosa cresce in ogni stagione, per tipo di campo (ordine di CROPS).
const SEASON_CROPS = [
  ['wheat_sprout', 'berseem', 'berseem', 'ganna_crop', 'aloo', 'gobhi', 'genda', 'grass_tall'],
  ['wheat_green', 'mustard', 'berseem', 'ganna_crop', 'aloo', 'gobhi', 'genda', 'grass_tall'],
  ['wheat_gold', 'makki', 'berseem', 'ganna_crop', 'makki', 'sunflower', 'genda', 'grass_tall'],
];
const STAND_IN = { grass_tall: 'grass_tuft' };             // finché un modello non esiste
const usable = n => has(n) ? n : STAND_IN[n] ?? 'wheat_green';
const RINGS = [{ cell: 0.5, from: 0, to: 12 }, { cell: 1, from: 12, to: 30 }, { cell: 2, from: 30, to: 58 }];

export class CropScatter {
  constructor(scene, farm, grassAt) {
    this.farm = farm; this.grassAt = grassAt; this.season = 0; this.dirty = true;
    this.pools = {};
    for (const n of new Set(['wheat_green', 'wheat_stubble', 'grass_tuft', 'grass_dry', 'grass_tall', ...SEASON_CROPS.flat()].map(usable))) this.pools[n] = new Pool(n, 5200, scene, { layer: 1, amount: n.includes('stubble') ? 0 : 0.12, windOn: /./, flat: true });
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
      const wx = cx + x + cell / 2, wz = cz + z + cell / 2, vx = wx - cp.x, vz = wz - cp.z, d = Math.hypot(vx, vz);
      if (d > 5 && (vx * dx + vz * dz) / d < cosHalf) continue;
      const h = hash(wx, wz), grow = Math.min(cell / 0.5, 2.3);
      let name, sx = grow, sy = 0.86 + h * 0.28, a = h > 0.5 ? Math.PI : 0;
      if (wx > FIELD.x && wx < FIELD.x + FIELD.w && wz > FIELD.z && wz < FIELD.z + FIELD.h) { name = this.own(wx, wz); a += Math.PI / 2; } else {
        const f = fieldAt(wx, wz);
        if (f) { name = names[f.crop]; if (name === 'wheat_green' && f.crop !== CROPS.wheat) sy *= 0.62; if (f.crop === CROPS.orchard && h > 0.6) continue; } else {
          const g = this.grassAt(wx, wz);
          if (g < 0.2 || h > g * 1.05) continue;
          const h2 = hash(wz + 91, wx - 37);
          name = h2 < [0.06, 0.03, 0.14][this.season] ? 'grass_dry' : h2 > 0.62 && g > 0.7 ? tall : 'grass_tuft'; a = h2 * 40; sx = Math.min(grow, 1.7) * (0.8 + h2 * 0.5); sy = 0.45 + h2 * 0.75;
          if (cell === 2 && d > 44) continue;
        }
      }
      if (name && name !== 'wheat_stubble') {                // wear masks (farm.js Wear): wheels lay the crop down, animals bite it off
        const t = this.tracks?.at(wx, wz) ?? 0, e = this.grazed?.at(wx, wz) ?? 0;
        if (e > 0.85) continue;
        sy *= (1 - 0.75 * t) * (1 - e); sx *= 1 - 0.6 * e;
      }
      if (name === 'sunflower') a = 0;                      // i girasoli guardano tutti dalla stessa parte
      if (name) pools[name].add(wx + (h - 0.5) * 0.05, 0, wz, a, sx, sy);
    }
    for (const k in pools) pools[k].end();
  }
}

// Livelli di dettaglio: [modello, distanza massima, vento, ombra, foglie diradate]. Distanze ampie: le piante ci sono già prima di arrivarci.
const SPECIES = {
  ...Object.fromEntries(['bohar', 'neem', 'tahli', 'safeda', 'kikkar'].map(k => [k, [[`${k}_lod0`, k === 'bohar' ? 75 : 40, k === 'safeda' ? 0.35 : 0.18, true], [`${k}_lod1`, 170, 0.18, true], [`${k}_far`, 1e9, 0, false]]])),
  kinnow: [['kinnow', 32, 0.1, true], ['kinnow_lod1', 90, 0.1, true], ['kinnow_lod1', 220, 0.1, true, 2]],
  kela: [['kela', 110, 0.35, true]], amrood: [['amrood', 45, 0.14, true], ['amrood', 120, 0.14, true, 2]], shrub: [['shrub', 30, 0.1, false], ['shrub', 70, 0.1, false, 2]], bougainvillea: [['bougainvillea', 120, 0.08, true]], bel: [['bel', 90, 0.05, false]],
  hedge: [['hedge', 130, 0.02, true]], flower_pot: [['flower_pot', 60, 0.05, false]], tulsi_pot: [['tulsi_pot', 60, 0.05, false]], reeds: [['reeds', 150, 0.3, false]], lotus: [['lotus', 130, 0, false]],
};
const PAD = 22;                                             // altezza degli alberi + ombre che entrano da fuori campo
export class Forest {
  constructor(scene) {
    const all = [...trees, ...farTrees.map(t => ({ ...t, far: true }))], count = {};
    for (const t of all) count[t.kind] = (count[t.kind] ?? 0) + 1;
    this.pools = {}; this.max = {};
    for (const k in SPECIES) {
      this.pools[k] = SPECIES[k].map(([name, , amount, shadow, thin]) => new Pool(name, count[k] ?? 1, scene, { amount, shadow, thin, windOn: k in { reeds: 1, shrub: 1 } ? /./ : /leaves|far|flower|crop|fruit/i }));
      this.max[k] = SPECIES[k].map(l => l[1]);
    }
    this.clusters = cluster(all, 32);
    this.pos = new THREE.Vector3(1e9, 0, 0); this.dir = new THREE.Vector3(); this.frustum = new THREE.Frustum();
  }
  update(camera) {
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
