import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { model, has } from './assets.js';
import { stepCloth } from './cloth.js';
import { Fn, cameraProjectionMatrix, positionView, vec4 } from 'three/tsl';
import { toNode } from './tsl.js';
import { garment } from './shop.js';

let clips = null;
/** GLTFLoader rinomina gli ossa doppi (hips_1...): riportiamo i nomi originali così le clip valgono per tutti. */
const cleanName = o => { if (o.userData.name) o.name = THREE.PropertyBinding.sanitizeNodeName(o.userData.name); };
export function registerClips(list) {
  clips = {};
  for (const c of list) {
    const k = c.clone(); k.name = c.name.replace(/^.*\|/, '').replace(/\.\d+$/, '');
    clips[k.name] = k;
  }
  return clips;
}
const LOD_AT = 13, SHADOW_AT = 26, BOUND = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6);   // sfera fissa: basta per scartare chi è fuori vista

/** I pantaloni si disegnano 6 cm più indietro: quando il ginocchio si alza non bucano la kurta. */
const pushed = new WeakMap(), back = Fn(() => { const clip = cameraProjectionMatrix.mul(vec4(positionView, 1)), b = cameraProjectionMatrix.mul(vec4(positionView.xy, positionView.z.sub(0.06), 1)); return vec4(clip.xy, b.z.div(b.w).mul(clip.w), clip.w); })();
const behind = m => { if (!/pajama|salwar|jeans|chadra/.test(m.name) || m.userData.behind) return m; if (!pushed.has(m)) { const n = toNode(m); n.vertexNode = back; n.userData.behind = true; pushed.set(m, n); } return pushed.get(m); };
export class Actor {
  static all = new Set();   // per il riscaldamento degli shader prima di giocare
  constructor(name, scene) {
    Actor.all.add(this);
    this.root = new THREE.Group();
    this.body = cloneSkinned(model(name)); this.body.position.set(0, 0, 0);
    // Le tracce puntano ai nomi unici del primo scheletro: costruisci la mappa osso → nome pulito.
    let skeleton = null; this.hi = []; this.lo = [];
    this.body.traverse(o => { cleanName(o); if (o.isSkinnedMesh) { o.boundingSphere = BOUND; o.castShadow = true; skeleton ??= o.skeleton; } if (o.isMesh) { o.material = Array.isArray(o.material) ? o.material.map(behind) : behind(o.material); const low = /_lod1/.test(o.name) || /_lod1/.test(o.parent?.name ?? ''); (low ? this.lo : this.hi).push(o); if (low) o.visible = false; } });
    // Versione leggera per la distanza, legata allo stesso scheletro: si anima una volta sola.
    if (skeleton && !this.lo.length && has(`${name}_lod1`)) cloneSkinned(model(`${name}_lod1`)).traverse(o => {
      if (!o.isSkinnedMesh || o.skeleton.bones.length !== skeleton.bones.length) return;
      const m = new THREE.SkinnedMesh(o.geometry, o.material); m.bind(skeleton, o.bindMatrix); m.boundingSphere = BOUND; m.castShadow = true; m.visible = false; this.lo.push(m);
    });
    for (const m of this.lo) if (!m.parent) this.body.add(m);
    this.root.add(this.body); scene.add(this.root);
    // Le clip portano il bacino all'altezza del giocatore (0.971): chi è più alto o più basso si sposta, così i piedi toccano terra.
    this.root.updateMatrixWorld(true); this.scale = this.body.scale.y; const hip = this.bone(/^pelvis$/); if (hip) this.body.position.y = hip.getWorldPosition(new THREE.Vector3()).y - this.root.getWorldPosition(new THREE.Vector3()).y - 0.971 * this.scale;
    this.mixer = new THREE.AnimationMixer(this.body); this.actions = {}; this.current = null; this.skip = 0;
    this.play('idle', 0); this.mixer.update(Math.random() * 3);
  }
  get pos() { return this.root.position; }
  bone(re) { let b = null; this.body.traverse(o => { if (!b && o.isBone && re.test(o.name)) b = o; }); return b; }
  play(name, fade = 0.22) {
    if (this.current === name || !clips?.[name]) return;
    const a = this.actions[name] ??= this.mixer.clipAction(clips[name]);
    a.setLoop(ONCE.test(name) ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = true; a.reset().setEffectiveWeight(1).fadeIn(fade).play();
    if (this.current) this.actions[this.current].fadeOut(fade);
    this.current = name;
  }
  speed(v) { if (this.current) this.actions[this.current].timeScale = v; }
  face(x, z, k = 1) { const t = Math.atan2(x - this.pos.x, z - this.pos.z), r = this.root.rotation; r.y += Math.atan2(Math.sin(t - r.y), Math.cos(t - r.y)) * k; }
  update(dt) { this.mixer.update(dt); stepCloth(this, dt); }
  /** Aggiorna con meno frequenza chi è lontano e passa alla versione leggera. */
  updateAt(dt, d) {
    if (this.lo.length && (d > LOD_AT) !== this.far) { this.far = d > LOD_AT; for (const m of this.hi) if (!m.userData.off) m.visible = !this.far; for (const m of this.lo) m.visible = this.far; }
    if ((d < SHADOW_AT) !== this.shaded) { this.shaded = d < SHADOW_AT; for (const m of [...this.hi, ...this.lo]) m.castShadow = this.shaded; }
    this.skip += dt; if (d < 22 || this.skip > (d < 45 ? 0.034 : 0.07)) { this.update(this.skip); this.skip = 0; }
  }
}

/** Presa vera: centro del pugno, asse del manico (verso il pollice) e normale del palmo, fissi nello spazio dell'osso della mano. */
export const HOLD = { l: [[0.05, 0.994, -0.099], [0.592, 0.05, 0.804], -1], r: [[-0.05, 0.994, -0.099], [-0.592, 0.05, 0.804], 1] };

/*  Controller del giocatore: idle, camminata, trotto e corsa sono un'unica miscela guidata dalla velocità,
    con i passi in fase, più correzioni procedurali sulle ossa (inclinazione, sguardo, atterraggio). */
const GAITS = [['idle', 0], ['walk', 1.386], ['jog', 3.365], ['run', 4.254]];   // m/s a cui i piedi non scivolano (anims.json)
const ONCE = /^(jump|punch|kick|hit|fall|get_up|pickup|stand_up|sit_down|squat_|stick|gatka_|wave|drink|mount_|dismount_|put_down|lift|set_down|tie_dastar|walk_st)/;
const E = new THREE.Euler(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), QC = new THREE.Quaternion();
export class Player extends Actor {
  constructor(name, scene) {
    super(name, scene);
    // Materiali propri: tinte e prima persona non devono toccare gli altri abitanti, che usano gli stessi.
    const own = new Map(), mine = m => own.get(m) ?? own.set(m, behind(m.clone())).get(m); this.body.traverse(o => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(mine) : mine(o.material); });
    this.baseY = this.body.position.y;
    this.gaits = GAITS.map(([k, v]) => name === 'player_f' && clips?.[k + '_f'] ? [k + '_f', k === 'walk' ? 1.305 : v] : [k, v]).filter(([k]) => clips?.[k]).map(([k, v]) => { v *= this.scale; const a = this.actions[k] ??= this.mixer.clipAction(clips[k]); a.reset().play(); a.setEffectiveWeight(k === 'idle' ? 1 : 0); return { k, v, a, w: k === 'idle' ? 1 : 0, len: a.getClip().duration }; });
    this.current = null; this.blend = 1; this.phase = 0; this.lean = 0; this.pitchLean = 0; this.lookYaw = 0; this.lookPitch = 0; this.land = 0; this.v = 0; this.bored = 9;
    this.b = { pelvis: this.bone(/^pelvis$/), s1: this.bone(/^spine_01$/), s3: this.bone(/^spine_03$/), neck: this.bone(/^neck_01$/), head: this.bone(/^head$/) };
  }
  /** Azione intera del corpo (guida, siede, miete). null = torna a camminare. */
  play(name, fade = 0.22) {
    if (!this.gaits) return super.play(name, fade);
    if (GAITS.some(([k]) => k === name)) name = null;
    if (name === this.current || (name && !clips?.[name])) return;
    if (this.current) this.actions[this.current].fadeOut(fade);
    if (name) { const a = this.actions[name] ??= this.mixer.clipAction(clips[name]); a.reset().setEffectiveWeight(1).setLoop(ONCE.test(name) ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = true; a.fadeIn(fade).play(); }
    this.current = name; this.fade = fade;
  }
  /** Braccio destro fermo col bicchiere davanti al petto (ultima posa di pickup_table), sopra qualunque andatura. */
  holdArm(on) {
    this.holding = on && !!clips?.pickup_table; if (!this.holding || this.armPose) return;
    this.armPose = clips.pickup_table.tracks.flatMap(t => { const n = t.name.split('.')[0]; if (!t.name.endsWith('.quaternion') || !/^(clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)\w*_r$/.test(n)) return []; let b = null; this.body.traverse(o => { if (o.name === n) b ??= o; }); return b ? [[b, new THREE.Quaternion().fromArray(t.values, t.values.length - 4)]] : []; });
  }
  /** v = velocità reale, turn = velocità di rotazione (rad/s), look = angolo dello sguardo rispetto al corpo. */
  locomote(v, turn, accel, lookYaw, lookPitch, dt) {
    this.v = v;
    const k = Math.min(1, dt * 7);
    this.lean += (THREE.MathUtils.clamp(-turn * v * 0.022, -0.2, 0.2) - this.lean) * k;
    this.pitchLean += (THREE.MathUtils.clamp(accel * 0.018, -0.13, 0.14) - this.pitchLean) * Math.min(1, dt * 5);
    const see = Math.abs(lookYaw) > 1.9 ? 0 : THREE.MathUtils.clamp(lookYaw, -1.05, 1.05);   // oltre la spalla torna dritto
    this.lookYaw += (see - this.lookYaw) * Math.min(1, dt * 5); this.lookPitch += (THREE.MathUtils.clamp(lookPitch, -0.4, 0.4) - this.lookPitch) * Math.min(1, dt * 5);
  }
  update(dt) {
    if (!this.gaits) return super.update(dt);
    const g = this.gaits; this.blend += ((this.current ? 0 : 1) - this.blend) * Math.min(1, dt / Math.max(0.03, (this.fade ?? 0.2) * 0.5));
    // Pesi: le due andature che racchiudono la velocità attuale.
    let i = 0; while (i < g.length - 2 && this.v > g[i + 1].v) i++;
    const a = g[i], b = g[i + 1], t = b ? THREE.MathUtils.clamp((this.v - a.v) / (b.v - a.v), 0, 1) : 0; let cycle = 0, sum = 0;
    g.forEach((x, n) => { const want = n === i ? 1 - t : n === i + 1 ? t : 0; x.w += (want - x.w) * Math.min(1, dt * 14); if (x.k !== 'idle') { cycle += x.w * x.len * x.v; sum += x.w; } });
    // Lunghezza del passo miscelata → frequenza esatta: i piedi non scivolano a nessuna velocità.
    const stride = sum > 0.01 ? cycle / sum : 1.5; this.phase = (this.phase + this.v * dt / stride) % 1; this.stride = stride;
    for (const x of g) { x.a.setEffectiveWeight(x.w * this.blend); if (x.k !== 'idle') { x.a.timeScale = 0; x.a.time = this.phase * x.len; } }
    this.mixer.update(dt); stepCloth(this, dt); this.arm = Math.max(0, Math.min(1, (this.arm ?? 0) + (this.holding ? dt : -dt) * 4));
    if (this.arm > 0) for (const [b, q] of this.armPose) b.quaternion.slerp(q, this.arm);
    if (this.current && !/^(phone|walk_st|turn_)/.test(this.current)) return;
    this.land = Math.max(0, this.land - dt * 3.4); const dip = Math.sin(this.land * Math.PI) * 0.09;
    if (this.b.pelvis) { this.body.position.y = this.baseY - dip * 0.4; }
    this.body.rotation.set(this.pitchLean * 0.6, 0, this.lean);
    // Colonna e testa: rotazioni nel mondo del personaggio, sommate alla posa.
    this.twist(this.b.s1, this.pitchLean * 0.5 + dip, this.lookYaw * 0.12); this.twist(this.b.s3, dip, this.lookYaw * 0.18); this.twist(this.b.neck, this.lookPitch * 0.35 - this.pitchLean * 0.5, this.lookYaw * 0.3); this.twist(this.b.head, this.lookPitch * 0.5 - dip, this.lookYaw * 0.4 - 0);
  }
  twist(bone, x, y) {
    if (!bone || Math.abs(x) + Math.abs(y) < 1e-3) return;
    bone.parent.getWorldQuaternion(QA); this.root.getWorldQuaternion(QB); QA.premultiply(QB.invert());        // orientamento del genitore rispetto al personaggio
    QC.setFromEuler(E.set(x, y, 0, 'YXZ')); bone.quaternion.premultiply(QB.copy(QA).invert().multiply(QC).multiply(QA));
  }
}

/** Vestito del giocatore: ne mostra uno solo e ne tinge il capo principale. I capi della hatti (wear_*) sono un vestito base più uno strato di lana. */
export function dress(actor, outfit, color) {
  const g = garment(outfit); if (g) outfit = g.base;
  const cloth = { outfit_kurta: 'cloth_kurta', outfit_waistcoat: 'cloth_waistcoat', outfit_shirt: 'cloth_shirt', outfit_chadra: 'cloth_chadra', outfit_suit: 'cloth_suit', outfit_phulkari: 'cloth_suit_festive' }[outfit];
  const part = n => /^(outfit_[a-z]+|braid|chunni)/.exec(n ?? '')?.[1], tint = g ? g.sleeves && (color ?? g.color) : color;
  actor.body.traverse(o => {
    const p = o.isMesh && (part(o.name) ?? part(o.parent?.name)); if (!p) return;
    const on = p.startsWith('outfit_') ? p === outfit : outfit === 'outfit_suit'; o.userData.off = !on; o.visible = on && !actor.far;
    if (o.material.name === cloth) { const m = o.material; m.userData.c0 ??= m.color.getHex(); m.color.set(tint || m.userData.c0); }   // senza tinta torna il colore di fabbrica
  });
  const w = actor.wraps ??= {}; for (const k in w) w[k].visible = false;
  if (g) { const m = w[g.layer] ??= wrap(actor, g.layer); if (m) { m.visible = true; m.material.color.set(color ?? g.color); } }
}

/*  Strato di lana: un guscio a tornio attorno al busto, figlio di spine_03 (rigido, segue il petto).
    gap = apertura davanti (rad), hem = orlo rispetto al bacino, out = quanto sta fuori dalle spalle. */
const WRAPS = { shawl: { gap: 0.55, hem: -0.24, out: 0.1, rib: 0 }, sweater: { gap: 0, hem: 0.02, out: 0.045, rib: 48 }, jacket: { gap: 0.3, hem: -0.02, out: 0.06, rib: 0 } };
const woolMap = rib => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 64);
  if (rib) { x.fillStyle = '#c9c9c9'; for (let i = 0; i < 64; i += 4) x.fillRect(i, 0, 2, 64); x.fillStyle = '#b0b0b0'; x.fillRect(0, 0, 64, 6); }   // coste del maglione, polsino in basso
  else { x.fillStyle = '#9a9a9a'; x.fillRect(0, 2, 64, 3); x.fillRect(0, 8, 64, 1); }   // bordo tessuto della loi
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; x.fillRect(Math.random() * 64, Math.random() * 64, 1, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(rib ? rib / 16 : 1, 1); return t; };
function wrap(actor, kind) {
  const chest = actor.bone(/^spine_03$/); actor.root.updateMatrixWorld(true);
  const at = re => { const b = actor.bone(re); return b && actor.root.worldToLocal(b.getWorldPosition(new THREE.Vector3())); };
  const l = at(/^upperarm_l$/), r = at(/^upperarm_r$/), neck = at(/^neck_01$/), hip = at(/^pelvis$/); if (!chest || !l || !r || !neck || !hip) return null;
  const W = WRAPS[kind], R = l.distanceTo(r) / 2 + W.out, sh = (l.y + r.y) / 2, hem = hip.y + W.hem;
  const pts = [[R + (kind === 'shawl' ? 0.13 : 0.03), hem], [R, sh - 0.1], [R * 0.82, sh + 0.03], [0.085, neck.y + 0.03]].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(pts, 40, W.gap / 2, Math.PI * 2 - W.gap).scale(1, 1, 0.7).translate((l.x + r.x) / 2, 0, (l.z + r.z) / 2 + 0.04);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: 'cloth_wool', map: woolMap(W.rib), roughness: kind === 'jacket' ? 0.6 : 1, side: THREE.DoubleSide }));
  m.castShadow = true; actor.root.add(m); chest.attach(m); return m;
}

