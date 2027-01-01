import * as THREE from 'three';
import { spawn, meshesOf, has } from './assets.js';
import { addBox, remove, collide, floorAt, movers } from './physics.js';
import { walls, loose } from './layout.js';
import { audio } from './audio.js';

/*  Cose che reagiscono: oggetti leggeri con un piccolo corpo rigido, muri che si crepano e crollano, detriti.
    Case, gurdwara, alberi e pali sono indistruttibili. shortcut: i danni durano fino al ricaricamento, salvarli se diventano una meccanica. */
const TYPES = {
  matka: { r: 0.28, h: 0.5, m: 7, breakAt: 2.1, shards: 'matka_broken', color: 0xa5603a, lift: true, sound: 1800 },
  crate: { r: 0.36, h: 0.42, m: 9, breakAt: 4.6, shards: 'crate_broken', color: 0x9b7440, lift: true, sound: 520 },
  hay_bale: { r: 0.46, h: 0.5, m: 16, breakAt: 99, lift: true, sound: 260 },
  tyre_small: { r: 0.33, h: 0.24, m: 9, breakAt: 99, lift: true, bounce: 0.55, sound: 180 },
  tyre_tractor: { r: 0.72, h: 0.45, m: 60, breakAt: 99, bounce: 0.3, sound: 140 },
  drum: { r: 0.31, h: 0.9, m: 11, breakAt: 99, bounce: 0.35, sound: 320, topple: true },
  sack: { r: 0.36, h: 0.35, m: 40, breakAt: 99, lift: true, sound: 220 },
};
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), E = new THREE.Euler(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0), M2 = new THREE.Matrix4(), Y = new THREE.Vector3(0, 1, 0), rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;

class Thing {
  constructor(world, type, x, z, a) {
    Object.assign(this, { world, type, k: TYPES[type], v: new THREE.Vector3(), spin: new THREE.Vector3(), awake: false, held: false, thing: true });
    this.obj = spawn(type); this.obj.position.set(x, 0, z); this.obj.rotation.set(0, a, 0, 'YXZ'); world.scene.add(this.obj);
    this.body = { x, z, r: this.k.r, h: this.k.h, y: 0, ref: this }; movers.add(this.body);
  }
  get pos() { return this.obj.position; }
  /** Impulso in N·s. */
  shove(x, y, z) { const m = this.k.m; this.v.x += x / m; this.v.y += y / m; this.v.z += z / m; const l = Math.hypot(x, z) / m; if (this.k.topple && l > 1.2) this.fallen = true; this.spin.set(this.v.z * 1.2, rnd(l), -this.v.x * 1.2); this.awake = true; }
  hit(x, z, force) { if (force / this.k.m > this.k.breakAt) return this.shatter(x, z, force / this.k.m); this.shove(x * force, force * 0.25, z * force); audio.hit(this.k.sound, 1.5, 0.25, 0.12); }
  shatter(x = 0, z = 0, speed = 2) {
    if (this.gone) return; this.gone = true; movers.delete(this.body); this.world.scene.remove(this.obj); audio.hit(this.k.sound, 0.8, 0.5, 0.25); audio.hit(this.k.sound * 2.2, 1.2, 0.25, 0.4, 0.05);
    const src = has(this.k.shards) ? spawn(this.k.shards) : null, parts = src ? [...src.children].filter(c => /shard/.test(c.name)) : Array.from({ length: 7 }, () => new THREE.Mesh(BIT, new THREE.MeshStandardMaterial({ color: this.k.color, roughness: 0.9 })));
    for (const o of parts) { const l = o.position.clone().applyQuaternion(this.obj.quaternion); if (!src) l.set(rnd(0.2), 0.2 + Math.random() * 0.3, rnd(0.2)); o.position.copy(this.pos).add(l); o.quaternion.premultiply(this.obj.quaternion); this.world.scene.add(o); this.world.chips.push({ o, v: new THREE.Vector3(x * speed * 0.5 + l.x * 5 + rnd(0.5), 1.4 + Math.random() * 1.6, z * speed * 0.5 + l.z * 5 + rnd(0.5)), s: new THREE.Vector3(rnd(9), rnd(9), rnd(9)), t: 0 }); }
    this.world.list = this.world.list.filter(t => t !== this);
  }
  update(dt) {
    if (this.held || !this.awake) return; const p = this.pos, v = this.v, b = this.k.bounce ?? 0.15; v.y -= 9.8 * dt; p.addScaledVector(v, dt);
    const before = Math.hypot(v.x, v.z), x = p.x, z = p.z, c = collide(p, this.k.r, p.y, this);
    if (c) { const nx = p.x - x, nz = p.z - z, d = Math.hypot(nx, nz) || 1, vn = (v.x * nx + v.z * nz) / d; if (vn < 0) { v.x -= nx / d * vn * (1 + b); v.z -= nz / d * vn * (1 + b); if (-vn > this.k.breakAt) return this.shatter(0, 0, 1); if (-vn > 1) audio.hit(this.k.sound, 1.4, Math.min(0.3, -vn * 0.06), 0.1); } }
    const f = floorAt(p.x, p.z, p.y + 0.1); if (p.y <= f) { p.y = f; if (v.y < -this.k.breakAt * 1.7) return this.shatter(0, 0, before); if (v.y < -1.2) audio.hit(this.k.sound, 1.2, 0.16, 0.1); v.y = v.y < -0.8 ? -v.y * b : 0; const fr = Math.exp(-dt * (this.fallen ? 1.6 : 4.5)); v.x *= fr; v.z *= fr; this.spin.multiplyScalar(fr); }
    this.obj.rotation.y += this.spin.y * dt;
    if (this.fallen) { this.tip = Math.min(Math.PI / 2, (this.tip ?? 0) + dt * 5); this.obj.rotation.set(this.tip, before > 0.2 ? Math.atan2(v.z, -v.x) : this.obj.rotation.y, (this.roll = (this.roll ?? 0) + before * dt / this.k.r), 'YXZ'); p.y = Math.max(p.y, f + this.k.r * Math.sin(this.tip)); this.body.h = this.k.r * 2; }
    this.body.x = p.x; this.body.z = p.z; this.body.y = p.y - (this.fallen ? this.k.r : 0); if (before < 0.04 && Math.abs(v.y) < 0.05 && p.y - f < 0.4) { this.awake = false; v.set(0, 0, 0); }
  }
}
const BIT = new THREE.TetrahedronGeometry(0.11);

