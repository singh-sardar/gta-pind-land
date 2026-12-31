import * as THREE from 'three';
import { PointsNodeMaterial } from 'three/webgpu';
import { Discard, Fn, If, abs, cameraPosition, clamp, cos, dot as dot3, exp, instancedBufferAttribute, length, materialColor, materialRoughness, max, min, mix, modelWorldMatrix, normalGeometry, normalize, positionGeometry, positionView, positionWorld, pow, sin, smoothstep, step, texture, transformNormalToView, uniform, uniformArray, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import { sky } from './weather.js';
import { toNode } from './tsl.js';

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

/** Punti morbidi e rotondi: sprite istanziati (in WebGPU i Points sono di un pixel); pos si aggiorna dalla CPU. */
export function dots(n, opts) {
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(-1e3), 3); pos.setUsage(THREE.DynamicDrawUsage);
  const m = new PointsNodeMaterial({ map: dot(), transparent: true, depthWrite: false, sizeAttenuation: true, ...opts }); m.positionNode = instancedBufferAttribute(pos);
  const sp = new THREE.Sprite(m); sp.count = n; sp.frustumCulled = false; sp.raycast = () => {}; sp.pos = pos; return sp;
}

/** Materiale della vasca: il MeshStandardMaterial di village.js con onde, assorbimento, schiuma e Fresnel, in TSL. */
function tankMaterial(src, U) {
  const m = toNode(src), T = U.uT, nm = src.normalMap; m.transparent = true;
  const gerst = (p, d, A, L, Q) => { const k = 6.2832 / L, f = dot3(vec2(...d), p).mul(k).sub(T.mul(Math.sqrt(9.81 * k))); return vec3(cos(f).mul(A).mul(d[0] * Q), sin(f).mul(A), cos(f).mul(A).mul(d[1] * Q)); };
  const waves = Fn(([p]) => {
    const a = U.uWind.mul(0.004).add(U.uJet.mul(0.003)).add(0.0022), o = gerst(p, [0.8, 0.6], a, 0.9, 0.6).add(gerst(p, [-0.4, 0.92], a.mul(0.7), 0.55, 0.5)).add(gerst(p, [0.97, -0.24], a.mul(0.5), 0.33, 0.4)).toVar();
    const r = length(p.sub(U.uImp)), y = U.uJet.mul(0.016).mul(sin(r.mul(26).sub(T.mul(14)))).mul(exp(r.mul(-2.4))).toVar();
    for (let i = 0; i < 4; i++) { const q = U.uRip.element(i), age = T.sub(q.z), d = length(p.sub(q.xy)).sub(age.mul(0.85)); y.addAssign(step(0, age).mul(q.w).mul(0.018).mul(sin(d.mul(32))).mul(exp(abs(d).mul(-10).sub(age.mul(1.3))))); }
    return vec3(o.x, o.y.add(y), o.z);
  }, { p: 'vec2', return: 'vec3' });
  const wp0 = modelWorldMatrix.mul(vec4(positionGeometry, 1)).xz, e = U.uHalf.sub(abs(positionGeometry.xz)), m0 = smoothstep(0, 0.1, min(e.x, e.y)), h = 0.03;
  m.positionNode = positionGeometry.add(waves(wp0).mul(m0));
  const wn = varying(normalize(vec3(waves(wp0.add(vec2(h, 0))).y.sub(waves(wp0.sub(vec2(h, 0))).y).mul(m0).negate(), 2 * h, waves(wp0.add(vec2(0, h))).y.sub(waves(wp0.sub(vec2(0, h))).y).mul(m0).negate())));
  // due normal map che scorrono incrociate, sopra la normale delle onde
  const mapN = texture(nm).xyz.add(texture(nm, uv().mul(vec2(-1.37 * 1.2, 1.21 * 2)).add(T.mul(vec2(0.021, -0.034)))).xyz).sub(1).mul(0.35);
  const n = transformNormalToView(normalize(wn.add(vec3(mapN.x, 0, mapN.y.negate())))).toVar('tankN');
  m.normalNode = n;
  const wp = positionWorld, Vw = normalize(cameraPosition.sub(wp)), absb = exp(U.uDepth.div(max(abs(Vw.y), 0.12)).mul(-2.4)).oneMinus();   // Beer-Lambert
  const fn = texture(nm, wp.xz.mul(0.8).add(vec2(T.mul(0.13), T.mul(-0.07)))).r, r = length(wp.xz.sub(U.uImp));
  const foam = clamp(U.uJet.mul(smoothstep(0.55, 0.04, r)).mul(smoothstep(0.62, 0.4, fn.sub(smoothstep(0.3, 0, r).mul(0.45)))).add(U.uBody.z.mul(smoothstep(0.34, 0.2, length(wp.xz.sub(U.uBody.xy)))).mul(step(0.56, fn))), 0, 1).toVar('tankFoam');
  const fres = pow(clamp(dot3(n, normalize(positionView.negate())), 0, 1).oneMinus(), 5).mul(0.98).add(0.02);
  m.colorNode = vec4(mix(mix(vec3(0.36, 0.52, 0.45), materialColor.rgb.mul(0.8), absb), vec3(0.93), foam), max(max(mix(0.42, 0.93, absb), foam), fres));
  m.roughnessNode = mix(materialRoughness, 0.75, foam);
  return m;
}

