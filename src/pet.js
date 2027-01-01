import * as THREE from 'three';
import { reach, turn } from './motor.js';
import { audio } from './audio.js';
import { ui } from './ui.js';
import { t } from './i18n.js';
import { snort } from './horse.js';

/*  Stroking an animal for real: you walk to its side, face it and your hand runs along its fur (two-bone IK), stroke after stroke
    while E is held. The animal stops, turns its head to you and leans into the hand, flicks ears and tail and makes a content sound. */

/* ---- Pure ---- */
/** Where to stand and where the hand goes, in the animal's own space (x side, y up, z forward; scaled with the animal).
    from → to: one stroke along the fur; stand: feet, beside it; low: squat for the small ones; voice: content sound. */
export const STROKE = {
  horse: { from: [0.13, 1.66, 0.78], to: [0.2, 1.48, 0.36], stand: [0.78, 0.5], voice: 'horse' },
  cow: { from: [0.17, 1.1, 0.58], to: [0.23, 1.06, 0.18], stand: [0.78, 0.38], voice: 'cow' },
  buffalo: { from: [0.19, 1.12, 0.6], to: [0.26, 1.08, 0.18], stand: [0.82, 0.38], voice: 'buffalo' },
  goat: { from: [0.1, 0.66, 0.2], to: [0.12, 0.64, -0.18], stand: [0.5, 0], low: true, voice: 'goat' },
  dog: { from: [0.07, 0.42, 0.14], to: [0.09, 0.4, -0.14], stand: [0.42, 0], low: true, voice: 'whine' },
};
/** Birds that won't be touched: they step away. */
export const SHY = new Set(['egret', 'peacock', 'rooster', 'parrot']);
/** The hand along one stroke, p 0..1: pressed along the fur for 70%, then lifted back a few cm off it. Returns [k along from→to, lift in m]. */
export const stroke = p => p < 0.7 ? [p / 0.7, 0] : [1 - (p - 0.7) / 0.3, Math.sin(Math.PI * (p - 0.7) / 0.3) * 0.06];
/** Which side to stand on: the one you are already on (sign of x in the animal's space). */
export const side = (ax, az, heading, px, pz) => Math.sign((px - ax) * Math.cos(heading) - (pz - az) * Math.sin(heading)) || 1;
const LEN = 1.3, UP = new THREE.Vector3(0, 1, 0), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();

