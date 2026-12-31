import * as THREE from 'three';
import { Fn, If, clamp, dot, length, materialColor, materialRoughness, max, min, mix, normalize, positionGeometry, positionLocal, select, sin, smoothstep, uniform, uniformArray, varying, vec3, vec4 } from 'three/tsl';
import { sky } from './weather.js';
import { toNode } from './tsl.js';
import { MeshPhysicalNodeMaterial } from 'three/webgpu';

/*  Vestiti liberi: moto secondario sulla GPU. Ogni personaggio vicino ha un orlo-pendolo (molla-smorzatore sulla CPU)
    spinto dall'inerzia del corpo e dalla resistenza dell'aria (vento meno velocità); il vertex shader sposta i vertici
    dopo lo skinning con una maschera di libertà procedurale (sotto il bacino, o sotto le spalle per la chunni),
    aggiunge lo sventolio e li spinge fuori da capsule su cosce, stinchi e busto: niente stoffa dentro le gambe. */

export const K = 22, C = 3.2, ACC = 0.35, DRAG = 0.09, MAX = 0.2, WIND = 5;   // ω≈4.7 rad/s: orlo lungo ~45 cm

/** Quanto è libero un vertice a riposo: 0 sopra `top`, 1 a `drop` metri più in basso, curva quadratica (l'orlo si muove di più). */
export function looseness(y, top, drop) { const t = Math.min(1, Math.max(0, (top - y) / drop)); return t * t; }

/** Un passo del pendolo nello spazio del personaggio: s = {x, z, vx, vz}; a = accelerazione del corpo, u = aria relativa (m/s). */
export function sway(s, ax, az, ux, uz, dt, k = K) {
  const q = DRAG * Math.min(Math.hypot(ux, uz), 12);   // resistenza ∝ u², satura oltre 12 m/s
  for (let n = Math.ceil(Math.min(dt, 0.1) / 0.017), h = Math.min(dt, 0.1) / n; n-- > 0;) {
    s.vx += (-k * s.x - C * s.vx - ACC * ax + q * ux) * h; s.vz += (-k * s.z - C * s.vz - ACC * az + q * uz) * h;
    s.x += s.vx * h; s.z += s.vz * h;
    const l = Math.hypot(s.x, s.z); if (l > MAX) { s.x *= MAX / l; s.z *= MAX / l; s.vx *= 0.5; s.vz *= 0.5; }
  }
  return s;
}

/** Rimbalzo verticale dell'orlo: molla sul sobbalzo del bacino a ogni passo (ay = accelerazione verticale, m/s²). s = {y, vy}. */
export const BOUNCE = 0.03;
export function bounce(s, ay, dt) {
  for (let n = Math.ceil(Math.min(dt, 0.1) / 0.017), h = Math.min(dt, 0.1) / n; n-- > 0;) { s.vy += (-60 * s.y - 5 * s.vy - 0.04 * Math.max(-30, Math.min(30, ay))) * h; s.y = Math.max(-BOUNCE, Math.min(BOUNCE, s.y + s.vy * h)); }
  return s;
}

// [materiale, tipo, guadagno]: i pantaloni restano attaccati alle gambe; zari segue la stoffa che decora.
const KINDS = [[/^(cloth_chunni|cloth_phulkari)/, 'shawl', 1.4], [/^cloth_chadra/, 'hem', 0.8], [/^(cloth_kurta|cloth_suit|zari)/, 'hem', 1]];
/** Cotone degli abitanti: il materiale foto perde il nome del capo, lo riconosciamo dalla forma a riposo. */
export function cottonKind(minY, maxY, hip, neck) { return maxY < hip + 0.1 || minY > hip - 0.05 ? null : maxY > neck + 0.05 ? ['', 'shawl', 1.4] : ['', 'hem', 1]; }
const SEGS = [['thigh_l', 'calf_l', 0.085], ['calf_l', 'foot_l', 0.05], ['thigh_r', 'calf_r', 0.085], ['calf_r', 'foot_r', 0.05], ['pelvis', 'spine_03', 0.11]];
/** Spostamento dopo lo skinning (positionNode): sway + sventolio sotto `top`, poi fuori dalle capsule delle gambe e del busto. */
function clothNode(U, loose) {
  return Fn(() => {
    const p = positionLocal, rest = positionGeometry, T = sky.uTime, out = vec3(p).toVar(), t = clamp(loose.x.sub(rest.y).div(loose.y), 0, 1);
    If(t.greaterThan(0), () => {
      const w = t.mul(t).mul(loose.z), f = sin(T.mul(7.3).add(rest.y.mul(21)).add(rest.x.mul(13))).mul(0.6).add(sin(T.mul(12.1).add(rest.x.mul(29)).sub(rest.z.mul(17)).add(rest.y.mul(9))).mul(0.4));
      const sw = mix(U.uBack, U.uSway, smoothstep(loose.w.sub(0.04), loose.w.add(0.04), rest.z));   // davanti e dietro oscillano ognuno per conto suo (spacchi della kurta)
      const dx = sw.x.add(U.uFlut.x.mul(f)).mul(w), dz = sw.z.add(U.uFlut.z.mul(f)).mul(w);
      const moved = p.add(vec3(dx, dx.mul(dx).add(dz.mul(dz)).mul(1.5).add(sw.y.mul(w)), dz)).toVar(), q = vec3(moved).toVar();   // l'orlo che oscilla si alza: lunghezza costante
      SEGS.forEach(([, , r], i) => {
        const a = U.uCap.element(i * 2), ab = U.uCap.element(i * 2 + 1).sub(a).toVar(), l2 = max(dot(ab, ab), 1e-6), c = a.add(ab.mul(clamp(dot(q.sub(a), ab).div(l2), 0, 1))).toVar();
        If(length(q.sub(c)).lessThan(r), () => { const o = p.sub(c).toVar(); o.subAssign(ab.mul(dot(o, ab).div(l2))); q.assign(c.add(select(length(o).greaterThan(1e-4), normalize(o), vec3(0, 0, 1)).mul(r))); });
      });
      out.assign(mix(moved, q, smoothstep(0, 0.2, t)));
    });
    return out;
  })();
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), A = new THREE.Vector3();

