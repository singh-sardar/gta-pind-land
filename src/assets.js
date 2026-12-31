import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clamp, materialColor, materialRoughness, mix, normalWorldGeometry, output, vec3, vec4 } from 'three/tsl';
import { sky } from './weather.js';
import { toNode } from './tsl.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

// Metri coperti da una ripetizione di ciascuna texture (dati Poly Haven).
const SIZE = {
  bark_brown_02: 1, bark_willow: 1, brick_wall_09: 2, brown_mud_02: 1.3, brown_mud_dry: 1.3, clay_plaster: 2,
  concrete_wall_007: 2.2, corrugated_iron_02: 2.7, cotton_jersey: 0.26, dry_mud_field_001: 3, eucalyptus_bark: 1.8,
  farm_soil: 2, grass_path_2: 1, leafy_grass: 2, painted_plaster_wall: 2, plastered_wall_04: 3.2, raked_dirt: 2,
  red_brick_03: 1, road_damaged_clean: 2.2, rough_plaster_brick_02: 1.5, sparse_grass: 2, worn_brick_floor: 2, worn_plaster_wall: 1.8,
};

export const manager = new THREE.LoadingManager();
const gltf = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);   // models are packed by tools/models.mjs
const bitmaps = new THREE.ImageBitmapLoader(manager).setOptions({ imageOrientation: 'none', resizeWidth: 1024, resizeHeight: 1024, resizeQuality: 'high' });

export const loadBitmap = url => bitmaps.loadAsync(url);

const texCache = new Map();
function sharedTexture(id, kind) {
  const key = `${id}/${kind}`;
  if (!texCache.has(key)) {
    const t = new THREE.Texture();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.setScalar(1 / (SIZE[id] ?? 2));
    t.anisotropy = 8;
    if (kind === 'diff') t.colorSpace = THREE.SRGBColorSpace;
    bitmaps.load(`textures/${id}/${kind}.jpg`, b => { t.image = b; t.needsUpdate = true; });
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
// Linear mean of diff.jpg: people's far LOD bakes only the base colour, so the near cloth must average to that same colour.
const MEAN = { cotton_jersey: [0.539, 0.404, 0.337] };
export function photoMaterial(id, color = new THREE.Color(1, 1, 1), src = {}) {
  if (MEAN[id]) color = color.clone().multiply(new THREE.Color(...MEAN[id].map(c => 1 / c)));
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

const BARK = { safeda: [4.6, 4.7, 5.2], bohar: [2.6, 2.7, 2.8], amrood: [3.4, 2.9, 2.4] };   // tinte sopra 1: glTF non le conserva
const library = new Map();
const missing = new Set();

export async function loadModels(files) {
  const clips = {};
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

/** Cielo HDR + direzione del sole ricavata dal pixel più luminoso, così luce e cielo coincidono. */
export async function loadSky(name) {
  const tex = await new HDRLoader(manager).setDataType(THREE.FloatType).loadAsync(`hdri/${name}.hdr`);
  const { data, width, height } = tex.image;
  let best = -1, bi = 0;
  for (let i = 0; i < width * height / 2; i++) {
    const l = data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2];
    if (l > best) { best = l; bi = i; }
  }
  const u = (bi % width + 0.5) / width, v = 1 - (Math.floor(bi / width) + 0.5) / height;
  const phi = (u - 0.5) * 2 * Math.PI, y = Math.sin((v - 0.5) * Math.PI);
  const sun = new THREE.Vector3(Math.cos(phi) * Math.sqrt(1 - y * y), Math.max(y, 0.2), Math.sin(phi) * Math.sqrt(1 - y * y)).normalize();
  // Il sole è già una luce direzionale: taglia il picco per non contarlo due volte.
  for (let i = 0; i < data.length; i++) if (i % 4 !== 3 && data[i] > 12) data[i] = 12;
  // Ogni HDR ha un'esposizione diversa: portali tutti alla stessa luminosità media del cielo.
  let mean = 0; const half = width * height / 2;
  for (let i = 0; i < half; i++) mean += Math.min(1.5, data[i * 4] * 0.21 + data[i * 4 + 1] * 0.72 + data[i * 4 + 2] * 0.07) / half;
  for (let i = 0; i < data.length; i++) if (i % 4 !== 3) data[i] *= 0.42 / mean;
  // Colore dell'orizzonte per la nebbia.
  const fog = new THREE.Color(0, 0, 0), row = Math.floor(height * 0.47);
  for (let x = 0; x < width; x++) { const i = (row * width + x) * 4; fog.r += Math.min(1, data[i]) / width; fog.g += Math.min(1, data[i + 1]) / width; fog.b += Math.min(1, data[i + 2]) / width; }
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return { background: tex, env: tex, sun, fog };   // WebGPURenderer prefiltra da solo (PMREM) la mappa d'ambiente
}
