import * as THREE from 'three';
import { collide } from './physics.js';
import { floorAt } from './village.js';
import { fieldAt } from './layout.js';
import { leash, ropePoints, ROPE } from './rope.js';
import { audio } from './audio.js';
import { ui } from './ui.js';
import { t } from './i18n.js';

/*  The chhauni horses: borrowed like any vehicle (borrow.js Lend asks the Singh in charge), led by the reins or ridden.
    A horse is a slow, agile vehicle: it turns on the spot, goes anywhere, walks in the crops. W/S change the gait, not the throttle. */

/* ---- Pure ---- */
/** Gaits: speed in m/s at which the hooves don't slide (animals.py horse_walk/trot/canter), turn rate in rad/s, name. */
export const GAITS = [
  { clip: 'idle', v: 0, turn: 1.5, name: ['Halt', 'ਖੜ੍ਹਾ'] },
  { clip: 'walk', v: 1.5, turn: 1.4, name: ['Walk', 'ਚਾਲ'] },
  { clip: 'trot', v: 3.4, turn: 1.1, name: ['Trot', 'ਦੁੜਕੀ'] },
  { clip: 'canter', v: 6, turn: 0.75, name: ['Canter', 'ਸਰਪਟ'] },
];
/** Footfalls per gait as fractions of the clip (the stance of each leg starts at its phase in animals.py). */
export const FALLS = { walk: [0, 0.25, 0.5, 0.75], trot: [0, 0.5], canter: [0, 0.16, 0.32] };
/** Next gait: a fresh press of W asks for more, of S for less; in the crops the horse only walks. */
export function nextGait(i, y, prevY, crop = false) {
  if (y > 0 && prevY <= 0) i++; else if (y < 0 && prevY >= 0) i--;
  return Math.max(0, Math.min(crop ? 1 : GAITS.length - 1, i));
}
/** Did the clip pass one of the marks between phase a and b (0..1, wrapping)? */
export const crossed = (a, b, marks) => marks.some(m => a <= b ? a < m && m <= b : m > a || m <= b);
/** Mount: the rider's offset from the saddle (side, up) along a short arc, k 0..1. */
export const arc = k => { const e = k * k * (3 - 2 * k); return [-0.55 * (1 - e), -0.95 * (1 - e) + Math.sin(Math.PI * Math.min(1, k * 1.15)) * 0.3]; };

/** Handling for main.js borrowing(): two = stepping off at 0.5 m to the side, pedal = no stereo on board. */
export const HORSE = { top: 6, cam: 5.2, two: true, pedal: true, clip: 'ride_bike' };
const SEAT = new THREE.Vector3(0, 1.62, -0.12), HEAD = 1.15, T = { f: 0.6, b: 0.9, hw: 0.42 }   // short front: borrow.js offers “get on” by the saddle, the reins are taken at the head;
const v1 = new THREE.Vector3();
const neigh = () => [[760, 1250, 0, 0.22, 0.7, 'sawtooth', [1500, 2300], 2, 16], [1250, 560, 0.2, 0.85, 0.7, 'sawtooth', [2300, 1100], 2, 21], [560, 420, 1.0, 0.3, 0.5, 'sawtooth', 700, 2]];
export const snort = () => { audio.hit(1300, 0.5, 0.35, 0.4, 0); audio.hit(380, 0.7, 0.25, 0.3, 0.05, 'lowpass'); };
/** Saddle and bridle are separate meshes of the horse model: shown or hidden per horse. */
export const tack = (a, on) => a.actor.body.traverse(o => { if (o.isMesh && /horse_(saddle|bridle)/.test(o.name)) { o.visible = on; o.userData.off = !on; } });
/** A seat that rides on the horse's back bone (it bobs with the gait), read back in the horse's own space. */
export function anchor(a) {
  const o = new THREE.Object3D(); o.position.copy(SEAT); a.obj.add(o); a.obj.updateMatrixWorld(true);
  a.actor.bone(/horse_root$/)?.attach(o); return o;
}

