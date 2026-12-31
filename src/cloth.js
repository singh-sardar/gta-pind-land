import * as THREE from 'three';
import { sky } from './weather.js';

/*  Vestiti liberi: moto secondario sulla GPU. Ogni personaggio vicino ha un orlo-pendolo (molla-smorzatore sulla CPU)
    spinto dall'inerzia del corpo e dalla resistenza dell'aria (vento meno velocità); il vertex shader sposta i vertici
    dopo lo skinning con una maschera di libertà procedurale (sotto il bacino, o sotto le spalle per la chunni),
    aggiunge lo sventolio e li spinge fuori da capsule su cosce, stinchi e busto: niente stoffa dentro le gambe. */

export const K = 22, C = 3.2, ACC = 0.35, DRAG = 0.09, MAX = 0.2, WIND = 5;   // ω≈4.7 rad/s: orlo lungo ~45 cm

/** Quanto è libero un vertice a riposo: 0 sopra `top`, 1 a `drop` metri più in basso, curva quadratica (l'orlo si muove di più). */
export function looseness(y, top, drop) { const t = Math.min(1, Math.max(0, (top - y) / drop)); return t * t; }

/** Un passo del pendolo nello spazio del personaggio: s = {x, z, vx, vz}; a = accelerazione del corpo, u = aria relativa (m/s). */
export function sway(s, ax, az, ux, uz, dt) {
  const q = DRAG * Math.min(Math.hypot(ux, uz), 12);   // resistenza ∝ u², satura oltre 12 m/s
  for (let n = Math.ceil(Math.min(dt, 0.1) / 0.017), h = Math.min(dt, 0.1) / n; n-- > 0;) {
    s.vx += (-K * s.x - C * s.vx - ACC * ax + q * ux) * h; s.vz += (-K * s.z - C * s.vz - ACC * az + q * uz) * h;
    s.x += s.vx * h; s.z += s.vz * h;
    const l = Math.hypot(s.x, s.z); if (l > MAX) { s.x *= MAX / l; s.z *= MAX / l; s.vx *= 0.5; s.vz *= 0.5; }
  }
  return s;
}

// [materiale, tipo, guadagno]: i pantaloni restano attaccati alle gambe; zari segue la stoffa che decora.
const KINDS = [[/^(cloth_chunni|cloth_phulkari)/, 'shawl', 1.4], [/^cloth_chadra/, 'hem', 0.8], [/^(cloth_kurta|cloth_suit|zari)/, 'hem', 1]];
/** Cotone degli abitanti: il materiale foto perde il nome del capo, lo riconosciamo dalla forma a riposo. */
export function cottonKind(minY, maxY, hip, neck) { return maxY < hip + 0.1 || minY > hip - 0.05 ? null : maxY > neck + 0.05 ? ['', 'shawl', 1.4] : ['', 'hem', 1]; }
const SEGS = [['thigh_l', 'calf_l', 0.085], ['calf_l', 'foot_l', 0.05], ['thigh_r', 'calf_r', 0.085], ['calf_r', 'foot_r', 0.05], ['pelvis', 'spine_03', 0.11]];
const GLSL_HEAD = `uniform vec3 uSway, uFlut, uLoose, uCap[10]; uniform float uClT;
const float CR[5] = float[5](${SEGS.map(s => s[2].toFixed(3)).join(',')});
vec3 clothPush(vec3 p, vec3 rest) { for (int i = 0; i < 5; i++) { vec3 a = uCap[i*2], ab = uCap[i*2+1] - a; vec3 c = a + ab*clamp(dot(p - a, ab)/max(dot(ab, ab), 1e-6), 0., 1.);
  if (length(p - c) < CR[i]) { vec3 o = rest - c; o -= ab*dot(o, ab)/max(dot(ab, ab), 1e-6); p = c + (length(o) > 1e-4 ? normalize(o) : vec3(0., 0., 1.))*CR[i]; } } return p; }`;