const cottonY = (g, hip, neck) => { g.boundingBox ?? g.computeBoundingBox(); return cottonKind(g.boundingBox.min.y, g.boundingBox.max.y, hip, neck); };

/** Prepara i materiali propri del personaggio (alla prima volta che è vicino). false = niente da far muovere. */
function loosen(actor) {
  const meshes = [], hasKadhai = []; let skel = null;
  // root, non body: in people.js `body` è il corpo fisico
  actor.root.traverse(o => { if (o.isSkinnedMesh && !actor.lo.includes(o)) { skel ??= o.skeleton; meshes.push(o); if (/^kadhai_/.test(o.material.name)) hasKadhai.push(o); } });
  if (!skel) return false;
  const bindY = n => { const i = skel.bones.findIndex(b => b.name === n); return i < 0 ? null : M.copy(skel.boneInverses[i]).invert().elements[13]; };
  const hip = bindY('pelvis'), neck = bindY('neck_01'), hipZ = (i => i < 0 ? 0 : M.copy(skel.boneInverses[i]).invert().elements[14])(skel.bones.findIndex(b => b.name === 'pelvis')), pelvis = skel.bones.find(b => b.name === 'pelvis'), bones = SEGS.flatMap(s => s.slice(0, 2)).map(n => skel.bones.find(b => b.name === n));
  if (hip == null || neck == null || bones.some(b => !b)) return false;
  const caps = bones.map(() => new THREE.Vector3()), U = { uSway: uniform(new THREE.Vector3()), uBack: uniform(new THREE.Vector3()), uFlut: uniform(new THREE.Vector3()), uCap: uniformArray(caps) };
  const capsules = mesh => { M.copy(mesh.matrixWorld).invert(); bones.forEach((b, i) => caps[i].setFromMatrixPosition(b.matrixWorld).applyMatrix4(M)); };
  let n = 0;
  for (const o of meshes) {
    const k = !(hasKadhai.length && /^zari/.test(o.material.name)) && (KINDS.find(([re]) => re.test(o.material.name)) ?? (o.material.name === 'tex_cotton_jersey' && cottonY(o.geometry, hip, neck))); if (!k) continue;
    const top = k[1] === 'shawl' ? neck - 0.12 : hip + 0.02, loose = uniform(new THREE.Vector4(top, k[1] === 'shawl' ? top - hip : hip * 0.5, k[2], k[1] === 'shawl' ? -9 : hipZ));   // w: davanti/dietro (la chunni è un pezzo solo)
    const m = toNode(o.material).clone(); m.positionNode = clothNode(U, loose);   // clone(): i nodi di colore/bagnato restano, la posizione è di questo personaggio
    o.material = m; o.onBeforeRender = () => capsules(o); n++;
  }
  return n > 0 && { U, pelvis, s: { x: 0, z: 0, vx: 0, vz: 0 }, b: { x: 0, z: 0, vx: 0, vz: 0 }, v: { y: 0, vy: 0, py: null, vel: 0 }, last: actor.root.position.clone(), vel: new THREE.Vector3() };
}

/** Crea subito i materiali dei vestiti (di solito nascono a 13 m e fanno scattare la compilazione). */
export const prepareCloth = actor => actor.cloth ??= loosen(actor);

