import * as THREE from 'three';
import { spawn } from './assets.js';
import { collide, movers } from './physics.js';
import { PLACES } from './layout.js';
import { soil, sink } from './farm.js';
import { dirtAll } from './particles.js';
import { uniform } from 'three/tsl';
import { addLights, lightsOn } from './headlights.js';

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
    this.glow = addLights(this.obj, 'tractor'); this.tools.trolley.glow = addLights(this.tools.trolley.obj, 'trolley');   // fari, fanali e faro da lavoro col buio
    this.grain = this.tools.trolley.obj.getObjectByName('trolley_grain'); if (this.grain) this.grain.visible = false;
    this.uDirt = uniform(0); dirtAll(this.obj, this.uDirt, 1.25); for (const t of Object.values(this.tools)) dirtAll(t.obj, this.uDirt, 0.9);   // fango su gomme, parafanghi e attrezzi
    this.fx = null; this.soft = () => 0;   // particelle e terreno (main.js)
    this.place(PLACES.tractorStart);
  }
  /** Fumo dei camini (explore.js): stesso sistema di particelle. */
  puff(pos, color, size, up) { this.fx?.emit('chimney', pos.x, pos.y, pos.z, 0, up * 0.4, 0, { spread: size * 0.15 }); }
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
    this.gas = gas; this.braking = this.driven && !!input.brake;   // per il suono del motore e dei freni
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
    this.dust(dt, working, ground);
    const lit = this.driven && lightsOn(), tg = this.tools.trolley.glow; if (this.glow) this.glow.visible = lit; if (tg) tg.visible = lit && this.attached === this.tools.trolley;
  }
  /** Fumo, polvere, zolle e fango: tutto dal sistema di particelle; il fango sulle gomme sale lavorando il bagnato e la pioggia lo lava. */
  dust(dt, working, ground) {
    const fx = this.fx, R = Math.random, v = Math.abs(this.speed), f = this.fwd, p = this.pos, sx = f.z, sz = -f.x;
    this.uDirt.value = THREE.MathUtils.clamp(this.uDirt.value + dt * (v * ground.mud * (working ? 0.02 : 0.008) + Math.abs(this.spin) * ground.mud * 0.02 - (fx?.rain ?? 0) * 0.004), 0, 1);
    if (!fx) return;
    if (this.driven && this.exhaust && R() < dt * (4 + this.rpm * 14)) { const e = this.exhaust.getWorldPosition(new THREE.Vector3()); fx.emit('smoke', e.x, e.y, e.z, 0, 1.2 + this.rpm, 0, { spread: 0.03, jitter: 0.2 }); }
    const wet = ground.mud > 0.3 || (fx.rain > 0.3 && this.soft(p.x, p.z) > 0.3);
    if (this.spin && R() < dt * 30) {   // stuck: the rear tyres fling mud backwards
      const side = R() < 0.5 ? -0.85 : 0.85, b = p.clone().addScaledVector(f, this.rearZ - 0.5 * Math.sign(this.spin)), back = -Math.sign(this.spin) * (2.5 + R() * 2);
      fx.emit('mud', b.x + sx * side, 0.3, b.z + sz * side, f.x * back, 2.5 + R() * 2, f.z * back, { n: 3, spread: 0.2 });
    }
    if (working && v > 0.3) {             // cultivator: soil thrown up and back at the tines; the seed drill only raises dust
      const t = this.toolPoint(), cult = this.attached.name === 'cultivator';
      if (cult && R() < dt * 26) { const o = (R() - 0.5) * 2.2, k = wet ? 'mud' : 'clod'; fx.emit(k, t.x + sx * o, 0.15, t.z + sz * o, -f.x * v * 0.6, 1.2 + R() * 1.6, -f.z * v * 0.6, { n: 4, spread: 0.15, jitter: 0.8 }); }
      if (wet && cult && R() < dt * 10) fx.emit('splash', t.x, 0.1, t.z, -f.x, 1.5, -f.z, { n: 3, spread: 1 });
      if (!wet && R() < dt * (cult ? 14 : 8)) fx.emit('dust', t.x - f.x * 0.6, 0.35, t.z - f.z * 0.6, -f.x * 0.6, 0.3, -f.z * 0.6, { n: 3, spread: 1, jitter: 0.6 });
    } else if (v > 1.5 && !wet && R() < dt * v * 1.6 * this.soft(p.x, p.z)) {   // dusty kacha road or dry khet: a plume behind the rear tyres
      const b = p.clone().addScaledVector(f, this.rearZ - 0.4), side = R() < 0.5 ? -0.8 : 0.8;
      fx.emit('dust', b.x + sx * side, 0.3, b.z + sz * side, -f.x * v * 0.3, 0.4, -f.z * v * 0.3, { spread: 0.4 });
    } else if (v > 1.5 && wet && R() < dt * v * 2 * Math.max(this.soft(p.x, p.z), ground.mud)) {
      const b = p.clone().addScaledVector(f, this.rearZ), side = R() < 0.5 ? -0.85 : 0.85;
      fx.emit('mud', b.x + sx * side, 0.4, b.z + sz * side, -f.x * v * 0.4, 1.5 + R(), -f.z * v * 0.4, { spread: 0.2 });
    }
  }
}