/** One chhauni horse, with the same interface as Ride (borrow.js): pos, fwd, heading, speed, T, H, seat, obj, driven, update, place. */
export class Steed {
  constructor(a, stall, owner, me) {
    Object.assign(this, { a, stall, owner, me, kind: 'horse', H: HORSE, T, obj: a.obj, heading: a.obj.rotation.y, speed: 0, driven: false, hits: 0, gait: 0, prevY: 0, led: false, was: false, k: 1, phase: 0 });
    this.soft = () => 0; this.back = anchor(a); this.seat = new THREE.Object3D(); a.obj.add(this.seat); this.seat.position.copy(SEAT); this.help = ['W faster, S slower, A/D turn, Space halt, H pat, E get off', 'W ਤੇਜ਼, S ਹੌਲੀ, A/D ਮੋੜੋ, ਸਪੇਸ ਰੋਕੋ, H ਥਾਪੀ, E ਉੱਤਰੋ'];
  }
  get pos() { return this.a.pos; }
  get fwd() { return new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading)); }
  get loose() { return !this.a.tied; }
  /** Lend calls place() to hand it back: whoever brings it, it ends up tied at its own stall. */
  place() { this.tie(); }
  tie() { const [x, z, r] = this.stall; Object.assign(this.a, { tied: true, mode: 'home', to: null, home: { x, z } }); this.a.pos.set(x, floorAt(x, z), z); this.heading = this.a.obj.rotation.y = r; this.speed = 0; this.gait = 0; this.led = false; this.a.actor.play('idle', 0.4); }
  untie() { this.a.tied = false; this.a.mode = 'ride'; this.a.to = null; this.heading = this.a.obj.rotation.y; }
  /** Borrowed (borrow.js open): the Singh unties it and hands over the reins. */
  lead() { this.untie(); this.led = true; snort(); ui.toast(t(['You take the reins. Walk it out, get on (E), or let go (Backspace).', 'ਵਾਗਾਂ ਫੜ ਲਈਆਂ। ਤੁਰ ਕੇ ਬਾਹਰ ਲੈ ਜਾਓ, ਚੜ੍ਹ ਜਾਓ (E), ਜਾਂ ਛੱਡ ਦਿਓ (Backspace)।']), 5000); }
  horn() { snort(); if (Math.random() < 0.4) audio.voice(neigh(), this.pos); }
  update(dt, input, ground) {
    this.hit = null; const me = this.me();
    if (this.driven) this.ride(dt, input, ground);
    else if (this.led && me) this.follow(dt, me);
    else if (this.a.mode === 'ride') { this.speed = 0; this.a.actor.play('idle', 0.5); }
    this.was = this.driven; this.obj.updateMatrixWorld(true);
    if (this.driven) { this.back.getWorldPosition(v1); this.obj.worldToLocal(v1); const [s, u] = arc(this.k); this.seat.position.set(v1.x + s, v1.y + u, v1.z); }
  }
  /** Ridden: gaits on W/S, turns on the spot, walks in the crops. */
  ride(dt, input, ground) {
    if (!this.was) { this.k = 0; this.gait = 0; this.untie(); snort(); }
    this.k = Math.min(1, this.k + dt / 0.6); const ready = this.k >= 1, y = ready ? input.y : 0, x = ready ? input.x : 0;
    const crop = !!fieldAt(this.pos.x, this.pos.z), g0 = this.gait; this.gait = input.brake ? 0 : nextGait(this.gait, y, this.prevY, crop); this.prevY = y;
    if (this.gait !== g0) { ui.toast(t(GAITS[this.gait].name) + (crop && y > 0 && this.gait === 1 ? t([' · not in the crops', ' · ਫ਼ਸਲ ’ਚ ਨਹੀਂ']) : ''), 1500); if (this.gait > g0 && Math.random() < 0.5) snort(); }
    const G = GAITS[this.gait], goal = this.gait === 0 && y < 0 ? -0.7 : G.v * (ground?.drag ?? 1) ** 0.5;   // S at a halt: rein back
    this.speed += THREE.MathUtils.clamp(goal - this.speed, -(input.brake ? 6 : 3) * dt, 2.4 * dt);
    this.prevTurn = x; this.heading += x * G.turn * dt; this.obj.rotation.y = this.heading; this.step(dt);
  }
  /** Led by the reins: it walks after the hand at a walking pace, the reins hold you back if it is stuck. */
  follow(dt, me) {
    const f = this.fwd, head = { x: this.pos.x + f.x * HEAD, z: this.pos.z + f.z * HEAD }, d = Math.hypot(me.x - head.x, me.z - head.z);
    if (d > ROPE + 4) { this.pos.set(me.x - f.x * (ROPE + HEAD), this.pos.y, me.z - f.z * (ROPE + HEAD)); return; }   // loaded apart: it is already beside you
    const to = Math.atan2(me.x - this.pos.x, me.z - this.pos.z), off = Math.atan2(Math.sin(to - this.heading), Math.cos(to - this.heading)); if (d > 0.8) this.heading += THREE.MathUtils.clamp(off, -1.6 * dt, 1.6 * dt);
    const want = d > ROPE * 0.55 ? Math.min(GAITS[1].v, (d - ROPE * 0.5) * 1.4) * Math.max(0, Math.cos(off)) : 0;   // it turns round first, then walks after you
    this.speed += THREE.MathUtils.clamp(want - this.speed, -3 * dt, 2 * dt); this.turnIdle = Math.abs(off) > 0.3 && d > ROPE * 0.55;
    this.obj.rotation.y = this.heading; this.step(dt);
    const q = leash(me, { x: this.pos.x + f.x * HEAD, z: this.pos.z + f.z * HEAD }); this.pos.x = q.x - f.x * HEAD; this.pos.z = q.z - f.z * HEAD;
    const b = leash({ x: this.pos.x + f.x * HEAD, z: this.pos.z + f.z * HEAD }, me); me.x = b.x; me.z = b.z;
  }
  /** Move along the heading, bump off walls and people, play the gait clip at the speed it was made for, hoofbeats. */
  step(dt) {
    const p = this.pos, f = this.fwd; p.addScaledVector(f, this.speed * dt);
    for (const o of [0.55, -0.5]) { const c = { x: p.x + f.x * o, z: p.z + f.z * o }, x = c.x, z = c.z; if (collide(c, 0.4, 0, this.a.body.ref)) { p.x += c.x - x; p.z += c.z - z; this.speed *= 0.6; } }
    p.y = floorAt(p.x, p.z, p.y);
    const v = Math.abs(this.speed), turning = v < 0.2 && (this.driven ? this.gait === 0 && Math.abs(this.prevTurn ?? 0) > 0 : this.turnIdle);
    const G = v < 0.15 ? (turning ? GAITS[1] : GAITS[0]) : GAITS.reduce((b, g) => g.v && Math.abs(g.v - v) < Math.abs(b.v - v) ? g : b, GAITS[1]);
    const A = this.a.actor, act = A.anim[G.clip]; A.play(act ? G.clip : 'walk', 0.3);
    if (act && G.v) { act.timeScale = Math.max(0.4, v / G.v) * Math.sign(this.speed || 1); const ph = act.time / act.getClip().duration; if (crossed(this.phase, ph, FALLS[G.clip])) this.clop(G.clip); this.phase = ph; }
  }
  clop(gait) { const soft = this.soft(this.pos.x, this.pos.z), f = soft > 0.3 ? 240 : 420; audio.hit(f * (0.9 + Math.random() * 0.2), 1.2, gait === 'canter' ? 0.32 : 0.22, 0.09, 0); audio.hit(1800, 2, 0.04, 0.03, 0); }
}