/** Avanza il pendolo dei vestiti di un personaggio. Chi è lontano (versione leggera) non paga niente. */
export function stepCloth(actor, dt) {
  if (actor.far || !(dt > 0)) return;
  const c = actor.cloth ??= loosen(actor); if (!c) return;
  const p = actor.root.position; V.subVectors(p, c.last).divideScalar(dt); c.last.copy(p);
  if (V.lengthSq() > 900) V.copy(c.vel);   // teletrasporto: niente strattone
  A.subVectors(V, c.vel).divideScalar(dt).clampLength(0, 25); c.vel.copy(V);
  Q.copy(actor.root.quaternion).invert(); A.y = 0; A.applyQuaternion(Q);
  V.set(sky.uWind.value * WIND - c.vel.x, 0, -c.vel.z).applyQuaternion(Q);   // il vento spinge verso +x, come l'erba
  sway(c.s, A.x, A.z, V.x, V.z, dt); sway(c.b, A.x, A.z, V.x, V.z, dt, K * 1.6);   // il lembo dietro è più corto e torna prima
  const py = c.pelvis.matrixWorld.elements[13], v = c.v; if (v.py !== null) { const vel = (py - v.py) / dt; bounce(v, Math.abs(vel - v.vel) < 30 * dt ? (vel - v.vel) / dt : 0, dt); v.vel = vel; } v.py = py;
  const u = Math.hypot(V.x, V.z), f = Math.min(0.035, 0.004 * u) / Math.max(u, 1e-3);
  c.U.uSway.value.set(c.s.x, c.v.y, c.s.z); c.U.uBack.value.set(c.b.x, c.v.y, c.b.z); c.U.uFlut.value.set(V.x * f, 0, V.z * f);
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
  const W = actor.wetU ??= uniform(new THREE.Vector2()); W.value.set(lo, hi);
  if (lo + hi <= 0) return;   // la visita costa poco (decine di nodi) e prende anche i vestiti appena cambiati
  actor.root.traverse(o => {
    if (!o.isMesh || o.material?.userData?.wet || !(o.material?.isMeshStandardMaterial || o.material?.isMeshStandardNodeMaterial)) return;
    const k = WET_DARK.find(([re]) => re.test(o.material.name)); if (!k) return;
    let split = -1e3; const sk = o.skeleton, i = sk?.bones.findIndex(b => b.name === 'pelvis') ?? -1;
    if (i >= 0) split = M.copy(sk.boneInverses[i]).invert().elements[13] * line;   // fuori dallo scheletro (dastar): sempre "sopra"
    const m = o.material = toNode(o.material), wetK = mix(W.x, W.y, smoothstep(split - 0.03, split + 0.03, varying(positionGeometry.y))), rough = m.roughnessNode ?? materialRoughness;
    m.colorNode = (m.colorNode ?? materialColor).mul(vec4(vec3(wetK.mul(-k[1]).add(1)), 1));
    m.roughnessNode = mix(rough, min(rough, 0.3), wetK);
    m.userData.wet = true; m.needsUpdate = true;
  });
}

/*  Lucentezza della stoffa (sheen): cotone, lana e dastar riflettono di radente, come il tessuto vero. Solo sui modelli
    vicini (non _lod1); un materiale fisico per ogni materiale sorgente, condiviso da chi lo usa. zari resta metallo. */
const SHEEN = /^(cloth_|tex_cotton|kadhai_|dastar_|hair)/, sheened = new WeakMap();
export function sheen(m) {
  if (!SHEEN.test(m.name ?? '') || m.isMeshPhysicalMaterial || m.isNodeMaterial || !m.isMeshStandardMaterial) return m;
  if (!sheened.has(m)) {
    const n = new MeshPhysicalNodeMaterial(); THREE.MeshStandardMaterial.prototype.copy.call(n, m); n.name = m.name;
    const silk = /festive|phulkari|kadhai/.test(m.name); n.sheen = silk ? 0.8 : 0.45; n.sheenRoughness = silk ? 0.45 : 0.75; n.sheenColor.setScalar(silk ? 0.9 : 0.3);
    if (/^hair/.test(m.name)) { n.sheen = 0.3; n.sheenRoughness = 0.45; n.sheenColor.setScalar(0.07); n.roughness = Math.max(n.roughness, 0.62); n.specularIntensity = 0.5; n.normalScale.multiplyScalar(0.45); n.alphaToCoverage = m.alphaTest > 0; }   // capelli e barba: lucore radente; le ciocche ritagliate sfumano col MSAA invece di sbriciolarsi
    const k = Math.max(n.color.r, n.color.g, n.color.b); if (!n.map && k > 0.75) n.color.multiplyScalar(0.75 / k);   // il cotone bianco vero riflette ~75%: sopra, al sole, il kurta si brucia
    sheened.set(m, n);
  }
  return sheened.get(m);
}
