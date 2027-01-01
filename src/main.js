import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import { manager, loadModels, spawn, has, ktx2, texturesReady, ktx2Span } from './assets.js';
import { createGround, createCanopy, preloadGround } from './ground.js';
import { Particles } from './particles.js';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { SunLightNode } from 'three/addons/lights/SunLightNode.js';
import { GPUTimer, MeshBasicNodeMaterial, PMREMGenerator, WebGPURenderer } from 'three/webgpu';
import { Fn, clamp, densityFogFactor, dot, exp, floor, fog, max, mix, nodeObject, normalize, positionLocal, positionWorld, pow, smoothstep, step, uniform, vec3, vec4 } from 'three/tsl';
import { sky as skyNode } from 'three/addons/objects/SkyMesh.js';
import { h21 } from './tsl.js';
import { createNightLights } from './nightlights.js';
import { sunDir, moonDir, elevation, kelvin, sunKelvin } from './sky.js';
import { CropScatter, Forest } from './vegetation.js';
import { Post } from './post.js';
import { Weather, KINDS, sky } from './weather.js';
import { Estate, UPGRADES, MANDIS } from './estate.js';
import { Crowd, cast } from './people.js';
import { Wedding } from './wedding.js';
import { createVillage, floorAt } from './village.js';
import { addBox, collide, clearDistance, inFront, movers, STEP } from './physics.js';
import { Things, dent, undent } from './things.js';
import { Actor, HOLD, Player, registerClips, setDastar, revealDastar, dress, bare, strip } from './actors.js';
import { ROPE, leash, ropePoints } from './rope.js';
import { makeRibbon, stepRibbon, stripVerts } from './ribbon.js';
import { hangCloth } from './clothsim.js';
import { makeMirror } from './mirror.js';
import { CLOTHES, buy, price, stall } from './shop.js';
import { Tractor } from './tractor.js';
import { lightsOn } from './headlights.js';
import { Bike, seatRider } from './bike.js';
import { Explore } from './explore.js';
import { Herd } from './herd.js';
import { BANI } from './path.js';
import { Spar } from './spar.js';
import { Gatka } from './gatka.js';
import { Chhauni } from './chhauni.js';
import { Pet } from './pet.js';
import { Langar } from './langar.js';
import { TrafficView } from './traffic.js';
import { Harvester } from './harvest.js';
import { Lend, bump } from './borrow.js';
import { Farm, FIELD, Khala, cropHealth, Wear, trample, soil, WET, PRESS as TREAD, press as pressOf, complainOnce } from './farm.js';
import { createKhala } from './khala.js';
import { toWorld, PLACES, POND, fieldAt, plots, props, spots, trees, animals, CROPS, canopySlot, strayField } from './layout.js';
import { Quests, CHATTER, NAMES, steps } from './quests.js';
import { story, saga } from './story.js';
import { chat, persona } from './chatter.js';
import { progress, drawProgress } from './progress.js';
import { t, who, setLang, applyStatic } from './i18n.js';
import { audio } from './audio.js';
import { makeLather, SPOTS, reach, turn, clothPile } from './motor.js';
import { dry, wetCloth, prepareCloth } from './cloth.js';
import { ui } from './ui.js';
import { FieldMap, stepJob } from './fieldmap.js';
import { battanHints, HintMarks } from './hints.js';
import { settings, drawSettings } from './settings.js';
import { drawSaves } from './saves.js';
import { route } from './nav.js';
import { milkRound, parcel, target as jobStop, deliver } from './jobs.js';
import { advance, darkness, hhmm, moment, setSeason as clockSeason } from './clock.js';

const $ = id => document.getElementById(id);
const KEY = 'pind-save-1';
const SEASONS = [['Kattak, November', 'ਕੱਤਕ'], ['Poh, January', 'ਪੋਹ'], ['Vaisakh, April', 'ਵਿਸਾਖ']];
const MOODS = [
  { sun: 3.7, env: 0.85, fog: 0.0026, green: 0.75, dry: 0.12, exp: 1.04, sat: 1.12, con: 1.06, lift: [-0.004, 0.006, 0.014], gain: [1.03, 1.0, 0.95] },
  { sun: 2.4, env: 0.9, fog: 0.0042, green: 0.95, dry: 0, exp: 1.2, sat: 1.05, con: 1.04, lift: [0.0, 0.008, 0.02], gain: [1.0, 1.0, 0.99] },
  { sun: 4, env: 0.78, fog: 0.0026, green: 0.35, dry: 0.3, exp: 1.02, sat: 1.12, con: 1.07, lift: [0.006, 0.004, 0.004], gain: [1.05, 1.0, 0.92] },
];
// Colore e altezza della chioma lontana per coltura (ordine di CROPS), stagione per stagione.
const CANOPY = [
  [['#5c8a35', '#5a9a35', '#579a33', '#6f9a3c', '#4f8536', '#6d9a5a', '#d98a1c', '#5a8a38'], [0.07, 0.34, 0.33, 2.4, 0.38, 0.4, 0.42, 0]],
  [['#569233', '#dcc01e', '#57a035', '#7a9a40', '#4f8a38', '#6d9e5c', '#dc8f1e', '#5a9038'], [0.5, 1.05, 0.33, 2.4, 0.38, 0.4, 0.42, 0]],
  [['#c79a45', '#5f9a38', '#5aa036', '#77a040', '#5c9638', '#c9a820', '#e0921e', '#5e9038'], [0.84, 1.95, 0.33, 2.4, 1.95, 1.55, 0.42, 0]],
];

const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const saved = load();
const save = { step: 0, season: 0, money: 12500, style: 'parna', color: '#c8431b', clean: 0, outfit: null, cloth: null, cells: null, front: 0, health: 1, house: 0, land: {}, trust: 0, clock: 7.5, day: 1, ...saved };

const renderer = new WebGPURenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance', forceWebGL: location.search.includes('webgl') });   // WebGPU, o WebGL 2 dove manca (?webgl per provarlo)
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = true;   // tono e gamma li decide la post-produzione
// Load phases in ms (perf.load, or window.loadTimes): each lap is the time since the previous one; modules = page start to here.
const loadTimes = window.loadTimes = { modules: Math.round(performance.now()) }; let lapAt = performance.now(); const lap = k => { const n = performance.now(); loadTimes[k] = Math.round(n - lapAt); lapAt = n; };
await renderer.init(); ktx2.detectSupport(renderer); lap('rendererInit');
// WebGL without sRGB S3TC (some ANGLE drivers): a DXT pick would fail to upload and leave the material black, BC7 or RGBA instead
if (!renderer.backend.isWebGPUBackend && !renderer.backend.extensions.has('WEBGL_compressed_texture_s3tc_srgb')) ktx2.workerConfig.dxtSupported = false;
// GPU reset, driver update or sleep on Windows: three stops drawing for good. Save and reload once (not in a loop) to get a fresh device.
renderer.onDeviceLost = info => { renderer._onDeviceLost(info); if (sessionStorage.getItem('pind-lost')) return; sessionStorage.setItem('pind-lost', '1'); try { if (quests?.started) g.persist(); } catch { /* the reload still helps */ } location.reload(); };
setTimeout(() => sessionStorage.removeItem('pind-lost'), 60000);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, 0.12, 2400);
scene.fog = new THREE.FogExp2(0xffffff, 0.003);
camera.layers.enable(1);
SunLight.registerNode(SunLightNode);
const sun = new SunLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.06; sun.shadow.radius = 2.4; sun.shadow.camera.near = 0.5; sun.shadow.camera.far = 135; scene.add(sun);   // ombre a cascata
const post = new Post(renderer, scene, camera, sun);
// Torch (Y): one spot light made here, before warmUp compiles, and never added or removed later: only its intensity changes (constant light count).
const torch = new THREE.SpotLight(0xffe9c4, 0, 30, 0.42, 0.5, 1.6); torch.castShadow = false; scene.add(torch, torch.target);
torch.body = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.17, 10).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.45, metalness: 0.6, emissive: 0xfff0c8, emissiveIntensity: 0 })); torch.body.visible = false; scene.add(torch.body);

// Nebbia che si addensa in basso: la dhund resta a pochi metri dal suolo, l'andhi sale di più.
const FOG = { color: uniform(scene.fog.color), density: uniform(0.003), height: uniform(80) };
scene.fogNode = fog(FOG.color, densityFogFactor(FOG.density.mul(exp(max(positionWorld.y, 0).div(FOG.height).negate()).mul(0.65).add(0.35))));
// Cielo: modello di Preetham della libreria con le sue nuvole, sole e luna dall'ora e dalla stagione.
const sky3 = skyNode(positionLocal), SKY = { gain: uniform(1), night: uniform(new THREE.Color()), over: uniform(new THREE.Color()), overK: uniform(0) };
scene.backgroundNode = mix(nodeObject(sky3).xyz.mul(SKY.gain).mul(pow(max(dot(normalize(positionLocal), normalize(sky3.sunPosition)), 0), 4).mul(-0.55).add(1)).mul(smoothstep(0.3, 1, normalize(positionLocal).y).mul(0.45).add(1)), SKY.over, SKY.overK);   // zenith lifted: Preetham overhead was a dark navy   // alone attorno al sole smorzato (il disco resta pieno): col sole basso sbiancava il quadro; coperto: i buchi tra le nubi tendono al grigio del cielo, non restano blu notte
// Luce del cielo: PMREM di una scena con il solo cielo, rifatta solo quando sole o nuvole cambiano davvero.
const envScene = new THREE.Scene(), pmrem = new PMREMGenerator(renderer), envAt = { dir: new THREE.Vector3(0, -1, 0), cloud: -1, night: -1, t: -1 };
envScene.backgroundNode = nodeObject(sky3).xyz.mul(SKY.gain).add(SKY.night);
let envRT = null;
function relight(force = false) {
  const d = sun.position, c = sky3.cloudCoverage.value, n = HZ.dusk.value;
  const moved = d.dot(envAt.dir) < 0.99966 || Math.abs(n - envAt.night) > 0.08, clouded = Math.abs(c - envAt.cloud) > 0.15;   // 1.5°
  if (!force && (!(moved || clouded) || time - envAt.t < (moved ? 2 : 5))) return;   // un cambio di tempo rifaceva la PMREM ogni 2 s per mezzo minuto: fps a metà
  envAt.dir.copy(d); envAt.cloud = c; envAt.night = n; envAt.t = time;
  const disc = sky3.showSunDisc.value; sky3.showSunDisc.value = 0;   // il disco è già la luce del sole
  envRT = pmrem.fromScene(envScene, 0, 0.1, 100, { size: 256, renderTarget: envRT }); scene.environment = envRT.texture;
  sky3.showSunDisc.value = disc;
}
// Cupola: foschia all'orizzonte, cielo notturno con stelle e luna, bagliore dei lampi.
const HZ = { top: uniform(0.16), cloud: uniform(0), flash: uniform(0), dusk: uniform(0), deep: uniform(0), moon: uniform(new THREE.Vector3(0, 1, 0)), flashDir: uniform(new THREE.Vector3(0, 1, 0)) };
const haze = new THREE.Mesh(new THREE.SphereGeometry(1900, 48, 24), (() => {
  const m = new MeshBasicNodeMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, fog: false });
  m.colorNode = Fn(() => {
    const c = FOG.color, n = normalize(positionLocal), h = max(n.y, 0).toVar(), col = vec3(c).toVar(), a = pow(clamp(h.div(HZ.top), 0, 1).oneMinus(), 2.2).mul(0.97).toVar();
    const clear = HZ.cloud.mul(-0.85).add(1), sw = pow(max(dot(normalize(n.xz.add(1e-4)), normalize(sky3.sunPosition.xz.add(1e-4))), 0), 2).mul(smoothstep(0.35, 0, h)), low = mix(vec3(0.34, 0.15, 0.17), vec3(0.75, 0.36, 0.13), sw), mid = mix(low, vec3(0.2, 0.12, 0.26), smoothstep(0.02, 0.22, h)), night = mix(mix(mid, vec3(0.06, 0.09, 0.22), smoothstep(0.18, 0.6, h)), mix(vec3(0.045, 0.055, 0.09), vec3(0.012, 0.02, 0.055), smoothstep(0, 0.45, h)), HZ.deep), star = step(0.9985, h21(floor(n.xz.div(h.add(0.2)).mul(260)))).mul(smoothstep(0.15, 0.5, h)).mul(clear);
    const md = max(dot(n, HZ.moon), 0), moon = smoothstep(0.99986, 0.99993, md).mul(2.2).add(pow(md, 2000).mul(0.25)).add(pow(md, 120).mul(0.025)).mul(clear);
    const na = HZ.dusk;   // crepuscolo e notte: il cielo di Preetham è già nero due gradi sotto l'orizzonte
    col.assign(mix(col, night.add(star.mul(0.8)).add(vec3(0.75, 0.82, 1).mul(moon)), na.mul(a.mul(-0.4).add(1)))); a.assign(max(a, na));
    const fl = HZ.flash.mul(pow(max(dot(n, HZ.flashDir), 0), 5).mul(1.6).add(0.25)).mul(HZ.cloud.mul(0.6).add(0.4));   // il lampo illumina le nubi dalla sua parte
    col.addAssign(vec3(0.9, 1, 1.3).mul(fl)); a.assign(max(a, fl.min(1)));
    return vec4(col, a);
  })();
  return m;
})()); haze.frustumCulled = false; haze.renderOrder = -1; scene.add(haze);

const MAXR = { low: 1, medium: 1.25, high: 1.5 }, top = () => Math.min(devicePixelRatio, MAXR[settings.quality]);
let ratio = top();
function resize() { renderer.setPixelRatio(top()); renderer.setSize(innerWidth, innerHeight, false); post.scale(ratio / top()); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); const v = renderer.getDrawingBufferSize(new THREE.Vector2()); post.resize(v.x, v.y); }
addEventListener('resize', resize);
function applySetting(id) {
  if (!id || id === 'quality') { const n = settings.quality === 'low' ? 1024 : 2048; post.setQuality(settings.quality); sun.shadow.mapSize.set(n, n); /* il nodo d'ombra ridimensiona l'atlante da solo */ ratio = top(); resize(); }
  audio.volNature = settings.nature; audio.volMusic = settings.music; audio.volPath = settings.path; audio.volVeh = settings.vehicles; audio.volFx = settings.fx; audio.volMaster = settings.master; audio.volAnimals = settings.animals;
}
applySetting();

/* ---- Ingresso ---- */
const keys = new Set(), pressed = new Set();
let yaw = Math.PI / 2, pitch = 0.12, playing = false, zoom = 1;
addEventListener('keydown', e => { if (!playing) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backspace'].includes(e.code)) e.preventDefault(); if (!e.repeat) pressed.add(e.code); keys.add(e.code); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
const canvas = $('view'); let dragging = false;
const lock = () => { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* il trascinamento resta disponibile */ } };
canvas.addEventListener('mousedown', e => { if (e.button === 1) { keys.add('Mouse1'); e.preventDefault(); return; } if (playing && document.pointerLockElement) pressed.add('Hit'); dragging = true; if (playing && !ui.talking) lock(); }); addEventListener('mouseup', e => { if (e.button === 1) keys.delete('Mouse1'); else dragging = false; });   // middle button: look behind
addEventListener('mousemove', e => { if (!playing || (!document.pointerLockElement && !dragging) || Math.abs(e.movementX) > 300) return; yaw -= e.movementX * 0.0024 * settings.mouse; pitch = THREE.MathUtils.clamp(pitch + e.movementY * 0.002 * settings.mouse * settings.invert, firstPerson ? -1.2 : -0.35, 1.2); lookIdle = 0; });
addEventListener('wheel', e => { zoom = THREE.MathUtils.clamp(zoom + Math.sign(e.deltaY) * 0.1, 0.6, 1.7); }, { passive: true });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && playing && !ui.talking) pause(); });
let lookIdle = 0;
const axis = (a, b, c, d) => (keys.has(a) || keys.has(b) ? 1 : 0) - (keys.has(c) || keys.has(d) ? 1 : 0);

/* ---- Stato del gioco ---- */
const g = {
  save, dt: 0, farm: new Farm(save.cells, save.flat), khala: new Khala(), tracks: new Wear(), grazed: new Wear(), ruts: new Wear(0.25), npc: {}, outage: 0, lassi: 1,
  fieldChanged() { ground.updateField(); crops.dirty = true; },
  persist() { Object.assign(save, { step: quests.i, cells: [...g.farm.cells], flat: [...g.farm.flat], health: g.health, at: mode === 'walk' ? [player.pos.x, player.pos.z] : save.at }); try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { ui.toast(t(['Could not save: browser storage is full', 'ਸੇਵ ਨਹੀਂ ਹੋਇਆ: ਬ੍ਰਾਊਜ਼ਰ ਦੀ ਥਾਂ ਭਰ ਗਈ'])); } },
  cropsChanged(f) { const c = f.crop; f.crop = f.grow < 0.5 ? CROPS.orchard : canopySlot(c); canopy.recrop(f); f.crop = c; crops.dirty = true; },   // bought plot bare or still short: no far canopy (the orchard slot has none)
  health: save.health, evening: 0,
  refreshStats() { ui.stats(`${t(['Day', 'ਦਿਨ'])} ${save.day}, ${hhmm(save.clock)} · ${t(SEASONS[save.season])} · ${t(KINDS[weather.kind].name)}` + (save.trust ? ` · ${t(['Trust', 'ਭਰੋਸਾ'])} ${save.trust}` : ''), save.money); },
  /** Fiducia del pind, da 0 a 100: apre la strada da sarpanch. */
  trust(n) { save.trust = bump(save.trust, n); g.refreshStats(); ui.toast(t(n < 0 ? ['The pind trusts you less', 'ਪਿੰਡ ਦਾ ਭਰੋਸਾ ਘਟਿਆ'] : ['The pind trusts you more', 'ਪਿੰਡ ਦਾ ਭਰੋਸਾ ਵਧਿਆ']) + ` (${n < 0 ? '' : '+'}${n})`); },
  /** Sposta un abitante per una scena; senza coordinate torna al suo posto. */
  place(id, x, z, a) { const n = g.npc[id]; n.home ??= [n.pos.x, n.pos.z, n.root.rotation.y]; [x, z, a] = x == null ? n.home : [x, z, a]; n.pos.set(x, 0, z); n.root.rotation.y = a; },
  quiet: text => ui.fade(t(text), null, 3200),
  setSeason(s) { save.season = s; crops.season = s; crops.dirty = true; canopy.set(...CANOPY[s]); weather.setSeason(s); sky.uLodge.value = 0; g.refreshStats(); return applyMood(s); },
  async sleepTo(s, text) { await ui.fade(t(text), async () => { await g.setSeason(s); save.clock = 6; save.day++; if (s === 0) g.health = 1, g.farm.flat.fill(0); g.tracks.clear(); if (s === 1) g.farm.clear('water'), g.farm.fillAll('water'); g.fieldChanged(); }, 2600); },
  setPump(v) { g.pump = v; village.setPump(v); },
  carryLassi(v) { g.carrying = v; player.holdArm(v); g.lassi = 1; glass.visible = v; ui.spill(v ? 1 : null); },
  async dance() { const p = PLACES.shamiana; player.pos.set(p.x, 0, p.z + 2.2); player.root.rotation.y = 0; yaw = Math.PI; pitch = 0.12; vel = 0; mode = 'dance'; showBody(true); player.play('bhangra'); let n = 0; const k = await ui.dance(() => audio.beat, hit => { if (hit) audio.ui('good'); n++; const s = ['bhangra', 'bhangra_b', 'bhangra_c', 'bhangra_d', 'bhangra_e'].filter(x => x in clipsKnown); player.play(s[(n >> 1) % s.length], 0.3); }); mode = 'walk'; player.play(null); showBody(!firstPerson); return k; },
  loadTrolley(v = g.grain) { g.grain = v; if (g.tractor.grain) g.tractor.grain.visible = v || estate.loaded(); },   // the quest's grain, or a bought field's load
  rani(mode) { g.cow.mode = mode; const p = mode === 'field' ? (save.rani ??= strayField(g.spots.shed)) : mode === 'home' ? g.spots.shed : null; if (p) { g.cow.pos.set(p.x, 0, p.z); g.cow.obj.rotation.y = mode === 'home' ? g.spots.shedAngle : 1; } rope.visible = mode === 'lead'; },
};
let lamps, particles, khalaView, weather, crowd, estate, wedding, ground, canopy, crops, forest, village, player, quests, glass, rope, mirrorGlass = null, mode = 'walk';
let mood = null;
const GREY = new THREE.Color(0.34, 0.36, 0.39), FOG_W = new THREE.Color(0.38, 0.4, 0.42), DUST = new THREE.Color(0.62, 0.45, 0.27), NIGHT = new THREE.Color(0.045, 0.055, 0.09), tmpC = new THREE.Color();
const TWI = new THREE.Color(0.3, 0.17, 0.12), TWI_ENV = new THREE.Color(0.15, 0.1, 0.13), HAZE_LOW = new THREE.Color(0.86, 0.6, 0.42), HAZE_HIGH = new THREE.Color(0.5, 0.58, 0.68), MOON = new THREE.Color(0.62, 0.7, 0.9), MIE = new THREE.Color(0.451084, 0.681483, 1), MIE_DUST = new THREE.Color(1, 0.55, 0.22), ALB_DUST = new THREE.Color(0.95, 0.62, 0.36), WHITE = new THREE.Color(1, 1, 1);
const fx = { exposure: 1, sat: 1, contrast: 1, lift: new THREE.Color(), gain: new THREE.Color(1, 1, 1), density: 0.01, fog: 0, sunColor: new THREE.Color() };
const ss = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;
/** Fonde stagione, meteo e sera in luce, nebbia, cielo e color grading. */
function atmosphere(w) {
  g.evening = Math.max(wedding?.dusk ?? 0, darkness(save.clock) * 0.8); const el = sunAt(w);
  const m = mood, e = g.evening, fl = weather.flash;
  const day = lerp(1, 0.62, w.cloud) * lerp(1, 0.09, e);
  scene.environmentIntensity = m.env * lerp(1, 0.62, w.cloud) * lerp(1, 0.6, ss(el, -2, 10)) * lerp(1, 1.2, ss(el, 10, 25)) + fl * 0.8;   // di giorno il cielo riempie le ombre: leggibili, non nere, ma il kurta in ombra non resta bianco pieno
  scene.backgroundIntensity = 0.3 * lerp(1, 0.55, w.rain) * (1 + 1.3 * (1 - ss(el, 1, 14)));   // col sole basso Preetham è scuro: senza questo l'ora d'oro aveva un cielo marrone
  SKY.over.value.copy(scene.fog.color).multiplyScalar(0.95 / scene.backgroundIntensity); SKY.overK.value = 0.6 * ss(w.cloud, 0.45, 1);   // il cielo visto: Preetham è tarato per un'esposizione metà della nostra e attorno al sole sbiancava mezzo quadro; la luce del cielo (PMREM) resta piena
  // Cielo: foschia e polvere nella diffusione di Mie, nuvole dal meteo, il disco del sole sparisce nell'andhi.
  sky3.cloudCoverage.value = 0.22 + 0.78 * w.cloud; sky3.cloudDensity.value = 0.3 + 0.6 * w.cloud + 0.1 * w.rain; sky3.cloudSpeed.value = 0.00002 * (0.5 + 2 * w.wind);
  sky3.mieCoefficient.value = 0.005 + 0.012 * w.fog + 0.05 * w.dust; sky3.rayleigh.value = 1 - 0.4 * w.cloud - 0.5 * w.dust;
  sky3.mieColor.value.copy(MIE).lerp(MIE_DUST, w.dust); sky3.mieAlbedo.value.copy(WHITE).lerp(ALB_DUST, w.dust); sky3.showSunDisc.value = 1 - Math.max(w.dust, w.fog * 0.8);
  SKY.night.value.setRGB(0.05, 0.065, 0.11).lerp(TWI_ENV, (1 - ss(el, 1, 12)) * (1 - ss(-el, 6, 16)));   // il cielo di Preetham di notte è nero: luce blu di luna; dall'ora d'oro al crepuscolo un riempimento caldo-viola, se no al tramonto tutto è una sagoma
  SKY.gain.value = (1 + 1.7 * (1 - ss(el, 0, 30))) * lerp(1, 0.4, w.cloud);   // occhio che si adatta: il cielo di Preetham vicino all'alba è molto più scuro   // il cielo di Preetham di notte è nero: un filo di luce blu
  scene.fog.color.copy(HAZE_HIGH).lerp(HAZE_LOW, ss(-el, -25, -2)).multiplyScalar(0.9).lerp(GREY, w.cloud * 0.7).lerp(FOG_W, w.fog * 0.8 * (1 - w.dust)).lerp(DUST, w.dust * 0.85).lerp(TWI, (1 - ss(el, -4, 0.5)) * (1 - ss(-el, 6, 16)) * 0.8).lerp(NIGHT, Math.max(ss(-el, 6, 16), ss(e, 0.42, 0.8)) * 0.94);
  scene.fog.density = m.fog + w.fog * w.fog * 0.024 + w.rain * 0.006 + w.dust * 0.012;
  FOG.density.value = fx.fog = scene.fog.density * 1.25; FOG.height.value = lerp(lerp(80, 6, w.fog), 25, w.dust);
  HZ.top.value = 0.1 + scene.fog.density * 32; HZ.cloud.value = w.cloud; HZ.flash.value = fl; HZ.flashDir.value.copy(weather.flashDir); const twi = 1 - ss(el, -4, 0.5), deep = ss(-el, 6, 16); HZ.dusk.value = Math.max(ss(e, 0.42, 0.8), twi) * 0.985; HZ.deep.value = deep;
  sky.uLamp.value = Math.max(sky.uLamp.value, e);
  fx.exposure = m.exp * lerp(1, 1.04, w.cloud) * lerp(1, 1.9, e); fx.sat = m.sat * lerp(1, 0.86, Math.max(w.cloud * 0.6, w.fog)); fx.contrast = m.con; fx.lift.setRGB(...m.lift); fx.gain.setRGB(...m.gain).lerp(tmpC.setRGB(0.96, 0.99, 1.05), w.cloud * 0.6); fx.density = 0.0045 + w.fog * 0.016 + w.dust * 0.01 + m.fog * 0.8;   // esposizione di sera: occhio adattato al buio, una notte da buona foto e non nera
  fx.sunColor.copy(sun.color).multiplyScalar(sun.intensity * (el > -1 ? 0.55 : 0.08));   // al chiaro di luna i raggi nell'aria quasi spariscono
  relight();
  return day;
}
/** Sole vero per ora e stagione (sky.js); sotto l'orizzonte la stessa luce diventa la luna, senza una seconda mappa d'ombre. */
function sunAt(w) {
  const el = elevation(save.clock, save.season), s = sunDir(save.clock, save.season), mo = moonDir(save.clock, save.season), m = mood;
  sky3.sunPosition.value.set(...s); HZ.moon.value.set(...mo);
  if (el > -1) {   // giorno: colore di corpo nero dall'altezza, più debole vicino all'orizzonte
    sun.position.set(s[0], Math.max(s[1], 0.03), s[2]); sun.color.setRGB(...kelvin(sunKelvin(el)));
    sun.intensity = m.sun * ss(el, -1, 2) * (0.7 + 0.3 * ss(el, 3, 25)) * lerp(1.7, 1, ss(el, 3, 20)) * (1 - 0.88 * w.cloud) * (1 - 0.55 * w.fog) * (1 - 0.6 * w.dust) * lerp(1, 0.86, ss(el, 8, 25));   // sole alto un po' più morbido (foschia d'inverno); alba e tramonto uguali
  } else {
    sun.position.set(...mo); sun.color.copy(MOON);
    sun.intensity = 0.65 * (1 - ss(el, -4, -1)) * ss(Math.asin(mo[1]) * 57.3, 0, 10) * (1 - 0.8 * w.cloud) * (1 - 0.5 * w.fog);
  }
  // ora d'oro: a 2500 K il sole ha un terzo della luminanza di mezzogiorno, il rinforzo tiene il tramonto caldo e non una sagoma
  sun.shadow.normalBias = 0.06 + 0.08 * (1 - ss(el, 5, 25));   // sole radente: meno acne
  sun.updateMatrixWorld(); return el;
}
/** Passa il tempo solo mentre si gioca, non durante i dialoghi. */
let shown = '';
function passTime(dt) {
  if (ui.talking || quests.busy) return; const was = save.clock; if (advance(save, dt)) g.persist();
  const m = moment(was, save.clock); if (m) ui.toast(t(m), 4500); if (shown !== hhmm(save.clock)) { shown = hhmm(save.clock); g.refreshStats(); }
}
async function applyMood(i) {
  mood = MOODS[i]; clockSeason(i); envAt.cloud = -1;
  ground.uniforms.uGreen.value = mood.green; ground.uniforms.uDry.value = mood.dry;
}

