import * as THREE from 'three';
import { Actor } from './actors.js';
import { has } from './assets.js';
import { floorAt } from './village.js';
import { collide, movers } from './physics.js';
import { sky } from './weather.js';

/* Animali vivi: ognuno gira attorno al suo posto, pascola, riposa e reagisce al giocatore. Velocità in m/s a cui le zampe non scivolano. */
const KIND = {
  buffalo: { walk: 0.95, rest: ['eat', 'idle'], r: 0.7, h: 1.4, roam: 5, grazes: true }, cow: { walk: 0.95, rest: ['eat', 'idle'], r: 0.65, h: 1.4, roam: 5, grazes: true }, goat: { walk: 0.85, rest: ['eat', 'idle', 'eat'], r: 0.3, h: 0.8, roam: 7, grazes: true },
  dog: { walk: 0.9, run: 4, rest: ['sit', 'idle', 'sit'], r: 0.22, h: 0.5, roam: 14 }, rooster: { walk: 0.5, rest: ['peck', 'idle', 'peck'], r: 0.14, h: 0.35, roam: 5 },
  peacock: { walk: 0.6, rest: ['idle', 'dance', 'idle'], r: 0.3, h: 0.8, roam: 9 }, egret: { walk: 0.4, rest: ['idle'], r: 0.12, h: 0.5, roam: 8, flies: true }, parrot: { rest: ['idle'], r: 0.05, h: 0.1 },
};
class AnimalActor extends Actor {
  constructor(name, clips, scene) { super(name, scene); this.anim = {}; for (const c of clips) if (c.name.startsWith(name + '_')) this.anim[c.name.slice(name.length + 1)] = this.mixer.clipAction(c); this.anim.idle?.play(); this.mixer.update(Math.random() * 4); this.now = 'idle'; }
  play(k, fade = 0.4) { if (!this.anim || k === this.now || !this.anim[k]) return; this.anim[k].reset().setEffectiveWeight(1).fadeIn(fade).play(); this.anim[this.now]?.fadeOut(fade); this.now = k; }
}
export class Animal {
  constructor(name, x, z, a, clips, scene, tied = false) {
    this.k = KIND[name]; this.name = name; this.actor = new AnimalActor(name, clips, scene); this.obj = this.actor.root; this.obj.position.set(x, floorAt(x, z), z); this.obj.rotation.y = a;
    Object.assign(this, { mode: 'home', stubborn: 14, tied, home: { x, z }, wait: Math.random() * 6, v: 0, calm: 0 });
    this.body = { x, z, r: this.k.r, h: this.k.h, ref: { animal: this } }; movers.add(this.body);
  }
  get pos() { return this.obj.position; }
  go(x, z, speed) { this.to = { x, z }; this.pace = speed; this.wait = 0; }
  /** Vita propria; chi è legato mangia e basta. */
  live(dt, me, wet) {
    const k = this.k, p = this.pos, d = Math.hypot(me.x - p.x, me.z - p.z);
    if (this.name === 'egret' && this.air) return this.fly(dt);
    this.graze(dt);
    if (k.flies && d < 4.5 && this.actor.anim.fly) { const a = Math.atan2(p.x - me.x, p.z - me.z) + (Math.random() - 0.5); this.air = { t: 0, x: p.x, z: p.z, tx: this.home.x + Math.sin(a) * 16, tz: this.home.z + Math.cos(a) * 16 }; return; }
    // Il cane viene a salutare e per un po' segue; le capre e i galli si scansano.
    if (this.name === 'dog') { if (d < 9 && this.calm <= 0 && !this.friend) this.friend = 22; if (this.friend > 0) { this.friend -= dt; if (this.friend <= 0) { this.friend = 0; this.calm = 40; } else if (d > 2.6) this.go(me.x, me.z, d > 5 ? k.run : 1.3); else this.to = null; } this.calm -= dt; }
    else if (/goat|rooster/.test(this.name) && d < 1.7 && !this.to && !this.tame) this.go(p.x + (p.x - me.x) * 2, p.z + (p.z - me.z) * 2, k.walk * 1.5);
    if (this.to) {
      const dx = this.to.x - p.x, dz = this.to.z - p.z, near = Math.hypot(dx, dz) < (this.friend ? 2.2 : 0.4); this.v += ((near ? 0 : this.pace) - this.v) * Math.min(1, dt * 3);
      if (near) { this.to = null; this.wait = 3 + Math.random() * 9; this.pick = null; }
      else { this.actor.face(this.to.x, this.to.z, Math.min(1, dt * 2.6)); const r = this.obj.rotation.y, x = p.x, z = p.z; p.x += Math.sin(r) * this.v * dt; p.z += Math.cos(r) * this.v * dt; if (collide(p, k.r, 0, this.body.ref) && Math.hypot(p.x - x, p.z - z) < this.v * dt * 0.4 && (this.stuck = (this.stuck ?? 0) + dt) > 1) { this.stuck = 0; this.to = null; } p.y = floorAt(p.x, p.z, p.y); }
      const run = k.run && this.v > 2 ? 'run' : 'walk'; this.actor.play(run, 0.25); if (this.actor.anim[run]) this.actor.anim[run].timeScale = Math.max(0.2, this.v / k[run]);
    } else {
      this.v = 0; this.tame = Math.max(0, (this.tame ?? 0) - dt); this.pick ??= this.name === 'peacock' && wet > 0.05 ? 'dance' : k.rest[Math.floor(Math.random() * k.rest.length)]; this.actor.play(this.tame ? 'idle' : this.friend ? 'sit' : this.pick, 0.5);
      if ((this.wait -= dt) < 0) { this.pick = null; this.wait = 4 + Math.random() * 9; if (!this.tied && k.walk) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * k.roam; this.go(this.home.x + Math.sin(a) * r, this.home.z + Math.cos(a) * r, k.walk); } }
    }
  }
  /** Grazing: every couple of seconds of the eat clip a bite comes off the grass or crop at the mouth (Wear mask, regrows in days). */
  graze(dt) {
    const k = this.k, w = this.grazed; if (!w || !k.grazes || this.tied || this.to || this.actor.now !== 'eat' || (this.bite = (this.bite ?? 0) + dt) < 2) return;
    this.bite = 0; const r = this.obj.rotation.y, m = k.r * 1.7;
    w.mark(this.pos.x + Math.sin(r) * m, this.pos.z + Math.cos(r) * m, k.r * 0.6, 0.3);
  }
  fly(dt) { const a = this.air, p = this.pos; a.t = Math.min(1, a.t + dt / 4.2); const e = a.t * a.t * (3 - 2 * a.t); p.set(a.x + (a.tx - a.x) * e, Math.sin(a.t * Math.PI) * 5.5, a.z + (a.tz - a.z) * e); this.actor.face(a.tx, a.tz, Math.min(1, dt * 5)); this.actor.play('fly', 0.3); if (a.t >= 1) { this.air = null; this.to = null; p.y = floorAt(p.x, p.z); } }
}

