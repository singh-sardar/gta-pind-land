import * as THREE from 'three';
import { WaterMesh } from 'three/addons/objects/WaterMesh.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { sky } from './weather.js';
import { makeMotor } from './motor.js';
import { heightAt } from './ground.js';
import { addBox, addCircle, floorAt as floor } from './physics.js';
import { model, spawn, photoMaterial } from './assets.js';
import { materialColor, positionWorld, vec2, vec3, vec4 } from 'three/tsl';
import { vnoise } from './tsl.js';
import { toWorld, PLACES, POND, KHAAL, CANAL, WORLD, houses, trees, props, poleLines, extras } from './layout.js';

/** Pavimento: terreno più tutto ciò su cui si può salire. */
export const floorAt = (x, z, y = 0) => floor(x, z, y, heightAt(x, z));

// Intonaci nella tinta della casa; le texture che assets.js non conosce (case d..h) diventano foto anche loro, ripetute ogni 2 m.
const tinted = (root, tint) => root.traverse(o => {
  if (!o.isMesh) return;
  const f = m => { const id = /^tex_(.+?)(?:__.*)?(?:\.\d+)?$/.exec(m.name)?.[1]; return tint && /^(painted_plaster|plastered_wall)/.test(id) ? photoMaterial(id, new THREE.Color(tint), m) : id && !m.map ? photoMaterial(id, m.color, m) : m; };
  o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material);
});

function waterNormals() {
  const s = 256, d = new Uint8Array(s * s * 4), H = (x, y) => { let v = 0; for (const [a, b, c] of [[1, 2, 0], [3, -1, 1], [-2, 5, 2], [7, 3, 4], [-5, -8, 1], [11, 6, 3]]) v += Math.sin((x * a + y * b) / s * 2 * Math.PI + c) / Math.hypot(a, b); return v; };
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const n = new THREE.Vector3(H(x - 1, y) - H(x + 1, y), H(x, y - 1) - H(x, y + 1), 0.12).normalize(), k = (y * s + x) * 4;
    d[k] = n.x * 127 + 128; d[k + 1] = n.y * 127 + 128; d[k + 2] = n.z * 127 + 128; d[k + 3] = 255;
  }
  const t = new THREE.DataTexture(d, s, s); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** Fonde gli oggetti fermi in poche mesh per materiale e per zona di 96 m: molte meno chiamate di disegno (sono loro a costare CPU con WebGPU), il culling resta. */
/** Variazione di tinta a bassa frequenza nello spazio del mondo: rompe la ripetizione delle foto sui muri lunghi. */
const varied = new WeakSet();
function vary(m) {
  if (varied.has(m) || !m.isNodeMaterial || !/^tex_/.test(m.name) || /cotton/.test(m.name)) return;
  varied.add(m);
  const p = positionWorld, n = vnoise(vec2(p.x.add(p.z), p.y.mul(0.7)).mul(0.13)).mul(0.65).add(vnoise(vec2(p.x.sub(p.z), p.y).mul(0.45)).mul(0.35));
  m.colorNode = (m.colorNode ?? materialColor).mul(vec4(vec3(n.mul(0.26).add(0.87)), 1)); m.needsUpdate = true;
}

/* Da lontano (oltre NEAR dal centro della zona) un edificio diventa la sua scatola, appena più piccola così da vicino sparisce dentro il modello vero.
   Una sola mesh per zona e un solo materiale, di un colore spento: nella foschia una scatola chiara al sole risaltava troppo. */
