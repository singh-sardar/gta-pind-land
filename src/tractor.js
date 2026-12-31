import * as THREE from 'three';
import { spawn } from './assets.js';
import { collide, movers } from './physics.js';
import { PLACES } from './layout.js';
import { soil, sink } from './farm.js';

export const FIRM = soil(0, 0);
/** Smooth noise in -1..1 for the wander of soft ground, no Math.random so it does not jitter. */
export const drift = t => Math.sin(t * 1.3) * 0.6 + Math.sin(t * 3.1 + 1.7) * 0.4;

const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const bottom = o => { const p = o.position.clone(), r = o.rotation.y; o.position.set(0, 0, 0); o.rotation.y = 0; o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); o.position.copy(p); o.rotation.y = r; return b; };

export class Tractor {
  constructor(scene) {
    this.scene = scene;
    this.obj = spawn('tractor'); scene.add(this.obj);
    const g = n => this.obj.getObjectByName(n);
    this.wheels = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].map(n => { const w = g(n); if (w) w.rotation.order = 'YXZ'; return w; });
    this.steerWheel = g('steering_wheel'); this.seat = g('seat'); this.hitchNode = g('hitch'); this.exhaust = g('exhaust_tip');
    this.rearZ = this.wheels[2]?.position.z ?? -0.9; this.hitchZ = this.hitchNode?.position.z ?? -1.5;
    this.speed = 0; this.steer = 0; this.heading = 0; this.attached = null; this.lowered = false; this.lift = 1; this.driven = false; this.rpm = 0;
    this.steerBase = this.steerWheel?.quaternion.clone();
    this.tools = {};
    for (const [n, x, z, a] of [['cultivator', PLACES.implements.x, PLACES.implements.z - 3, 0], ['seed_drill', PLACES.implements.x, PLACES.implements.z + 1, 0], ['trolley', 69.4, 45.5, Math.PI]]) {
      const o = spawn(n), b = bottom(o); o.rotation.y = a; scene.add(o);
      this.tools[n] = { name: n, obj: o, minY: b.min.y, len: -b.min.z, heading: a, wheels: [] };
      o.traverse(c => { if (/^trolley_wheel/.test(c.name)) this.tools[n].wheels.push(c); });
      this.parkTool(this.tools[n], x, z);
    }
    this.grain = this.tools.trolley.obj.getObjectByName('trolley_grain'); if (this.grain) this.grain.visible = false;
    this.smoke = this.makeSmoke();
    this.place(PLACES.tractorStart);
  }
  makeSmoke() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(c);
    return Array.from({ length: 46 }, (_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 })); s.userData = { life: 1, i }; s.visible = false; this.scene.add(s); return s; });
  }
  puff(pos, color, size, up) {
    const s = this.smoke.find(q => q.userData.life >= 1); if (!s) return;
    s.position.copy(pos); s.material.color.set(color); s.userData.life = 0; s.userData.size = size; s.userData.up = up; s.visible = true;
  }
  place({ x, z, heading }) { this.heading = heading; this.speed = 0; this.mire = null; this.obj.position.set(x, 0, z); this.obj.rotation.y = heading; this.obj.updateMatrixWorld(true); if (this.attached?.name === 'trolley') this.attached.heading = heading; this.followTool(0); }
  parkTool(t, x, z) { t.obj.position.set(x, -t.minY - (t.name === 'cultivator' ? 0.03 : 0), z); t.obj.rotation.set(0, t.heading, 0); }
  get pos() { return this.obj.position; }
  get fwd() { return new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading)); }
  hitchPoint() { return this.pos.clone().addScaledVector(this.fwd, this.hitchZ); }
  nearestTool() {
    const h = this.hitchPoint(); let best = null, bd = 3.6;
    for (const t of Object.values(this.tools)) { if (t === this.attached || t.locked) continue; const d = Math.hypot(t.obj.position.x - h.x, t.obj.position.z - h.z); if (d < bd) { bd = d; best = t; } }
    return best;
  }
  attach(t) { this.detach(); this.attached = t; this.lowered = false; this.lift = 1; t.heading = t.name === 'trolley' ? t.heading : this.heading; }
  detach() { const t = this.attached; if (!t) return; const h = this.hitchPoint(); this.attached = null; if (t.name !== 'trolley') t.heading = this.heading; this.parkTool(t, h.x, h.z); }
  /** Centro della zona lavorata dall'attrezzo. */
  toolPoint() { return this.hitchPoint().addScaledVector(this.fwd, -(this.attached?.len ?? 1) * 0.55); }
  followTool(dt) {
    const t = this.attached; if (!t) return;
    const h = this.hitchPoint();
    if (t.name === 'trolley') {
      const L = Math.max(2.4, t.len * 0.62);
      t.heading += this.speed / L * Math.sin(angle(this.heading - t.heading)) * dt;
      const jack = angle(t.heading - this.heading); if (Math.abs(jack) > 1.15) t.heading = this.heading + Math.sign(jack) * 1.15;
      this.parkTool(t, h.x, h.z);
      for (const w of t.wheels) w.rotation.x += this.speed * dt / 0.42;
    } else {
      this.lift += ((this.lowered ? 0 : 1) - this.lift) * Math.min(1, dt * 3);
      t.heading = this.heading; t.obj.position.set(h.x, -t.minY - 0.1 * (1 - this.lift) + this.lift * 0.42, h.z); t.obj.rotation.set(-0.12 * this.lift, this.heading, 0, 'YXZ');
    }
  }
  update(dt, input, ground = FIRM) {
    const working = this.lowered && this.attached && this.attached.name !== 'trolley';
    const max = (working ? 3.4 : this.attached?.name === 'trolley' ? 7 : 8.5) * ground.drag;
    let gas = 0, st = 0, brake = 1.4;
    if (this.driven) { gas = input.y; st = input.x; if (input.brake) brake = 9; }
    if (gas) { const target = gas > 0 ? max : -2.4, k = Math.sign(target) !== Math.sign(this.speed) && Math.abs(this.speed) > 0.3 ? 5 : working ? 2.2 : 1.9; this.speed += THREE.MathUtils.clamp(target * Math.abs(gas) - this.speed, -k * dt, k * dt); }
    if (!gas || input.brake) this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), (this.driven ? brake : 6) * dt);
    this.mire ??= { depth: 0, stuck: false, last: 0 }; if (this.driven) sink(this.mire, ground.mud, gas, this.speed, dt);   // parked, the ruts wait for you
    this.spin = this.mire.stuck ? gas * 6 : 0;                     // stuck: the rear tyres spin in place
    if (this.mire.stuck) this.speed = 0;
    const maxSteer = THREE.MathUtils.lerp(0.72, 0.24, Math.min(1, Math.abs(this.speed) / 8));
    this.steer += THREE.MathUtils.clamp(st * maxSteer - this.steer, -1.5 * dt, 1.5 * dt);
    if (Math.abs(this.speed) > 0.01) {
      // Modello a bicicletta: ruota attorno all'asse posteriore.
      const rear = this.pos.clone().addScaledVector(this.fwd, this.rearZ).addScaledVector(this.fwd, this.speed * dt);
      // Low grip = understeer: the front tyres slide instead of turning; soft tilth makes the nose wander.
      this.heading += (this.speed * Math.tan(this.steer) / 2.05 * (0.3 + 0.7 * ground.grip) + ground.wander * drift(performance.now() / 1000) * Math.min(1, Math.abs(this.speed) / 2)) * dt;
      rear.addScaledVector(this.fwd, -this.rearZ);
      const before = rear.clone(), dirv = this.fwd; let hit = false; this.hit = null;
      for (const o of [1.05, -0.5]) { const c = rear.clone().addScaledVector(this.fwd, o), s = c.clone(); const solid = collide(c, 0.85, 0, this, 2.4); if (solid) { const dx = c.x - s.x, dz = c.z - s.z, d = Math.hypot(dx, dz) || 1, into = Math.max(0, -(dx * dirv.x + dz * dirv.z) / d * Math.sign(this.speed)); this.hit = { c: solid, x: c.x - dx / d * 0.85, z: c.z - dz / d * 0.85, dx: -dx / d, dz: -dz / d, speed: Math.abs(this.speed) * into }; if (!solid.ref?.thing) hit = true; rear.x += dx; rear.z += dz; } }
      if (hit) this.speed *= Math.max(0, 1 - dt * 7);
      this.bumped = hit && before.distanceTo(rear) > 0.05;
      this.pos.x = rear.x; this.pos.z = rear.z;
    }
    if (Math.abs(this.speed) <= 0.01) this.hit = null;
    this.bodies ??= [1.05, 0, -1, ...Object.values(this.tools).flatMap(t => (t.name === 'trolley' ? [-1.8, -3, -4.1] : [-0.6]).map(o => ({ t, o })))].map(o => { const b = { ...(o.t ? o : { o }), x: 0, z: 0, r: o.t ? 0.95 : 0.85, h: o.t && o.t.name !== 'trolley' ? 1 : 1.9, ref: this }; movers.add(b); return b; });
    for (const b of this.bodies) { const p = b.t ? b.t.obj.position : this.pos, a = b.t ? b.t.heading : this.heading; b.x = p.x + Math.sin(a) * b.o; b.z = p.z + Math.cos(a) * b.o; }
    const bump = Math.min(1, Math.abs(this.speed) / 4), t = performance.now() / 1000;
    this.obj.position.y = Math.sin(t * 9.1) * 0.006 * bump + (this.driven ? Math.sin(t * 60) * 0.0012 : 0);
    this.obj.rotation.set(Math.sin(t * 5.3) * 0.006 * bump, this.heading, Math.sin(t * 4.1 + 1) * 0.008 * bump, 'YXZ');
    this.wheels.forEach((w, i) => { if (!w) return; w.rotation.x += (this.speed + (i < 2 ? 0 : this.spin)) * dt / (i < 2 ? 0.36 : 0.7); if (i < 2) w.rotation.y = this.steer; });
    if (this.steerWheel) this.steerWheel.quaternion.copy(this.steerBase).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.steer * 4));
    this.obj.updateMatrixWorld(true);
    this.followTool(dt);
    this.rpm += ((this.driven ? 0.25 + Math.min(1, Math.abs(this.speed) / max) * 0.5 + Math.abs(gas) * 0.25 + (working ? 0.15 : 0) : 0) - this.rpm) * Math.min(1, dt * 3);
    if (this.driven && Math.random() < dt * (4 + this.rpm * 14) && this.exhaust) this.puff(this.exhaust.getWorldPosition(new THREE.Vector3()), 0x2b2b2b, 0.35, 1.4);
    if (this.spin && Math.random() < dt * 20) this.puff(this.pos.clone().addScaledVector(this.fwd, this.rearZ - 0.6 * Math.sign(this.spin)).add(new THREE.Vector3((Math.random() - 0.5) * 1.8, 0.2, 0)), 0x5a4630, 0.7, 0.6);   // mud flung by the tyres
    if (Math.abs(this.speed) > 1.2 && Math.random() < dt * (working ? 16 : 5)) this.puff((working ? this.toolPoint() : this.pos.clone().addScaledVector(this.fwd, -1)).add(new THREE.Vector3((Math.random() - 0.5) * 1.8, 0.15, (Math.random() - 0.5) * 1.2)), 0xb49a72, 1.1, 0.35);
    for (const s of this.smoke) { const u = s.userData; if (u.life >= 1) continue; u.life += dt / 1.5; s.position.y += u.up * dt; s.position.x += dt * 0.4; s.scale.setScalar(u.size * (0.5 + u.life * 1.8)); s.material.opacity = 0.42 * (1 - u.life); s.visible = u.life < 1; }
  }
}