/* ---- Animali ---- */
function leadCow(dt) {
  const c = g.cow, p = player.pos, f = Math.sin(c.obj.rotation.y), k = Math.cos(c.obj.rotation.y), head = { x: c.pos.x + f * 1.25, z: c.pos.z + k * 1.25 }, d = Math.hypot(p.x - head.x, p.z - head.z) || 1e-6, x0 = c.pos.x, z0 = c.pos.z;
  if (d > ROPE + 3) { const e = Math.hypot(p.x - c.pos.x, p.z - c.pos.z); c.pos.set(p.x - (p.x - c.pos.x) / e * (ROPE + 1), c.pos.y, p.z - (p.z - c.pos.z) / e * (ROPE + 1)); return; }   // loaded far apart: she is already at your side
  let v = 0;
  if (c.stubborn > 0 && d > ROPE * 0.6) { v = Math.min(2.6, (d - ROPE * 0.5) * 1.3); c.pos.x += (p.x - head.x) / d * v * dt; c.pos.z += (p.z - head.z) / d * v * dt; c.actor.face(p.x, p.z, Math.min(1, dt * 2.5)); }
  if (c.stubborn > 0) { const q = leash(p, { x: c.pos.x + f * 1.25, z: c.pos.z + k * 1.25 }); c.pos.x = q.x - f * 1.25; c.pos.z = q.z - k * 1.25; collide(c.pos, 0.6, 0, c.body.ref); }   // taut rope pulls her along
  const b = leash({ x: c.pos.x + f * 1.25, z: c.pos.z + k * 1.25 }, p); p.x = b.x; p.z = b.z;   // if she won't or can't follow, the rope holds you back
  const moved = Math.hypot(c.pos.x - x0, c.pos.z - z0); v = moved / Math.max(dt, 1e-3);
  if (c.stubborn > 0) { c.stubborn -= moved; if (c.stubborn <= 0) { audio.moo(); ui.toast(t(['Rani won’t budge. Go close and coax her (E)', 'ਰਾਣੀ ਅੜ ਗਈ। ਕੋਲ ਜਾ ਕੇ ਮਨਾ (E)'])); } }
  c.actor.play(v > 0.1 ? 'walk' : 'idle'); if (c.actor.anim.walk) c.actor.anim.walk.timeScale = Math.max(0.6, v / 0.95);
}
/** Rope from the right fist to Rani's halter, drawn after the pose of this frame. */
function drawRope() {
  const c = g.cow, a = inFist(fist('r'), 0), h = { x: c.pos.x + Math.sin(c.obj.rotation.y) * 1.25, y: 1.1, z: c.pos.z + Math.cos(c.obj.rotation.y) * 1.25 }, arr = rope.geometry.attributes.position;
  ropePoints({ x: a.x, y: a.y, z: a.z }, h, ROPE, 12).forEach((q, i) => arr.setXYZ(i, q.x, q.y, q.z)); arr.needsUpdate = true;
}

/* ---- Interazioni (E) ---- */
const dist = p => Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
/** No wall between the player and p (chest high): animals on the far side of a wall are not patted through it. */
const seeFrom = new THREE.Vector3(), seeDir = new THREE.Vector3(), sees = p => { const d = dist(p); if (d < 0.6) return true; seeFrom.set(player.pos.x, player.pos.y + 1.2, player.pos.z); seeDir.set(p.x - player.pos.x, 0, p.z - player.pos.z).normalize(); return clearDistance(seeFrom, seeDir, d) >= d - 0.5; };
let lent = null;                                                   // mezzo in prestito che si sta guidando (borrow.js)
const onBike = () => mode === 'ride', vehicle = () => onBike() ? g.bike : lent ?? g.tractor;
/** Chiacchiera con chiunque: la memoria delle scene sentite sta nel salvataggio. */
async function chatter(p) {
  await ui.chat(chat(p, { hour: save.clock, day: save.day, season: save.season, weather: weather.kind, trust: save.trust, money: save.money, girl: who === 'f', job: save.job, sewa: save.sewa, wed: save.wed, gatka: save.gatka, sp: save.sp, fields: Object.keys(save.land ?? {}).length, place: dist(PLACES.sath) < 12 ? 'sath' : '' }, save.chat ??= {})); g.persist();
}
const folk = () => [...crowd.list, ...(g.langar ? [...g.langar.eaters, g.langar.cook, g.langar.door] : []), ...(g.gatka?.list ?? [])];
const someone = () => { const l = folk(), n = nearest(l, n => n.pos); n.who ??= persona(l.indexOf(n), n.kind ?? 'sevadar'); return n; };
const talk = id => ({ at: () => g.npc[id].pos, r: 2.4, label: () => t(['Talk to ', '']) + t(NAMES[id]) + t(['', ' ਨਾਲ ਗੱਲ ਕਰੋ']), act: () => { player.face(g.npc[id].pos.x, g.npc[id].pos.z); if (!quests.emit(id)) { const l = CHATTER[id]; if (Math.random() < 0.25) ui.say([l[Math.floor(Math.random() * l.length)]]); else chatter({ type: id, name: NAMES[id] }); } } });
const night = () => save.clock > 19.5 || save.clock < 5;
/* ---- Lavori pagati ---- */
const JOBS = { milk: { model: 'milk_can', ch: ['Milk round', 'ਦੁੱਧ ਦਾ ਗੇੜਾ'], title: ['Take the milk to the door', 'ਦੁੱਧ ਦਰਵਾਜ਼ੇ ’ਤੇ ਪਹੁੰਚਾ'], act: ['Leave the milk', 'ਦੁੱਧ ਫੜਾਓ'] }, parcel: { model: 'mithai_box', ch: ['Delivery', 'ਸਮਾਨ ਪਹੁੰਚਾਉਣਾ'], title: ['Take the box from the shop', 'ਦੁਕਾਨ ਦਾ ਡੱਬਾ ਪਹੁੰਚਾ'], act: ['Hand over the box', 'ਡੱਬਾ ਫੜਾਓ'] } };
const goal = () => g.gatka?.on ? null : jobStop(save.job) ?? (quests.busy ? null : quests.step.at(g)), idleHands = () => !save.job && !g.langar?.serving && !held && !g.carrying && !g.leading;
function startJob(j) { save.job = j; audio.ui('good'); ui.toast(t(['Destination marked on the map (M)', 'ਥਾਂ ਨਕਸ਼ੇ ’ਤੇ ਲੱਗ ਗਈ (M)'])); nav = { mission: true }; navT = 0; g.persist(); }
function handOver() {
  const j = save.job, d = deliver(j); g.hold(1.1, clip('namaste', 'idle'), 0.3); save.money += d.money; audio.ui('good');
  ui.toast(`+₹${d.money} · ` + t(!d.over ? ['Next door!', 'ਅਗਲਾ ਘਰ!'] : d.inTime ? ['On time, with a tip. Well done.', 'ਵੇਲੇ ਸਿਰ, ਨਾਲ ਬਖ਼ਸ਼ੀਸ਼। ਸ਼ਾਬਾਸ਼।'] : ['A bit late, but delivered.', 'ਥੋੜ੍ਹਾ ਲੇਟ, ਪਰ ਪਹੁੰਚ ਗਿਆ।']));
  if (d.over) { save.jobsDone = (save.jobsDone | 0) + 1; save.job = null; nav = path = null; quests.show(); } else { nav = { mission: true }; navT = 0; } g.refreshStats(); g.persist();
}
const CANS = { x: 66.7, z: 43.2 };
let jobT = 0;
/** Tempo rimasto nel riquadro della missione e oggetto nella mano destra. */
function working(dt) {
  const j = save.job, name = j && JOBS[j.kind].model; for (const k in JOBS) { const o = kit[JOBS[k].model]; if (o) o.visible = false; }
  if (!j || g.gatka.on) return; if (!ui.talking && !quests.busy) j.left = Math.max(0, j.left - dt);
  if ((jobT -= dt) < 0) { jobT = 0.5; const s = Math.ceil(j.left); ui.progress(null); ui.quest(t(JOBS[j.kind].ch), t(JOBS[j.kind].title), `${j.n + 1}/${j.stops.length} · ₹${j.pay} · ` + (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : t(['late', 'ਲੇਟ']))); }
  if (mode !== 'walk' || held || !hand || g.tool) return;
  const o = kit[name] ??= (() => { const o = spawn(name); o.userData.h = new THREE.Box3().setFromObject(o).max.y; scene.add(o); return o; })(); o.visible = true; o.position.copy(inFist(fist('r'), 0.012)); o.position.y -= o.userData.h - 0.02; o.rotation.y = player.root.rotation.y;
}
const interactions = [
  { at: () => CANS, r: 1.8, label: ['Start the milk round (₹60 a door)', 'ਦੁੱਧ ਦਾ ਗੇੜਾ ਸ਼ੁਰੂ ਕਰੋ (₹60 ਪ੍ਰਤੀ ਘਰ)'], when: () => idleHands() && save.clock > 4 && save.clock < 11 && save.milked !== save.day && quests.step.on !== 'rani', act() { save.milked = save.day; startJob(milkRound()); } },
  { at: () => toWorld(PLACES.shop, -2.2, 2.8), r: 1.5, label: ['Take a delivery for the shop', 'ਦੁਕਾਨ ਦਾ ਸਮਾਨ ਪਹੁੰਚਾਓ'], when: () => idleHands() && save.clock > 7 && save.clock < 19 && quests.step.on !== 'mithai', act: () => startJob(parcel(toWorld(PLACES.shop, -2.2, 2.8))) },
  { at: () => jobStop(save.job), label: () => t(JOBS[save.job.kind].act), when: () => save.job && dist(jobStop(save.job)) < jobStop(save.job).r, get r() { return jobStop(save.job).r; }, act: handOver },
  talk('bebe'), talk('bapu'), talk('yaar'), talk('arhtiya'), talk('taya'), talk('chacha'), talk('bibi'),
  { at: () => g.spots.mirror, r: 1.7, label: who === 'f' ? ['Get ready', 'ਤਿਆਰ ਹੋਵੋ'] : ['Tie your dastar', 'ਦਸਤਾਰ ਸਜਾਓ'], act: mirror },
  { at: () => g.spots.almirah, r: 1.4, label: ['Change clothes', 'ਕੱਪੜੇ ਬਦਲੋ'], act: wardrobe },
  { at: () => CLOTH_SHOP(), r: 1.6, label: ['Clothes shop: winter wear', 'ਕੱਪੜਿਆਂ ਦੀ ਹੱਟੀ: ਸਿਆਲ ਦੇ ਕੱਪੜੇ'], when: () => save.clock > 7 && save.clock < 20, act: clothShop },
  { at: () => g.spots.starter, r: 1.7, press: 1.2, label: () => g.pump ? t(['Switch the motor off', 'ਮੋਟਰ ਬੰਦ ਕਰੋ']) : t(['Start the motor', 'ਮੋਟਰ ਚਲਾਓ']), act() { audio.click(); if (quests.emit('starter')) return; if (g.outage > 0) return ui.toast(t(['Batti nahi haigi. No power.', 'ਬੱਤੀ ਨਹੀਂ ਹੈਗੀ।'])); if (quests.step.filling) return ui.toast(t(['Wait, the field isn’t full yet.', 'ਰੁਕ, ਖੇਤ ਹਾਲੇ ਭਰਿਆ ਨਹੀਂ।'])); g.setPump(!g.pump); } },
  { at: () => g.spots.tank, r: 2.6, label: ['Bathe at the motor', 'ਮੋਟਰ ’ਤੇ ਨਹਾਓ'], act: bathe },
  { at: () => g.spots.bed, r: 1.8, label: ['Sleep on the manji', 'ਮੰਜੀ ’ਤੇ ਸੌਂਵੋ'], when: () => quests.wants('sleep') && !night(), act: () => quests.emit('sleep') },
  { at: () => g.spots.bed, r: 1.8, label: ['Sleep until dawn', 'ਸਵੇਰ ਤੱਕ ਸੌਂਵੋ'], when: night, act: () => ui.fade(t(['The crickets sing you to sleep.', 'ਬੀਂਡਿਆਂ ਦੀ ਲੋਰੀ ’ਚ ਨੀਂਦ ਆ ਗਈ।']), () => { if (save.clock > 12) save.day++; save.clock = 5.6; g.refreshStats(); g.persist(); }, 2400) },
  { at: () => g.spots.gurdwara, r: 3, label: ['Matha tek (pay respects)', 'ਮੱਥਾ ਟੇਕੋ'], act: async () => { if (!quests.emit('gurdwara')) await ui.fade(t(['You bow before the palki and sit a while with the sangat.', 'ਪਾਲਕੀ ਅੱਗੇ ਮੱਥਾ ਟੇਕਿਆ ਤੇ ਕੁਝ ਚਿਰ ਸੰਗਤ ’ਚ ਬੈਠੇ।']), null, 2200); } },
  { at: () => g.spots.shop, r: 2.2, label: ['Buy a pinni (₹20)', 'ਪਿੰਨੀ ਲਓ (₹20)'], act() { if (save.money < 20) return ui.toast(t(['No money, no pinni.', 'ਪੈਸੇ ਨਹੀਂ, ਪਿੰਨੀ ਨਹੀਂ।'])); save.money -= 20; g.refreshStats(); audio.ui('good'); ui.toast([t(['Desi ghee. Worth every rupee.', 'ਦੇਸੀ ਘਿਓ। ਪੈਸੇ ਵਸੂਲ।']), t(['One pinni and all worries are gone.', 'ਇੱਕ ਪਿੰਨੀ ਤੇ ਸਭ ਫ਼ਿਕਰ ਖ਼ਤਮ।']), t(['Shopkeeper: “No credit today, brother.”', 'ਦੁਕਾਨਦਾਰ: “ਅੱਜ ਉਧਾਰ ਬੰਦ ਹੈ ਵੀਰੇ।”'])][Math.floor(Math.random() * 3)]); } },
  { at: () => g.spots.mistri, r: 2, label: ['Improve the Bhangal house', 'ਭੰਗਲਾਂ ਦੀ ਕੋਠੀ ਵਧਾਓ'], act: () => estate.build() },
  ...plots.map(p => ({ at: () => p.board, r: 2.6, label: () => estate.label(p), act: () => estate.visit(p) })),
  { at: () => g.spots.gate, r: 2, label: ['Hire hands for your fields', 'ਖੇਤਾਂ ਲਈ ਕਾਮੇ ਰੱਖੋ'], when: () => estate.mine().length > 0, act: () => estate.hire() },
  { at: () => g.tractor.tools.trolley.obj.position, r: 3, label: () => estate.sellLabel(), when: () => estate.canSell(), act: () => estate.sell() },
  ...Object.entries(MANDIS).map(([k, m]) => ({ at: () => m.board, r: 2.6, label: ['Read today’s mandi rates', 'ਅੱਜ ਦੇ ਮੰਡੀ ਭਾਅ ਪੜ੍ਹੋ'], act: () => estate.readRates(k) })),
  ...['shagun', 'mithai', 'dance', 'groom'].map(id => ({ at: () => wedding.spot(id), r: id === 'groom' ? 3 : 2.6, label: () => wedding.label(id), when: () => quests.step.on === id, act: () => quests.emit(id) })),
  { at: () => g.cow.pos, r: 2.8, label: () => g.cow.mode === 'lead' ? t(['Chal Rani! (coax her)', 'ਚੱਲ ਰਾਣੀ!']) : g.cow.mode === 'field' ? t(['Take Rani’s rope', 'ਰਾਣੀ ਦਾ ਰੱਸਾ ਫੜੋ']) : t(['Pat Rani', 'ਰਾਣੀ ਨੂੰ ਪਲੋਸੋ']), when: () => !g.pet.busy && (g.cow.mode !== 'lead' || g.cow.stubborn <= 0) && sees(g.cow.pos), act() { if (quests.emit('rani')) return; if (g.cow.mode === 'lead') { g.cow.stubborn = 16 + Math.random() * 22; ui.toast(t(['Chal meri Rani, chal!', 'ਚੱਲ ਮੇਰੀ ਰਾਣੀ, ਚੱਲ!'])); } else if (!held && !g.carrying) g.pet.start(g.cow, gesture); } },
  { at: () => g.tractor.pos, r: 2.9, label: ['Climb on the tractor', 'ਟਰੈਕਟਰ ’ਤੇ ਚੜ੍ਹੋ'], when: () => !g.carrying && !g.leading, act: mount },
  { at: () => g.explore.ladder ?? { x: 1e4, z: 0 }, r: 1.4, label: ['Climb up', 'ਉੱਪਰ ਚੜ੍ਹੋ'], when: () => player.pos.y < 1, act() { player.pos.set(g.explore.top.x, 2.62, g.explore.top.z); vel = 0; snap = true; } },
  { at: () => g.gatka.at(), r: 2.4, label: () => t(save.gatka ? ['Gatka display with the ustad', 'ਉਸਤਾਦ ਨਾਲ ਗਤਕਾ ਖੇਡੋ'] : ['Learn gatka', 'ਗਤਕਾ ਸਿੱਖੋ']), when: () => !g.gatka.on && idleHands() && !g.spar.on, act: () => g.gatka.start() },
  { at: () => g.spar.pos, r: 2.2, label: ['Friendly bout with the pehlwan', 'ਪਹਿਲਵਾਨ ਨਾਲ ਦੋਸਤਾਨਾ ਮੁਕਾਬਲਾ'], when: () => !g.spar.on && !g.spar.over && !held && !g.carrying, act: () => g.spar.start() },
  { at: () => { const m = nearest(manjis, p => ({ x: p[1], z: p[2] })); return { x: m[1], z: m[2], m }; }, r: 1.6, label: ['Sit on the manji', 'ਮੰਜੀ ’ਤੇ ਬੈਠੋ'], when: () => !g.carrying && !g.leading && !held, act() { const [, x, z, a] = this.at().m, p = player.pos, sx = Math.sin(a), sz = Math.cos(a), k = Math.sign((p.x - x) * sx + (p.z - z) * sz) || 1, l = THREE.MathUtils.clamp((p.x - x) * sz - (p.z - z) * sx, -0.55, 0.55); sitting = { x: p.x, z: p.z }; p.set(x + sx * k * 0.28 + sz * l, 0, z + sz * k * 0.28 - sx * l); player.root.rotation.y = stance = a + (k < 0 ? Math.PI : 0); vel = 0; player.play(clip('sit_down', 'sit'), 0.15); after(1.65, () => { if (sitting) player.play('sit', 0.25); }); } },
  { at: () => nearest(herd.list.filter(a => a !== g.cow && !a.air), a => a.pos).pos, r: 2, label: ['Stroke the animal', 'ਪਲੋਸੋ'], when: () => !held && !g.carrying && !g.pet.busy && sees(nearest(herd.list.filter(a => a !== g.cow && !a.air), a => a.pos).pos), act() { g.pet.start(nearest(herd.list.filter(a => a !== g.cow && !a.air), a => a.pos), gesture); } },
  { at: () => nearest(folk(), n => n.pos).pos, r: 1.8, label: () => { const n = someone().who.name; return t([`Talk to ${n[0]}`, `${n[1]} ਨਾਲ ਗੱਲ ਕਰੋ`]); }, when: () => !held && !g.carrying && !g.langar.serving && !g.gatka.on, act() { const n = someone(); gesture(n.pos.x, n.pos.z, 1.8, 'namaste'); chatter(n.who); } },
  { at: () => nearest(TEA, q => q.stand).stand, r: 1.1, label: () => { const q = nearest(TEA, q => q.stand); return q.price ? t([`Drink chaa (₹${q.price})`, `ਚਾਹ ਪੀਓ (₹${q.price})`]) : t(['Drink chaa', 'ਚਾਹ ਪੀਓ']); }, when: () => !held && !g.carrying && !g.leading && 'drink' in clipsKnown, act: () => drinkTea(nearest(TEA, q => q.stand)) },
  { at: () => g.bike.pos, r: 1.7, label: ['Ride the motorcycle', 'ਮੋਟਰਸਾਈਕਲ ’ਤੇ ਬੈਠੋ'], when: () => !g.carrying && !g.leading && !held, act: ride },
];
/** Tavolini con la chaa: x, z e verso di chi beve. Il bicchiere sta dove arriva la mano di pickup_table. */
const TEA = [];
function setTea(...list) {
  TEA.push(...list);
  for (const q of TEA) {
    const s = Math.sin(q.a), c = Math.cos(q.a); q.stand = { x: q.x, z: q.z };
    q.on = new THREE.Vector3(q.x + s * 0.48 - c * 0.33, 0.918, q.z + c * 0.48 + s * 0.33); const x = q.on.x + s * 0.06, z = q.on.z + c * 0.06; addBox(x, z, 0.54, 0.4, 0.92, q.a);
    for (let i = 0; i < 3; i++) { const o = spawn('crate'); o.position.set(x, i < 2 ? i * 0.305 : 0.915, z); o.rotation.set(i < 2 ? 0 : Math.PI, q.a, 0, 'YXZ'); scene.add(o); }
    q.cup = spawn('lassi_glass'); q.cup.position.copy(q.on); scene.add(q.cup);
  }
}
/** Prende il bicchiere, beve, lo rimette giù: tre clip che combaciano. */
function drinkTea(q) {
  if (save.money < q.price) return ui.toast(t(['No money, no chaa.', 'ਪੈਸੇ ਨਹੀਂ, ਚਾਹ ਨਹੀਂ।'])); save.money -= q.price; g.refreshStats();
  const k = 1.2, C = clipsKnown, a = C.pickup_table.duration / k, b = C.drink.duration / k, d = C.put_down.duration / k; player.pos.x = q.x; player.pos.z = q.z; player.root.rotation.y = stance = q.a; g.hold(a + b + d, 'pickup_table'); player.speed(k);
  after(C.pickup_table.marks.attach_r / k, () => { q.hand = true; }); after(a, () => { player.play('drink', 0.1); player.speed(k); }); after(a + b, () => { player.play('put_down', 0.1); player.speed(k); });
  after(a + b + C.put_down.marks.detach_r / k, () => { q.hand = false; q.cup.position.copy(q.on); q.cup.quaternion.identity(); }); after(a + b + d, () => { player.play(null, 0.25); ui.toast(t(['Strong and sweet. The day can start.', 'ਕੜਕ ਤੇ ਮਿੱਠੀ। ਹੁਣ ਦਿਨ ਸ਼ੁਰੂ।'])); g.persist(); });
}
let target = null;
const OUTFITS = who === 'f' ? [['outfit_suit', ['Punjabi suit', 'ਪੰਜਾਬੀ ਸੂਟ']], ['outfit_phulkari', ['Phulkari', 'ਫੁਲਕਾਰੀ']]] : [['outfit_kurta', ['Kurta pajama', 'ਕੁੜਤਾ ਪਜਾਮਾ']], ['outfit_waistcoat', ['Kurta and waistcoat', 'ਕੁੜਤਾ ਤੇ ਜਾਕਟ']], ['outfit_chadra', ['Kurta chadra', 'ਕੁੜਤਾ ਚਾਦਰਾ']], ['outfit_shirt', ['Shirt and jeans', 'ਕਮੀਜ਼ ਤੇ ਜੀਨਜ਼']]];
/** Vestiti della almirah: quelli di casa più quelli comprati alla hatti. */
const outfits = () => [...OUTFITS, ...CLOTHES[who].filter(c => save.wardrobe?.includes(c.k)).map(c => [c.k, c.name])];
const wear = (o, c) => dress(player, outfits().some(([k]) => k === o) ? o : OUTFITS[0][0], c);
/** Hatti dei vestiti accanto alla dukaan: si prova davanti al banco, si paga, poi si indossa dalla almirah. */
const CLOTH_SHOP = () => toWorld(PLACES.shop, -3.4, 2.1), STALL = toWorld(PLACES.shop, -3.4, 1.1), outward = () => { const a = CLOTH_SHOP(); return Math.atan2(a.x - STALL.x, a.z - STALL.z); };
async function clothShop() {
  g.dressing = true; mode = 'mirror'; showBody(true); const sp = CLOTH_SHOP(); player.pos.set(sp.x, floorAt(sp.x, sp.z), sp.z); player.root.rotation.y = stance = outward(); player.play('idle'); document.exitPointerLock?.();
  const cost = c => price(c, save.season), own = c => !!save.wardrobe?.includes(c.k);
  await ui.shop(CLOTHES[who], cost, own, k => dress(player, k), c => { const r = buy(save, c); g.refreshStats(); audio.ui(r === 'ok' ? 'good' : 'bad');
    return r === 'ok' ? ['Packed in newspaper and paid. It is waiting at your almirah.', 'ਅਖ਼ਬਾਰ ’ਚ ਲਪੇਟ ਕੇ ਪੈਸੇ ਦੇ ਦਿੱਤੇ। ਅਲਮਾਰੀ ’ਚ ਪਿਆ ਮਿਲੂ।'] : r === 'poor' ? ['Not enough money. Shopkeeper: “Come back after the harvest.”', 'ਪੈਸੇ ਪੂਰੇ ਨਹੀਂ। ਦੁਕਾਨਦਾਰ: “ਫ਼ਸਲ ਤੋਂ ਬਾਅਦ ਆਈਂ।”'] : ['Already yours.', 'ਪਹਿਲਾਂ ਹੀ ਤੁਹਾਡਾ।']; });
  wear(save.outfit, save.cloth); mode = 'walk'; g.dressing = false; showBody(!firstPerson); g.persist();
}
/** Colore della chunni sul capo (col completo punjabi; la phulkari copre già la testa). */
const drape = c => c && player.body.traverse(o => { if (o.isMesh && o.material.name === 'cloth_chunni') o.material.color.set(c); });
async function wardrobe() {
  g.dressing = true;
  mode = 'mirror'; showBody(true); const sp = g.spots.mirror; player.pos.set(sp.x, 0, sp.z); player.root.rotation.y = sp.face; player.play('idle'); document.exitPointerLock?.();
  Object.assign(save, await ui.wardrobe({ outfit: outfits().some(([k]) => k === save.outfit) ? save.outfit : OUTFITS[0][0], cloth: save.cloth }, outfits(), wear));
  if (who === 'f' && save.outfit !== 'outfit_phulkari') {
    save.chunni = (await ui.wardrobe({ outfit: 'chunni', cloth: save.chunni ?? '#c4517a' }, [['chunni', ['Chunni', 'ਚੁੰਨੀ']]], (o, c) => drape(c), ['Set your chunni', 'ਚੁੰਨੀ ਸੰਵਾਰੋ'])).cloth;
    if ('tie_dastar' in clipsKnown) { player.play('tie_dastar', 0.3); await new Promise(r => setTimeout(r, 2600)); player.play('idle', 0.5); }   // le mani sistemano il velo sul capo
  }
  mode = 'walk'; g.dressing = false; showBody(!firstPerson); audio.ui('good');
  if (!(who === 'f' && quests.emit('dastar'))) g.persist();
}
/*  Mentre leghi: la patka sotto e la dastar scelta che cresce giro per giro (k = passi riusciti). Tra i pugni una striscia
    di stoffa vera (ribbon.js): tesa davanti al petto nella pooni, poi attorno alla testa; mai sotto le spalle. */
