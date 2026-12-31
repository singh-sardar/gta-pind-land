import * as THREE from 'three';
import { sky } from './weather.js';

/*  Acqua della motor: la vasca (chubacha) e il getto che ci cade dentro.
    - Superficie: onde di Gerstner sommate (3 direzioni) + onde radiali dove cade il getto + anelli di increspatura
      (schizzi, passi), normale per differenze finite nel vertex shader; due normal map che scorrono in versi diversi.
    - Colore: assorbimento di Beer-Lambert sullo spessore d'acqua attraversato dalla vista (più profonda di sbieco),
      alfa = max(assorbimento, Fresnel di Schlick): il cielo HDRI si riflette tramite l'IBL del materiale PBR.
    - Schiuma: maschera procedurale attorno all'impatto e attorno al corpo, rumore preso dalla normal map.
    - Getto: tubo con turbolenza nel vertex shader e striature che scorrono; si taglia sulla testa di chi ci sta sotto.
    - Spruzzi: un unico Points con gocce balistiche (getto) e un pool per gli schizzi delle mani.
    Tutto il lavoro della CPU si ferma quando la camera è lontana. */

const HALF = new THREE.Vector2(1.28, 0.78), NEAR = 45, JET = 140, BURST = 60;
/** Goccia morbida e rotonda per i Points (senza, sono quadrati). */
let dotTex = null;
export function dot() {
  if (dotTex || typeof document === 'undefined') return dotTex;
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32);
  return dotTex = new THREE.CanvasTexture(c);
}

const TANK_V = /* glsl */`uniform float uT, uJet, uWind; uniform vec2 uImp, uHalf; uniform vec4 uRip[4]; varying vec3 vWp;
vec3 gerst(vec2 p, vec2 d, float A, float L, float Q) { float k = 6.2832/L, f = k*dot(d, p) - sqrt(9.81*k)*uT; return vec3(d.x*Q*A*cos(f), A*sin(f), d.y*Q*A*cos(f)); }
vec3 waves(vec2 p) { float a = .0022 + .004*uWind + .003*uJet;
  vec3 o = gerst(p, vec2(.8, .6), a, .9, .6) + gerst(p, vec2(-.4, .92), a*.7, .55, .5) + gerst(p, vec2(.97, -.24), a*.5, .33, .4);
  float r = length(p - uImp); o.y += uJet*.016*sin(r*26. - uT*14.)*exp(-r*2.4);
  for (int i = 0; i < 4; i++) { float age = uT - uRip[i].z, d = length(p - uRip[i].xy) - age*.85; o.y += step(0., age)*uRip[i].w*.018*sin(d*32.)*exp(-abs(d)*10. - age*1.3); }
  return o; }
float edge(vec2 q) { vec2 e = uHalf - abs(q); return smoothstep(0., .1, min(e.x, e.y)); }`;

const TANK_F = /* glsl */`uniform float uT, uJet, uDepth; uniform vec2 uImp; uniform vec3 uBody; varying vec3 vWp; float wFoam;`;