export class Pet {
  constructor(g) { this.g = g; this.on = null; }
  get busy() { return !!this.on; }
  /** From the “Stroke the animal” interaction. gesture(x, z, s, clip): main.js, faces and holds the body. */
  start(a, gesture) {
    const g = this.g, P = g.player.pos;
    if (SHY.has(a.name) || !STROKE[a.name]) { a.go(a.pos.x + (a.pos.x - P.x) * 2, a.pos.z + (a.pos.z - P.z) * 2, (a.k.walk ?? 0.5) * 1.6); return ui.toast(t(['It steps away: not today.', 'ਪਰ੍ਹਾਂ ਹੋ ਗਿਆ: ਅੱਜ ਨਹੀਂ।'])); }
    const S = STROKE[a.name], s = side(a.pos.x, a.pos.z, a.obj.rotation.y, P.x, P.z), spot = a.obj.localToWorld(v1.set(S.stand[0] * s, 0, S.stand[1])).clone();
    this.on = { a, S, s, spot, from: P.clone(), T: 0, walk: Math.min(1.2, P.distanceTo(spot) / 1.3), p: 0, n: 0, k: 0, mode: a.mode, gesture, bones: null, said: 0 };
    a.to = null; a.mode = 'pet'; a.v = 0; gesture(spot.x, spot.z, 60, null);
  }
  stop() {
    const o = this.on; if (!o) return; this.on = null; if (o.a.mode === 'pet') o.a.mode = o.mode;   // a quest may have moved Rani meanwhile o.a.tame = 3; o.a.pick = null; o.a.wait = 2 + Math.random() * 3;
    const f = this.g.player.root.rotation.y, P = this.g.player.pos; o.gesture(P.x + Math.sin(f), P.z + Math.cos(f), 0.01, null);
  }
  /** Before the player's mixer: walk to the spot, then face the fur and take the pose (stand or squat). */
  pre(dt, keys) {
    const o = this.on; if (!o) return; const g = this.g, P = g.player.pos, a = o.a; o.T += dt;
    if (keys.has('Backspace') || ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].some(k => keys.has(k)) || g.mode !== 'walk' || a.pos.distanceTo(P) > 4) return this.stop();
    const mid = a.obj.localToWorld(v2.set(...o.S.from).lerp(v3.set(...o.S.to), 0.5).setX(0)), k = Math.min(1, o.T / Math.max(0.01, o.walk));
    if (k < 1) { P.lerpVectors(o.from, o.spot, k * k * (3 - 2 * k)); g.player.face(o.spot.x, o.spot.z, Math.min(1, dt * 8)); g.player.locomote(1.3, 0, 0, 0, 0, dt); return; }
    if (!o.posed) { o.posed = true; o.gesture(mid.x, mid.z, 60, o.S.low ? 'squat' : null); }
    g.player.face(mid.x, mid.z, Math.min(1, dt * 6)); g.player.locomote(0, 0, 0, 0, 0, dt);
  }
  /** After every mixer: the hand on the fur, and the animal's answer. */
  frame(dt, keys) {
    const o = this.on; if (!o || o.T < o.walk + 0.25) return; const g = this.g, a = o.a, pl = g.player, S = o.S;
    o.k = Math.min(1, o.k + dt * 2.5); o.p += dt / LEN; if (o.p >= 1) { o.p -= 1; o.n++; if (!keys.has('KeyE') && o.n >= 2) return this.stop(); }
    const b = o.bones ??= { u: pl.bone(/^upperarm_r$/), l: pl.bone(/^lowerarm_r$/), h: pl.bone(/^hand_r$/), neck: a.actor.bone(/_neck$/), head: a.actor.bone(/_head$/), ears: [a.actor.bone(/_ear_r$/), a.actor.bone(/_ear_l$/)], tail: a.actor.bone(/_tail1$/) };
    // the hand: from → to along the fur on your side, lifted back between strokes
    a.obj.updateMatrixWorld(true); pl.root.updateMatrixWorld(true);
    const [k, lift] = stroke(o.p), x = o.s, A = a.obj.localToWorld(v1.set(S.from[0] * x, S.from[1], S.from[2])), B = a.obj.localToWorld(v2.set(S.to[0] * x, S.to[1], S.to[2]));
    const out = v3.set(x, 0.3, 0).applyQuaternion(a.obj.quaternion).normalize(), target = A.lerp(B, k).addScaledVector(out, lift + 0.03);
    const sh = b.u?.getWorldPosition(new THREE.Vector3()); if (sh) reach(b.u, b.l, b.h, target, sh.clone().add(new THREE.Vector3(0, -0.5, 0)).addScaledVector(new THREE.Vector3(Math.cos(pl.root.rotation.y), 0, -Math.sin(pl.root.rotation.y)), -0.3), o.k);
    // the animal: head to you and a little down, leaning into the hand; ears and tail; a content sound now and then
    const to = Math.atan2(pl.pos.x - a.pos.x, pl.pos.z - a.pos.z) - a.obj.rotation.y, yaw = THREE.MathUtils.clamp(Math.atan2(Math.sin(to), Math.cos(to)), -1, 1) * o.k, fw = v1.set(Math.sin(a.obj.rotation.y), 0, Math.cos(a.obj.rotation.y)), sd = v2.set(fw.z, 0, -fw.x), T = o.T;
    const rani = a === g.cow, nuzzle = a.name === 'horse' ? Math.max(0, Math.sin(T * 0.9)) ** 3 : 0;   // the horse brings its muzzle to your chest now and then
    turn(b.neck, UP, yaw * (0.35 + nuzzle * 0.4)); turn(b.head, UP, yaw * (0.3 + nuzzle * 0.3)); turn(b.head, sd, ((rani ? 0.3 : 0.12) + 0.05 * Math.sin(T * 1.7) + nuzzle * 0.15) * o.k);   // Rani lowers her head into the hand
    b.ears.forEach((e, i) => e && turn(e, fw, Math.sin(T * 9 + i) * Math.max(0, Math.sin(T * 0.8 + i * 2)) ** 8 * 0.5));
    if (b.tail) turn(b.tail, UP, a.name === 'dog' ? Math.sin(T * 14) * 0.6 : Math.sin(T * 2.3) * Math.max(0, Math.sin(T * 0.5)) ** 6 * 0.5);
    a.actor.play(a.name === 'dog' && a.actor.anim.sit ? 'sit' : 'idle', 0.5);
    if (T - o.said > 4 + Math.random() * 3) { o.said = T; const at = { x: a.pos.x, y: (a.k.h ?? 1) * 0.8, z: a.pos.z }; if (S.voice === 'horse') snort(); else if (rani) audio.moo(at, 'buffalo'); else audio.voice(audio.song(S.voice), at, undefined, 0.45); }
  }
}