let cloths = null;
const tie = { k: -1, r: null, mode: '', style: '', reveal: 0, want: 0 }, TIE_N = 24, hC = new THREE.Vector3();
async function tying(on, style, color, k = 0) {
  if (!('tie_dastar' in clipsKnown)) return;
  if (on) {
    if (k === 0) { setDastar(player, style, color, 'patka'); tie.style = style; tie.reveal = tie.want = 0; revealDastar(player, style, 0); tieMat(style); g.tying = true; player.play('pooni' in clipsKnown ? 'pooni' : 'tie_dastar', 0.3); }
    else { if (k === 1) player.play('tie_dastar', 0.3); tie.want = Math.min(1, (k - 1) / 3) * 0.86; }   // la baaj finisce il resto
    tie.k = k; return;
  }
  g.tying = false; tie.k = -1; tieCloth.visible = false; setDastar(player, style, color); const a = player.actions.tie_dastar; if (a && player.current === 'tie_dastar') { a.time = 6.8; await new Promise(r => setTimeout(r, 2200)); } player.play('idle', 0.4);   // annullato ancora alla pooni: niente chiusura del nodo
}
/** La striscia tra i pugni: creata prima del riscaldamento, così il suo materiale è già compilato. */
const tieCloth = (() => {
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(TIE_N * 6), 3)).setAttribute('normal', new THREE.BufferAttribute(new Float32Array(TIE_N * 6), 3)), idx = [];
  for (let i = 0; i < TIE_N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  const uv = new Float32Array(TIE_N * 4); for (let i = 0; i < TIE_N; i++) uv.set([i / 3, 0, i / 3, 1], i * 4);   // circa 3 riquadri di trama per metro
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const m = new THREE.Mesh(geo.setIndex(idx), new THREE.MeshPhysicalMaterial({ name: 'dastar_ribbon', roughness: 0.82, sheen: 0.35, sheenRoughness: 0.75, side: THREE.DoubleSide, map: new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1) }));   // una map fin dall'inizio: cambiarla dopo non ricompila
  m.frustumCulled = false; m.castShadow = true; m.visible = false; return m;
})();
/** Stessa stoffa della dastar che si sta legando: colore e trama copiati dal suo materiale, sheen dello stesso colore (bianco la schiariva in rosa). */
function tieMat(style) {
  let src = null; player.worn?.[style]?.traverse(o => { if (o.isMesh && /^dastar_/.test(o.material.name)) src = o.material; });
  const m = tieCloth.material; if (!src) return;
  m.color.copy(src.color); m.sheenColor.copy(src.color); m.roughness = src.roughness ?? 0.82;
  m.userData.white ??= m.map; m.map = src.map ?? m.userData.white;
}
function tieFrame(dt) {
  if (tie.k < 0 || mode !== 'mirror') return;
  const pooni = tie.k === 0 && player.current === 'pooni', want = pooni ? 'pooni' : 'wrap', a = inFist(fist('l'), 0).clone(), b = inFist(fist('r'), 0).clone();
  const h = player.b.head, rot = player.root.rotation.y; h.getWorldPosition(hC); hC.y += 0.08 * player.scale; hC.x += Math.sin(rot) * 0.02; hC.z += Math.cos(rot) * 0.02;
  if (tie.mode !== want) { tie.mode = want; tie.r = makeRibbon(TIE_N, pooni ? 0.78 : (style => /parna/.test(style) ? 0.5 : 0.62)(tie.style), a, b); }   // il parna è più corto
  tie.reveal += (tie.want - tie.reveal) * Math.min(1, dt * 2); revealDastar(player, tie.style, tie.reveal);
  const lay = 1 + tie.reveal * 0.35, head = { brow: 0.35 /* 4,5 cm sopra hC: sotto, davanti, c'è il viso */, c: hC, ax: [{ x: Math.cos(rot), y: 0, z: -Math.sin(rot) }, { x: 0, y: 1, z: 0 }, { x: Math.sin(rot), y: 0, z: Math.cos(rot) }], r: [0.088 * lay, 0.13, 0.105 * lay].map(x => x * player.scale) };
  if (!pooni) tie.r.len = THREE.MathUtils.clamp(a.distanceTo(b) * 1.3 + 0.12, 0.38, /parna/.test(tie.style) ? 0.5 : 0.62);   // tesa attorno alla testa, non pende sul viso
  const floor = Math.max(player.b.neck.getWorldPosition(v3).y - 0.3, pooni ? -9 : hC.y + 0.035 * player.scale);   // mai sotto le spalle (la dastar non tocca terra); sulla testa resta sopra la fronte, non sugli occhi
  for (let n = Math.min(3, Math.ceil(dt * 60)), s = dt / n; n-- > 0;) stepRibbon(tie.r, a, b, head, floor, s);
  const geo = tieCloth.geometry, ref = pooni ? camera.position : hC;
  stripVerts(tie.r, ref, pooni ? 0.11 : 0.09, geo.attributes.position.array); geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); tieCloth.visible = true;
}
/** Baaj: asticella appuntita nel pugno destro, figlia dell'osso della mano, solo durante l'ultimo passo. */
function baaj(on) {
  const h = player.bone(/^hand_r$/); if (!h) return;
  const o = kit.baaj ??= new THREE.Mesh(new THREE.ConeGeometry(0.0035, 0.25, 6).translate(0, 0.055, 0), new THREE.MeshStandardMaterial({ color: 0x9a9ea3, metalness: 0.8, roughness: 0.35 }));
  if (!on) { o.removeFromParent(); return; }
  const s = h.getWorldScale(v3).x, [fd, pn, k] = HOLD.r, d = new THREE.Vector3(...fd), n = new THREE.Vector3(...pn);   // offset come inFist, ma nello spazio dell'osso
  o.scale.setScalar(1 / s); o.position.copy(d).multiplyScalar(0.083 * player.scale / s).addScaledVector(n, 0.03 * player.scale / s);
  o.quaternion.setFromUnitVectors(UP, d.clone().cross(n).multiplyScalar(k).normalize()); h.add(o);
}
async function mirror() {
  if (who === 'f') return wardrobe();
  mode = 'mirror'; showBody(true); const sp = g.spots.mirror; player.pos.set(sp.x, 0, sp.z); player.root.rotation.y = sp.face + Math.PI; player.play('idle'); document.exitPointerLock?.(); mirrorGlass?.show(true);   // davanti allo specchio, non di spalle
  const r = await ui.tieDastar({ style: save.style, color: save.color }, (s, c) => setDastar(player, s, c), k => audio.ui(k), tying, baaj);
  mirrorGlass?.show(false); mode = 'walk'; showBody(!firstPerson); player.root.rotation.y = yaw = sp.face; snap = true;
  if (!r) return setDastar(player, save.style, save.color);   // annullato: resta la dastar di prima
  Object.assign(save, r); audio.ui("good"); if (!quests.emit('dastar')) g.persist();
}
/* ---- Bagno alla motor: si guada, si sta sotto il getto, schizzi, sapone, risciacquo; i vestiti si bagnano e asciugano ---- */
const bath = { act: null, actT: 0, soap: SPOTS.map(() => 0), wet: [0, 0], slosh: 0, under: false, dur: { splash: 1.1, soap: 6, rinse: 3 } }; let lather = null;
const kb = k => `<kbd style="padding:0 6px;margin-right:4px;border-radius:4px;background:#f3e6c8;color:#2a1c0c;font-weight:700">${k}</kbd>`;
/*  Lui si spoglia prima, come al tubewell: via la kurta (sopra il dastar, che non si tocca), poi pajama e jutti; piega tutto
    sul bordo e fa il bagno col kachhera. Uscendo (E) si asciuga, si riveste e i vestiti restano appena umidi. Lei entra col suit. */