/** Materiale della vasca: il MeshStandardMaterial di village.js con onde, assorbimento, schiuma e Fresnel. */
function tankMaterial(m, U) {
  m.transparent = true;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${TANK_V}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vec2 wp0 = (modelMatrix*vec4(position, 1.)).xz; float m0 = edge(position.xz), e = .03;
        objectNormal = normalize(vec3(-(waves(wp0 + vec2(e, 0.)).y - waves(wp0 - vec2(e, 0.)).y)*m0, 2.*e, -(waves(wp0 + vec2(0., e)).y - waves(wp0 - vec2(0., e)).y)*m0));`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += waves(wp0)*m0; vWp = (modelMatrix*vec4(transformed, 1.)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${TANK_F}`)
      .replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',   // due normal map che scorrono incrociate
        'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz + texture2D( normalMap, vNormalMapUv*vec2(-1.37, 1.21) + uT*vec2(.021, -.034) ).xyz - 1.0;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 Vw = normalize(cameraPosition - vWp); float absb = 1. - exp(-uDepth/max(abs(Vw.y), .12)*2.4);   // Beer-Lambert
        diffuseColor.rgb = mix(vec3(.36, .52, .45), diffuseColor.rgb*.8, absb); diffuseColor.a = mix(.42, .93, absb);
        float fn = texture2D(normalMap, vWp.xz*.8 + vec2(uT*.13, -uT*.07)).r, r = length(vWp.xz - uImp);
        wFoam = uJet*smoothstep(.55, .04, r)*smoothstep(.62, .4, fn - .45*smoothstep(.3, 0., r)) + uBody.z*smoothstep(.34, .2, length(vWp.xz - uBody.xy))*step(.56, fn);
        wFoam = clamp(wFoam, 0., 1.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93), wFoam); diffuseColor.a = max(diffuseColor.a, wFoam);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .75, wFoam);')
      .replace('#include <opaque_fragment>', 'diffuseColor.a = max(diffuseColor.a, .02 + .98*pow(1. - saturate(dot(normal, normalize(-vViewPosition))), 5.));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'motor-tank';
  m.needsUpdate = true;
}