const GLSL_BODY = `{ float t = clamp((uLoose.x - position.y)/uLoose.y, 0., 1.); if (t > 0.) {
  float w = t*t*uLoose.z, f = sin(uClT*7.3 + position.y*21. + position.x*13.)*.6 + sin(uClT*12.1 + position.x*29. - position.z*17. + position.y*9.)*.4;
  vec3 d = vec3(uSway.x + uFlut.x*f, 0., uSway.z + uFlut.z*f)*w; d.y = dot(d.xz, d.xz)*1.5;   // l'orlo che oscilla si alza: lunghezza costante
  transformed = mix(transformed + d, clothPush(transformed + d, transformed), smoothstep(0., .2, t)); } }`;

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), A = new THREE.Vector3();

const cottonY = (g, hip, neck) => { g.boundingBox ?? g.computeBoundingBox(); return cottonKind(g.boundingBox.min.y, g.boundingBox.max.y, hip, neck); };

/** Prepara i materiali propri del personaggio (alla prima volta che è vicino). false = niente da far muovere. */
function loosen(actor) {
  const meshes = [], hasKadhai = []; let skel = null;
  // root, non body: in people.js `body` è il corpo fisico
  actor.root.traverse(o => { if (o.isSkinnedMesh && !actor.lo.includes(o)) { skel ??= o.skeleton; meshes.push(o); if (/^kadhai_/.test(o.material.name)) hasKadhai.push(o); } });
  if (!skel) return false;
  const bindY = n => { const i = skel.bones.findIndex(b => b.name === n); return i < 0 ? null : M.copy(skel.boneInverses[i]).invert().elements[13]; };
  const hip = bindY('pelvis'), neck = bindY('neck_01'), bones = SEGS.flatMap(s => s.slice(0, 2)).map(n => skel.bones.find(b => b.name === n));
  if (hip == null || neck == null || bones.some(b => !b)) return false;
  const U = { uSway: { value: new THREE.Vector3() }, uFlut: { value: new THREE.Vector3() }, uCap: { value: bones.map(() => new THREE.Vector3()) }, uClT: sky.uTime };
  const capsules = mesh => { M.copy(mesh.matrixWorld).invert(); bones.forEach((b, i) => U.uCap.value[i].setFromMatrixPosition(b.matrixWorld).applyMatrix4(M)); };
  let n = 0;
  for (const o of meshes) {
    const k = !(hasKadhai.length && /^zari/.test(o.material.name)) && (KINDS.find(([re]) => re.test(o.material.name)) ?? (o.material.name === 'tex_cotton_jersey' && cottonY(o.geometry, hip, neck))); if (!k) continue;
    const top = k[1] === 'shawl' ? neck - 0.12 : hip + 0.02, loose = { value: new THREE.Vector3(top, k[1] === 'shawl' ? top - hip : hip * 0.5, k[2]) };
    const m = o.material.clone(), prev = o.material.onBeforeCompile, key = o.material.customProgramCacheKey();   // clone() non copia l'hook: lo ricomponiamo
    m.onBeforeCompile = (s, r) => { prev.call(m, s, r); Object.assign(s.uniforms, U, { uLoose: loose }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${GLSL_HEAD}`).replace('#include <skinning_vertex>', `#include <skinning_vertex>\n${GLSL_BODY}`); };
    m.customProgramCacheKey = () => key + '|cloth';
    o.material = m; o.onBeforeRender = () => capsules(o); n++;
  }
  return n > 0 && { U, s: { x: 0, z: 0, vx: 0, vz: 0 }, last: actor.root.position.clone(), vel: new THREE.Vector3() };
}

/** Avanza il pendolo dei vestiti di un personaggio. Chi è lontano (versione leggera) non paga niente. */
export function stepCloth(actor, dt) {
  if (actor.far || !(dt > 0)) return;
  const c = actor.cloth ??= loosen(actor); if (!c) return;
  const p = actor.root.position; V.subVectors(p, c.last).divideScalar(dt); c.last.copy(p);
  if (V.lengthSq() > 900) V.copy(c.vel);   // teletrasporto: niente strattone
  A.subVectors(V, c.vel).divideScalar(dt).clampLength(0, 25); c.vel.copy(V);
  Q.copy(actor.root.quaternion).invert(); A.y = 0; A.applyQuaternion(Q);
  V.set(sky.uWind.value * WIND - c.vel.x, 0, -c.vel.z).applyQuaternion(Q);   // il vento spinge verso +x, come l'erba
  sway(c.s, A.x, A.z, V.x, V.z, dt);
  const u = Math.hypot(V.x, V.z), f = Math.min(0.035, 0.004 * u) / Math.max(u, 1e-3);
  c.U.uSway.value.set(c.s.x, 0, c.s.z); c.U.uFlut.value.set(V.x * f, 0, V.z * f);
}

/*  Stoffa bagnata: più scura e più lucida (meno ruvida) in base a uWet = (sotto, sopra, linea dell'acqua nello spazio
    di bind). Pelle e capelli diventano solo più lucidi; il kachhera bianco bagnato scurisce poco. */
const WET_DARK = [[/^cloth_kachhera/, 0.16], [/^(cloth_|zari|tex_cotton|dastar_|kadhai)/, 0.42], [/^hair/, 0.25], [/^skin_/, 0]];

/** Asciugatura (0..1) in dt secondi reali (1 s = 1 minuto di gioco): pochi minuti al sole, di più di notte; la pioggia bagna. */
export function dry(w, dt, sun = 1, wind = 0.3, rain = 0) {
  if (rain > 0.1) return Math.min(1, w + rain * dt / 60);
  return Math.max(0, w - dt / 300 * (0.4 + 0.8 * sun + 0.5 * Math.min(wind, 2)));
}

/** Applica la bagnatura ai materiali propri del personaggio: lo = sotto la linea dell'acqua, hi = sopra, line = altezza
    dell'acqua rispetto al bacino (1 = al bacino). Gli hook si montano una volta per materiale, poi basta il uniform. */
export function wetCloth(actor, lo, hi, line = 0.64) {
  const W = actor.wetU ??= { value: new THREE.Vector2() }; W.value.set(lo, hi);
  if (lo + hi <= 0) return;   // la visita costa poco (decine di nodi) e prende anche i vestiti appena cambiati
  actor.root.traverse(o => {
    if (!o.isMesh || o.material?.userData?.wet || !o.material?.isMeshStandardMaterial) return;
    const k = WET_DARK.find(([re]) => re.test(o.material.name)); if (!k) return;
    let split = -1e3; const sk = o.skeleton, i = sk?.bones.findIndex(b => b.name === 'pelvis') ?? -1;
    if (i >= 0) split = M.copy(sk.boneInverses[i]).invert().elements[13] * line;   // fuori dallo scheletro (dastar): sempre "sopra"
    const m = o.material, prev = m.onBeforeCompile, key = m.customProgramCacheKey(), sp = { value: split };
    m.onBeforeCompile = (s, r) => {
      prev.call(m, s, r); Object.assign(s.uniforms, { uWet: W, uWetSplit: sp });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWetY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWetY = position.y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uWet; uniform float uWetSplit; varying float vWetY; float wetK;')
        .replace('#include <color_fragment>', `#include <color_fragment>\nwetK = mix(uWet.x, uWet.y, smoothstep(uWetSplit - .03, uWetSplit + .03, vWetY)); diffuseColor.rgb *= 1. - ${k[1].toFixed(2)}*wetK;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, min(roughnessFactor, .3), wetK);');
    };
    m.customProgramCacheKey = () => key + '|wet'; m.userData.wet = true; m.needsUpdate = true;
  });
}
