import * as THREE from 'three';
import { spawn } from './assets.js';
import { collide, movers } from './physics.js';
import { FIRM, drift } from './tractor.js';
import { sky } from './weather.js';
import { dirtAll } from './particles.js';
import { uniform } from 'three/tsl';

const angle = a => Math.atan2(Math.sin(a), Math.cos(a));

/** Moto guidabile: sterzo che si indurisce con la velocità e piega in curva. */
export class Bike {
  constructor(scene, x, z, heading) {
    this.obj = spawn('motorcycle'); this.obj.position.set(x, 0, z); this.obj.rotation.order = 'YXZ'; scene.add(this.obj);
    const n = k => this.obj.getObjectByName(k); this.wheels = [n('moto_wheel_f'), n('moto_wheel_r')].filter(Boolean); this.fork = n('moto_fork'); this.seat = n('moto_seat');
    Object.assign(this, { heading, speed: 0, steer: 0, lean: 0, rpm: 0, driven: false }); this.fx = null; this.soft = () => 0; this.uDirt = uniform(0); dirtAll(this.obj, this.uDirt, 0.6); this.bodies = [0.5, -0.45].map(o => ({ o, x, z, r: 0.34, h: 1.05, ref: this })); this.bodies.forEach(b => movers.add(b)); this.sync();
  }
  get pos() { return this.obj.position; }
  get fwd() { return new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading)); }
  sync() { const f = this.fwd; for (const b of this.bodies) { b.x = this.pos.x + f.x * b.o; b.z = this.pos.z + f.z * b.o; } this.obj.rotation.set(0, this.heading, this.driven ? -this.lean : 0.1); this.obj.updateMatrixWorld(true); }
  update(dt, input, ground = FIRM) {
    const gas = this.driven ? input.y : 0, max = (gas < 0 ? 2 : 19) * ground.drag;
    if (gas) this.speed += THREE.MathUtils.clamp(gas * max - this.speed, -9 * dt, (6.2 - Math.abs(this.speed) * 0.22) * dt); else this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), (this.driven ? 1.6 : 6) * dt);
    if (input.brake) this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), 12 * dt);
    const v = Math.abs(this.speed); this.steer = THREE.MathUtils.damp(this.steer, (this.driven ? input.x : 0) * THREE.MathUtils.lerp(0.62, 0.075, Math.min(1, v / 15)), 6, dt); this.hit = null;
    const turn = this.speed * Math.tan(this.steer) / 1.36; this.lean = THREE.MathUtils.damp(this.lean, Math.atan(THREE.MathUtils.clamp(turn * this.speed / 9.8, -0.85, 0.85)), 7, dt);
    if (v > 0.01) {
      this.heading += (turn + ground.wander * 1.4 * drift(performance.now() / 900) * Math.min(1, v / 3)) * dt;
      // Slip angle: the bike travels along `course`, which chases the heading as fast as the tyres grip. On wet mud it lags: a skid.
      this.course = (this.course ?? this.heading) + angle(this.heading - (this.course ?? this.heading)) * Math.min(1, dt * 30 * ground.grip ** 3);
      this.slip = angle(this.heading - this.course); if (Math.abs(this.slip) > 0.35 && v > 3) this.speed -= Math.sign(this.speed) * Math.min(v, 5 * dt);   // sliding sideways scrubs speed
      const f = this.fwd, p = this.pos, dir = new THREE.Vector3(Math.sin(this.course), 0, Math.cos(this.course)); p.addScaledVector(dir, this.speed * dt);
      for (const o of [0.6, -0.5]) { const c = { x: p.x + f.x * o, z: p.z + f.z * o }, x = c.x, z = c.z, h = collide(c, 0.32, 0, this); if (h) { const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz) || 1; p.x += dx; p.z += dz; const into = Math.max(0, -(dx * f.x + dz * f.z) / d * Math.sign(this.speed)); this.hit = { c: h, x: c.x - dx / d * 0.32, z: c.z - dz / d * 0.32, dx: -dx / d, dz: -dz / d, speed: v * into }; if (!h.ref?.thing) this.speed *= 1 - into * 0.9; } }
    }
    if (v <= 0.01) this.course = this.heading;
    for (const w of this.wheels) w.rotation.x += this.speed * dt / 0.325; if (this.fork) this.fork.rotation.y = this.steer * 1.4;
    const gear = v < 5 ? v / 5 : v < 10 ? 0.35 + (v - 5) / 7 : 0.4 + (v - 10) / 14; this.rpm = THREE.MathUtils.damp(this.rpm, this.driven ? 0.2 + gear * 0.65 + Math.abs(gas) * 0.15 : 0, 6, dt); this.sync();
    const fx = this.fx, p = this.pos, f = this.fwd, soft = fx ? this.soft(p.x, p.z) : 0, wet = ground.mud > 0.3 || fx?.rain > 0.3 || sky.uWet.value > 0.5;   // fx, soft: main.js
    this.uDirt.value = THREE.MathUtils.clamp(this.uDirt.value + dt * (v * (wet ? soft + ground.mud : 0) * 0.006 - (fx?.rain ?? 0) * 0.004), 0, 1);
    if (soft > 0.2 && v > 3 && Math.random() < dt * v * (wet ? 1.5 : 1.1) * soft) {   // kacha road: dust plume, or mud flung off the rear tyre when wet
      const x = p.x - f.x * 0.6, z = p.z - f.z * 0.6;
      if (wet) fx.emit('mud', x, 0.3, z, -f.x * v * 0.25, 1.4 + Math.random(), -f.z * v * 0.25, { spread: 0.08 }); else fx.emit('dust', x, 0.25, z, -f.x * v * 0.25, 0.3, -f.z * v * 0.25, { spread: 0.25 });
    }
  }
}