const NEAR = 360, CELL = 96, farMat = new THREE.MeshStandardMaterial({ color: 0x6f675d, roughness: 0.95 }), BOX = new THREE.Box3(), V = new THREE.Vector3(), SHRINK = new THREE.Vector3(0.97, 0.98, 0.97);
function farBoxes(list) {
  const geos = list.map(({ box }) => { const g = new THREE.BoxGeometry(1, 1, 1); box.getSize(V).multiply(SHRINK); g.scale(V.x, V.y, V.z); box.getCenter(V); return g.translate(V.x, V.y - 0.01, V.z); });
  const m = new THREE.Mesh(mergeGeometries(geos), farMat); m.receiveShadow = true; return m;
}
/* Le mesh d'ombra stanno sul layer SHADE: le vede solo la camera delle ombre del sole (createVillage lo aggiunge alle cascate). */
const SHADE = 2, shadeMat = { [THREE.FrontSide]: new THREE.MeshBasicMaterial({ side: THREE.FrontSide }), [THREE.BackSide]: new THREE.MeshBasicMaterial({ side: THREE.BackSide }), [THREE.DoubleSide]: new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }) };
function bake(scene, roots) {
  const cells = new Map(), zones = new Map(), zone = k => { if (!zones.has(k)) { const [i, j] = k.split(',').map(Number); zones.set(k, { x: (i + 0.5) * CELL, z: (j + 0.5) * CELL, near: [], boxes: [], far: null }); } return zones.get(k); };
  for (const root of roots) {
    root.updateMatrixWorld(true); const cell = `${Math.floor(root.position.x / CELL)},${Math.floor(root.position.z / CELL)}`;
    if (root.userData.far) zone(cell).boxes.push({ box: BOX.setFromObject(root).clone() });
    root.traverse(o => {
      if (!o.isMesh) return; const k = `${cell}|${o.material.uuid}`, g = new THREE.BufferGeometry(), src = o.geometry, n = src.attributes.position.count;
      for (const a of ['position', 'normal', 'uv']) g.setAttribute(a, src.attributes[a]?.clone() ?? new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      if (o.material.vertexColors) { const c = src.attributes.color, d = new Float32Array(n * 4).fill(1); if (c) for (let i = 0; i < n; i++) { d[i * 4] = c.getX(i); d[i * 4 + 1] = c.getY(i); d[i * 4 + 2] = c.getZ(i); if (c.itemSize > 3) d[i * 4 + 3] = c.getW(i); } g.setAttribute('color', new THREE.BufferAttribute(d, 4)); }
      g.setIndex(src.index ? [...src.index.array] : Array.from({ length: n }, (_, i) => i)); g.applyMatrix4(o.matrixWorld);
      if (!cells.has(k)) cells.set(k, { material: o.material, list: [], cell }); cells.get(k).list.push(g);
    });
    scene.remove(root);
  }
  const shades = new Map();   // ombre: una sola mesh per zona e per lato invece di una per materiale (le ombre erano metà delle chiamate)
  for (const { material, list, cell } of cells.values()) {
    vary(material); const m = new THREE.Mesh(mergeGeometries(list), material); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); zone(cell).near.push(m);
    const casts = !/^(grime|crack)/.test(material.name), plain = !material.alphaTest && !material.alphaMap && !material.transparent && !material.castShadowNode && !material.positionNode;
    m.castShadow = casts && !plain;
    if (casts && plain) { const k = `${cell}|${material.side}`; if (!shades.has(k)) shades.set(k, { side: material.side, cell, list: [] }); shades.get(k).list.push(m.geometry); }
  }
  for (const { side, cell, list } of shades.values()) {
    const g = mergeGeometries(list.map(x => new THREE.BufferGeometry().setAttribute('position', x.attributes.position).setIndex(x.index)));
    const m = new THREE.Mesh(g, shadeMat[side]); m.castShadow = true; m.receiveShadow = false; m.matrixAutoUpdate = false; m.layers.set(SHADE); scene.add(m); zone(cell).near.push(m);
  }
  for (const z of zones.values()) if (z.boxes.length) { z.far = farBoxes(z.boxes); z.far.visible = false; scene.add(z.far); z.boxes = null; }
  return [...zones.values()];
}