/** Materiale del getto: si allarga e trema cadendo, striature che scorrono; sotto uCut non c'è (lo ferma la testa). */
function jetMaterial(m, U) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT, uTop, uDrop; varying float vJy;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float fall = clamp((uTop - position.y)/uDrop, 0., 1.); vJy = position.y;
        transformed += normal*(.03*fall*fall + (.006 + .012*fall)*(sin(position.y*61. + uT*43.) + .7*sin(position.x*93. + position.z*71. - uT*57.)));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uCut; varying float vJy;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vJy < uCut) discard;
        float st = texture2D(normalMap, vNormalMapUv*vec2(1., 3.)).r; diffuseColor.a *= .5 + .65*st; diffuseColor.rgb += .18*smoothstep(.6, .9, st);`);
  };
  m.customProgramCacheKey = () => 'motor-jet';
  m.needsUpdate = true;
}

/** Collega le onde, il getto e gli spruzzi agli oggetti creati da village.js. */
export function makeMotor({ scene, camera, tank, jet, foam, pts }) {
  const imp = pts.at(-1), top = pts[0].y, ripples = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, -99, 0));
  tank.geometry.dispose(); tank.geometry = new THREE.PlaneGeometry(HALF.x * 2, HALF.y * 2, 64, 40).rotateX(-Math.PI / 2);
  const U = { uT: sky.uTime, uWind: sky.uWind, uJet: { value: 0 }, uImp: { value: new THREE.Vector2(imp.x, imp.z) }, uHalf: { value: HALF }, uRip: { value: ripples }, uDepth: { value: 0.8 }, uBody: { value: new THREE.Vector3() } };
  const J = { uT: sky.uTime, uTop: { value: top }, uDrop: { value: Math.max(0.15, top - imp.y) }, uCut: { value: -1e3 } };
  tankMaterial(tank.material, U); jetMaterial(jet.material, J);
  // Spruzzi: [0, JET) cadono dal getto, [JET, JET+BURST) sono gli schizzi delle mani.
  const n = JET + BURST, pos = new Float32Array(n * 3).fill(-1e3);
  Object.assign(foam.material, { map: dot(), size: 0.04, depthWrite: false, opacity: 0.85 });
  foam.geometry.dispose(); foam.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const drops = Array.from({ length: n }, (_, i) => ({ t: i < JET ? Math.random() : 1, p: new THREE.Vector3(), v: new THREE.Vector3() }));
  let burst = JET, ri = 0;
  const motor = {
    impact: imp, cut: null, body: null,
    /** Primo punto del getto che entra nel cilindro di un corpo (x, z, raggio): lì l'acqua batte e si ferma. */
    hit(x, z, r) { for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; for (let k = 0; k < 4; k++) { const u = k / 4; if (Math.hypot(a.x + (b.x - a.x) * u - x, a.z + (b.z - a.z) * u - z) < r) return a.clone().lerp(b, u); } } return null; },
    /** Anello che si allarga sulla superficie (x, z mondo, forza 0..1). */
    ripple(x, z, a = 1) { ripples[ri++ % 4].set(x, z, sky.uTime.value, a); },
    /** Schizzo di gocce da un punto (le mani che lanciano l'acqua). */
    splash(at, dir, k = 14) { for (let i = 0; i < k; i++) { const d = drops[burst]; burst = burst + 1 < n ? burst + 1 : JET; d.t = 0; d.p.copy(at); d.v.set(dir.x + (Math.random() - 0.5) * 1.2, dir.y + Math.random() * 1.2, dir.z + (Math.random() - 0.5) * 1.2); } },
    update(dt, amp) {
      U.uJet.value = amp;
      const b = motor.body; U.uBody.value.set(b?.x ?? 0, b?.z ?? 0, b ? 0.25 + 0.75 * (b.under ? amp : 0) : 0);
      J.uCut.value = motor.cut?.y ?? -1e3;
      const near = camera.position.distanceTo(imp) < NEAR; foam.visible = near && (amp > 0.05 || drops.some((d, i) => i >= JET && d.t < 1));
      if (!foam.visible) return;
      const P = foam.geometry.attributes.position, from = motor.cut ?? imp;
      drops.forEach((d, i) => {
        if (i < JET) {
          d.t += dt * 2.2;
          if (d.t > 1) { if (amp < 0.05) return P.setXYZ(i, 0, -1e3, 0); d.t = 0; const a = Math.random() * 6.28, s = Math.random() * 0.8, w = motor.cut != null ? 1.6 : 1; d.p.set(from.x, from.y, from.z); d.v.set(Math.cos(a) * s * w, (0.6 + Math.random() * 1.3) / w, Math.sin(a) * s * w); }
          return P.setXYZ(i, d.p.x + d.v.x * d.t * 0.5, d.p.y + d.v.y * d.t * 0.5 - 0.65 * d.t * d.t, d.p.z + d.v.z * d.t * 0.5);
        }
        if (d.t >= 1) return P.setXYZ(i, 0, -1e3, 0);
        d.t += dt * 1.4; d.v.y -= 9.81 * dt; d.p.addScaledVector(d.v, dt); if (d.p.y < imp.y) d.t = 1;   // gravità vera; finisce in acqua
        P.setXYZ(i, d.p.x, d.p.y, d.p.z);
      });
      P.needsUpdate = true;
    },
  };
  return motor;
}

/*  Bagno: posa procedurale delle braccia con IK a due ossa (legge dei coseni + vettore polo), calcolata dopo il mixer.
    Non ci sono clip di bagno nel set di animazioni: le mani raggiungono bersagli nel mondo (acqua, viso, avambracci). */
const Qd = new THREE.Quaternion(), Qw = new THREE.Quaternion(), Qp = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Vector3(), H = new THREE.Vector3(), T = new THREE.Vector3(), P2 = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3();

/** Ruota l'osso nel mondo in modo che `from` diventi `to` (mescolato con w). */
function aim(bone, from, to, w) {
  Qd.setFromUnitVectors(from.normalize(), to.normalize()); bone.getWorldQuaternion(Qw); Qw.premultiply(Qd);
  bone.parent.getWorldQuaternion(Qp); bone.quaternion.slerp(Qp.invert().multiply(Qw), w); bone.updateMatrixWorld(true);
}
/** Ruota l'osso attorno a un asse del mondo (piegare la schiena in avanti). */
export function turn(bone, axis, angle) {
  if (!bone) return; Qd.setFromAxisAngle(axis, angle); bone.getWorldQuaternion(Qw).premultiply(Qd);
  bone.parent.getWorldQuaternion(Qp); bone.quaternion.copy(Qp.invert().multiply(Qw)); bone.updateMatrixWorld(true);
}
/** IK a due ossa: la mano va su `target`, il gomito verso `pole`. */
export function reach(upper, lower, hand, target, pole, w = 1) {
  if (!(w > 0) || !upper || !lower || !hand) return;
  upper.getWorldPosition(S); lower.getWorldPosition(E); hand.getWorldPosition(H);
  const l1 = S.distanceTo(E), l2 = E.distanceTo(H), d = THREE.MathUtils.clamp(S.distanceTo(target), 0.02, (l1 + l2) * 0.999);
  T.subVectors(target, S).normalize(); const a = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  P2.subVectors(pole, S); P2.addScaledVector(T, -P2.dot(T)).normalize();
  const elbow = A.copy(S).addScaledVector(T, a).addScaledVector(P2, h);
  aim(upper, E.sub(S), B.subVectors(elbow, S), w);
  lower.getWorldPosition(E); hand.getWorldPosition(H);
  aim(lower, H.sub(E), B.copy(S).addScaledVector(T, d).sub(E), w);
}

/** Schiuma di sapone: bolle ancorate a braccia, collo e petto; quante dipende da `soap[k]` (0..1). */
export const SPOTS = [['lowerarm_l', 'hand_l'], ['lowerarm_r', 'hand_r'], ['upperarm_l', 'lowerarm_l'], ['upperarm_r', 'lowerarm_r'], ['neck_01', 'head'], ['spine_03', 'neck_01']];
export function makeLather(scene) {
  const per = 26, n = SPOTS.length * per, pos = new Float32Array(n * 3), seed = Array.from({ length: n }, () => [Math.random(), new THREE.Vector3().randomDirection().multiplyScalar(0.045 + Math.random() * 0.03)]);
  const pts = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)), new THREE.PointsMaterial({ color: 0xfbfbf7, size: 0.04, map: dot(), transparent: true, opacity: 0.95, depthWrite: false }));
  pts.frustumCulled = false; pts.visible = false; scene.add(pts);
  let bones = null;
  return {
    /** shortcut: gli scarti delle bolle sono nel mondo, non ruotano col braccio; bastano finché sono raggi di pochi cm. */
    update(player, soap) {
      pts.visible = soap.some(x => x > 0.01); if (!pts.visible) return;
      bones ??= SPOTS.map(([a, b]) => [player.bone(new RegExp(`^${a}$`)), player.bone(new RegExp(`^${b}$`))]);
      const P = pts.geometry.attributes.position;
      for (let i = 0; i < n; i++) {
        const k = i / per | 0, [u, off] = seed[i], [a, b] = bones[k];
        if (!a || !b || (i % per) / per >= soap[k]) { P.setXYZ(i, 0, -1e3, 0); continue; }
        a.getWorldPosition(S); b.getWorldPosition(E); S.lerp(E, k === 5 ? 0.3 : u * 0.9).add(off); P.setXYZ(i, S.x, S.y, S.z);
      }
      P.needsUpdate = true;
    },
  };
}

/** Vestiti piegati sul bordo della vasca (sotto la parte di sopra) e le jutti per terra; place() li mette e li tinge. */
export function clothPile(scene) {
  const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 }), box = (w, h, d, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.castShadow = o.receiveShadow = true; return o; };
  const lower = box(0.3, 0.045, 0.2, mat(0xf3f0e8)), upper = box(0.27, 0.055, 0.18, mat(0xf3f0e8)), shoes = new THREE.Group(), pile = new THREE.Group();
  lower.position.y = 0.023; upper.position.set(0.01, 0.07, -0.005); upper.rotation.y = 0.12;
  for (const x of [-0.07, 0.07]) { const s = box(0.085, 0.045, 0.25, mat(0x4a2c18)); s.position.set(x, 0.023, 0); s.rotation.y = x * 1.4; shoes.add(s); }
  pile.add(lower, upper, shoes); pile.visible = false; scene.add(pile);
  return {
    pile,
    /** at = punto sul bordo, yaw = verso l'esterno, drop = quanto sta più in basso il terreno, colori di sopra e di sotto. */
    place(at, yaw, drop, top, bottom) {
      pile.position.copy(at); pile.rotation.y = yaw; shoes.position.set(0.05, -drop, 0.5);
      upper.material.color.set(top ?? 0xf3f0e8); lower.material.color.set(bottom ?? 0xf3f0e8);
    },
  };
}
