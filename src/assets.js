import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { clamp, color, dot, materialColor, materialRoughness, mix, normalWorldGeometry, output, positionWorld, smoothstep, texture, uv, vec2, vec3, vec4 } from 'three/tsl';
import { sky } from './weather.js';
import { toNode, vnoise } from './tsl.js';

// Metri coperti da una ripetizione di ciascuna texture (dati Poly Haven).
const SIZE = {
  bark_brown_02: 1, bark_willow: 1, brick_wall_09: 2, brown_mud_02: 1.3, brown_mud_dry: 1.3, clay_plaster: 2,
  concrete_wall_007: 2.2, corrugated_iron_02: 2.7, cotton_jersey: 0.26, dry_mud_field_001: 3, eucalyptus_bark: 1.8,
  farm_soil: 2, grass_path_2: 1, leafy_grass: 2, painted_plaster_wall: 2, plastered_wall_04: 3.2, raked_dirt: 2,
  red_brick_03: 1, road_damaged_clean: 2.2, rough_plaster_brick_02: 1.5, sparse_grass: 2, worn_brick_floor: 2, worn_plaster_wall: 1.8,
};

export const manager = new THREE.LoadingManager();
/** Photo textures are KTX2 (tools/textures.mjs): main.js calls ktx2.detectSupport(renderer) after renderer.init(). */
export const ktx2 = new KTX2Loader(manager).setTranscoderPath('basis/').setWorkerLimit(Math.max(4, navigator.hardwareConcurrency - 2));
const gltf = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx2);   // models are packed by tools/models.mjs

const texCache = new Map(), pending = [], span = [Infinity, 0];
/** [first request, last arrival] of the KTX2 textures in ms since page start, for ?perf. */
export const ktx2Span = () => span.map(Math.round);
/** Resolves when every photo texture asked for so far has arrived: the loading screen waits, so no material is ever drawn untextured. */
export const texturesReady = () => Promise.all(pending);
export function sharedTexture(id, kind) {
  const key = `${id}/${kind}`;
  if (!texCache.has(key)) {
    const t = new THREE.CompressedTexture();   // empty until the file arrives: materials can be built now
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, -1).multiplyScalar(1 / (SIZE[id] ?? 2));   // -1: the old JPEG path uploaded these flipped (flipY), keep the same look
    t.anisotropy = 8;
    span[0] = Math.min(span[0], performance.now());
    pending.push(ktx2.loadAsync(`textures/${id}/${kind}.ktx2`).then(c => { span[1] = performance.now(); Object.assign(t, { image: c.image, mipmaps: c.mipmaps, format: c.format, type: c.type, colorSpace: c.colorSpace }); t.needsUpdate = true; }, e => console.warn('texture', key, e.message)));
    texCache.set(key, t);
  }
  return texCache.get(key);
}

/** La pioggia scurisce e lucida le superfici, di più quelle rivolte in alto. L'alpha dice alla post-produzione quanto riflettono. */
function wetten(src) {
  const m = toNode(src), up = clamp(normalWorldGeometry.y, 0, 1), soak = sky.uWet.mul(up.mul(0.55).add(0.45));
  m.colorNode = materialColor.mul(vec4(vec3(soak.mul(-0.38).add(1)), 1));
  m.roughnessNode = mix(materialRoughness, materialRoughness.mul(0.3).add(0.22), soak);
  m.outputNode = vec4(output.rgb, sky.uWet.mul(up).mul(up).mul(-0.35).add(1));
  return m;
}
const matCache = new Map();
// Linear mean of the diff texture: people's far LOD bakes only the base colour, so the near cloth must average to that same colour.
const MEAN = { cotton_jersey: [0.539, 0.404, 0.337] };
// worn_plaster_wall has big dark peel patches that read as camouflage on every wall and pillar: plaster walls use the calm painted
// plaster instead, with a tint that keeps the old mean colour (linear means of the two diff maps). Chipped corners stay in the geometry.
const ALIAS = { worn_plaster_wall: ['painted_plaster_wall', [0.183 / 0.407, 0.156 / 0.366, 0.112 / 0.352]] };
export function photoMaterial(id, color = new THREE.Color(1, 1, 1), src = {}) {
  if (ALIAS[id]) { color = color.clone().multiply(new THREE.Color(...ALIAS[id][1])); id = ALIAS[id][0]; }
  if (MEAN[id]) { const k = 0.78 / Math.max(color.r, color.g, color.b, 0.78); color = color.clone().multiplyScalar(k).multiply(new THREE.Color(...MEAN[id].map(c => 1 / c))); }   // real white cotton reflects ~78%: a chunni at 1.0 glowed like a lamp in the sun
  const vc = !!src.vertexColors, key = `${id}|${vc}|${color.toArray().map(c => c.toFixed(2))}|${src.side ?? 0}`;
  if (!matCache.has(key)) {
    const arm = sharedTexture(id, 'arm');
    matCache.set(key, wetten(new THREE.MeshStandardMaterial({
      name: `tex_${id}`, vertexColors: vc, color, side: src.side ?? THREE.FrontSide,
      map: sharedTexture(id, 'diff'), normalMap: sharedTexture(id, 'nor'), roughnessMap: arm, metalnessMap: arm, metalness: 1,
    })));
  }
  return matCache.get(key);
}