export function createVillage(scene, colliders, camera) {
  const animated = [], still = [];
  const put = (name, place, tint) => {
    const o = spawn(name); o.position.set(place.x, 0, place.z); o.rotation.y = (place.rot ?? 0) * Math.PI / 2;
    tinted(o, tint); o.userData.far = true;
    scene.add(o); if (place !== PLACES.nishan) still.push(o);   // la Nishan Sahib del pind ha la bandiera che sventola
    for (const c of colliders[name] ?? []) {
      const p = toWorld(place, c.x, c.z), odd = (place.rot ?? 0) & 1;
      addBox(p.x, p.z, odd ? c.d : c.w, odd ? c.w : c.d, c.h ?? 3);
    }
    return o;
  };
  for (const h of houses) put(h.kind, h, h.tint);
  put('player_haveli', PLACES.haveli); put('motor_kotha', PLACES.motor); put('gurdwara', PLACES.gurdwara); put('langar', PLACES.langar); put('sarovar', PLACES.sarovar); put('joda_ghar', PLACES.joda); put('shop', PLACES.shop);
  put('water_tower', PLACES.tower); put('mandi_shed', PLACES.mandi); put('sath_platform', PLACES.sath);
  for (const [name, place] of extras) put(name, place);
  const tubewell = put('tubewell', PLACES.tubewell);
  const nishan = put('nishan_sahib', PLACES.nishan);
  const flag = nishan.getObjectByName('flag');

  for (const [name, x, z, a] of props) {   // i mezzi parcheggiati sono di borrow.js
    const o = spawn(name); o.position.set(x, 0, z); o.rotation.y = a; scene.add(o); still.push(o);
    // Solido vero: il rettangolo del modello, ruotato con lui. Tondi solo i mucchi.
    o.rotation.y = 0; const b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3()), ct = b.getCenter(new THREE.Vector3()).sub(o.position); o.rotation.y = a; o.updateMatrixWorld(true);
    const cx = x + ct.x * Math.cos(a) + ct.z * Math.sin(a), cz = z - ct.x * Math.sin(a) + ct.z * Math.cos(a);
    if (/gohara|tuuri|heap|nalka/.test(name)) addCircle(cx, cz, Math.min(sz.x, sz.z) * 0.46, sz.y); else if (sz.y > 0.2) addBox(cx, cz, Math.max(0.2, sz.x * 0.92), Math.max(0.2, sz.z * 0.92), name === 'manji' ? 0.46 : sz.y, a);
  }
  for (const t of trees) if (t.kind === 'hedge') addBox(t.x, t.z, 2.1, 0.6, 0.9, t.a); else if (/pot$/.test(t.kind)) addCircle(t.x, t.z, 0.2, 0.5); else if (t.r) addCircle(t.x, t.z, t.kind === 'bohar' ? t.r : t.r * Math.max(0.8, t.s), 6);

  /* Cartello d'ingresso (nome inventato) */
  const board = document.createElement('canvas'); board.width = 1024; board.height = 512; const bg = board.getContext('2d');
  bg.fillStyle = '#0f5a34'; bg.fillRect(0, 0, 1024, 512); bg.strokeStyle = bg.fillStyle = '#f6f3e8'; bg.lineWidth = 12; bg.strokeRect(24, 24, 976, 464); bg.textAlign = 'center';
  bg.font = '700 140px "Gurmukhi MN","Mukta Mahee",sans-serif'; bg.fillText('ਖੁਸ਼ਹਾਲਪੁਰ', 512, 215); bg.font = '600 84px "Avenir Next",sans-serif'; bg.fillText('KHUSHHALPUR', 512, 330); bg.font = '600 50px "Avenir Next","Gurmukhi MN",sans-serif'; bg.fillText('DOABA  ·  ਦੁਆਬਾ', 512, 425);
  const boardTex = new THREE.CanvasTexture(board); boardTex.colorSpace = THREE.SRGBColorSpace; boardTex.flipY = false; boardTex.anisotropy = 8;
  scene.traverse(o => { if (o.isMesh) for (const m of [o.material].flat()) if (m.name === 'sign_face') { m.map = boardTex; m.color.set(0xffffff); m.needsUpdate = true; } });

  /* Specchio sotto la veranda */
  const mirror = new THREE.Group(); mirror.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.03), new THREE.MeshStandardMaterial({ color: 0x5a3217, roughness: 0.6 })));
  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.62), new THREE.MeshStandardMaterial({ color: 0xdfe6ea, metalness: 1, roughness: 0.04 })); glassPane.position.z = 0.017; mirror.add(glassPane);
  const mp = toWorld(PLACES.haveli, -3.4, -2.56); mirror.position.set(mp.x, 1.75, mp.z); mirror.rotation.y = Math.PI / 2; scene.add(mirror);

  /* Almirah d'acciaio per i vestiti, accanto allo specchio */
  // Lamiera verniciata a smalto: spennellate verticali, graffi attorno alle maniglie, sporco in basso (texture disegnata, niente file).
  const paint = document.createElement('canvas'); paint.width = 256; paint.height = 512; const pc = paint.getContext('2d');
  pc.fillStyle = '#6f8f86'; pc.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 900; i++) { const x = Math.random() * 256, l = 20 + Math.random() * 120; pc.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,20,10'},${0.015 + Math.random() * 0.03})`; pc.fillRect(x, Math.random() * 512 - l / 2, 1 + Math.random() * 2, l); }
  for (let i = 0; i < 60; i++) { const x = 100 + Math.random() * 56, y = 200 + Math.random() * 110; pc.strokeStyle = `rgba(200,205,200,${0.25 + Math.random() * 0.3})`; pc.lineWidth = 0.6; pc.beginPath(); pc.moveTo(x, y); pc.lineTo(x + (Math.random() - 0.5) * 14, y + (Math.random() - 0.5) * 6); pc.stroke(); }
  const dirt = pc.createLinearGradient(0, 400, 0, 512); dirt.addColorStop(0, 'rgba(60,45,30,0)'); dirt.addColorStop(1, 'rgba(60,45,30,0.45)'); pc.fillStyle = dirt; pc.fillRect(0, 400, 256, 112);
  const paintTex = new THREE.CanvasTexture(paint); paintTex.colorSpace = THREE.SRGBColorSpace; paintTex.anisotropy = 4;
  const steel = new THREE.MeshStandardMaterial({ name: 'almirah_paint', map: paintTex, metalness: 0.25, roughness: 0.42 }), trim = new THREE.MeshStandardMaterial({ name: 'almirah_trim', color: 0x26302c, metalness: 0.3, roughness: 0.6 });
  const chrome = new THREE.MeshStandardMaterial({ name: 'almirah_chrome', color: 0xc8ccd0, metalness: 1, roughness: 0.25 }), alm = new THREE.Group();
  const slab = (w, h, d, x, y, z, m, r = 0) => { const b = new THREE.Mesh(r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; alm.add(b); };
  slab(0.95, 1.8, 0.44, 0, 1.0, 0, steel, 0.012); slab(0.99, 0.05, 0.48, 0, 1.92, 0, steel, 0.01); slab(0.9, 0.1, 0.4, 0, 0.05, 0, trim);   // cassa, cornice in alto, zoccolo
  slab(0.006, 1.7, 0.012, 0, 1.0, 0.222, trim);   // fessura fra le ante
  for (const k of [-1, 1]) {
    slab(0.46, 1.7, 0.018, k * 0.236, 1.0, 0.226, steel, 0.006);   // anta
    for (const [y, h] of [[1.43, 0.72], [0.6, 0.72]]) slab(0.34, h, 0.012, k * 0.236, y, 0.238, steel, 0.005);   // pannelli stampati in rilievo
    slab(0.018, 0.2, 0.022, k * 0.035, 1.02, 0.25, chrome, 0.006); for (const y of [0.93, 1.11]) slab(0.022, 0.02, 0.02, k * 0.035, y, 0.24, chrome);   // maniglia con i due attacchi
    for (const y of [0.25, 1.0, 1.75]) slab(0.016, 0.06, 0.016, k * 0.468, y, 0.226, chrome);   // cerniere
  }
  slab(0.05, 0.09, 0.006, 0.07, 1.2, 0.238, chrome, 0.002); slab(0.008, 0.02, 0.004, 0.07, 1.2, 0.242, trim);   // piastra della serratura con la toppa
  const al = toWorld(PLACES.haveli, -5, -2.3); alm.position.set(al.x, 0, al.z); alm.rotation.y = Math.PI / 2; scene.add(alm); addBox(al.x, al.z, 0.46, 0.95, 1.9);

  /* Pali e cavi */
  const wire = [], v = new THREE.Vector3();
  for (const line of poleLines) {
    let prev = null;
    line.forEach(([x, z], i) => {
      const o = spawn('power_pole'), n = line[i + 1] ?? line[i - 1]; o.position.set(x, 0, z);
      o.rotation.y = Math.atan2(n[0] - x, n[1] - z) + (line[i + 1] ? 0 : Math.PI); scene.add(o); still.push(o); o.updateMatrixWorld(true);
      addCircle(x, z, 0.26, 8);
      const tips = ['wire_a', 'wire_b', 'wire_c'].map(k => o.getObjectByName(k)?.getWorldPosition(new THREE.Vector3())).filter(Boolean);
      if (prev) tips.forEach((t, k) => { const a = prev[k]; for (let s = 0; s < 14; s++) for (const u of [s / 14, (s + 1) / 14]) { v.lerpVectors(a, t, u); wire.push(v.x, v.y - 4 * 0.7 * u * (1 - u), v.z); } });
      prev = tips;
    });
  }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x15130f })));

  /* Acqua: stagno, vasca, canaletta, getto */
  const nm = waterNormals();
  const water = (color, rep) => { const t = nm.clone(); t.repeat.set(...rep); animated.push(t); return new THREE.MeshStandardMaterial({ color, roughness: 0.06, metalness: 0, normalMap: t, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.3 }); };
  // Stagno: WaterMesh di three (riflesso planare vero, increspature dalla normal map, Fresnel e riflesso del sole).
  const pond = new WaterMesh(new THREE.CircleGeometry(1, 64), { waterNormals: nm, size: 8, waterColor: 0x2c3a18, distortionScale: 2.2, sunColor: 0xffffff, resolutionScale: 0.5, fog: true });
  pond.rotation.x = -Math.PI / 2; pond.scale.set(POND.rx * 1.08, POND.rz * 1.08, 1); pond.position.set(POND.x, -0.32, POND.z); scene.add(pond);

  // Nehr: acqua che scorre verso sud.
  const nehr = new THREE.Mesh(new THREE.PlaneGeometry(CANAL.w + 1.2, WORLD).rotateX(-Math.PI / 2), water(0x4a5636, [2, WORLD / 4.27])); nehr.position.set(CANAL.x, -0.55, 0); nehr.material.normalScale.set(0.25, 0.25); scene.add(nehr); const nehrMap = animated.pop();

  tubewell.updateMatrixWorld(true);
  const level = tubewell.getObjectByName('water_level')?.getWorldPosition(new THREE.Vector3()) ?? new THREE.Vector3(PLACES.tubewell.x, 0.85, PLACES.tubewell.z);
  const mouth = tubewell.getObjectByName('pipe_mouth')?.getWorldPosition(new THREE.Vector3()) ?? level.clone().add(new THREE.Vector3(-1, 0.6, 0));
  const sarovar = new THREE.Mesh(new THREE.PlaneGeometry(5, 9).rotateX(-Math.PI / 2), water(0x3d5c55, [2, 3.6])); sarovar.position.set(PLACES.sarovar.x, 0.42, PLACES.sarovar.z); scene.add(sarovar);   // stessa acqua economica della vasca, niente riflessi
  const tank = new THREE.Mesh(new THREE.PlaneGeometry(2.56, 1.56).rotateX(-Math.PI / 2), water(0x35564a, [1.2, 2])); tank.position.copy(level); scene.add(tank);
  const khaal = new THREE.Mesh(new THREE.PlaneGeometry(KHAAL.x1 - KHAAL.x0, 0.9).rotateX(-Math.PI / 2), water(0x4b5238, [16, 0.6]));
  khaal.position.set((KHAAL.x0 + KHAAL.x1) / 2, -0.12, KHAAL.z); khaal.visible = false; scene.add(khaal);
  const dir = level.clone().sub(mouth).setY(0); if (dir.lengthSq() < 0.01) dir.set(1, 0, 0); dir.normalize();
  const drop = Math.max(0.15, mouth.y - level.y), pts = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(mouth.clone().addScaledVector(dir, t * 0.62).add(new THREE.Vector3(0, -drop * t * t, 0))); }
  const jet = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.075, 10), Object.assign(water(0xdfeaea, [6, 1]), { transparent: true, opacity: 0.82, roughness: 0.18, emissive: new THREE.Color(0x3a4444) }));
  jet.visible = false; scene.add(jet);
  const motor = makeMotor({ scene, camera, tank, jet, pts });
  // Da lontano lo stagno è acqua semplice: il riflesso planare ridisegna tutta la scena (~280 chiamate) anche quando lo stagno è un filo in fondo allo schermo.
  const farPond = new THREE.Mesh(pond.geometry, water(0x2c3a18, [8, 6])); animated.pop(); farPond.rotation.copy(pond.rotation); farPond.scale.copy(pond.scale); farPond.position.copy(pond.position); scene.add(farPond);

  // Tutte le lampadine (lamp_glow) si accendono con il buio.
  const lamps = new Set();
  const findLamps = root => root.traverse(o => { if (o.isMesh) for (const m of [o.material].flat()) if (/lamp_glow|headlight/.test(m.name)) { m.emissive.set(m.name.startsWith('lamp') ? (m.color.r + m.color.g + m.color.b > 0.3 ? m.color : 0xffb45a) : 0xfff0cc); lamps.add(m); } }); findLamps(scene);

  const zones = bake(scene, still);
  const sun = scene.children.find(o => o.isLight && o.castShadow); for (let i = 0; i < (sun?.shadow.getViewportCount?.() ?? 0); i++) sun.shadow.getCamera(i).layers.enable(SHADE);   // le cascate di SunLight disegnano con le proprie camere

  let on = false, amp = 0;
  return {
    tankCenter: level, findLamps, motor,
    setPump(v) { on = v; },
    setKhaal(v) { khaal.visible = v; },
    update(dt, t, rain, light) {
      const c = camera.position;   // zone vicine con i modelli veri, lontane con le scatole (un centinaio di zone: pochi conti)
      for (const z of zones) { const d = Math.hypot(c.x - z.x, c.z - z.z); for (const m of z.near) m.visible = d < NEAR; if (z.far) z.far.visible = d > NEAR - 30; }
      const pd = Math.hypot(camera.position.x - POND.x, camera.position.z - POND.z); pond.visible = pd < 70; farPond.visible = !pond.visible && pd < 125; pond.sunColor.value.setScalar(light); pond.distortionScale.value = 1.6 + 2.5 * sky.uWind.value + 3 * rain;
      animated.forEach((x, i) => { x.offset.x += dt * (i === 2 ? 1.6 : i === 1 ? (on ? 0.35 : 0.02) : on ? 0.25 : 0.012); x.offset.y += dt * 0.015; });
      nehrMap.offset.y += dt * 0.35;
      amp += ((on ? 1 : 0) - amp) * Math.min(1, dt * 2);
      jet.visible = amp > 0.05; jet.material.opacity = 0.82 * amp; motor.update(dt, amp);
      const w = sky.uWind.value; if (flag) flag.rotation.y = Math.sin(t * (0.7 + w * 0.5)) * (0.12 + 0.2 * w) + Math.sin(t * (2.3 + w)) * 0.06;
      for (const m of lamps) m.emissiveIntensity = 0.15 + sky.uLamp.value * 6.5;
    },
  };
}