// shortcut: bordi della vasca del modello tubewell (+z lungo, -x corto) misurati a mano; da rifare se cambia il modello.
const RIMS = [[0, 0.9, 0], [-1.38, 0, -Math.PI / 2]], RIM_Y = 0.22; let heap = null;
async function bathe() {
  if (mode === 'bath') return; mode = 'bath'; pressed.delete('KeyE'); showBody(true); const c = village.tankCenter; g.before = player.pos.clone(); lather ??= makeLather(scene);
  vel = 0; player.play(null); bath.act = null; bath.phase = null;
  if (who !== 'f' && bare(player, false)) {   // il corpo c'è: si spoglia sul bordo più vicino
    const [x, z, yaw] = RIMS.map(r => [c.x + r[0], c.z + r[1], r[2]]).sort((u, v) => Math.hypot(u[0] - g.before.x, u[1] - g.before.z) - Math.hypot(v[0] - g.before.x, v[1] - g.before.z))[0];
    const rim = new THREE.Vector3(x, c.y + RIM_Y, z), out = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), at = rim.clone().addScaledVector(out, 0.5);
    at.y = floorAt(at.x, at.z); Object.assign(bath, { phase: 'undress', T: 0, rim, yaw, stand: at, step: 0 }); player.pos.copy(at); player.root.rotation.y = yaw + Math.PI;
    return;
  }
  enterTank();
}
function enterTank() {
  const c = village.tankCenter, i = village.motor.impact; bath.phase = 'in';
  player.pos.set(c.x, Math.max(0, c.y - 0.62), c.z); player.root.rotation.y = Math.atan2(i.x - c.x, i.z - c.z); audio.splash(); village.motor.ripple(c.x, c.z, 1);
  ui.toast(g.pump ? t(['Burrraah! Ice-cold, straight from the ground!', 'ਬੁਰਰਾਹ! ਠੰਢਾ ਠਾਰ ਪਾਣੀ!']) : t(['Ahh… sukoon.', 'ਆਹ… ਸਕੂਨ।']));
}
function leaveBath() {
  if (bath.stand && bath.phase === 'in') { Object.assign(bath, { phase: 'dress', T: 0, step: 0, act: null }); player.pos.copy(bath.stand); player.root.rotation.y = bath.yaw + Math.PI; village.motor.body = village.motor.cut = null; audio.bath(0); return; }
  mode = 'walk'; bath.act = null; bath.phase = null; bath.stand = null; showBody(!firstPerson); player.pos.copy(g.before); player.play('idle'); ui.drive(''); audio.bath(0); village.motor.body = village.motor.cut = null;
  ui.toast(bath.soap.some(x => x > 0.2) ? t(['Still soapy… but fresh as a morning field.', 'ਹਾਲੇ ਸਾਬਣ ਲੱਗਾ… ਪਰ ਤਾਜ਼ਾ-ਤਾਜ਼ਾ!']) : t(['Fresh as a morning field.', 'ਤਾਜ਼ਾ-ਤਾਜ਼ਾ!']));
}
const bathBones = () => bath.bones ??= Object.fromEntries(['upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r', 'spine_01', 'spine_03', 'head', 'calf_l', 'calf_r', 'pelvis'].map(n => [n, player.bone(new RegExp(`^${n}$`))]));
/** Spogliarsi e rivestirsi sul bordo: pose procedurali delle braccia (IK) sopra l'idle, con i capi che spariscono al momento giusto. */
function changeFrame(dt) {
  const B = bath, bn = bathBones(), T = B.T += dt, rot = player.root.rotation, up = new THREE.Vector3(0, 1, 0), fw = new THREE.Vector3(Math.sin(rot.y), 0, Math.cos(rot.y));
  player.locomote(0, 0, 0, 0, 0, dt); player.root.updateMatrixWorld(true);
  const side = bn.upperarm_l.getWorldPosition(new THREE.Vector3()).sub(bn.upperarm_r.getWorldPosition(new THREE.Vector3())).setY(0).normalize(), W = o => o.getWorldPosition(new THREE.Vector3());
  const pole = sg => W(sg > 0 ? bn.upperarm_l : bn.upperarm_r).addScaledVector(up, -0.5).addScaledVector(side, 0.35 * sg).addScaledVector(fw, -0.15);
  const arms = (tl, tr, k) => { reach(bn.upperarm_l, bn.lowerarm_l, bn.hand_l, tl, pole(1), k); reach(bn.upperarm_r, bn.lowerarm_r, bn.hand_r, tr, pole(-1), k); };
  const pair = (p, w = 0.1) => [p.clone().addScaledVector(side, w), p.clone().addScaledVector(side, -w)];
  const bend = d => { player.body.position.y -= 0.25 * d; turn(bn.spine_01, up.clone().cross(fw), 0.75 * d); };
  const once = (n, at) => T >= at && B.step < n && (B.step = n);
  const rustle = () => audio.hit(1800, 0.5, 0.06, 0.35);
  const toRim = (a, b) => { const x = THREE.MathUtils.smoothstep(T, a, a + 0.35) * (1 - THREE.MathUtils.smoothstep(T, b - 0.3, b)); bend(x * 0.8); arms(...pair(B.rim.clone().setY(B.rim.y + 0.08), 0.08), x); };
  if (B.phase === 'undress') {
    if (T < 1.4) {   // kurta: le mani prendono l'orlo e la sfilano verso l'alto, larghe attorno al dastar
      const a = T / 1.4, k = Math.min(1, a * 5, (1 - a) * 5), hip = W(bn.pelvis).addScaledVector(fw, 0.18), top = W(bn.head).addScaledVector(up, 0.32).addScaledVector(fw, 0.12);
      const p = hip.clone().lerp(top, THREE.MathUtils.smoothstep(a, 0.25, 0.75)); arms(...pair(p, 0.12 + 0.1 * Math.sin(Math.PI * a)), k);
      if (once(1, 0.35)) rustle(); if (once(2, 1.0)) { B.top = strip(player, false); bare(player, true); }
    } else if (T < 2.6) {   // pajama (o jeans, o chadra) e jutti: giù fino alle caviglie
      const a = (T - 1.4) / 1.2, d = Math.sin(Math.PI * a); bend(d); arms(...pair(W(bn.calf_l).lerp(W(bn.calf_r), 0.5).addScaledVector(fw, 0.2).addScaledVector(up, 0.1), 0.12), d);
      if (once(3, 1.9)) { rustle(); B.bottom = strip(player, true); }
    } else if (T < 3.0) { const k = Math.sin(Math.PI * (T - 2.6) / 0.4); arms(...pair(W(bn.spine_03).addScaledVector(fw, 0.3).addScaledVector(up, -0.15), 0.06 + 0.06 * Math.sin(T * 14)), k); }   // piega
    else if (T < 3.7) { toRim(3.0, 3.7); if (once(4, 3.35)) { (heap ??= clothPile(scene)).place(B.rim, B.yaw, B.rim.y - B.stand.y, B.top, B.bottom); heap.pile.visible = true; } }
    else enterTank();
  } else {
    B.wet = B.wet.map(x => Math.max(0, x - dt * 0.35));
    if (T < 1.6) {   // si asciuga con le mani: braccia, poi petto
      const sg = T < 0.8 ? 1 : -1, k = Math.min(1, T * 5, (1.6 - T) * 5), U = sg > 0 ? bn.upperarm_r : bn.upperarm_l, L = sg > 0 ? bn.lowerarm_r : bn.lowerarm_l, rub = 0.5 + 0.45 * Math.sin(T * 12);
      const tgt = W(U).lerp(W(L), rub).addScaledVector(fw, 0.06), chest = W(bn.spine_03).addScaledVector(fw, 0.2).addScaledVector(side, 0.08 * Math.sin(T * 10));
      if (sg > 0) arms(tgt, chest, k); else arms(chest, tgt, k);
    } else if (T < 2.6) { toRim(1.6, 2.6); if (once(1, 2.1)) { rustle(); heap.pile.visible = false; bare(player, false); wear(save.outfit, save.cloth); B.wet = B.wet.map(x => x * 0.3); } }   // i vestiti sopra la pelle bagnata: appena umidi
    else return leaveBath();
  }
  wetCloth(player, ...B.wet); if (lather) lather.update(player, B.soap);
  ui.drive(`<div style="font-size:13px">${B.phase === 'undress' ? t(['Taking off clothes…', 'ਕੱਪੜੇ ਲਾਹ ਰਹੇ ਹੋ…']) : t(['Drying off and dressing…', 'ਸੁਕਾ ਕੇ ਕੱਪੜੇ ਪਾ ਰਹੇ ਹੋ…'])}</div>`);
}
/** Ogni frame, dopo il mixer: fuori dall'acqua i vestiti asciugano; dentro, movimento, azioni e pose delle braccia. */
function bathFrame(dt, w) {
  const B = bath, M = village.motor, c = village.tankCenter, p = player.pos, rot = player.root.rotation, sun = 1 - darkness(save.clock);
  if (mode !== 'bath') {
    if (B.wet[0] + B.wet[1] > 0 || w.rain > 0.1) { B.wet = B.wet.map(x => dry(x, dt, sun, w.wind, w.rain)); wetCloth(player, ...B.wet); }
    if (B.soap.some(x => x > 0)) { B.soap = B.soap.map(x => Math.max(0, x - dt * 0.05)); lather.update(player, B.soap); }
    return;
  }
  if (B.phase === 'undress' || B.phase === 'dress') return changeFrame(dt);
  const busy = ui.talking || quests.busy, f = busy ? 0 : axis('KeyW', 'ArrowUp', 'KeyS', 'ArrowDown'), s = busy ? 0 : axis('KeyD', 'ArrowRight', 'KeyA', 'ArrowLeft'); let v = 0;
  if (!busy && pressed.has('KeyE')) return leaveBath();
  if ((f || s) && !B.act) {   // si guada piano, dentro le pareti della vasca
    const a = yaw + Math.atan2(-s, f); rot.y += Math.atan2(Math.sin(a - rot.y), Math.cos(a - rot.y)) * Math.min(1, dt * 6); v = 0.6;
    p.x = THREE.MathUtils.clamp(p.x + Math.sin(rot.y) * v * dt, c.x - 1, c.x + 1); p.z = THREE.MathUtils.clamp(p.z + Math.cos(rot.y) * v * dt, c.z - 0.5, c.z + 0.5);
    if ((B.slosh -= dt) < 0) { B.slosh = 0.55; audio.slosh(); M.ripple(p.x, p.z, 0.6); }
  }
  player.locomote(v, 0, 0, 0, 0, dt);
  if (!busy && !B.act) for (const [k, a] of [['KeyQ', 'splash'], ['KeyF', 'soap'], ['KeyR', 'rinse']]) if (pressed.has(k) || (a === 'splash' && keys.has(k))) { B.act = a; B.actT = 0; break; }
  const bn = bathBones();
  player.root.updateMatrixWorld(true);
  const hit = g.pump ? M.hit(p.x, p.z, 0.24) : null, under = !!hit && hit.y > c.y + 0.15;   // il getto batte sul corpo sopra l'acqua
  if (under && !B.under) { audio.splash(); M.ripple(p.x, p.z, 1); } B.under = under; B.lean = THREE.MathUtils.damp(B.lean ?? 0, under && !B.act ? 1 : 0, 3, dt);
  M.cut = under ? hit : null; M.body = { x: p.x, z: p.z, under };
  if (B.lean > 0.01) turn(bn.spine_01, new THREE.Vector3(Math.cos(rot.y), 0, -Math.sin(rot.y)), 0.38 * B.lean);   // ci si china nella dhaar: spalle e schiena sotto l'acqua
  B.wet[0] = 1; B.wet[1] = under ? Math.min(1, B.wet[1] + dt * 1.5) : dry(B.wet[1], dt, sun, w.wind, w.rain);
  const rinse = under ? 0.6 : 0.02; B.soap = B.soap.map(x => Math.max(0, x - dt * rinse));
  if (B.act) {
    const d = B.dur[B.act], T = B.actT, k = Math.min(1, T * 4, (d - T) * 4); B.actT += dt;
    const fw = new THREE.Vector3(Math.sin(rot.y), 0, Math.cos(rot.y)), up = new THREE.Vector3(0, 1, 0), side = bn.upperarm_l.getWorldPosition(new THREE.Vector3()).sub(bn.upperarm_r.getWorldPosition(new THREE.Vector3())).setY(0).normalize();
    const el = sgn => new THREE.Vector3().copy(sgn > 0 ? bn.upperarm_l.position : bn.upperarm_r.position).applyMatrix4((sgn > 0 ? bn.upperarm_l : bn.upperarm_r).parent.matrixWorld).addScaledVector(up, -0.5).addScaledVector(side, 0.35 * sgn).addScaledVector(fw, -0.15);
    const both = (tl, tr) => { reach(bn.upperarm_l, bn.lowerarm_l, bn.hand_l, tl, el(1), k); reach(bn.upperarm_r, bn.lowerarm_r, bn.hand_r, tr, el(-1), k); };
    const pour = (ph, to) => {   // dalle mani a coppa nell'acqua fino a `to`: ci si piega per raccoglierla
      const dip = ph < 0.35 ? ph / 0.35 : ph < 0.5 ? 1 : Math.max(0, 1 - (ph - 0.5) / 0.3); player.body.position.y -= 0.22 * dip * k; turn(bn.spine_01, up.clone().cross(fw), 0.55 * dip * k);
      const chest = bn.spine_03.getWorldPosition(new THREE.Vector3()), low = new THREE.Vector3(chest.x, c.y + 0.03, chest.z).addScaledVector(fw, 0.36), x = THREE.MathUtils.smootherstep(dip, 0, 1);
      both(to.clone().lerp(low, x).addScaledVector(side, 0.09), to.clone().lerp(low, x).addScaledVector(side, -0.09));
    };
    const hd = bn.head.getWorldPosition(new THREE.Vector3());
    if (B.act === 'splash' || B.act === 'rinse') {
      const cyc = B.act === 'splash' ? 1.1 : 1, ph = (T % cyc) / cyc, ph0 = (T - dt) % cyc / cyc, to = B.act === 'splash' ? hd.clone().addScaledVector(fw, 0.13).addScaledVector(up, -0.05) : hd.clone().addScaledVector(up, -0.2).addScaledVector(fw, -0.02);
      if (B.act === 'rinse' && under) { const o = Math.sin(T * 11) * 0.05; both(hd.clone().addScaledVector(up, -0.17).addScaledVector(side, 0.1 + o), hd.clone().addScaledVector(up, -0.17).addScaledVector(side, -0.1 - o)); B.soap = B.soap.map(x => Math.max(0, x - dt * 1.2)); }
      else {
        pour(ph, to);
        if (ph >= 0.4 && ph0 < 0.4) { audio.slosh(0.8); M.ripple(p.x + fw.x * 0.36, p.z + fw.z * 0.36, 0.8); }
        if (ph >= 0.82 && ph0 < 0.82) { audio.splash(); M.splash(to, B.act === 'splash' ? fw.clone().multiplyScalar(-0.3).add(up) : up.clone().multiplyScalar(0.3)); B.wet[1] = Math.min(1, B.wet[1] + 0.2); if (B.act === 'rinse') B.soap = B.soap.map(x => Math.max(0, x - 0.18)); }
      }
    } else {   // sapone: avambraccio sinistro, destro, poi collo e barba; la schiuma cresce dove strofinano le mani
      const seg = Math.min(2, T / 2 | 0), chest = bn.spine_03.getWorldPosition(new THREE.Vector3()), rub = 0.5 + 0.4 * Math.sin(T * 10);
      if (seg < 2) {
        const sg = seg ? -1 : 1, [U, L, Hn] = seg ? [bn.upperarm_r, bn.lowerarm_r, bn.hand_r] : [bn.upperarm_l, bn.lowerarm_l, bn.hand_l], [U2, L2, H2] = seg ? [bn.upperarm_l, bn.lowerarm_l, bn.hand_l] : [bn.upperarm_r, bn.lowerarm_r, bn.hand_r];
        reach(U, L, Hn, chest.clone().addScaledVector(fw, 0.3).addScaledVector(up, -0.12).addScaledVector(side, 0.04 * sg), el(sg), k);
        const a = L.getWorldPosition(new THREE.Vector3()), tip = Hn.getWorldPosition(new THREE.Vector3());
        reach(U2, L2, H2, a.lerp(tip, rub).addScaledVector(up, 0.05).addScaledVector(fw, 0.02), el(-sg), k);
        B.soap[seg] = Math.min(1, B.soap[seg] + dt * 0.6); B.soap[seg + 2] = Math.min(1, B.soap[seg + 2] + dt * 0.25);
      } else {
        const o = new THREE.Vector3(Math.cos(T * 9) * 0.025, Math.sin(T * 9) * 0.025, 0);
        both(hd.clone().addScaledVector(up, -0.14).addScaledVector(fw, 0.07).addScaledVector(side, 0.08).add(o), hd.clone().addScaledVector(up, -0.14).addScaledVector(fw, 0.07).addScaledVector(side, -0.08).sub(o));
        B.soap[4] = Math.min(1, B.soap[4] + dt * 0.5); B.soap[5] = Math.min(1, B.soap[5] + dt * 0.35);
      }
      if (Math.random() < dt * 3) audio.hit(5200, 1.2, 0.03, 0.12);   // sfrigolio della schiuma
    }
    if (B.actT >= d && !(B.act === 'splash' && keys.has('KeyQ'))) B.act = null; else if (B.actT >= d) B.actT = 0;
  }
  wetCloth(player, ...B.wet); lather.update(player, B.soap); audio.bath(1, under, g.pump ? 1 : 0);
  const soapy = B.soap.some(x => x > 0.15);
  ui.drive(`<div style="font-size:13px">${under ? t(['Under the jet', 'ਧਾਰ ਹੇਠਾਂ']) : g.pump ? t(['Walk under the jet', 'ਧਾਰ ਹੇਠਾਂ ਜਾਓ']) : t(['The motor is off', 'ਮੋਟਰ ਬੰਦ ਹੈ'])}${soapy ? ' · ' + t(['soapy', 'ਸਾਬਣ ਲੱਗਾ']) : ''}</div>${kb('WASD')}${t(['wade', 'ਤੁਰੋ'])}<br>${kb('Q')}${t(['splash water', 'ਛਿੱਟੇ ਮਾਰੋ'])}<br>${kb('F')}${t(['soap', 'ਸਾਬਣ ਲਾਓ'])}<br>${kb('R')}${t(['rinse', 'ਪਾਣੀ ਪਾਓ'])}<br>${kb('E')}${t(['step out', 'ਬਾਹਰ ਨਿਕਲੋ'])}`);
}
/** Cose da fare fra s secondi di gioco (contatti delle animazioni). */
const later = []; const after = (s, fn) => later.push({ s, fn });
const runLater = dt => { for (const x of later.splice(0)) (x.s -= dt) <= 0 ? x.fn() : later.push(x); };
/** Salita e discesa: la clip parte e finisce accanto al mezzo, con la radice ferma sul sedile. */
let boarding = false;
function board(name, done) { const c = clipsKnown[name]; if (!c) return done(); boarding = true; player.play(name, 0); player.speed(1.25); after(c.duration / 1.25, () => { player.speed(1); boarding = false; done(); }); }
function ride() { mode = 'ride'; g.bike.driven = true; board('mount_bike', () => player.play(clip('ride_bike', 'drive'), 0)); lookIdle = 9; ui.toast(t(['W/S ride, A/D steer, Space brake, H horn, N music, E get off', 'W/S ਚਲਾਓ, A/D ਮੋੜੋ, ਸਪੇਸ ਬ੍ਰੇਕ, H ਹਾਰਨ, N ਗਾਣਾ, E ਉੱਤਰੋ'])); }
/** Scende di lato, dove c'è posto. */
let lastRide = null;   // the vehicle you last got off: marked on the map
const myRide = () => { const v = lastRide ?? g.tractor; if (mode !== 'walk' || (v !== g.tractor && v !== g.bike && g.lend.deal?.ride !== v)) return null; return { x: v.pos.x, z: v.pos.z, name: v === g.tractor ? ['Your tractor', 'ਤੁਹਾਡਾ ਟਰੈਕਟਰ'] : v === g.bike ? ['Your motorcycle', 'ਤੁਹਾਡਾ ਮੋਟਰਸਾਈਕਲ'] : ['Borrowed vehicle', 'ਮੰਗੀ ਹੋਈ ਗੱਡੀ'] }; };
function stepOff(v, side, ahead = 0, turn = 0) { lastRide = v; mode = 'walk'; v.driven = false; ui.drive(''); const f = v.fwd; player.root.rotation.set(0, v.heading, 0); for (const k of [side, -side]) { player.pos.set(v.pos.x + f.z * k + f.x * ahead, 0, v.pos.z - f.x * k + f.z * ahead); const x = player.pos.x, z = player.pos.z; collide(player.pos, 0.32, 0, me); if (Math.hypot(player.pos.x - x, player.pos.z - z) < 0.6) break; } vel = 0; stance = player.root.rotation.y = v.heading + turn; player.play(null, turn ? 0 : 0.15); if (source === 'tractor' && v !== g.tractor) stereo(-1); }
function riding(dt) {
  const b = g.bike, busy = boarding || ui.talking || quests.busy; b.update(dt, busy ? { x: 0, y: 0, brake: true } : { x: axis('KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight'), y: axis('KeyW', 'ArrowUp', 'KeyS', 'ArrowDown'), brake: keys.has('Space') }, soilAt(b.pos));
  rut(b, [0.6, -0.5].map(o => [b.pos.clone().addScaledVector(b.fwd, o), 0.12]), TREAD.motorcycle[1]);
  if (b.hit) crash(b.hit, 160);
  (b.seat ?? b.obj).getWorldPosition(seatPos); seatRider(player, b.seat ?? b.obj, b.obj, SEAT_DROP); if (boarding && player.current?.startsWith('mount')) b.speed = 0;
  if (!busy) { if (pressed.has('KeyE')) { if (Math.abs(b.speed) > 1) ui.toast(t(['Stop first.', 'ਪਹਿਲਾਂ ਰੁਕੋ।'])); else { const o = b.obj.worldToLocal(seatPos.clone()); return board('dismount_bike', () => stepOff(b, 0.5, o.z + 0.06)); } } if (pressed.has('KeyH')) audio.horn('bike'); if (pressed.has('KeyN')) stereo(); }
  ui.drive(`<b>${Math.round(Math.abs(b.speed) * 3.6)}</b> km/h`);
}
/** Qualsiasi altro mezzo, in prestito o preso senza chiedere: stessa guida, maneggevolezza per tipo (borrow.js). */
function borrowRide(r) { lent = r; mode = 'borrow'; r.driven = true; r.soft = ground.softAt; board(r.H.mount && `mount_${r.H.mount}`, () => player.play(clip(r.H.clip, 'drive'), 0)); lookIdle = 9; ui.toast(t(r.help ?? ['W/S drive, A/D steer, Space brake, H horn, E get off', 'W/S ਚਲਾਓ, A/D ਮੋੜੋ, ਸਪੇਸ ਬ੍ਰੇਕ, H ਹਾਰਨ, E ਉੱਤਰੋ'])); }
function borrowing(dt) {
  const r = lent, H = r.H, busy = boarding || ui.talking || quests.busy; const inR = busy ? { x: 0, y: 0, brake: true } : { x: axis('KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight'), y: axis('KeyW', 'ArrowUp', 'KeyS', 'ArrowDown'), brake: keys.has('Space') }, slides = !H.two && !H.pedal && !H.big;
  if (slides && drifting(r, inR)) inR.brake = !(inR.hand = true);   // the handbrake slides the rear instead of stopping
  r.update(dt, inR, soilAt(r.pos)); if (slides) drift(r, dt, inR);
  if (r.kind !== 'horse') { const [w, a] = pressOf(r.kind), T = r.T, f = r.fwd; rut(r, (r.view.wheels.length ? r.view.wheels.map(({ w: o }) => o.getWorldPosition(new THREE.Vector3())) : [[T.f * 0.7, 1], [T.f * 0.7, -1], [-T.b * 0.7, 1], [-T.b * 0.7, -1]].map(([o, k]) => r.pos.clone().addScaledVector(f, o).add(new THREE.Vector3(f.z * k * T.hw * 0.8, 0, -f.x * k * T.hw * 0.8)))).map(p => [p, w]), a); }   // the horse treads like the herd (tread)
  if (r.hit) crash(r.hit, H.big ? 8000 : H.two ? 160 : 1200);
  r.seat.getWorldPosition(seatPos); seatRider(player, r.seat, r.obj, SEAT_DROP); if (boarding) r.speed = 0; else if (H.pedal) player.speed(Math.max(0.2, Math.abs(r.speed) / 3.5));
  if (!busy) { if (pressed.has('KeyE')) { if (Math.abs(r.speed) > 1) ui.toast(t(['Stop first.', 'ਪਹਿਲਾਂ ਰੁਕੋ।'])); else { const o = r.obj.worldToLocal(seatPos.clone()); return board(H.mount && `dismount_${H.mount}`, () => { stepOff(r, H.two ? 0.5 : r.T.hw + 0.5, o.z + 0.06); lent = null; g.lend.parked(r); }); } } if (pressed.has('KeyH')) r.horn ? r.horn() : audio.horn(r.kind, r.pos); if (pressed.has('KeyN') && !H.pedal) stereo(); }
  ui.drive(`<b>${Math.round(Math.abs(r.speed) * 3.6)}</b> km/h` + g.lend.hud(r));
}
/** Urto di un mezzo: spinge gli oggetti, crepa o abbatte i muretti, ammacca la carrozzeria. */
let crashT = 0;
function crash({ c, x, z, dx, dz, speed }, mass) {
  const o = c.ref; if (o?.thing) { o.hit(dx, dz, Math.min(speed * 1.3, 12) * o.k.m); return; }
  if (speed < 1.6 || time - crashT < 0.5) return; crashT = time; const v = vehicle();
  if (o?.wall) g.things.hitWall(o, x, z, dx, dz, speed * (mass > 500 ? 1.25 : 0.35)); else audio.hit(170, 0.8, 0.7, 0.35, 0, 'lowpass'); audio.hit(2100, 2, 0.25, 0.3);
  if (o?.person) { o.person.scold = 3; return; }
  dent(v.obj, new THREE.Vector3(x, v === g.bike ? 0.7 : 0.9, z), new THREE.Vector3(-dx, 0, -dz), Math.min(0.13, speed * 0.018)); g.damaged = true;
}
/** Le mani: colpisci, raccogli, lancia, accovacciati. */
const me = { me: true }; let held = null, crouch = false, act = 0, blow = null;
const clip = (...n) => n.find(k => k in clipsKnown);
/** L'oggetto segue i due palmi: parte da dov'era, poi resta fra le mani. */
function carryPose(o, dt, r) {
  const z = o.size ??= new THREE.Box3().setFromObject(o.obj).getSize(new THREE.Vector3()), fwd = Math.min(0.15, Math.sqrt(Math.max(0, z.x * z.x / 4 - 0.0625)));
  hA.copy(inFist(fist('l'), 0)); hB.copy(inFist(fist('r'), 0)).add(hA).multiplyScalar(0.5); hB.x += Math.sin(r) * fwd; hB.z += Math.cos(r) * fwd; hB.y = Math.max(player.pos.y, hB.y - Math.min(0.26, z.y * 0.55));
  o.rise = Math.min(1, o.rise + dt / 0.3); if (o.rise < 1) o.pos.lerp(hB, 1 - Math.pow(1 - o.rise, 2)); else o.pos.copy(hB); o.obj.rotation.y = r;
}
function hands(dt, busy) {
  act = Math.max(0, act - dt); const p = player.pos, r = player.root.rotation.y, fx = Math.sin(r), fz = Math.cos(r);
  if (held) carryPose(held, dt, r);
  if (busy || g.carrying || g.leading || sitting) return;
  const G = g.gatka; if (pressed.has('KeyG') && act <= 0 && !held && !G.on && !g.spar.on) G.draw(); const armed = G.out && !held && !g.spar.on;
  if (armed && keys.has('KeyQ') && act <= 0) { G.guard(player); act = 0.05; } else if (g.spar.on && keys.has('KeyQ') && act <= 0) { player.play(clip('block', 'idle')); act = 0.05; g.blocking = true; } else g.blocking = keys.has('KeyQ') && g.blocking;
  if (pressed.has('KeyX') && act <= 0 && !held) { crouch = !crouch; const n = clip(crouch ? 'squat_down' : 'squat_up'); if (n && vel < 0.3) { const c = crouch; g.hold(1.2 / 1.5, n); player.speed(1.5); crouch = c; } }
  if (pressed.has('KeyF')) {
    if (lifting) return;
    if (held) { g.hold(1.25, clip('set_down', 'pickup')); player.speed(1.2); lifting = true; after(0.72, () => { lifting = false; if (!held) return; held.held = false; held.body.x = held.pos.x; held.body.z = held.pos.z; movers.add(held.body); held.shove(fx * held.k.m * 0.4, 0, fz * held.k.m * 0.4); held = null; }); }
    else { const o = g.things.reach(p.x + fx * 0.5, p.z + fz * 0.5); if (o) { player.face(o.pos.x, o.pos.z); stance = player.root.rotation.y; g.hold(1.25, clip('lift', 'pickup')); player.speed(1.2); lifting = true; after(0.53, () => { lifting = false; if (o.gone || o.held) return; held = o; o.held = true; o.rise = 0; movers.delete(o.body); o.fallen = false; o.tip = 0; o.obj.rotation.set(0, player.root.rotation.y, 0); }); } }
  }
  if (pressed.has('Hit') && act <= 0 && !lifting && !g.langar.serving && dist(PLACES.gurdwara) > 15) {   // al gurdwara non si alzano le mani
    if (held) { held.held = false; movers.add(held.body); held.body.x = held.pos.x; held.body.z = held.pos.z; const k = Math.min(held.k.m * 6.5, 95); held.shove(fx * k, k * 0.35, fz * k); held = null; act = 0.4; audio.swish(); return; }
    if (armed) { act = 0.78; blow = G.cut(player); return; }
    act = 0.7; const n = clip(['punch_l', 'punch_r', 'kick'][(hands.n = ((hands.n ?? -1) + 1) % 3)], 'work'); player.play(n, 0.08); blow = 0.3; audio.swish();
  }
  if (blow !== null && (blow -= dt) <= 0) {
    blow = null; const c = inFront(p.x, p.z, r, armed ? 1.45 : 1.05, me), o = c?.ref; if (armed) return G.land(o, fx, fz); if (!o) return;
    if (o.thing) o.hit(fx, fz, 26); else if (o.spar) o.spar.hurt(); else if (o.person) o.person.scold = 3, audio.hit(240, 0.9, 0.3, 0.1); else if (o.wall) audio.hit(300, 1, 0.3, 0.08); else if (o.animal) audio.moo(); else audio.hit(500, 1, 0.3, 0.08);
  }
}
let clipsKnown = {}, sitting = false, lifting = false;
/** Blocca il corpo in un gesto per s secondi. */
g.audio = audio; g.side = () => save.job || g.gatka?.on; g.restore = () => { jobT = 0; quests.show(); };   // missione secondaria in corso: il riquadro è suo
g.hold = (s, name, fade = 0.2) => { act = s; still = s; vel = 0; crouch = false; player.play(name, fade); };
let still = 0;
const gesture = (x, z, s, name) => { player.face(x, z); stance = player.root.rotation.y; g.hold(s, name, 0.35); };
const manjis = props.filter(p => p[0] === 'manji');
const nearest = (list, at) => list.reduce((b, o) => { const d = dist(at(o)); return d < b[1] ? [o, d] : b; }, [null, 1e9])[0];
function mount() { mode = 'drive'; g.tractor.driven = true; board('mount_tractor', () => player.play('drive', 0)); lookIdle = 9; ui.toast(t(['W/S drive, A/D steer, G hitch, F lower, E get off', 'W/S ਅੱਗੇ-ਪਿੱਛੇ, A/D ਮੋੜੋ, G ਜੋੜੋ, F ਹੇਠਾਂ, E ਉੱਤਰੋ'])); }
function dismount() {
  if (Math.abs(g.tractor.speed) > 0.6) return ui.toast(t(['Stop first.', 'ਪਹਿਲਾਂ ਰੁਕੋ।']));
  const o = g.tractor.obj.worldToLocal(seatPos.clone()); board('dismount_tractor', () => stepOff(g.tractor, 1.02, o.z + 0.8, -Math.PI / 2));
}