/** Stormo di pappagalli che attraversa il cielo del pind, da un bohar ai campi e ritorno. */
class Flock {
  constructor(clips, scene) { this.t = 0; this.birds = has('parrot') ? Array.from({ length: 9 }, (_, i) => { const b = new AnimalActor('parrot', clips, scene); b.play('fly', 0); b.anim.fly.timeScale = 0.9 + Math.random() * 0.3; b.o = [(i % 3 - 1) * 1.7 + Math.random(), Math.random() * 1.6, -i * 0.9]; return b; }) : []; }
  update(dt, camera, rain) {
    this.t += dt * 0.055; const at = t => [Math.sin(t) * 95 + 20, 11 + Math.sin(t * 2.3) * 3.5, Math.sin(t * 2 + 0.6) * 70 + 10], [x, y, z] = at(this.t), [x2, , z2] = at(this.t + 0.01), a = Math.atan2(x2 - x, z2 - z), far = Math.hypot(x - camera.position.x, z - camera.position.z) > 130 || rain > 0.3;
    for (const b of this.birds) { b.root.visible = !far; if (far) continue; b.pos.set(x + Math.cos(a) * b.o[0] + Math.sin(a) * b.o[2], y + b.o[1] + Math.sin(this.t * 60 + b.o[0] * 3) * 0.25, z - Math.sin(a) * b.o[0] + Math.cos(a) * b.o[2]); b.root.rotation.y = a; b.update(dt); }
  }
}
export class Herd {
  constructor(clips, scene) { this.clips = clips; this.scene = scene; this.list = []; this.flock = new Flock(clips, scene); }
  add(n, x, z, a, tied) { if (!has(n)) return null; const o = new Animal(n, x, z, a, this.clips, this.scene, tied); o.grazed = this.grazed; this.list.push(o); return o; }
  /** Hooves on soft ground: a puff of dust when dry, a print in the mud when wet (fx, soft, ruts: main.js). */
  hoof(a, dt) {
    if (!this.fx || a.v < 0.4 || a.k.r < 0.25 || a.air || (a.stride = (a.stride ?? 0) + a.v * dt) < 0.6) return;
    a.stride = 0; const p = a.pos, s = this.soft(p.x, p.z); if (s < 0.3) return;
    if (sky.uWet.value > 0.4) this.ruts?.mark(p.x, p.z, 0.1, 0.35); else this.fx.emit('foot', p.x, p.y + 0.05, p.z, 0, 0.15, 0, { spread: a.k.r * 0.6, floor: p.y });
  }
  update(dt, me, camera, w) {
    this.flock.update(dt, camera, w.rain);
    for (const a of this.list) { const d = a.pos.distanceTo(camera.position); a.obj.visible = d < 100; if (d > 90) { a.actor.updateAt(0, d); continue; }   /* lontano: solo via l'ombra, niente animazione */ if (a.mode === 'home' && me) a.live(dt, me, w.rain); a.body.x = a.pos.x; a.body.z = a.pos.z; a.body.y = a.pos.y; a.actor.updateAt(dt, d); if (d < 40) this.hoof(a, dt); }
  }
}