/** Materiale del getto: si allarga e trema cadendo, striature che scorrono; sotto uCut non c'è (lo ferma la testa). */
function jetMaterial(src, J) {
  const m = toNode(src), T = J.uT, y = positionGeometry.y, fall = clamp(J.uTop.sub(y).div(J.uDrop), 0, 1);
  m.positionNode = positionGeometry.add(normalGeometry.mul(fall.mul(fall).mul(0.03).add(fall.mul(0.012).add(0.006).mul(sin(y.mul(61).add(T.mul(43))).add(sin(positionGeometry.x.mul(93).add(positionGeometry.z.mul(71)).sub(T.mul(57))).mul(0.7))))));
  const vy = varying(y), st = texture(src.normalMap, uv().mul(src.normalMap.repeat).add(uniform(src.normalMap.offset)).mul(vec2(1, 3))).r;
  m.colorNode = Fn(() => { If(vy.lessThan(J.uCut), () => { Discard(); }); return vec4(materialColor.rgb.add(smoothstep(0.6, 0.9, st).mul(0.18)), st.mul(0.65).add(0.5)); })();
  return m;
}

/** Collega le onde, il getto e gli spruzzi agli oggetti creati da village.js. */
export function makeMotor({ scene, camera, tank, jet, pts }) {
  const imp = pts.at(-1), top = pts[0].y, ripples = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, -99, 0));
  tank.geometry.dispose(); tank.geometry = new THREE.PlaneGeometry(HALF.x * 2, HALF.y * 2, 64, 40).rotateX(-Math.PI / 2);
  const U = { uT: sky.uTime, uWind: sky.uWind, uJet: uniform(0), uImp: uniform(new THREE.Vector2(imp.x, imp.z)), uHalf: uniform(HALF), uRip: uniformArray(ripples), uDepth: uniform(0.8), uBody: uniform(new THREE.Vector3()) };
  const J = { uT: sky.uTime, uTop: uniform(top), uDrop: uniform(Math.max(0.15, top - imp.y)), uCut: uniform(-1e3) };
  tank.material = tankMaterial(tank.material, U); jet.material = jetMaterial(jet.material, J);
  // Spruzzi: [0, JET) cadono dal getto, [JET, JET+BURST) sono gli schizzi delle mani.
  const n = JET + BURST, foam = dots(n, { size: 0.04, opacity: 0.85, color: 0xffffff }); foam.visible = false; scene.add(foam);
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
      const P = foam.pos, from = motor.cut ?? imp;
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
  const per = 26, n = SPOTS.length * per, seed = Array.from({ length: n }, () => [Math.random(), new THREE.Vector3().randomDirection().multiplyScalar(0.045 + Math.random() * 0.03)]);
  const pts = dots(n, { color: 0xfbfbf7, size: 0.04, opacity: 0.95 }); pts.visible = false; scene.add(pts);
  let bones = null;
  return {
    /** shortcut: gli scarti delle bolle sono nel mondo, non ruotano col braccio; bastano finché sono raggi di pochi cm. */
    update(player, soap) {
      pts.visible = soap.some(x => x > 0.01); if (!pts.visible) return;
      bones ??= SPOTS.map(([a, b]) => [player.bone(new RegExp(`^${a}$`)), player.bone(new RegExp(`^${b}$`))]);
      const P = pts.pos;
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