/* ---- Movimento: accelera, curva e frena con inerzia; i piedi seguono la velocità reale ---- */
/** Passi registrati: la clip dà la velocità, il gioco sposta il corpo. Ogni comando li interrompe. */
let pace = null, turning = 0;
const PACE = 1.25;
function startPace(name, t = 0) { const c = clipsKnown[name]; if (!c?.root) return; pace = { name, t, root: c.root, end: c.duration }; player.play(name, 0.16); player.speed(PACE); player.actions[name].time = t; }
function paceSpeed(dt) {   // velocità media nel fotogramma, dalla curva a 30 fps
  const at = t => { const i = Math.min(t * 30, pace.root.length - 1), k = Math.floor(i), r = pace.root; return r[k] + ((r[k + 1] ?? r[k]) - r[k]) * (i - k); }, a = at(pace.t); pace.t += dt * PACE; const v = Math.max(0, (at(pace.t) - a) / Math.max(dt, 1e-3));
  if (pace.t >= pace.end) { const go = pace.name === 'walk_start'; if (go) player.phase = 0; pace = null; return go ? 1.386 : 0; }
  return v;
}
/** Colpi dell'attrezzo a tempo con la clip: vero quando passa da uno dei momenti dati. */
let stroke = 0;
function struck(name, times) { const a = player.actions[name]; if (player.current !== name || !a) return true; const t = a.time, was = stroke; stroke = t; return times.some(m => was < m && t >= m || t < was && (m <= t || m > was)); }
/*  Pressing something in the world (press: height of the switch): face it, the right arm reaches out by IK over the idle pose,
    the action fires when the finger arrives, then the arm comes back. */
let pressing = null;
const PRESS = { reach: 0.3, all: 0.62 };
function press(i) { const a = i.at(); player.face(a.x, a.z); stance = player.root.rotation.y; still = act = PRESS.all; vel = 0; player.play(null, 0.15); pressing = { i, T: 0, at: new THREE.Vector3(a.x, player.pos.y + i.press, a.z) }; }
function pressFrame(dt) {
  const P = pressing; if (!P) return; const T = P.T += dt;
  if (T >= PRESS.reach && !P.done) { P.done = true; P.i.act(); }
  if (T >= PRESS.all || mode !== 'walk') { if (!P.done) P.i.act(); pressing = null; return; }
  const bn = bathBones(), k = THREE.MathUtils.smoothstep(T, 0, PRESS.reach) * (1 - THREE.MathUtils.smoothstep(T, PRESS.reach + 0.08, PRESS.all)); player.root.updateMatrixWorld(true);
  const sh = bn.upperarm_r.getWorldPosition(new THREE.Vector3()), to = sh.clone().lerp(P.at, Math.min(1, 0.62 / Math.max(0.01, sh.distanceTo(P.at))));   // reach toward the switch, as far as the arm goes
  reach(bn.upperarm_r, bn.lowerarm_r, bn.hand_r, to, sh.clone().add(new THREE.Vector3(0, -0.5, 0)), k);
}
/** Backspace: stop what you are doing and leave it cleanly. One activity per press, the most immediate first. */
let quitWork = false;
function cancel() {
  const say = text => ui.toast(t(text), 1800);
  if (boarding || quests.busy || mode === 'mirror') return;
  if (mode === 'bath') { if (bath.phase === 'in') leaveBath(); return; }
  if (mode === 'drive' && g.tractor.lowered) { g.tractor.lowered = false; audio.click(); return say(['Implement raised', 'ਸੰਦ ਉੱਪਰ']); }
  if (mode !== 'walk') return;
  if (sitting) return void pressed.add('KeyE');   // walk() stands up, as with E
  if (g.gatka.q) { g.gatka.end(false); return say(['You stop the lesson. Come back any time.', 'ਸਬਕ ਰੋਕ ਦਿੱਤਾ। ਜਦੋਂ ਮਰਜ਼ੀ ਮੁੜ ਆਓ।']); }
  if (g.spar.on) { g.spar.on = false; g.spar.show(); return say(['You bow out of the bout.', 'ਤੁਸੀਂ ਮੁਕਾਬਲਾ ਛੱਡ ਦਿੱਤਾ।']); }
  if (g.farming) { quitWork = true; tool(null); player.play(null, 0.2); return say(['You stop working.', 'ਕੰਮ ਰੋਕ ਦਿੱਤਾ।']); }
  if (pressing) { pressing = null; return; }
  if (climbing) return;
  if (later.length || still > 0) { for (const x of later.splice(0).sort((a, b) => a.s - b.s)) x.fn(); act = still = 0; player.play(null, 0.2); return; }   // gestures and clips with contacts jump to their end state (cup back on the table, load in the hands)
  if (g.langar.serving) { g.langar.serving = null; return say(['You put the balti down.', 'ਬਾਲਟੀ ਰੱਖ ਦਿੱਤੀ।']); }
  if (save.job) { save.job = null; nav = path = null; quests.show(); g.refreshStats(); g.persist(); return say(['You leave the job. No pay for the rest.', 'ਕੰਮ ਛੱਡ ਦਿੱਤਾ। ਬਾਕੀ ਦੇ ਪੈਸੇ ਨਹੀਂ।']); }
}
/** Lavoro a mano davanti ai piedi: si zappa, poi si semina, poi con la kahi si fa la strada all'acqua. Deciso dalla cella, non da uno stato che salta. */
const handJob = (x, z) => !g.farm.has('till', x, z) ? 'till' : !g.farm.has('sow', x, z) ? 'sow' : 'khala';
let vel = 0, footDown = 0, vy = 0, air = false, slowWalk = false, stance = 0;
function walk(dt) {
  still = Math.max(0, still - dt); const busy = ui.talking || quests.busy || still > 0, p = player.pos, rot = player.root.rotation;
  if (sitting) { if (axis('KeyW', 'KeyA', 'KeyS', 'KeyD') || keys.has('KeyD') || keys.has('KeyS') || pressed.has('KeyE') || pressed.has('Space')) { sitting = false; pressed.clear(); const r = rot.y; if ('stand_up' in clipsKnown) { g.hold(1.27, 'stand_up'); after(1.2, () => { p.x += Math.sin(r) * 0.38; p.z += Math.cos(r) * 0.38; act = still = 0; player.play(null, 0); }); } else player.play(null, 0.3); return; } else { player.locomote(0, 0, 0, 0, 0, dt); return; } }
  if (climbing) return climbFrame(dt);
  if (pressed.has('KeyC')) { slowWalk = !slowWalk; ui.toast(slowWalk ? t(['Walking', 'ਤੁਰ ਰਿਹਾ']) : t(['Jogging', 'ਤੇਜ਼ ਤੁਰ ਰਿਹਾ']), 1200); }
  const f = busy ? 0 : axis('KeyW', 'ArrowUp', 'KeyS', 'ArrowDown'), s = busy ? 0 : axis('KeyD', 'ArrowRight', 'KeyA', 'ArrowLeft');
  const ahead = [p.x + Math.sin(rot.y) * 0.8, p.z + Math.cos(rot.y) * 0.8], job = save.season === 2 ? 'cut' : save.season === 0 ? handJob(...ahead) : g.feeding ? 'feed' : null, raise = job === 'khala' && keys.has('KeyR');
  if (quitWork && !keys.has('KeyE') && !keys.has('KeyR')) quitWork = false;
  const working = job && (keys.has('KeyE') || raise) && !quitWork && !busy && !target && !held && g.farm.index(p.x, p.z) >= 0, cutting = working && (job === 'sow' || job === 'feed' || !(f || s)), calm = slowWalk || working || g.carrying || g.leading || held?.k.m > 12 || crouch || dist(g.spots.gurdwara) < 12;
  const sprint = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && !cutting && !held && !crouch && dist(g.spots.gurdwara) >= 12;
  let off = 0, goal = f || s ? (cutting ? 1.25 : act > 0.1 && !held ? 0.5 : crouch ? 0.72 : sprint ? 5 : calm ? 1.4 : 3) : 0, turn = 0;
  const before = vel, r0 = rot.y;
  if (firstPerson) rot.y += Math.atan2(Math.sin(yaw - rot.y), Math.cos(yaw - rot.y)) * Math.min(1, dt * 16);
  if (goal) {
    const a = yaw + Math.atan2(-s, f), diff = Math.atan2(Math.sin(a - (firstPerson ? stance : rot.y)), Math.cos(a - (firstPerson ? stance : rot.y)));
    off = diff; const rate = (turning ? 5.5 : vel < 0.6 ? 11 : 9 - vel * 0.75) * dt, step = THREE.MathUtils.clamp(diff * Math.min(1, dt * 11), -rate, rate);
    if (firstPerson) stance += diff * Math.min(1, dt * 14); else rot.y += step;
    if (!firstPerson) goal *= Math.max(0.18, Math.cos(Math.min(Math.abs(diff), 1.45)));                    // prima gira, poi parte: niente scivolate laterali
  }
  if (!firstPerson) stance = rot.y;
  const free = !air && !busy && !held && !crouch && !cutting && act <= 0 && !phoneOut;
  turning = free && !firstPerson && goal && vel < 0.7 && Math.abs(off) > (turning ? 0.5 : 1) ? Math.sign(off) : 0;
  turn = Math.atan2(Math.sin(rot.y - r0), Math.cos(rot.y - r0)) / Math.max(dt, 1e-3);
  const near = Math.min(player.phase, Math.abs(player.phase - 0.5), 1 - player.phase);
  if (pace && (!free || turning || (pace.name === 'walk_start') !== !!goal || (goal && !calm))) pace = null;
  else if (!pace && free && !turning) {
    if (goal && calm && !sprint && vel === 0 && Math.abs(off) < 0.6) startPace('walk_start', 0.45);
    else if (!goal && vel > 1.2 && vel < 2.1 && near < 0.12) startPace(Math.abs(player.phase - 0.5) < 0.25 ? 'walk_stop_r' : 'walk_stop');
  }
  if (pace) vel = paceSpeed(dt);
  else { const wait = free && !goal && vel > 1.2 && vel < 1.75 && 'walk_stop_r' in clipsKnown; vel = THREE.MathUtils.damp(vel, turning ? 0 : goal, wait ? 0.6 : air ? 0.8 : goal > vel ? 4.6 : 8.5, dt); if (vel < 0.02 && !goal) vel = 0; }   // finisce il passo, poi si ferma sul piede giusto
  let hit = false;
  if (vel > 0) { const x = p.x, z = p.z; p.x += Math.sin(stance) * vel * dt; p.z += Math.cos(stance) * vel * dt; hit = collide(p, 0.32, p.y, me); shoveAside(hit, dt); if (hit) vel = Math.min(vel, Math.hypot(p.x - x, p.z - z) / dt + 0.25); }   // contro un muro si ferma, non corre sul posto
  const fl = standAt(p.x, p.z, p.y);
  if (!air && !busy && !g.carrying && !cutting && !crouch && !held && pressed.has('Space') && climb()) return;
  if (!air && !busy && !g.carrying && !cutting && !crouch && !held && pressed.has('Space')) { vy = 3.7; air = true; player.play('jump', 0.08); player.speed(0.68); }
  if (air || p.y > fl + 0.45) { air = true; vy -= 11.5 * dt; p.y += vy * dt; if (p.y <= fl) { p.y = fl; player.land = Math.min(1, -vy / 5); air = false; vy = 0; if (vel < 1 && 'jump_land' in clipsKnown) { act = 0.35; player.play('jump_land', 0.08); } else player.play(null, 0.16); audio.step(true, g.farm.has('water', p.x, p.z) ? 'water' : ground.surfaceAt(p.x, p.z), ground.softAt(p.x, p.z)); } } else p.y = THREE.MathUtils.damp(p.y, fl, 13, dt);
  g.farming = working && job;
  tool(working && job !== 'sow' && job !== 'feed' ? (job === 'cut' ? 'daati' : 'kahi') : null);   // l'attrezzo resta in mano anche fra un passo e l'altro
  if (cutting) {
    player.play(clip(...{ cut: ['reap', 'work'], sow: [vel > 0.4 ? 'sow_walk' : 'sow_throw', 'sow_throw', 'work'], feed: [vel > 0.4 ? 'sow_walk' : 'sow_throw', 'sow_throw', 'work'], till: ['dig', 'hoe', 'work'], khala: ['dig', 'hoe', 'work'] }[job])); player.speed(job === 'till' || job === 'khala' ? 1.45 : job === 'cut' ? 1.5 : player.current === 'sow_walk' ? vel / 1.386 : 1.3);
    if (struck(player.current, job === 'sow' || job === 'feed' ? [clipsKnown[player.current]?.marks?.throw ?? 0.8] : job === 'till' || job === 'khala' ? [clipsKnown.dig?.marks?.strike ?? 0] : [clipsKnown.reap?.marks?.cut_1 ?? 0, clipsKnown.reap?.marks?.cut_2 ?? 0.75])) { if (job === 'feed') { g.things.scatter(inFist(fist('r'), 0.03), player.root.rotation.y); if (g.farm.spread(...ahead, 1.9)) audio.swish(); } else { if (job === 'sow') g.things.scatter(inFist(fist('r'), 0.03), player.root.rotation.y); if (job === 'khala') { if (g.khala.shape(...ahead, raise)) audio.hit(raise ? 160 : 210, 0.7, 0.3, 0.14); } else if (g.farm.work(job, ...ahead, job === 'till' ? 1.1 : job === 'cut' ? 1.7 : 1.9)) { job === 'till' ? audio.hit(210, 0.8, 0.3, 0.14) : audio.swish(); g.fieldChanged(); } if (job === 'till') { const wet = g.farm.has('water', ...ahead); g.tractor.puff(new THREE.Vector3(ahead[0], 0.1, ahead[1]), wet ? 0x3a2b1d : 0xb49a72, wet ? 0.3 : 0.7, wet ? 0.05 : 0.3); } } }
  } else if (!air && act <= 0) player.play(pace ? pace.name : turning ? (turning > 0 ? 'turn_l' : 'turn_r') : phoneOut && vel < 0.3 ? 'phone' : crouch ? clip(vel > 0.2 ? 'crouch_walk' : 'squat', 'crouch_idle') ?? null : held ? clip(vel > 0.2 ? 'carry_walk' : 'carry') ?? null : null); if (held && act <= 0) player.speed(vel > 0.2 ? vel / 1.386 : 1); if (player.current === 'crouch_walk') player.speed(vel / 0.724); if (turning) player.speed(3);
  const lookY = Math.atan2(Math.sin(yaw - rot.y), Math.cos(yaw - rot.y)); player.locomote(vel, turn, (vel - before) / Math.max(dt, 1e-3), lookY, pitch - 0.1, dt);
  const foot = Math.floor(player.phase * 2); if (foot !== footDown && vel > 0.4 && !air) { audio.step(vel > 3.2, g.farm.has('water', p.x, p.z) ? 'water' : ground.surfaceAt(p.x, p.z), ground.softAt(p.x, p.z)); stepMark(p, foot, rot.y); } footDown = foot;
  if (cutting && Math.random() < dt * (job === 'cut' ? 7 : job === 'till' || job === 'khala' ? 3 : 0)) particles.emit(job === 'cut' ? 'chaff' : sky.uWet.value > 0.4 ? 'mud' : 'clod', ahead[0], p.y + (job === 'cut' ? 0.4 : 0.1), ahead[1], 0, job === 'cut' ? 0.6 : 1.6, 0, { n: job === 'cut' ? 3 : 2, spread: 0.25 });
  if (g.carrying && !busy) { g.lassi = Math.max(0, g.lassi - dt * ((vel > 2 ? 0.16 : 0) + (hit && vel > 1 ? 0.12 : 0))); ui.spill(g.lassi); }
}
/*  Climb and vault (Space in front of something): probe ahead for the first top higher than a step. Thin and under 1.2 m (a wall,
    a manji across) is vaulted, landing on the far side; anything else up to 1.7 m (a manji, the trolley bed, a low roof) is climbed
    onto. No climb clip: a scripted arc over the jump clip. Collisions and floors are the same ones walking uses (physics.js). */