/** Reins from the hand to the bit, and the stable's interactions (E). Made before the shaders warm up. */
export class Stable {
  constructor(g, scene, steeds) {
    this.g = g; this.steeds = steeds; this.hand = null;
    this.reins = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(39), 3)), new THREE.LineBasicMaterial({ color: 0x3a2312 }));
    this.reins.frustumCulled = false; this.reins.visible = false; scene.add(this.reins);
  }
  /** The borrowed horse, if one is out. */
  get mine() { const r = this.g.lend?.deal?.ride; return this.steeds.includes(r) ? r : null; }
  get led() { return this.mine?.led ?? false; }
  /** Led away from its stall: just borrowed it still stands there, and E means get on, not hand it back. */
  get out() { const r = this.mine; return !!r && Math.hypot(r.pos.x - r.stall[0], r.pos.z - r.stall[1]) > 1.5; }
  actions(idle) {
    const g = this.g, self = this, stall = () => { const s = this.mine?.stall; return s ? { x: s[0], z: s[1] } : { x: 1e4, z: 0 }; };
    return [
      { at: stall, r: 3.2, label: ['Tie the horse back at its stall', 'ਘੋੜਾ ਥਾਨ ’ਤੇ ਬੰਨ੍ਹ ਦਿਓ'], when: () => this.led && this.out, act: async () => { const r = this.mine; g.player.face(r.pos.x, r.pos.z); r.led = false; await g.lend.give(r); if (g.lend.deal?.ride === r) r.led = true; else { r.tie(); snort(); } } },
      { at: () => { const r = this.mine; if (!r) return { x: 1e4, z: 0 }; return r.led ? r.pos : { x: r.pos.x + r.fwd.x * HEAD, z: r.pos.z + r.fwd.z * HEAD }; }, get r() { return self.led ? 2.6 : 1.3; }, label: () => t(this.led ? ['Get on the horse', 'ਘੋੜੇ ’ਤੇ ਚੜ੍ਹੋ'] : ['Lead the horse by the reins', 'ਘੋੜੇ ਦੀਆਂ ਵਾਗਾਂ ਫੜੋ']), when: () => !!this.mine && g.mode === 'walk' && (this.led || idle()),
        act: () => { const r = this.mine; if (r.led) { r.led = false; g.lend.mount(r); } else { r.untie(); r.led = true; snort(); } } },
    ];
  }
  /** After the player's pose: reins from the right fist to the bit. Backspace lets go of them. */
  update(keys) {
    const r = this.mine, P = this.g.player.pos; if (r?.led && keys?.has('Backspace')) { r.led = false; ui.toast(t(['You let go of the reins.', 'ਵਾਗਾਂ ਛੱਡ ਦਿੱਤੀਆਂ।'])); }
    const on = !!r?.led;
    for (const s of this.steeds) if (s !== r && s.loose && !s.driven && Math.hypot(s.pos.x - P.x, s.pos.z - P.z) > 12) s.tie();   // handed back: a Singh ties it at its stall
    this.reins.visible = on; if (!on) return;
    this.hand ??= this.g.player.bone(/^hand_r$/); this.bit ??= new Map(); const bit = this.bit.get(r) ?? this.bit.set(r, r.a.actor.bone(/horse_jaw$/)).get(r);
    const a = this.hand.getWorldPosition(v1).clone(), b = bit.getWorldPosition(new THREE.Vector3()), arr = this.reins.geometry.attributes.position;
    ropePoints(a, b, ROPE + 0.4, 12).forEach((q, i) => arr.setXYZ(i, q.x, q.y, q.z)); arr.needsUpdate = true;
  }
}