/** Copie di un modello disegnate insieme; ogni copia si può spostare o nascondere. */
class Batch {
  constructor(name, n, scene, fallback) { const parts = has(name) ? meshesOf(name) : fallback ? [fallback] : []; this.parts = parts.map(({ geometry, material }) => { const m = new THREE.InstancedMesh(geometry, material, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); return m; }); this.ok = parts.length > 0; this.slot = new Map(); this.who = []; }
  /** Le copie nascoste (ZERO) escono dal disegno: l'ultima prende il loro posto, così si disegnano solo quelle vive. */
  set(i, m) {
    let k = this.slot.get(i);
    if (m === ZERO) {
      if (k === undefined) return;
      const j = this.who.pop(); this.slot.delete(i);
      if (j !== i) { for (const p of this.parts) p.setMatrixAt(k, p.getMatrixAt(this.who.length, M2)); this.who[k] = j; this.slot.set(j, k); }
    } else {
      if (k === undefined) { k = this.who.push(i) - 1; this.slot.set(i, k); }
      for (const p of this.parts) p.setMatrixAt(k, m);
    }
    for (const p of this.parts) { p.count = this.who.length; p.instanceMatrix.needsUpdate = true; }
  }
}

const GRAIN = [new THREE.SphereGeometry(0.009, 5, 4), new THREE.MeshStandardMaterial({ color: 0xd8b066, roughness: 0.8 })];
export class Things {
  /** Una manciata di semi lanciata a ventaglio. */
  scatter(at, a) { for (let i = 0; i < 22; i++) { const o = new THREE.Mesh(...GRAIN), b = a + rnd(0.7), v = 1.8 + Math.random() * 1.6; o.position.copy(at); this.scene.add(o); this.chips.push({ o, v: new THREE.Vector3(Math.sin(b) * v, 0.5 + Math.random() * 0.9, Math.cos(b) * v), s: new THREE.Vector3(1, 1, 1), t: 21 }); } }
  constructor(scene) {
    this.scene = scene; this.chips = []; this.bricks = []; this.nb = 0; this.list = loose.filter(([t]) => has(t)).map(a => new Thing(this, ...a));
    this.debris = new Batch('debris_brick', 260, scene, { geometry: new THREE.BoxGeometry(0.23, 0.07, 0.11), material: new THREE.MeshStandardMaterial({ color: 0x9a4a30, roughness: 0.95 }) });
    // Muri di cinta: segmenti da 4 m; sotto i 4 m/s si crepano, sopra crollano.
    this.segs = []; for (const w of walls) { const n = Math.max(1, Math.round(w.len / 4)), s = w.len / n; for (let i = 0; i < n; i++) { const k = -w.len / 2 + s * (i + 0.5); this.segs.push({ wall: true, x: w.x + (w.rot ? 0 : k), z: w.z + (w.rot ? k : 0), a: w.rot * Math.PI / 2, s: s / 4, len: s, plaster: w.plaster, worn: (i * 7 + this.segs.length * 13) % 5 === 0, hp: 1 }); } }
    const n = this.segs.length; this.b = { wall_seg: 0, wall_seg_plaster: 0, wall_seg_broken: 0, wall_seg_plaster_broken: 0, wall_seg_worn: 0 }; for (const k in this.b) this.b[k] = new Batch(k, n, scene);
    this.cracks = new Batch('crack_decal', 40, scene); this.nc = 0;
    this.segs.forEach((s, i) => { s.i = i; s.kind = s.worn && this.b.wall_seg_worn.ok ? 'wall_seg_worn' : s.plaster ? 'wall_seg_plaster' : 'wall_seg'; this.b[s.kind].set(i, this.mat(s)); s.boxes = [addBox(s.x, s.z, s.len, 0.3, 2.1, s.a, s)]; });
  }
  mat(s) { return M.compose(P.set(s.x, 0, s.z), Q.setFromAxisAngle(Y, s.a), S.set(s.s, 1, 1)).clone(); }
  /** Colpo contro un muro nel punto (x, z), direzione (dx, dz), a `speed` m/s. */
  hitWall(s, x, z, dx, dz, speed) {
    if (s.down) return; s.hp -= speed > 4 ? 1 : speed * 0.12; audio.hit(150, 0.6, 0.8, 0.5, 0, 'lowpass'); audio.hit(900, 0.7, 0.3, 0.3);
    const nx = Math.sin(s.a), nz = Math.cos(s.a), side = Math.sign((x - s.x) * nx + (z - s.z) * nz) || 1, along = (x - s.x) * Math.cos(s.a) - (z - s.z) * Math.sin(s.a);
    if (s.hp > 0) { if (this.cracks.ok) { this.cracks.set(this.nc++ % 40, M.compose(P.set(s.x + Math.cos(s.a) * along + nx * side * 0.17, 0.85, s.z - Math.sin(s.a) * along + nz * side * 0.17), Q.setFromAxisAngle(Y, s.a + (side < 0 ? Math.PI : 0)), S.set(1.3, 1.3, 1)).clone()); } this.spill(x, 0.9, z, dx, dz, 4, 1.2); return; }
    s.down = true; const broken = s.plaster ? 'wall_seg_plaster_broken' : 'wall_seg_broken'; this.b[s.kind].set(s.i, ZERO); if (this.b[broken].ok) this.b[broken].set(s.i, this.mat(s));
    for (const b of s.boxes) remove(b); const w = s.len * 0.22, o = s.len / 2 - w / 2; s.boxes = [-1, 1].map(k => addBox(s.x + Math.cos(s.a) * o * k, s.z - Math.sin(s.a) * o * k, w, 0.3, 1.5, s.a, s)); s.boxes.push(addBox(s.x, s.z, s.len * 0.56, 0.3, 0.25, s.a, s));
    this.spill(s.x, 1, s.z, dx, dz, 46, 3); audio.hit(90, 0.5, 1, 1.2, 0.05, 'lowpass'); this.onDust?.(s.x, s.z);
  }
  spill(x, y, z, dx, dz, n, v) { for (let i = 0; i < n; i++) { const b = this.bricks[this.nb % 260] ??= {}; Object.assign(b, { i: this.nb % 260, p: new THREE.Vector3(x + rnd(n > 9 ? 1 : 0.2), y * (0.3 + Math.random() * 1.3), z + rnd(n > 9 ? 1 : 0.2) * Math.abs(dx)), v: new THREE.Vector3(dx * v * Math.random() + rnd(0.9), Math.random() * 2, dz * v * Math.random() + rnd(0.9)), r: new THREE.Euler(rnd(3), rnd(3), rnd(3)), w: new THREE.Vector3(rnd(7), rnd(7), rnd(7)), rest: false }); this.nb++; } }
  /** Oggetto a portata di mano davanti a (x, z). */
  reach(x, z) { let best = null, bd = 1.5; for (const t of this.list) { if (!t.k.lift || t.held) continue; const d = Math.hypot(t.pos.x - x, t.pos.z - z); if (d < bd) { bd = d; best = t; } } return best; }
  update(dt, cam) {
    for (const t of [...this.list]) t.update(dt);
    if (cam) for (const t of this.list) t.obj.visible = t.held || Math.hypot(t.pos.x - cam.x, t.pos.z - cam.z) < 70;   // a crate or matka is a speck past 70 m: each one cost 2-4 draws in every view
    for (const b of this.bricks) { if (!b || b.rest) continue; b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt); b.r.x += b.w.x * dt; b.r.y += b.w.y * dt; b.r.z += b.w.z * dt; if (b.p.y < 0.04) { b.p.y = 0.04; if (b.v.y > -0.9) { b.rest = true; b.r.x = b.r.z = 0; } b.v.y *= -0.28; b.v.x *= 0.55; b.v.z *= 0.55; b.w.multiplyScalar(0.5); } this.debris.set(b.i, M.compose(b.p, Q.setFromEuler(b.r), S.set(1, 1, 1))); }
    this.chips = this.chips.filter(c => { c.t += dt; if (c.o.position.y > 0.03 || c.v.y > 0) { c.v.y -= 9.8 * dt; c.o.position.addScaledVector(c.v, dt); c.o.rotateOnAxis(P.copy(c.s).normalize(), c.s.length() * dt); if (c.o.position.y < 0.03) { c.o.position.y = 0.03; c.v.set(c.v.x * 0.4, -c.v.y * 0.3, c.v.z * 0.4); c.s.multiplyScalar(0.4); if (c.v.y < 0.5) c.v.y = 0; } } if (c.t > 24) c.o.scale.multiplyScalar(1 - dt * 2); if (c.t > 27) this.scene.remove(c.o); return c.t <= 27; });
  }
}

/** Ammacca la carrozzeria: sposta i vertici vicini all'urto lungo la direzione del colpo. */
export function dent(root, point, dir, strength) {
  root.updateMatrixWorld(true); const v = new THREE.Vector3(), inv = new THREE.Matrix4();
  root.traverse(o => {
    if (!o.isMesh || /wheel|grain/.test(o.name)) return; if (!o.userData.whole) { o.geometry = o.geometry.clone(); o.userData.whole = o.geometry.attributes.position.array.slice(); }
    inv.copy(o.matrixWorld).invert(); const p = point.clone().applyMatrix4(inv), d = dir.clone().transformDirection(inv), a = o.geometry.attributes.position; let any = false;
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const k = 1 - v.distanceTo(p) / 0.75; if (k > 0) { v.addScaledVector(d, k * k * strength * (0.75 + 0.5 * Math.sin(v.x * 23 + v.y * 31 + v.z * 17))); a.setXYZ(i, v.x, v.y, v.z); any = true; } } if (any) a.needsUpdate = true;
  });
}
export const undent = root => root.traverse(o => { if (o.userData.whole) { o.geometry.attributes.position.array.set(o.userData.whole); o.geometry.attributes.position.needsUpdate = true; } });