const VAULT = 1.2, CLIMB = 1.7; let climbing = null;
/** Floor under the feet: buildings and props, plus movers with a deck (the trolley bed). */
function standAt(x, z, y) {
  let h = floorAt(x, z, y);
  for (const b of g.tractor.bodies ?? []) if (b.t?.name === 'trolley' && !b.top) b.top = b.h = 1.15;   // shortcut: the trolley bed height is measured by eye; redo if the model changes
  for (const m of movers) if (m.top && m.top > h && m.top <= y + STEP + 0.05 && (m.x - x) ** 2 + (m.z - z) ** 2 < m.r * m.r) h = m.top;
  return h;
}
const clearAt = (x, z, y) => { const q = { x, z }; collide(q, 0.3, y, me); return Math.hypot(q.x - x, q.z - z) < 0.06; };
function climb() {
  const p = player.pos, a = player.root.rotation.y, fx = Math.sin(a), fz = Math.cos(a), y = p.y; let start = 0, top = 0;
  for (let d = 0.3; d <= 1.35; d += 0.075) {
    const x = p.x + fx * d, z = p.z + fz * d, h = standAt(x, z, y + CLIMB);
    if (!start) { if (h > y + STEP + 0.08) { start = d; top = h; } else if (d > 0.8) return false; continue; }
    if (h < top - 0.25 && top - y <= VAULT) {   // thin: over it
      const lx = p.x + fx * (d + 0.3), lz = p.z + fz * (d + 0.3), ly = standAt(lx, lz, top); if (!clearAt(lx, lz, ly)) break;
      return go('vault', lx, lz, ly, top);
    }
    top = Math.max(top, h);
  }
  if (!start || top - y > CLIMB) return false;
  const lx = p.x + fx * (start + 0.35), lz = p.z + fz * (start + 0.35), ly = standAt(lx, lz, top);
  if (ly < y + STEP || !clearAt(lx, lz, ly)) return false;
  return go('climb', lx, lz, ly, top);
  function go(kind, x, z, to, peak) { climbing = { kind, T: 0, D: kind === 'vault' ? 0.6 : 0.5 + (peak - y) * 0.3, from: p.clone(), to: new THREE.Vector3(x, to, z), peak }; vel = 0; player.play(clip('jump'), 0.08); player.speed(kind === 'vault' ? 1.1 : 0.9); audio.hit(300, 1, 0.2, 0.08); return true; }
}
function climbFrame(dt) {
  const C = climbing, p = player.pos, u = Math.min(1, (C.T += dt) / C.D), ss = THREE.MathUtils.smootherstep;
  if (C.kind === 'vault') { const f = ss(u, 0, 1); p.x = C.from.x + (C.to.x - C.from.x) * f; p.z = C.from.z + (C.to.z - C.from.z) * f; p.y = THREE.MathUtils.lerp(C.from.y, C.to.y, u) + (C.peak + 0.22 - Math.max(C.from.y, C.to.y)) * Math.sin(Math.PI * u); }
  else { const up = ss(u, 0, 0.6), fw = ss(u, 0.35, 1); p.y = C.from.y + (C.to.y - C.from.y) * up + 0.12 * Math.sin(Math.PI * up); p.x = C.from.x + (C.to.x - C.from.x) * fw; p.z = C.from.z + (C.to.z - C.from.z) * fw; }   // pull up first, then step forward onto it
  player.locomote(0, 0, 0, 0, 0, dt);
  if (u >= 1) { p.copy(C.to); climbing = null; air = false; vy = 0; player.land = 0.3; player.play(clip('jump_land') ? 'jump_land' : null, 0.1); act = 0.3; audio.step(false, ground.surfaceAt(p.x, p.z), ground.softAt(p.x, p.z)); }
}
/** A footprint in soft or wet earth and a puff of dust when it is dry. */
function stepMark(p, foot, a) {
  const s = ground.softAt(p.x, p.z), wet = sky.uWet.value > 0.4 || g.farm.has('water', p.x, p.z); if (s < 0.3 && !(wet && g.farm.index(p.x, p.z) >= 0)) return;
  const x = p.x + Math.cos(a) * (foot ? 0.1 : -0.1), z = p.z - Math.sin(a) * (foot ? 0.1 : -0.1);
  g.ruts.mark(x, z, 0.08, wet ? 0.5 : 0.22);
  if (wet) { if (vel > 2.5) particles.emit('splash', x, p.y + 0.05, z, 0, 1, 0, { n: 2, spread: 0.05, floor: p.y }); } else particles.emit('foot', x, p.y + 0.05, z, 0, 0.2, 0, { n: vel > 3.2 ? 2 : 1, spread: 0.08, floor: p.y });
}
/** Camminando contro un oggetto leggero lo si sposta. */
const kit = {}, hA = new THREE.Vector3(), hB = new THREE.Vector3();
/** Attrezzo in mano: il manico segue la linea fra le due mani (kahi) o prolunga l'avambraccio (daati). */
function tool(name) {
  for (const k of ['kahi', 'daati']) { const o = kit[k] ??= (o => { scene.add(o); return o; })(spawn(k)); o.visible = k === name; }
  g.tool = name;
}
const fist = s => {
  const h = (g.hands ??= { l: player.bone(/^hand_l$/), r: player.bone(/^hand_r$/) })[s], f = HOLD[s].v ??= { fd: new THREE.Vector3(...HOLD[s][0]), pn: new THREE.Vector3(...HOLD[s][1]), at: new THREE.Vector3(), ax: new THREE.Vector3(), n: new THREE.Vector3(), d: new THREE.Vector3(), q: new THREE.Quaternion() };
  h.updateWorldMatrix(true, false); h.getWorldPosition(f.at); h.getWorldQuaternion(f.q); f.d.copy(f.fd).applyQuaternion(f.q); f.n.copy(f.pn).applyQuaternion(f.q); f.ax.crossVectors(f.d, f.n).multiplyScalar(HOLD[s][2]).normalize(); return f;
};
const inFist = (f, r) => v3.copy(f.at).addScaledVector(f.d, 0.083 * player.scale).addScaledVector(f.n, (0.014 + r) * player.scale);
const gX = new THREE.Vector3(), gY = new THREE.Vector3(), gZ = new THREE.Vector3(), gM = new THREE.Matrix4();
/** Un ciuffo di grano: steli sottili che si aprono verso le spighe. */
function bunch() {
  const parts = []; for (let i = 0; i < 34; i++) { const a = i * 2.4, k = Math.sqrt(i / 34), h = 0.62 + (i * 7 % 10) * 0.012, m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.sin(a) * k * 0.2, 0, -Math.cos(a) * k * 0.2)).setPosition(Math.cos(a) * k * 0.022, 0, Math.sin(a) * k * 0.022); for (const q of [new THREE.CylinderGeometry(0.0022, 0.0028, h, 4).translate(0, h / 2, 0), new THREE.CylinderGeometry(0.003, 0.0075, 0.09, 5).translate(0, h + 0.04, 0)]) parts.push(q.applyMatrix4(m)); }
  const o = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ color: 0xc79a45, roughness: 0.9 })); o.castShadow = true; o.visible = false; scene.add(o); return o;
}
function gripTool() {
  const t = player.current === 'reap' ? player.actions.reap.time : 0, sheaf = kit.sheaf ??= bunch();
  if (t > 0.45 && t < 2.45) {   // il ciuffo tagliato resta nella sinistra, inclinato lontano dalla dastar
    sheaf.visible = true; sheaf.scale.setScalar(0.75); sheaf.position.copy(inFist(fist('l'), 0.01)); sheaf.rotation.set(0.35, player.root.rotation.y, 0, 'YXZ'); sheaf.position.y -= 0.15; sheaf.left = 6;
  } else if ((sheaf.left -= g.dt) > 0) { sheaf.rotation.set(Math.PI / 2, sheaf.rotation.y, 0, 'YXZ'); sheaf.position.y = player.pos.y + 0.05; } else sheaf.visible = false;   // poi lo posa a terra
  if (!g.tool || !hand) return; const o = kit[g.tool], a = player.root.rotation.y, r = fist('r');
  if (g.tool === 'kahi' && /^(dig|hoe|work)$/.test(player.current)) {   // il manico passa per i due pugni; la lama guarda chi zappa
    hA.copy(inFist(r, 0.018)); hB.copy(inFist(fist('l'), 0.018)); gY.subVectors(hA, hB).normalize(); gZ.set(-Math.sin(a), 0, -Math.cos(a)); gX.crossVectors(gY, gZ).normalize(); gZ.crossVectors(gX, gY);
    o.quaternion.setFromRotationMatrix(gM.makeBasis(gX, gY, gZ)); o.position.copy(hA).addScaledVector(gY, -0.88);
  } else if (g.tool === 'kahi') {   // portata fra un colpo e l'altro: presa in cima al manico, lama bassa davanti ai piedi; tutto sotto il pugno, mai vicino alla testa o alla dastar
    gZ.set(Math.sin(a), 0, Math.cos(a)); gY.set(0, 0.77, 0).addScaledVector(gZ, -0.64); gX.crossVectors(gY, gZ).normalize(); gZ.crossVectors(gX, gY);
    o.quaternion.setFromRotationMatrix(gM.makeBasis(gX, gY, gZ)); o.position.copy(inFist(r, 0.018)).addScaledVector(gY, -0.85); o.position.y = Math.max(o.position.y, player.pos.y + 0.03);
  } else {                   // daati: manico nel pugno destro, la lama esce dalla parte del pollice
    gY.copy(r.ax); gX.copy(r.d); gX.addScaledVector(gY, -gX.dot(gY)).normalize(); gZ.crossVectors(gX, gY); o.quaternion.setFromRotationMatrix(gM.makeBasis(gX, gY, gZ)); o.position.copy(inFist(r, 0.016)).addScaledVector(gY, -0.055);
  }
}
/** Bicchiere nella destra: dritto finché sta in basso, poi segue il polso e si inclina alla bocca. */
const UP = new THREE.Vector3(0, 1, 0), gQ = new THREE.Quaternion();
function gripCup(o, follow) { const f = fist('r'); o.position.copy(inFist(f, 0.036)); gQ.setFromUnitVectors(UP, f.ax); o.quaternion.identity().slerp(gQ, follow); gY.copy(UP).applyQuaternion(o.quaternion); o.position.addScaledVector(gY, -0.075); }
function shoveAside(c, dt) { const o = c?.ref; if (o?.thing && o.k.m < 30 && vel > 0.6) { const k = o.k.m * Math.min(1, dt * 12) * vel * 0.9; o.shove(Math.sin(stance) * k, 0, Math.cos(stance) * k); } }
/** Irrigazione: la motor riempie il khaal, l'acqua va dove la kahi le apre la strada; le celle raggiunte restano bagnate. */
function water(dt) {
  g.khala.step(dt, g.pump ? 0.2 : 0);   // shortcut: 200 l/s, dieci volte una tubewell vera, così una kiara si riempie in mezzo minuto
  if (g.khala.soak(g.farm)) ground.updateField();
  if (!g.khala.hinted && g.farm.fraction('water') > 0.12) { g.khala.hinted = true; ui.toast(t(['The first kiara is filling. Close its nakka with the kahi (R) and cut the next one open (E).', 'ਪਹਿਲੀ ਕਿਆਰੀ ਭਰ ਰਹੀ। ਕਹੀ ਨਾਲ ਇਹਦਾ ਨੱਕਾ ਬੰਦ ਕਰੋ (R) ਤੇ ਅਗਲਾ ਵੱਢੋ (E)।']), 7000); }
  if (g.khala.broke.length) { g.khala.broke.length = 0; audio.splash(); ui.toast(t(['A batt gave way! Water is leaking: raise it again with the kahi (R).', 'ਵੱਟ ਟੁੱਟ ਗਈ! ਪਾਣੀ ਨਿਕਲ ਰਿਹਾ: ਕਹੀ ਨਾਲ ਮੁੜ ਪਾਓ (R)।'])); }
}
const seatPos = new THREE.Vector3();
function drive(dt) {
  const tr = g.tractor, busy = boarding || ui.talking || quests.busy;
  const inT = busy ? { x: 0, y: 0, brake: true } : { x: axis('KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight'), y: axis('KeyW', 'ArrowUp', 'KeyS', 'ArrowDown'), brake: keys.has('Space') };
  if (!tr.attached && drifting(tr, inT)) inT.brake = !(inT.hand = true); tr.update(dt, inT, soilAt(tr.pos)); if (!tr.attached) drift(tr, dt, inT);
  if (!(tr.lowered && tr.attached && tr.attached.name !== 'trolley')) rut(tr, [...tr.wheels.filter(Boolean), ...(tr.attached?.wheels ?? [])].map((w, i) => [w.getWorldPosition(new THREE.Vector3()), i > 1 && i < 4 ? 0.3 : 0.18]));   // implement down = legit field work
  if (tr.mire.stuck && !tr.wasStuck) ui.toast(t(['The tractor is stuck in the mud! Rock it out: W and S in turns.', 'ਟਰੈਕਟਰ ਚਿੱਕੜ ’ਚ ਫਸ ਗਿਆ! W ਤੇ S ਵਾਰੀ-ਵਾਰੀ ਦੱਬ ਕੇ ਹਿਲਾਓ।']), 5000);
  tr.wasStuck = tr.mire.stuck;
  (tr.seat ?? tr.obj).getWorldPosition(seatPos); player.pos.copy(seatPos); player.pos.y -= SEAT_DROP; player.root.quaternion.copy(tr.obj.quaternion);
  if (tr.hit) crash(tr.hit, 2000);
  const tool = tr.attached, near = !tool && tr.nearestTool(), kmh = Math.abs(tr.speed) * 3.6;
  if (!busy) {
    if (pressed.has('KeyE')) return dismount();
    if (pressed.has('KeyH')) audio.horn('tractor'); if (pressed.has('KeyN')) stereo();
    if (pressed.has('KeyG')) { if (tool) { if (Math.abs(tr.speed) < 0.6) { tr.detach(); audio.click(); } } else if (near) { tr.attach(near); audio.click(); quests.emit(`attach:${near.name}`); } else ui.toast(t(['Reverse up to an implement first.', 'ਪਹਿਲਾਂ ਸੰਦ ਕੋਲ ਪਿੱਛੇ ਕਰੋ।'])); }
    if (pressed.has('KeyF') && tool && tool.name !== 'trolley') { tr.lowered = !tr.lowered; audio.click(); }
  }
  if (tool && tr.lowered && Math.abs(tr.speed) > 0.3) {
    const kind = tool.name === 'cultivator' ? 'till' : 'sow', p = tr.toolPoint(), sx = tr.fwd.z, sz = -tr.fwd.x; let n = 0;
    for (const o of [-0.8, 0, 0.8]) n += g.farm.work(kind, p.x + sx * o, p.z + sz * o, 0.85);
    if (n) g.fieldChanged();
    for (const o of [-0.8, 0, 0.8]) g.ruts.erase(p.x + sx * o, p.z + sz * o, 0.9);   // the implement turns the ruts back into tilth
  }
  g.farming = tool && tr.lowered && tool.name !== 'trolley' && (tool.name === 'cultivator' ? 'till' : 'sow');
  const names = { cultivator: t(['Cultivator', 'ਹਲ਼']), seed_drill: t(['Seed drill', 'ਬਿਜਾਈ ਮਸ਼ੀਨ']), trolley: t(['Trolley', 'ਟਰਾਲੀ']) };
  ui.drive(`<b>${Math.round(kmh)}</b> km/h<br>${tool ? names[tool.name] + (tool.name === 'trolley' ? '' : tr.lowered ? t([', down', ', ਹੇਠਾਂ']) : t([', up (F)', ', ਉੱਪਰ (F)'])) : near ? names[near.name] + t([': press G', ': G ਦੱਬੋ']) : t(['No implement', 'ਕੋਈ ਸੰਦ ਨਹੀਂ'])}`);
}
/*  Handbrake drift (cars, jeeps, autos, tractors without an implement): Space while steering at speed locks the rear, so the heading
    swings further than the wheels carry the body. The slip angle is how far the travel lags the nose; it heals when the handbrake is let go,
    quicker on tarmac than on dirt. Tyre hiss on tarmac, a scrape and dust on dirt. */
const drifting = (v, i) => (i.brake || i.hand) && i.x && Math.abs(v.speed) > 3;
function drift(v, dt, i) {
  const s = v.speed, soft = ground.softAt(v.pos.x, v.pos.z), loose = 0.35 + 0.65 * soft, on = drifting(v, i); v.slip ??= 0;
  if (on) { const yaw = Math.sign(s) * i.x * 1.9 * loose * dt; v.heading += yaw; v.slip = THREE.MathUtils.clamp(v.slip + yaw, -0.9, 0.9); v.speed -= Math.sign(s) * Math.min(Math.abs(s), (1.2 + 2 * Math.abs(v.slip)) * dt); }
  else v.slip = THREE.MathUtils.damp(v.slip, 0, 4.5 - 2.5 * soft, dt);
  const k = Math.abs(v.slip); if (k < 0.01) return;
  const h = v.heading, a = h - v.slip; v.pos.x += (Math.sin(a) - Math.sin(h)) * s * dt; v.pos.z += (Math.cos(a) - Math.cos(h)) * s * dt;   // travel along the lagging direction, not the nose
  if (k > 0.12 && Math.abs(s) > 1.5 && (v.skidT = (v.skidT ?? 0) - dt) < 0) {
    v.skidT = 0.09; audio.hit(soft > 0.35 ? 650 : 2300, soft > 0.35 ? 0.7 : 5, (soft > 0.35 ? 0.1 : 0.05) * Math.min(1, k * 2.5), 0.18, 0, soft > 0.35 ? 'lowpass' : 'bandpass');
    const f = v.fwd; particles.emit('dust', v.pos.x - f.x * 1.3, 0.25, v.pos.z - f.z * 1.3, f.z * v.slip * 2, 0.4, -f.x * v.slip * 2, { n: soft > 0.2 ? 3 : 1, spread: 0.5 });
  }
}
let SEAT_DROP = 0.5; let regrowT = 0;
/** What the wheels stand on: tilth and crop are soft, standing water in the khala or rain make it wet (farm.js soil). */
function soilAt(p) {
  const own = g.farm.index(p.x, p.z) >= 0, k = g.khala.cell(p.x, p.z), water = k >= 0 && g.khala.d[k] > WET;
  const soft = own ? (g.farm.has('till', p.x, p.z) ? (save.season && g.farm.has('sow', p.x, p.z) ? 0.6 : 1) : 0.45) : fieldAt(p.x, p.z) ? 0.55 : 0;
  return soil(water ? Math.max(soft, 0.8) : soft, water ? 1 : sky.uWet.value);
}
/** Wheels through a standing crop: pressed earth (g.ruts) and the crop under each wheel (press). a: wear per pass, PRESS in farm.js. */
function rut(v, wheels, a = 1) {
  const p = v.pos; if (Math.abs(v.speed) < 0.3 || Math.hypot(p.x - (v.rutX ?? 1e9), p.z - (v.rutZ ?? 0)) < 0.3) return;
  v.rutX = p.x; v.rutZ = p.z;
  for (const [w, r] of wheels) {
    const s = soilAt(w); if (g.farm.index(w.x, w.z) >= 0 || fieldAt(w.x, w.z) || ground.softAt(w.x, w.z) > 0.3) g.ruts.mark(w.x, w.z, r * 0.7, 0.6 * s.mud + 0.6 * (1 - s.grip) + 0.08);   // pressed earth: deeper when soft and wet
    cropPress(w.x, w.z, r, a, true);
  }
}
/** Feet and hooves: every 0.3 m walked a light press where they step. A jump (teleport, tie at the stall) leaves nothing. */
function tread(o, p, kind, blame) {
  const l = o.trod ??= { x: p.x, z: p.z }, d = Math.hypot(p.x - l.x, p.z - l.z); if (d < 0.3) return;
  l.x = p.x; l.z = p.z; if (d < 3 && TREAD[kind]) cropPress(p.x, p.z, ...TREAD[kind], blame);
}
/** The standing crop at (x, z) pressed by `a`: tracks for the eye (g.tracks), flattened for good at 1. Flattened in your own khet it gives
    less grain (farm.flat); pressed hard by you in someone else's, the owner complains once a day and the pind trusts you a little less. */
const grumbled = new Map(), GRUMBLE = [
  ['Gurmeet chacha', 'Oye! My fasal is not a road, puttar. Keep to the kacha path.', 'ਗੁਰਮੀਤ ਚਾਚਾ', 'ਓਏ! ਮੇਰੀ ਫ਼ਸਲ ਸੜਕ ਨਹੀਂ, ਪੁੱਤਰ। ਕੱਚੇ ਰਾਹ ’ਤੇ ਰਹਿ।'],
  ['Jaswant taya', 'Who flattened my crop? Six months of work, and you drive over it!', 'ਜਸਵੰਤ ਤਾਇਆ', 'ਕਿਹਨੇ ਮੇਰੀ ਫ਼ਸਲ ਲਿਟਾ ਦਿੱਤੀ? ਛੇ ਮਹੀਨੇ ਦੀ ਮਿਹਨਤ, ਤੇ ਤੂੰ ਉੱਤੋਂ ਦੀ ਲੰਘ ਗਿਆ!'],
  ['A kisaan on the vatt', 'Vaddeya, go round the khet, not through it!', 'ਵੱਟ ’ਤੇ ਖੜ੍ਹਾ ਕਿਸਾਨ', 'ਵੱਡਿਆ, ਖੇਤ ਦੇ ਦੁਆਲੇ ਦੀ ਜਾ, ਵਿੱਚੋਂ ਦੀ ਨਹੀਂ!'],
];
function cropPress(x, z, r, a, blame) {
  const own = g.farm.index(x, z) >= 0, f = !own && fieldAt(x, z);
  if (own ? !(save.season && g.farm.has('sow', x, z) && !g.farm.has('cut', x, z)) : !f) return;
  g.tracks.mark(x, z, r, a);
  if (own) { if (g.tracks.at(x, z) >= 1) trample(g.farm, x, z, r); return; }
  if (!blame || a < 0.3 || !complainOnce(grumbled, f, save.day)) return;
  const [n, en, pn, pa] = GRUMBLE[Math.floor(Math.random() * GRUMBLE.length)];
  save.complaints = (save.complaints ?? 0) + 1; ui.toast(t([`${n}: “${en}”`, `${pn}: “${pa}”`]), 5000); after(5.2, () => g.trust(-1));
}

const dark = () => darkness(save.clock) > 0.45 || g.evening > 0.45 || ['andhi', 'storm'].includes(weather?.kind);
function torchKey() {
  if (!torch.on && !dark()) return ui.toast(t(['It is light enough. The torch is for the night.', 'ਹਾਲੇ ਚਾਨਣ ਹੈ। ਟਾਰਚ ਰਾਤ ਲਈ ਹੈ।']), 2000);
  torch.on = !torch.on; audio.click();
}
const aim = new THREE.Vector3();
/** After the pose: the torch sits in the right fist pointing where you look; the light leaves from it. Switches itself off at dawn. */
function torchFrame() {
  if (torch.on && !dark()) { torch.on = false; ui.toast(t(['Day is breaking: torch off.', 'ਦਿਨ ਚੜ੍ਹ ਗਿਆ: ਟਾਰਚ ਬੰਦ।']), 2500); }
  const inHand = torch.on && playing && mode === 'walk' && hand && !held && !g.tool && !g.carrying && !firstPerson;
  const car = playing && (mode === 'drive' || onBike() || lent) && lightsOn() ? vehicle() : null, dim = lent?.H.pedal;   // at night the same SpotLight is the beam of what you drive
  torch.intensity = car ? (dim ? 60 : 600) * sky.uLamp.value : torch.on && playing ? 14 : 0; torch.distance = car ? 60 : 30; torch.angle = car ? 0.7 : 0.42; torch.body.visible = inHand; torch.body.material.emissiveIntensity = torch.on ? 6 : 0;   // sopra la soglia del bloom
  if (car) { const s = Math.sin(car.heading), c = Math.cos(car.heading), p = car.pos; torch.position.set(p.x + s * 1.6, 1.6, p.z + c * 1.6); torch.target.position.set(p.x + s * 20, 0, p.z + c * 20); torch.target.updateMatrixWorld(); return; }
  if (!torch.on) return;
  camera.getWorldDirection(aim); aim.y = Math.max(-0.5, Math.min(0.15, aim.y - 0.18)); aim.normalize();
  if (inHand) { torch.body.position.copy(inFist(fist('r'), 0.01)); torch.body.lookAt(v3.copy(torch.body.position).add(aim)); torch.position.copy(torch.body.position).addScaledVector(aim, 0.1); }
  else torch.position.copy(camera.position).addScaledVector(aim, 0.4).setY(camera.position.y - 0.25);
  torch.target.position.copy(torch.position).addScaledVector(aim, 10); torch.target.updateMatrixWorld();
}
/* ---- Musica: solo dal telefono o dalle casse di un mezzo ---- */
let phoneOut = false, source = null;                              // 'phone' | 'tractor'
async function phone() {
  phoneOut = true; const song = i => [audio.songs[i].name, i], w = KINDS[weather.kind].name;
  const a = await ui.say([{ who: ['Phone', 'ਫ਼ੋਨ'], roman: '♪', en: `Weather: ${w[0]}. Crop health ${Math.round(g.health * 100)}%. What shall we play?`, gur: `ਮੌਸਮ: ${w[1]}। ਫ਼ਸਲ ਦੀ ਸਿਹਤ ${Math.round(g.health * 100)}%। ਕਿਹੜਾ ਗਾਣਾ ਲਾਈਏ?`, choices: [song(0), song(1), song(2), [['No music, just nature', 'ਗਾਣਾ ਨਹੀਂ, ਬੱਸ ਕੁਦਰਤ'], -1]] }]);
  source = a < 0 ? null : 'phone'; audio.playSong(a); phoneOut = false; if (playing) lock();
}
function stereo(off) { const n = off === -1 ? 99 : (source === 'tractor' ? audio.playing : -1) + 1; source = n < audio.songs.length ? 'tractor' : null; audio.playSong(source ? n : -1); ui.toast(source ? '♪ ' + t(audio.songs[n].name) : t(['Stereo off', 'ਡੈੱਕ ਬੰਦ'])); }
/** K: music on or off; L: next song. On foot from the phone, in a vehicle with a stereo from its speakers. */
function music(next) {
  if (g.party) return;   // the wedding has its own dhol
  const deck = mode === 'drive' || onBike() || (lent && !lent.H.pedal), src = deck ? 'tractor' : 'phone';
  if (!next && source) { source = null; audio.playSong(-1); return ui.toast(t(['Music off', 'ਗਾਣਾ ਬੰਦ'])); }
  const n = source && audio.playing >= 0 ? (audio.playing + 1) % audio.songs.length : Math.max(0, music.last ?? 0); source = src; music.last = n; audio.playSong(n);
  ui.toast('♪ ' + t(audio.songs[n].name) + t(deck ? ['', ''] : [' · phone', ' · ਫ਼ੋਨ']));
}
const musicLevel = () => g.party ? THREE.MathUtils.clamp(9 / Math.max(9, dist(PLACES.shamiana)), 0, 1) * 0.6 * (dist(PLACES.shamiana) < 90) : source === 'phone' ? 0.3 : source === 'tractor' ? 0.55 * Math.min(1, 5 / Math.max(5, vehicle().pos.distanceTo(camera.position))) : 0;