/*  Bagno alla motor: il modello ha solo testa, mani e piedi sotto i vestiti. Qui un corpo a tubi ellittici legato allo
    stesso scheletro (spazio di bind = spazio delle ossa, bindMatrix identità) e il kachhera bianco sopra. */
const SKIN_BARE = 0xc08e6c, M4 = new THREE.Matrix4(), ZF = new THREE.Vector3(0, 0, 1);   // media della pelle delle mani (texture × colori ai vertici)
/** rings: { c, x, z (assi dell'anello), rx, rz, j: [osso a, osso b], w (peso di a) } → geometria skinnata, normali dell'ellisse. */
function tube(rings, seg = 16) {
  const pos = [], nor = [], si = [], sw = [], idx = [], P = new THREE.Vector3(), N = new THREE.Vector3();
  rings.forEach((r, k) => { for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    P.copy(r.c).addScaledVector(r.x, c * r.rx).addScaledVector(r.z, s * r.rz); N.copy(r.x).multiplyScalar(c / r.rx).addScaledVector(r.z, s / r.rz).normalize();
    pos.push(P.x, P.y, P.z); nor.push(N.x, N.y, N.z); si.push(r.j[0], r.j[1], 0, 0); sw.push(r.w, 1 - r.w, 0, 0);
    if (k && i < seg) { const A = (k - 1) * (seg + 1) + i, B = A + seg + 1; idx.push(A, B, A + 1, B, B + 1, A + 1); }
  } });
  return new THREE.BufferGeometry().setIndex(idx).setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    .setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)).setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
}
/** Arto: punti P, raggi R, un osso per tratto; ai giunti metà e metà, così gomiti e ginocchia piegano morbidi. upTo taglia il primo tratto (kachhera). */
function limb(P, R, B, upTo = 1) {
  const rings = [], n = 8;
  for (let k = 0; k < P.length - 1; k++) for (let i = k ? 1 : 0; i <= n; i++) {
    const t = i / n; if (k === 0 && t > upTo + 1e-6) break; if (k && upTo < 1) break;
    const d = P[k + 1].clone().sub(P[k]).normalize(), x = d.clone().cross(ZF).normalize(), z = x.clone().cross(d);
    const into = k < P.length - 2 && t > 0.75 ? (t - 0.75) * 2 : 0, from = k && t < 0.25 ? (0.25 - t) * 2 : 0;   // 0..0.5 verso l'osso vicino
    const r = R[k] + (R[k + 1] - R[k]) * t;
    rings.push({ c: P[k].clone().lerp(P[k + 1], t), x, z, rx: r, rz: r, j: [B[k], into ? B[k + 1] : from ? B[k - 1] : B[k]], w: 1 - into - from });
  }
  return tube(rings);
}
/** Busto: anelli a quota f (0 = bacino, 1 = collo), larghezza in mezze spalle; pesi interpolati lungo la colonna. */
const TORSO = [[-0.17, 0.85, 0.55], [0.04, 0.8, 0.53], [0.22, 0.73, 0.5], [0.48, 0.8, 0.57], [0.71, 0.88, 0.58], [0.83, 0.84, 0.5], [0.91, 0.55, 0.36], [1.02, 0.29, 0.28], [1.14, 0.25, 0.25]];
const KACHH = [[0.15, 0.78, 0.55], [0.04, 0.84, 0.57], [-0.1, 0.9, 0.6], [-0.17, 0.62, 0.42], [-0.21, 0.15, 0.12]];
function bareBody(actor) {
  let src = null; actor.body.traverse(o => { if (!src && o.isSkinnedMesh && /^skin_/.test(o.material.name) && !actor.lo.includes(o)) src = o; });
  const sk = src?.skeleton, bi = n => sk.bones.findIndex(b => b.name === n), at = n => new THREE.Vector3().setFromMatrixPosition(M4.copy(sk.boneInverses[bi(n)]).invert());
  if (!sk || ['pelvis', 'spine_03', 'neck_01', 'upperarm_l', 'thigh_r', 'calf_r'].some(n => bi(n) < 0)) return null;
  const hip = at('pelvis'), neck = at('neck_01'), S = at('upperarm_l').x, span = neck.y - hip.y;
  const SPINE = [['pelvis', 0.97], ['spine_01', 1.06], ['spine_02', 1.13], ['spine_03', 1.22], ['spine_03', 1.47], ['neck_01', 1.56], ['head', 1.66]].map(([n, y]) => [bi(n), hip.y + (y - 0.976) / 0.574 * span]);
  const ring = ([f, rx, rz], g = 1) => { const y = hip.y + f * span; let k = 0; while (k < SPINE.length - 2 && y > SPINE[k + 1][1]) k++; const [a, ya] = SPINE[k], [b, yb] = SPINE[k + 1], w = THREE.MathUtils.clamp((yb - y) / (yb - ya), 0, 1);
    return { c: new THREE.Vector3(0, y, THREE.MathUtils.lerp(hip.z, neck.z, f) + 0.01), x: new THREE.Vector3(1, 0, 0), z: ZF, rx: rx * S * g, rz: rz * S * g, j: [a, b], w }; };
  const parts = { skin: [tube(TORSO.map(r => ring(r)))], kachh: [tube(KACHH.map(r => ring(r, 1.04)))] };
  for (const s of ['l', 'r']) {
    const u = at(`upperarm_${s}`), e = at(`lowerarm_${s}`), h = at(`hand_${s}`), th = at(`thigh_${s}`), kn = at(`calf_${s}`), ft = at(`foot_${s}`);
    parts.skin.push(limb([new THREE.Vector3(u.x * 0.45, u.y, u.z), u, e, h.clone().lerp(e, -0.05)], [0.055, 0.052, 0.04, 0.032], [bi(`clavicle_${s}`), bi(`upperarm_${s}`), bi(`lowerarm_${s}`)]));
    const leg = [th.clone().setY(th.y + 0.03), kn, ft.clone().setY(ft.y + 0.02)], B = [bi(`thigh_${s}`), bi(`calf_${s}`)];
    parts.skin.push(limb(leg, [0.08, 0.052, 0.04], B)); parts.kachh.push(limb(leg, [0.094, 0.07, 0], B, 0.5));
  }
  const mesh = (list, mat) => { const m = new THREE.SkinnedMesh(mergeGeometries(list), mat); m.bind(sk, src.bindMatrix); m.boundingSphere = BOUND; m.castShadow = true; m.visible = false; actor.body.add(m); return m; };
  return [mesh(parts.skin, new THREE.MeshStandardMaterial({ name: 'skin_bare', color: SKIN_BARE, roughness: 0.6 })), mesh(parts.kachh, new THREE.MeshStandardMaterial({ name: 'cloth_kachhera', color: 0xf3f0e8, roughness: 0.9 }))];
}
/** Corpo nudo col kachhera (on) o di nuovo nascosto; le jutti si tolgono con i vestiti. */
export function bare(actor, on) {
  const b = actor.bare ??= bareBody(actor); if (b) for (const m of b) m.visible = on;
  actor.body.traverse(o => { if (o.isMesh && o.material.name === 'jutti_leather' && !actor.lo.includes(o)) o.visible = !on; });
  return !!b;
}
const TOP = /^(cloth_(kurta|shirt|waistcoat|wool)|zari)/;
/** Toglie la parte di sopra (kurta, camicia, jacket, lana) o tutto il vestito; dress() lo rimette. Restituisce il colore del capo tolto. */
export function strip(actor, all) {
  let color = null;
  const off = o => { if (!o.visible) return; const m = o.material, top = TOP.test(m.name); if (!all && !top) return; o.visible = false; if (/^cloth_(?!wool)/.test(m.name) && top !== !!all) color ??= m.color.clone(); };
  for (const o of Object.values(actor.wraps ?? {})) off(o);
  actor.body.traverse(o => { if (o.isMesh && (/^outfit_/.test(o.name) || /^outfit_/.test(o.parent?.name ?? ''))) off(o); });
  return color;
}

/** Dastar del giocatore: stoffa modellata nello spazio dell'osso della testa, tinta con il colore scelto. */
export function setDastar(actor, style, color) {
  const head = actor.bone(/^head$/); if (!head || !has(style)) return;
  actor.body.traverse(o => { if (o.isMesh && !o.userData.worn && (/^dastar_/.test(o.name) || /^dastar_/.test(o.parent?.name ?? ''))) { o.visible = false; o.userData.off = true; } });
  const c = new THREE.Color(color), light = c.r * 0.3 + c.g * 0.6 + c.b * 0.1 > 0.22, worn = actor.worn ??= {};
  for (const k in worn) worn[k].visible = false;
  for (const k of /^dastar_(?!dumalla)/.test(style) ? [style, 'fifty'] : [style]) {
    const d = worn[k] ??= (o => { o.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.userData.worn = true; m.castShadow = true; } }); head.add(o); return o; })(model(k).clone());
    d.visible = true; d.traverse(m => { if (m.isMesh && /^dastar_/.test(m.material.name)) m.material.color.set(k !== 'fifty' ? color : light ? '#7a1022' : '#f2b705'); });   // fifty a contrasto
  }
}