// Intonaco bianco e marmo senza foto: al sole di mezzogiorno erano un bianco piatto. Foto dell'intonaco (normali e ruvidità) con la tinta
// divisa per la media lineare della foto (albedo medio ~0.64, il bianco non satura) e il contrasto della foto rinforzato: la curva dei
// toni schiaccia le luci alte e una variazione del 6% non si vedeva.
const WHITE = { whitewash: ['painted_plaster_wall', 0.64, [0.415, 0.373, 0.359]], marble: ['plastered_wall_04', 0.62, [0.271, 0.26, 0.249]] }, whites = new Map();
function white(name, src) {
  if (whites.has(name)) return whites.get(name);
  const [id, a, mean] = WHITE[name], m = photoMaterial(id, new THREE.Color(...mean.map(c => a / c)), src).clone(), k = 1 / SIZE[id];
  const l = dot(texture(m.map, uv().mul(vec2(k, -k))).rgb, vec3(0.2126, 0.7152, 0.0722)).div(mean[0] * 0.2126 + mean[1] * 0.7152 + mean[2] * 0.0722);
  m.colorNode = m.colorNode.mul(vec4(vec3(l.pow(1.6)), 1)); m.name = name;   // nome senza tex_: village.js ritinge i tex_painted_plaster delle case e ne ricaverebbe un id di foto inesistente
  whites.set(name, m); return m;
}
/** Vetri delle case: di sera alcune finestre si accendono (rumore lento sul mondo: una casa intera accesa o spenta, mai mezzo vetro di netto). */
function litGlass(src) {
  const m = toNode(src), on = smoothstep(0.45, 0.6, vnoise(positionWorld.xz.mul(0.11).add(positionWorld.y.mul(0.07))));
  m.emissiveNode = color(new THREE.Color(1, 0.55, 0.24)).mul(sky.uLamp.mul(on).mul(2.4));
  return m;
}
const BARK = { safeda: [4.6, 4.7, 5.2], bohar: [2.6, 2.7, 2.8], amrood: [3.4, 2.9, 2.4] };   // tinte sopra 1: glTF non le conserva
const library = new Map();
const missing = new Set();

export async function loadModels(files) {
  const clips = {}, lit = new Map();
  await Promise.all(files.map(async file => {
    const g = await gltf.loadAsync(`models/${file}.glb`).catch(e => { console.warn(file, e.message); return { scene: new THREE.Group(), animations: [] }; });
    // Il caricatore rinomina i nodi doppi (head_6): nelle clip rimettiamo i nomi originali, uguali per tutti gli scheletri.
    if (file === 'people' || file === 'anims') { const names = new Map(); g.scene.traverse(o => { if (o.userData.name) names.set(o.name, THREE.PropertyBinding.sanitizeNodeName(o.userData.name)); }); for (const c of g.animations) for (const k of c.tracks) { const i = k.name.lastIndexOf('.'); k.name = (names.get(k.name.slice(0, i)) ?? k.name.slice(0, i)) + k.name.slice(i); } }
    clips[file] = g.animations;
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      o.receiveShadow = true; o.geometry.boundingSphere ?? o.geometry.computeBoundingSphere(); o.updateWorldMatrix(true, false);
      o.castShadow = o.geometry.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() > 0.35;   // i pezzetti non proiettano: meno oggetti nel passaggio delle ombre
      for (const m of [o.material].flat()) if (/^(grime|crack)/.test(m.name)) { m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -1; o.castShadow = false; }
      const swap = m => {
        if (WHITE[m.name]) return white(m.name, m);
        if (m.name === 'glass_dark' && (file === 'buildings' || file === 'places')) return lit.get(m) ?? lit.set(m, litGlass(m)).get(m);
        const id = /^tex_(.+?)(?:__.*)?(?:\.\d+)?$/.exec(m.name)?.[1];
        const bark = BARK[/__(\w+)/.exec(m.name)?.[1]];
        return id && id in SIZE ? photoMaterial(id, bark ? new THREE.Color(...bark) : m.color, m) : m;
      };
      o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
    });
    for (const n of g.scene.children) library.set(n.name, n);
  }));
  return clips;
}

export const has = name => library.has(name);
/** Nodo originale della libreria (da clonare); un gruppo vuoto se il modello non esiste. */
export function model(name) {
  if (library.has(name)) return library.get(name);
  if (!missing.has(name)) { missing.add(name); console.warn('modello mancante:', name); }
  return new THREE.Group();
}
export const spawn = name => { const o = model(name).clone(); o.position.set(0, 0, 0); return o; };

/** Mesh unica e relativi materiali, per l'instancing. */
export function meshesOf(name) {
  const out = [], root = model(name);
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  root.traverse(o => { if (o.isMesh) out.push({ geometry: o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)), material: o.material }); });
  return out;
}