/* ---- Telecamera ---- */
const look = new THREE.Vector3(), camPos = new THREE.Vector3(), dir = new THREE.Vector3(), want = new THREE.Vector3();
const camUp = new THREE.Vector3(), ROOF = { bus: 3.1, truck: 3.2, tempu: 2.2, auto: 1.8, tractor: 2.3, ganna: 2.3, grain: 2.3, rikshaw: 1.9, car: 1.5, jeep: 1.95, pickup: 1.75, combine: 3.5, sports: 1.45, suv: 1.85, van: 2.1, delivery: 2.8, horse: 2.6 };   // tetto dei mezzi in prestito: la telecamera guarda sopra
let talkGap = 0, camDist = 3.4, camLift = 0, camSwing = 0, snap = true, firstPerson = localStorage.getItem('pind-fp') === '1';
const behind = () => keys.has('KeyB') || keys.has('Mouse1');   // hold to look back over the shoulder
/** In prima persona il corpo non si disegna ma continua a proiettare l'ombra. */
function setFirstPerson(on) {
  firstPerson = on; localStorage.setItem('pind-fp', on ? '1' : '0'); snap = true; showBody(!on);
}
function showBody(v) { player.body.traverse(o => { if (o.isMesh) for (const m of [o.material].flat()) { m.colorWrite = v; m.depthWrite = v; } }); }
/** Chi sta parlando col giocatore: l'NPC visibile più vicino entro 4 m. */
const speaker = () => { let b = null, bd = 16; for (const k in g.npc) { const n = g.npc[k], d = (n.pos.x - player.pos.x) ** 2 + (n.pos.z - player.pos.z) ** 2; if (n.root.visible && d < bd) { bd = d; b = n; } } return b; };
function moveCamera(dt) {
  if (mode === 'mirror') {
    const a = g.tying && player.actions.tie_dastar; if (a && a.time > 6.6) a.time -= 5.23 / 5 * 4;   // un giro dura 1,046 s: il salto non si vede
    if (!g.dressing && mirrorGlass) {   // dastar: si guarda lo specchio da dietro la spalla destra, il viso è nel riflesso
      const p = player.pos, r = player.root.rotation.y, fx = Math.sin(r), fz = Math.cos(r); mirrorGlass.tag(player.root, tieCloth);
      want.set(p.x - fx * 0.55 - fz * 0.42, 1.82, p.z - fz * 0.55 + fx * 0.42); camera.position.lerp(want, Math.min(1, dt * 5));
      look.lerp(new THREE.Vector3(p.x + fx * 0.81, 1.7, p.z + fz * 0.81), Math.min(1, dt * 6)); camera.lookAt(look); snap = true; return;
    }
    const r = player.root.rotation.y, full = g.dressing, h = full ? 1.02 : 1.66, d = full ? 2.7 : 1.25; want.set(player.pos.x + Math.sin(r - 0.28) * d, h + (full ? 0.25 : 0.06), player.pos.z + Math.cos(r - 0.28) * d);
    camera.position.lerp(want, Math.min(1, dt * 5)); look.lerp(new THREE.Vector3(player.pos.x - Math.cos(r) * 0.2, h, player.pos.z + Math.sin(r) * 0.2), Math.min(1, dt * 6)); camera.lookAt(look); snap = true; return;
  }
  const npc = ui.talking && mode === 'walk' && !sitting && speaker();
  if (npc) {   // dialogo: sopra la spalla del giocatore, verso il viso di chi parla
    const p = player.pos, dx = npc.pos.x - p.x, dz = npc.pos.z - p.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, face = Math.atan2(dx, dz), rot = player.root.rotation;
    rot.y += Math.atan2(Math.sin(face - rot.y), Math.cos(face - rot.y)) * Math.min(1, dt * 6); yaw = face; pitch = 0.12;
    want.set(p.x - ux * 1.25 + uz * 0.5, p.y + 1.7, p.z - uz * 1.25 - ux * 0.5); camera.position.lerp(want, Math.min(1, dt * 4));
    look.lerp(new THREE.Vector3(p.x + dx * 0.65, p.y + 1.45, p.z + dz * 0.65), Math.min(1, dt * 4)); camera.lookAt(look); snap = true; return;
  }
  const rideV = vehicle(), driven = mode === 'drive' || onBike() || !!lent;
  if (firstPerson && mode !== 'bath' && mode !== 'dance') {
    const seated = driven, r = seated ? rideV.heading : yaw;
    if (seated) { yaw += rideV.heading - (moveCamera.last ?? rideV.heading); moveCamera.last = rideV.heading; } else moveCamera.last = undefined;
    const eye = seated ? SEAT_DROP + 0.78 : crouch ? 1.05 : 1.66, bob = seated ? 0 : (Math.abs(Math.sin(player.phase * 2 * Math.PI)) - 0.5) * Math.min(1, vel / 3) * 0.045;
    camera.position.set(player.pos.x + Math.sin(r) * 0.12, player.pos.y + eye + bob, player.pos.z + Math.cos(r) * 0.12);
    const Y = yaw + (behind() ? Math.PI : 0); look.set(Math.sin(Y) * Math.cos(pitch), -Math.sin(pitch), Math.cos(Y) * Math.cos(pitch)).add(camera.position); camera.lookAt(look); snap = true; return;
  }
  const moving = mode === 'walk' && vel > 1; if (moving && lookIdle > 1.8 && !axis('KeyS', 'ArrowDown', 'KeyS', 'ArrowDown')) { const d = Math.atan2(Math.sin(player.root.rotation.y - yaw), Math.cos(player.root.rotation.y - yaw)); if (Math.abs(d) < 2.2) yaw += d * Math.min(1, dt * 0.9); }
  const driving = driven, L = driving ? (lent ? lent.H.cam : onBike() ? 4.6 : g.tractor.attached ? 9 : 7) : mode === 'bath' ? 3.6 : 3.3;
  lookIdle += dt;
  if (driving && lookIdle > 1.6 && Math.abs(rideV.speed) > 0.5) { const t = rideV.heading; yaw += Math.atan2(Math.sin(t - yaw), Math.cos(t - yaw)) * Math.min(1, dt * 1.8); pitch += (0.24 - pitch) * dt; }
  const Y = yaw + (behind() ? Math.PI : 0);   // look behind: the same arm, turned round
  dir.set(-Math.sin(Y) * Math.cos(pitch), Math.sin(pitch), -Math.cos(Y) * Math.cos(pitch));
  const roof = driving ? (lent ? ROOF[lent.kind] ?? 1.9 : onBike() ? 1.4 : g.tractor.attached ? 2.5 : 2.3) : 0, h = driving ? Math.max(1.9, roof + 0.45) : mode === 'bath' ? 1.2 : 1.55, side = driving ? 0 : 0.38;
  const low = crouch && mode === 'walk' ? 0.45 : 0; want.set((driving ? rideV.pos.x : player.pos.x) - Math.cos(Y) * side, h - low + (mode === 'walk' ? player.pos.y : 0), (driving ? rideV.pos.z : player.pos.z) + Math.sin(Y) * side);
  if (snap) look.copy(want); else { look.x = THREE.MathUtils.damp(look.x, want.x, 16, dt); look.z = THREE.MathUtils.damp(look.z, want.z, 16, dt); look.y = THREE.MathUtils.damp(look.y, want.y, 7, dt); }
  // Braccio a molla: una sfera (non un punto) contro muri e mezzi grandi, partendo fuori dal proprio mezzo. Se il muro è troppo vicino
  // dietro al mezzo, la telecamera sale sopra il tetto invece di entrarci. A piedi no: sotto una veranda salirebbe oltre il tetto.
  const back = driving ? (lent ? lent.T.b + 0.4 : onBike() ? 0.9 : g.tractor.attached ? 6.5 : 2.4) : 1.3, cast = { r: driving ? 0.35 : 0.24, self: driving ? rideV : me, start: driving ? Math.min(back * 0.5, 2.5) : 0.3 };
  let free = clearDistance(look, dir, L * zoom, cast), lift = 0;
  for (let k = 1; driving && free < Math.min(back, L * zoom) && k <= 4; k++) { const p = Math.min(1.35, pitch + k * 0.28), c = Math.cos(p); camUp.set(-Math.sin(Y) * c, Math.sin(p), -Math.cos(Y) * c); const f = clearDistance(look, camUp, L * zoom, cast); if (f > free + 0.3) { free = f; lift = p - pitch; } }
  let swing = 0;   // on foot with a wall or the manji shed close behind: a lower or sideways arm with room, over the shoulder, never in the face
  if (!driving && free < 1.2) for (const [dp, dy] of [[-0.25, 0], [-0.5, 0], [0, 0.6], [0, -0.6], [0, 1.2], [0, -1.2]]) { const p = pitch + dp, c = Math.cos(p); camUp.set(-Math.sin(Y + dy) * c, Math.sin(p), -Math.cos(Y + dy) * c); const f = clearDistance(look, camUp, L * zoom, cast); if (f > free + 0.4) { free = f; lift = dp; swing = dy; } }
  camSwing = THREE.MathUtils.damp(camSwing, swing, 4, dt);
  camLift = THREE.MathUtils.damp(camLift, lift, Math.abs(lift) > Math.abs(camLift) ? 6 : 2, dt); if (Math.abs(camLift) > 0.01 || Math.abs(camSwing) > 0.01) { const p = pitch + camLift, c = Math.cos(p); dir.set(-Math.sin(Y + camSwing) * c, Math.sin(p), -Math.cos(Y + camSwing) * c); free = Math.min(free, clearDistance(look, dir, L * zoom, cast)); }
  camDist = free < camDist || snap ? free : camDist + (free - camDist) * Math.min(1, dt * 3);
  const fov = settings.fov + THREE.MathUtils.clamp((driving ? Math.abs(rideV.speed) * 0.9 : vel - 2.6) * 2.4, 0, 9); if (Math.abs(fov - camera.fov) > 0.05) { camera.fov = THREE.MathUtils.damp(camera.fov, fov, 3, dt); camera.updateProjectionMatrix(); }
  camPos.copy(look).addScaledVector(dir, camDist); camPos.y = Math.max(0.25, camPos.y); camera.position.copy(camPos); camera.lookAt(look); snap = false;
}

/* ---- Ciclo principale ---- */
const clock = new THREE.Timer(); let time = 0, slow = 0, fast = 0, mapT = 0; const v3 = new THREE.Vector3();
g.stats = { ms: 16 };
function frame() {
  requestAnimationFrame(frame);
  clock.update(); const raw = clock.getDelta(), dt = Math.min(0.05, raw);
  g.stats.ms += (raw * 1000 - g.stats.ms) * 0.05;
  if (playing || g.titleShot) tick(dt);
  // Risoluzione adattiva: meglio pochi pixel in meno che scatti.
  if (playing && document.visibilityState === 'visible') { if (g.stats.ms > 21) { slow += dt; fast = 0; } else { fast += dt; slow = 0; } if (slow > 1.5 && ratio > 0.8) { ratio = Math.max(0.8, ratio - 0.15); slow = 0; post.scale(ratio / top()); } if (fast > 12 && g.stats.ms < 17.4 && ratio < top()) { ratio = Math.min(top(), ratio + 0.1); fast = 0; post.scale(ratio / top()); } }   // solo il passaggio della scena: niente riallocazione di tutto }
}
function tick(dt) {
  time += dt; g.dt = dt; if (!mood) return; if (playing) passTime(dt);
  if (playing && (regrowT += dt) > 20) { regrowT = 0; g.tracks.regrow(20 / 2160, 1); g.grazed.regrow(20 / 2160); g.ruts.regrow(20 / 2160); }   // grass and crop grow back in about a game day and a half (24 min each)
  const w = weather.update(dt, innerHeight, save.day, save.clock), day = atmosphere(w);
  if (playing) {
    if (pressed.has('KeyT') && !ui.talking) weather.cycle();
    if (pressed.has('KeyM') && !ui.talking && !quests.busy) openMap();
    if (pressed.has('KeyP') && !ui.talking && !quests.busy && mode === 'walk' && !g.carrying && !g.party) phone();
    if (save.season && g.farm.fraction('cut') < 0.5) { g.health = cropHealth(g.health, save.season, w, dt); if (save.season === 2) sky.uLodge.value = THREE.MathUtils.damp(sky.uLodge.value, THREE.MathUtils.clamp((1.05 - g.health) * 2.2, 0, 1), 0.5, dt); }
    if (pressed.has('KeyV') && !ui.talking && mode !== 'mirror') setFirstPerson(!firstPerson);
    if ((pressed.has('KeyK') || pressed.has('KeyL')) && !ui.talking && !quests.busy && mode !== 'dance') music(pressed.has('KeyL'));
    if (pressed.has('KeyY') && !ui.talking) torchKey();
    if (pressed.has('Backspace') && !ui.talking) cancel();
    if (mode === 'walk') {
      hands(dt, ui.talking || quests.busy); walk(dt); g.tractor.update(dt, { x: 0, y: 0 }); g.bike.update(dt, { x: 0, y: 0 });
      target = null; let bd = 1e9;
      if (!ui.talking && !quests.busy) for (const i of interactions) { if (i.when && !i.when()) continue; const d = dist(i.at()) / i.r; if (d < 1 && d < bd) { bd = d; target = i; } }
      const grab = !target && !held && g.things.reach(player.pos.x + Math.sin(player.root.rotation.y) * 0.5, player.pos.z + Math.cos(player.root.rotation.y) * 0.5);
      const inField = (save.season !== 1 || g.feeding) && g.farm.index(player.pos.x, player.pos.z) >= 0 && !target;
      if (ui.talking || quests.busy || still > 0) ui.prompt(''); else if (sitting) ui.prompt('E', t(['Stand up', 'ਉੱਠੋ'])); else if (g.spar.on) ui.prompt(''); else if (held) ui.prompt('F', t(['Put down (click to throw)', 'ਰੱਖੋ (ਸੁੱਟਣ ਲਈ ਕਲਿੱਕ)'])); else if (grab && !inField) ui.prompt('F', t(['Pick up', 'ਚੁੱਕੋ'])); else ui.prompt('E', target ? (typeof target.label === 'function' ? target.label() : t(target.label)) : inField ? t(g.feeding ? ['Hold to scatter the khaad by hand', 'ਹੱਥੀਂ ਖਾਦ ਦਾ ਛੱਟਾ ਦੇਣ ਲਈ ਦੱਬੀ ਰੱਖੋ'] : save.season === 2 ? ['Hold to reap with the daati', 'ਦਾਤੀ ਨਾਲ ਵੱਢਣ ਲਈ ਦੱਬੀ ਰੱਖੋ'] : handJob(player.pos.x, player.pos.z) === 'khala' ? ['Hold: cut a batt or dig the khala with the kahi · R: raise a batt', 'ਦੱਬੀ ਰੱਖੋ: ਕਹੀ ਨਾਲ ਵੱਟ ਵੱਢੋ ਜਾਂ ਖਾਲ਼ ਪੁੱਟੋ · R: ਵੱਟ ਪਾਓ'] : ['Hold to dig with the kahi and sow by hand', 'ਕਹੀ ਨਾਲ ਪੁੱਟਣ ਤੇ ਛੱਟਾ ਦੇਣ ਲਈ ਦੱਬੀ ਰੱਖੋ']) : '');
      talkGap = ui.talking || quests.busy ? 0.4 : Math.max(0, talkGap - dt);   // l'E che chiude un dialogo non apre subito lo specchio (o altro) lì accanto
      if (target && !sitting && still <= 0 && talkGap <= 0 && pressed.has('KeyE')) { if (target.press) press(target); else target.act(); }
    } else { ui.prompt(''); if (mode === 'drive') drive(dt); else g.tractor.update(dt, { x: 0, y: 0 }); if (onBike()) riding(dt); else g.bike.update(dt, { x: 0, y: 0 }); if (lent) borrowing(dt); }
    g.spar.update(dt, g.blocking); g.gatka.update(dt, camera.position, pressed); g.chhauni.update(dt, camera.position); g.traffic.update(dt, player.pos, camera, save.clock, save.season); g.lend.update(dt, lent, player); g.harvester.update(dt, save.season, save.clock, camera.position); g.langar.update(dt, camera.position, () => inFist(fist('r'), 0.012)); g.things.update(dt, camera.position); body.x = player.pos.x; body.z = player.pos.z; body.y = mode === 'walk' || mode === 'dance' ? player.pos.y : 50; for (const k in g.npc) { const n = g.npc[k]; n.solid ??= person(n); n.solid.x = n.pos.x; n.solid.z = n.pos.z; }
    runLater(dt); g.explore.update(dt, player.pos, g.tractor); if (pressed.has('KeyJ') && !ui.talking && !quests.busy) g.explore.journal();
    if (save.season !== 2 && (g.pump || g.khala.volume() > 0.01)) water(dt);
    g.leading = g.cow.mode === 'lead' || !!g.stable?.led; if (g.leading) leadCow(dt); wedding.update(dt); estate.update(dt, camera.position);
    quests.update();
  }
  g.pet.pre(dt, keys); player.update(dt); if (onBike() && !boarding) g.bike.pose(player); if (playing) bathFrame(dt, w); tieFrame(dt); cloths?.update(renderer, dt, camera); if (mode !== 'walk') tool(null); gripTool(); khalaView.update(); for (const k in g.npc) { const n = g.npc[k], d = n.pos.distanceTo(camera.position); if (d < 60) { n.updateAt(dt, d); if (d < 7 && n.turns) n.turnTo(player.pos.x, player.pos.z, dt); } n.root.visible = d < 100; }
  crowd.update(dt, player.pos, camera, w.rain); wedding.animate(dt, camera);
  herd.update(dt, playing ? player.pos : null, camera, w); if (playing && mode === 'walk' && !climbing) tread(player, player.pos, vel > 3.5 ? 'run' : 'walk', false); g.pet.frame(dt, keys);
  for (const q of TEA) if (q.hand && hand) gripCup(q.cup, THREE.MathUtils.smoothstep(hand.getWorldPosition(v3).y - player.pos.y, 1.05, 1.35));
  if (g.carrying && hand) gripCup(glass, 0);
  if (g.cow.mode === 'lead' && hand) drawRope(); g.stable?.update(keys);
  pressFrame(dt); torchFrame();
  g.gatka.hold(player, playing && mode === 'walk' && !held && !g.carrying && !g.leading && !g.tool && !sitting && !save.job && !g.langar.serving && !g.spar.on && (still <= 0 || /^(gatka|stick)/.test(player.current)));
  if (playing) moveCamera(dt); else titleCamera(dt);
  particles.update(w, fx.sunColor, scene.environmentIntensity, settings.quality); weather.u.light.value.copy(particles.uLight.value); ground.updateRuts(g.ruts, camera.position, dt);
  haze.position.copy(camera.position); village.update(dt, time, w.rain, day); lamps.update(dt, camera.position); forest.update(camera); crops.update(camera);
  const bani = audio.path(save.clock, Math.hypot(camera.position.x - PLACES.gurdwara.x, camera.position.z - PLACES.gurdwara.z), playing);
  if (bani && bani !== heard) ui.toast(t(BANI[bani][2]), 5000); heard = bani;
  if (playing) { hud(dt); audio.frame({ cam: camera, dt, hour: save.clock, tractor: g.tractor, bike: g.bike, soft: ground.softAt, wet: sky.uWet.value, animals: herd.list, flock: herd.flock, pumpOn: g.pump, pumpAt: village.tankCenter, khaal: g.khala.volume(), windNow: sky.uWind.value, crop: fieldAt(player.pos.x, player.pos.z) ? 1 : 0.2, rain: w.rain, wind: w.wind, season: save.season, pond: Math.max(0, 1 - Math.hypot(player.pos.x - POND.x, player.pos.z - POND.z) / 45), evening: g.evening, music: musicLevel(), speaker: source === 'phone' && !g.party ? 'phone' : 'big' }); }
  else audio.frame({ cam: camera, dt, hour: save.clock, windNow: sky.uWind.value, pumpOn: false, crop: 0.5, rain: w.rain, wind: w.wind, season: save.season, pond: 0, evening: 0, music: 0 });
  pressed.clear();
  if (perf) perf.begin(); post.render(fx, time); if (perf) perf.end();
}
/* ?perf: tempo CPU attorno a post.render e tempo GPU dei suoi passaggi, per sapere chi frena. */
const perf = location.search.includes('perf') && (() => {
  const el = Object.assign(document.createElement('pre'), { style: 'position:fixed;left:6px;bottom:6px;z-index:99;margin:0;padding:4px 6px;font:11px monospace;color:#fff;background:#0009;pointer-events:none' }), timer = new GPUTimer(renderer), s = { cpu: 0, gpu: 0, frame: 0 };
  document.body.append(el); let t0 = 0, busy = false, last = performance.now(), shown = 0;
  return Object.assign(s, {
    begin() { t0 = performance.now(); if (!busy) timer.begin(); },
    end() {
      const now = performance.now(), i = renderer.info.render; s.cpu += (now - t0 - s.cpu) * 0.1; s.frame += (now - last - s.frame) * 0.1; last = now;
      if (!busy) { busy = true; timer.end().then(r => { if (r) s.gpu += (r.delta - s.gpu) * 0.2; busy = false; }); }
      if (now - shown > 250) { shown = now; el.textContent = `${(1000 / s.frame).toFixed(1)} fps  frame ${s.frame.toFixed(1)} ms\nrender cpu ${s.cpu.toFixed(1)} ms  gpu ${s.gpu.toFixed(1)} ms\ndraws ${i.drawCalls}  tris ${(i.triangles / 1e6).toFixed(2)} M  ratio ${ratio.toFixed(2)}\nprograms ${renderer.info.memory.programs ?? '-'}`; }
    },
  });
})();
if (perf) {   // misura da console: await perf.measure('wide') su una delle viste fisse del titolo
  const VIEWS = { gate: null, wide: [[40, 28, 90], [-20, 0, -40]], street: [[6, 1.7, 14], [-4, 1.6, -6]] };
  perf.measure = async (view, ms = 4000) => {
    if (view !== undefined) { perf.at = VIEWS[view]; await new Promise(r => setTimeout(r, 3000)); }
    const ft = [], i = renderer.info.render; let last = performance.now(), calls = 0, tris = 0, cpu = 0, gpu = 0, n = 0; const end = last + ms;
    await new Promise(res => { const f = () => { const now = performance.now(); ft.push(now - last); last = now; calls += i.drawCalls; tris += i.triangles; cpu += perf.cpu; gpu += perf.gpu; n++; if (now < end) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    ft.shift(); ft.sort((a, b) => a - b); const r1 = x => +x.toFixed(1);
    return { fps: r1(ft.length / (ms / 1000)), p50: r1(ft[ft.length >> 1]), p95: r1(ft[Math.floor(ft.length * 0.95)]), cpu: r1(cpu / n), gpu: r1(gpu / n), draws: Math.round(calls / n), tris: +(tris / n / 1e6).toFixed(2), programs: renderer.info.memory.programs };
  };
  perf.all = async () => ({ gate: await perf.measure('gate'), wide: await perf.measure('wide'), street: await perf.measure('street') });
}
if (perf) perf.load = loadTimes;
window.perf = perf;
let nav = null, path = null, navT = 0, heard = null;
const heading = () => mode === 'drive' || onBike() || lent ? vehicle().heading : player.root.rotation.y, here = () => mode === 'drive' || onBike() || lent ? vehicle().pos : player.pos;
const plan = () => { const to = nav?.mission ? goal() : nav; path = to ? route(here(), to) : null; return path; };
async function openMap() {
  keys.clear(); const p = here();
  await ui.fullMap({ x: p.x, z: p.z, heading: heading(), target: goal(), back: g.lend?.stop(), mine: myRide(), path, places: spots.map(s => ({ x: s.x, z: s.z, open: g.explore.found(s.id), name: g.explore.found(s.id) ? t(s.name) : '???' })), pick(to) { nav = to; return plan(); } });
  if (playing) lock();
}
function navigate(dt) {
  if (!nav || (navT -= dt) > 0) return; navT = 0.5; plan();
  if (path && Math.hypot(path.pts.at(-1)[0] - here().x, path.pts.at(-1)[1] - here().z) < 6) { nav = path = null; ui.toast(t(['You have arrived.', 'ਪਹੁੰਚ ਗਏ।'])); }
}
/* Segno sopra la testa di chi serve alla missione: rombo dorato col punto esclamativo, sempre leggibile da lontano. */
const mark = (() => {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 128; x.translate(64, 64); x.rotate(Math.PI / 4); x.fillStyle = '#2a1c05'; x.fillRect(-42, -42, 84, 84); x.fillStyle = '#f2b52a'; x.fillRect(-36, -36, 72, 72); x.rotate(-Math.PI / 4); x.fillStyle = '#2a1c05'; x.font = 'bold 66px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('!', 0, 4);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); m.visible = false; m.name = 'mission_mark'; scene.add(m); return m;
})(), headAt = new THREE.Vector3();
const wanted = () => g.gatka?.on || quests.busy || jobStop(save.job) ? null : g.npc[quests.step.on];
function hud(dt) {
  navigate(dt); working(dt);
  const at = goal(), p = player.pos, who = wanted(); let marked = false; mark.visible = !!who;
  if (who) {
    let head = null; who.root.traverse(o => { if (o.name === 'head') head ??= o; }); if (head) head.getWorldPosition(headAt); else headAt.copy(who.pos).setY(who.pos.y + 1.7);
    const far = headAt.distanceTo(camera.position), k = THREE.MathUtils.clamp(far * 0.065, 0.34, 2.6); mark.scale.setScalar(k); mark.position.set(headAt.x, headAt.y + 0.42 + k / 2 + Math.sin(performance.now() / 420) * 0.04, headAt.z);
    mark.visible = far < 25; marked = mark.visible && Math.abs(v3.copy(mark.position).project(camera).x) < 0.95 && v3.z < 1;   // da vicino basta il segno: via la freccia sullo schermo
  }
  const back = g.lend?.stop(), pin = (at, id, hide) => {   // segno della missione e, in oro-azzurro, dove riportare il mezzo in prestito
    const d = at ? Math.hypot(at.x - p.x, at.z - p.z) : 0; if (!at || d < 2.6 || hide) return ui.marker(null, 0, 0, id); v3.set(at.x, 2.35, at.z).project(camera); const behind = v3.z > 1;
    let x = (v3.x * 0.5 + 0.5) * innerWidth, y = (-v3.y * 0.5 + 0.5) * innerHeight; if (behind) { x = innerWidth - x; y = innerHeight - 90; }
    ui.marker(THREE.MathUtils.clamp(x, 40, innerWidth - 40), THREE.MathUtils.clamp(y, 150, innerHeight - 90), d, id);
  };
  pin(at, 'marker', marked); pin(back, 'back');
  if ((mapT -= dt) < 0) { mapT = 0.05; ui.map(p.x, p.z, heading(), at, path, back, myRide()); const h = here(), moving = mode === 'walk' || mode === 'drive' || mode === 'ride' || mode === 'borrow';
    const work = moving && g.farming, fm = fieldMap.update(0.05, g.farm, work && mode === 'walk' && save.season === 0 ? handJob(h.x, h.z) : work, h.x, h.z, moving && !quests.busy && !g.side() ? stepJob(quests.step) : null);   // a mano: il lavoro sotto i piedi, come il prompt (la cella davanti passa a khala appena seminata)
    if (fm) fm.hints = fm.job === 'khala' ? battanHints(g.khala, g.farm) : null; hintMarks.set(fm?.hints); ui.fieldMap(fm, h.x, h.z, heading()); }
  hintMarks.tick(performance.now() / 1000);
}
const fieldMap = new FieldMap(); let hintMarks;
let titleT = 0;
function titleCamera(dt) { if (perf?.at) { camera.position.set(...perf.at[0]); camera.lookAt(...perf.at[1]); return; } titleT += dt; const a = 0.4 + Math.sin(titleT * 0.05) * 0.12; camera.position.set(96 + Math.sin(titleT * 0.04) * 1.5, 1.75, 57); camera.lookAt(80 + a * 4, 2.6, 24); }

/* ---- Avvio ---- */
let hand, herd; const body = { x: 0, z: 0, r: 0.3, h: 1.75, y: 0, ref: me }; movers.add(body);
const person = n => { const b = { x: n.pos.x, z: n.pos.z, r: 0.3, h: 1.7, ref: { person: n } }; movers.add(b); return b; };
async function init() {
  manager.onProgress = (_, n, tot) => { $('load').firstElementChild.style.width = `${n / tot * 100}%`; if (!g.titleShot) $('b-play').textContent = n < tot ? t(['Loading', 'ਲੋਡ ਹੋ ਰਿਹਾ']) + ` ${Math.round(n / tot * 100)}%` : t(['Preparing the pind…', 'ਪਿੰਡ ਤਿਆਰ ਹੋ ਰਿਹਾ…']); };
  const TIPS = [['Doaba is the land between the Beas and the Sutlej.', 'ਦੁਆਬਾ ਬਿਆਸ ਤੇ ਸਤਲੁਜ ਦੇ ਵਿਚਕਾਰਲੀ ਧਰਤੀ ਹੈ।'], ['Winter rain helps the wheat. April storms flatten it.', 'ਸਿਆਲ ਦਾ ਮੀਂਹ ਕਣਕ ਲਈ ਚੰਗਾ, ਵਿਸਾਖ ਦਾ ਝੱਖੜ ਮਾੜਾ।'], ['Music plays only from your phone or a vehicle. The rest is nature.', 'ਗਾਣੇ ਸਿਰਫ਼ ਫ਼ੋਨ ਜਾਂ ਗੱਡੀ ’ਤੇ। ਬਾਕੀ ਸਭ ਕੁਦਰਤ।'], ['Press J to see which places you still have to discover.', 'J ਦੱਬ ਕੇ ਵੇਖੋ ਕਿਹੜੀਆਂ ਥਾਂਵਾਂ ਲੱਭਣੀਆਂ ਬਾਕੀ ਨੇ।'], ['Hold E in your field to work it by hand.', 'ਹੱਥੀਂ ਵਾਹੀ ਲਈ ਆਪਣੇ ਖੇਤ ਵਿੱਚ E ਦੱਬੀ ਰੱਖੋ।']]; let tip = Math.floor(Math.random() * TIPS.length); const showTip = () => { $('tip').textContent = t(TIPS[tip++ % TIPS.length]); }; showTip(); const tips = setInterval(showTip, 4000);
  preloadGround(); audio.prepare();   // the audio graph is built while the main thread waits for downloads
  const [clips, colliders, anims] = await Promise.all([loadModels(['buildings', 'props', 'trees', 'crops', 'vehicles', 'traffic', 'kit', 'animals', 'people', 'places', 'dastars', 'anims']), fetch('models/buildings-colliders.json').then(r => r.json()).catch(() => ({})), fetch('models/anims.json').then(r => r.json()).catch(() => ({}))]); lap('models');
 
  weather = new Weather(scene, audio); weather.onChange = k => { if (playing) ui.toast(t(KINDS[k].name)); g.refreshStats(); };
  ground = await createGround(g.farm, weather.u.rain); lap('ground'); khalaView = createKhala(scene, ground.group.children[0].material, g.khala); hintMarks = new HintMarks(scene); village = createVillage(scene, colliders, camera); lap('village'); lamps = createNightLights(scene); estate = new Estate(scene, g); canopy = createCanopy(); scene.add(ground.group, canopy.mesh);
  forest = new Forest(scene, renderer); crops = new CropScatter(scene, g.farm, ground.grassAt, renderer); crops.tracks = g.tracks; crops.grazed = g.grazed; lap('vegetation');
  g.tractor = new Tractor(scene); g.things = new Things(scene); g.bike = new Bike(scene, 68.5, 26.6, Math.PI - 0.35);   // la Bullet a nord del trattore, verso la strada: nessuno dei due blocca l'altro
  particles = new Particles(scene, settings.quality); g.particles = particles; for (const v of [g.tractor, g.bike]) Object.assign(v, { fx: particles, soft: ground.softAt }); g.explore = new Explore(scene, g, colliders);
  const known = registerClips([...clips.people, ...clips.anims]); for (const k in anims) if (known[k]) known[k].root = anims[k].root, known[k].marks = anims[k].marks, known[k].speed = anims[k].speed;   // curve di avanzamento, contatti, m/s del passo
  const hv = (x, z) => toWorld(PLACES.haveli, x, z);
  g.spots = { bebe: hv(-6, 4.4), mirror: { ...hv(-3.4, -1.75), face: Math.PI / 2 }, almirah: hv(-5, -1.5), bed: hv(2.6, -1.95), shed: hv(6, 2.7), shedAngle: Math.PI, gate: hv(0, 9), starter: toWorld(PLACES.motor, -0.6, 2.1), tank: toWorld(PLACES.tubewell, 0, 0), gurdwara: toWorld(PLACES.gurdwara, 0, -1.6), shop: toWorld(PLACES.shop, 0, 2.6), mistri: hv(3.4, 10.4) };
  player = new Player(who === 'f' && has('player_f') ? 'player_f' : 'player', scene); const st = hv(0, 2); player.pos.set(save.at?.[0] ?? st.x, 0, save.at?.[1] ?? st.z); player.root.rotation.y = yaw = save.at ? Math.PI / 2 : Math.atan2(g.spots.bebe.x - st.x, g.spots.bebe.z - st.z);   // la prima volta si guarda Bebe nel vehra, non il cancello
  if (who === 'f') drape(save.chunni); else setDastar(player, save.style, save.color); wear(save.outfit, save.cloth); setFirstPerson(firstPerson);
  hand = player.bone(/hand.*r$|r.*hand$/i);
  const npc = (k, src, x, z, a, anim) => { const n = g.npc[k] = new Actor(cast(src), scene); n.pos.set(x, floorAt(x, z), z); n.root.rotation.y = a; n.play(anim, 0); return n; };
  npc('bebe', 'bebe', g.spots.bebe.x, g.spots.bebe.z, 1.2, 'idle').turns = true;
  npc('bapu', 'bapu', 4.9, -3.6, 0.5, 'sit'); npc('taya', 'bapu', -4.9, 3.4, 2.4, 'sit');
  npc('yaar', 'yaar', 88.6, 22.4, 2, 'talk').turns = true; npc('arhtiya', 'arhtiya', 24.6, 174.5, -1.4, 'idle').turns = true;
  npc('chacha', 'kisaan', 92.5, 29.2, 0.6, 'idle').turns = true; npc('bibi', 'chachi', 3.4, 31, -1.5, 'idle').turns = true;
  setTea({ ...hv(-7, 1.4), a: 0, price: 0 }, { ...toWorld(PLACES.shop, 2.2, 3.4), a: 0, price: 10 });
  { const s = stall(), p = STALL, a = outward(); s.position.set(p.x, floorAt(p.x, p.z), p.z); s.rotation.y = a; scene.add(s); addBox(p.x, p.z, 1.7, 1.3, 1.9, a); }   // hatti dei vestiti
  lap('player+npc'); clipsKnown = known; crowd = new Crowd(scene, known); lap('crowd'); g.spar = new Spar(scene, g); g.gatka = new Gatka(scene, g); g.langar = new Langar(scene, g); g.traffic = new TrafficView(scene, { audio }); g.lend = new Lend(g, g.traffic, audio); g.harvester = new Harvester(g.traffic); interactions.push(...g.lend.actions(borrowRide, () => !g.carrying && !g.leading && !held)); interactions.push(...g.langar.actions(idleHands)); wedding = new Wedding(scene, g, known); village.findLamps(scene); lap('traffic+wedding');
  herd = new Herd(clips.animals, scene); herd.grazed = g.grazed; Object.assign(herd, { fx: particles, soft: ground.softAt, ruts: g.ruts, tread: a => tread(a, a.pos, a.name, a === g.lend?.deal?.ride?.a) }); g.herd = herd; g.pet = new Pet(g); g.chhauni = new Chhauni(scene, g, known, herd); interactions.push(...g.chhauni.actions(idleHands)); const an = (...a) => herd.add(...a);
  g.cow = an('buffalo', g.spots.shed.x, g.spots.shed.z, 0, true);
  const cow2 = hv(6, -0.6); an('cow', cow2.x, cow2.z, g.spots.shedAngle, true);
  for (const [n, x, z, a] of [['buffalo', 34, -78, 1], ['buffalo', 40, -76, 2.4], ['cow', 28, -74, -0.6], ['dog', 8.2, 12.6, 2], ['dog', -11, -5, 0.4], ['dog', 78, 36, 1], ['rooster', 67.8, 45, 1], ['rooster', -14, 10, 2], ['egret', 99, 57, 0], ['egret', 104, 60, 2], ['egret', 101, 63, 1], ['egret', 34, -90, 1], ['egret', -204, 18, 1],
    ['peacock', -228, 30, 1], ['peacock', -40, 108, 2], ['peacock', 98, -14, 0.4], ['goat', -60, 104, 0], ['goat', -58, 107, 1], ['goat', -63, 109, 2.4], ['goat', 160, -40, 3], ['goat', 162, -44, 1], ['cow', 178, -40, 2], ['cow', 181, -36, 0.5], ['buffalo', 176, -44, 1], ...animals]) an(n, x, z, a);
  for (const [x, z] of [[0, 0], [0.1, 0.48]]) { const o = spawn('milk_can'); o.position.set(CANS.x + x, floorAt(CANS.x + x, CANS.z + z), CANS.z + z); o.rotation.y = z * 4; scene.add(o); }   // i bidoni pronti vicino al cancello
  glass = spawn('lassi_glass'); glass.visible = false; scene.add(glass);
  {   // kaddu time: tre kaddu sulla vel lungo il muro del vehra; si colgono solo durante la missione
    const geo = new THREE.SphereGeometry(0.22, 14, 10), skin = new THREE.MeshStandardMaterial({ color: 0xd9822b, roughness: 0.7 }), leaf = new THREE.MeshStandardMaterial({ color: 0x3f6b2a, roughness: 0.9 });
    const vine = [0, 1, 2].map(i => { const p = hv(-8 + i * 0.9, 7.6), y = floorAt(p.x, p.z), o = new THREE.Mesh(geo, skin), l = new THREE.Mesh(geo, leaf); o.scale.y = 0.72; o.position.set(p.x, y + 0.15, p.z); l.scale.set(2.2, 0.25, 1.8); l.position.set(p.x + 0.2, y + 0.04, p.z - 0.15); o.castShadow = true; scene.add(o, l); return o; });
    g.spots.kaddu = hv(-7.1, 7.6); g.picked = 0; g.vine = v => { g.picked = 0; for (const o of vine) o.visible = v; };
    interactions.push({ at: () => vine.find(o => o.visible)?.position ?? g.spots.kaddu, r: 1.6, label: ['Pick the kaddu', 'ਕੱਦੂ ਤੋੜੋ'], when: () => quests.step.kaddu && vine.some(o => o.visible), act() { (vine.find(o => o.visible && o.position.distanceTo(player.pos) < 1.6) ?? vine.find(o => o.visible)).visible = false; g.picked++; audio.ui('good'); } });
  }
  rope = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(39), 3)), new THREE.LineBasicMaterial({ color: 0xc8a86a })); rope.frustumCulled = false; rope.visible = false; scene.add(rope, tieCloth);
  lap('herd+props'); ui.drawMap(); lap('map'); await g.setSeason(save.season); lap('season'); quests = new Quests(g, save.step);
  Object.defineProperties(g, Object.getOwnPropertyDescriptors({ weather, crowd, estate, wedding, post, sky, fx, audio, scene, camera, renderer, player, ui, village, crops, forest, get quests() { return quests; }, get mode() { return mode; }, view(y, p) { yaw = y; pitch = p; snap = true; }, mount, dismount, ride, keys, pressed, tick, things: g.things, clips: known, get held() { return held; } }));   // descrittori, non Object.assign: i getter restano vivi per window.game
  window.game = g;
  { const at = (x, z) => { const p = hv(x, z); return new THREE.Vector3(p.x, floorAt(p.x, p.z), p.z); }; lap('quests'); cloths = hangCloth(scene, renderer, { tractor: g.tractor?.obj, line: [at(2.6, 5.6), at(5.6, 5.6)] }); await cloths?.warm(renderer); g.cloths = cloths; lap('clothWarm'); }   // stoffa libera sulla GPU (clothsim.js)
  mirrorGlass = makeMirror(scene, camera);
  lap('mirror'); $('b-play').textContent = t(['Preparing shaders…', 'ਸ਼ੇਡਰ ਤਿਆਰ ਹੋ ਰਹੇ…']); await warmUp();
  clearInterval(tips); $('tip').hidden = $('load').hidden = true; const b = $('b-play'); b.disabled = false; playLabel(); b.focus(); $('b-new').hidden = !saved;
  g.titleShot = true; frame(); lap('firstFrameCpu'); requestAnimationFrame(() => requestAnimationFrame(() => { lap('firstFrames'); loadTimes.total = Math.round(performance.now()); loadTimes.ktx2 = ktx2Span(); }));
}
/* Riscaldamento: tutto visibile per un attimo e compilato per il passaggio vero della scena (MRT, MSAA) e per le ombre,
   così la partita non si ferma a compilare quando appare qualcosa di nuovo (vestiti a 13 m, matrimonio, pioggia, LOD). */
async function warmUp() {
  for (const a of Actor.all) prepareCloth(a);
  wetCloth(player, 1e-4, 1e-4); player.wetU.value.set(0, 0);   // gli hook della stoffa bagnata nascono alla prima pioggia: 2,6 s di compilazione su WebGL
  const late = ['ganna_load', 'trolley'].filter(has).map(n => scene.add(spawn(n)).children.at(-1));   // carichi che il traffico crea dopo (canne, trolley col grano)
  weather.camera = camera; weather.roofs(renderer, scene, trees, spawn, has); relight(true);   // tetti per la pioggia e prima luce del cielo
  const saved = [];
  scene.traverse(o => { saved.push([o, o.visible, o.frustumCulled, o.count]); o.visible = true; o.frustumCulled = false; if (o.isInstancedMesh && !o.count) o.count = 1; }); lap('warmPrep');
  const sp = post.scenePass;
  renderer.setRenderTarget(sp.renderTarget); renderer.setMRT(sp.getMRT());
  await renderer.compileAsync(scene, camera); lap('compileAsync');   // compiled while the KTX2 workers still transcode: programs don't depend on the texture data
  await texturesReady(); lap('texturesReady');   // never show a material before its photo textures arrive
  renderer.setRenderTarget(null); renderer.setMRT(null); await mirrorGlass?.warm(renderer, player.root, tieCloth); lap('mirrorWarm');
  sun.shadow.needsUpdate = true; post.render(fx, 0); lap('warmFrame');   // un fotogramma vero (sotto la schermata di caricamento): ombre e post
  for (const [o, v, f, c] of saved) { o.visible = v; o.frustumCulled = f; if (o.isInstancedMesh) o.count = c; }
  scene.remove(...late);
}
function play() { audio.start(); $('title').hidden = true; $('hud').hidden = false; const first = !quests.started; playing = true; snap = true; lock(); if (first) { quests.started = true; quests.begin(); g.refreshStats(); audio.ui("good"); } }
function pause() { if (!playing) return; playing = false; keys.clear(); $('title').hidden = false; playLabel(); g.persist(); }
$('b-play').onclick = play;
const panel = on => { $('settings').hidden = !on; $('t-main').hidden = on; if (on) drawSettings($('settings'), applySetting, () => panel(false)); (on ? $('settings').querySelector('button') : $('b-set')).focus(); };
$('b-set').onclick = () => panel(true);
$('b-saves').onclick = () => {
  const r = $('settings'), current = () => { if (!quests || !(quests.started || saved)) return null; g.persist(); return { save, who, title: quests.step.title }; };
  drawSaves(r, current, s => { localStorage.setItem(KEY, JSON.stringify(s.save)); localStorage.setItem('pind-who', s.who); location.reload(); }, () => { panel(false); $('b-saves').focus(); });
  r.hidden = false; $('t-main').hidden = true; r.querySelector('button:not(:disabled)').focus();
};
$('b-prog').onclick = () => {
  const r = $('settings'); if (quests && (quests.started || saved)) g.persist();
  drawProgress(r, progress(save, { steps, story, saga, spots, plots, upgrades: UPGRADES }), () => { panel(false); $('b-prog').focus(); });
  r.hidden = false; $('t-main').hidden = true; r.querySelector('button').focus();
};
$('b-new').onclick = () => { if (confirm(t(['Erase your progress and start over?', 'ਸਾਰੀ ਤਰੱਕੀ ਮਿਟਾ ਕੇ ਮੁੜ ਸ਼ੁਰੂ ਕਰੀਏ?']))) { localStorage.removeItem(KEY); location.reload(); } };
function playLabel() { $('b-play').textContent = t(quests?.started || saved ? ['Continue', 'ਜਾਰੀ ਰੱਖੋ'] : ['Play', 'ਖੇਡੋ']); }
for (const b of document.querySelectorAll('[data-who]')) b.onclick = () => { if (b.dataset.who === who) return; localStorage.setItem('pind-who', b.dataset.who); if (quests?.started || saved) g.persist(); location.reload(); };
for (const b of document.querySelectorAll('[data-lang]')) b.onclick = () => { setLang(b.dataset.lang); if (quests) { playLabel(); quests.show(); g.refreshStats(); } };
applyStatic();
init().catch(e => { console.error(e); $('b-play').textContent = 'Error: ' + e.message; });
