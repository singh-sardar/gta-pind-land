import { movers } from './physics.js';
import { seatRider } from './bike.js';
import { lightsOn } from './headlights.js';

/*  A combine cutting the wheat at Vaisakh: slow passes up and down the rows, reel turning, a driver in the cab. */
export const FIELD = { x0: 14, x1: 76, z0: 290, z1: 340 };   // the wheat killa at the corner of the pakki sarak and the raah to Jeeta's dera (layout.js fields)
export const LANE = 3.2, SPEED = 1.6;
/** Working hours: Vaisakh (save.season 2), by day. */
export const working = (season, hour) => season === 2 && hour > 8 && hour < 18;
/** Pose after t seconds: rows along z, a half-circle turn into the next row, there and back across the field. */
export function sweep(t, F = FIELD, lane = LANE, v = SPEED) {
  const n = Math.floor((F.x1 - F.x0) / lane) + 1, P = 2 * n - 2, len = F.z1 - F.z0, seg = len + Math.PI * lane / 2, row = j => (j < n ? j : P - j);
  const u = ((t * v) % (P * seg) + P * seg) % (P * seg), j = Math.floor(u / seg), e = u - j * seg, xa = F.x0 + row(j) * lane, up = j % 2 === 0, k = up ? 1 : -1;
  if (e < len) return { x: xa, z: up ? F.z0 + e : F.z1 - e, a: up ? 0 : Math.PI };
  const th = (e - len) / (lane / 2), xb = F.x0 + row((j + 1) % P) * lane, s = Math.sign(xb - xa), r = lane / 2;
  return { x: (xa + xb) / 2 - s * r * Math.cos(th), z: (up ? F.z1 : F.z0) + k * r * Math.sin(th), a: Math.atan2(s * Math.sin(th), k * Math.cos(th)) };
}

export class Harvester {
  /** traffic: TrafficView (its make() gives the model with driver, already in the scene before the warm-up). */
  constructor(traffic) {
    this.g = traffic.can('combine') ? traffic.make('combine') : null; this.t = 0;
    this.bodies = [2.2, 0, -2.2].map(o => ({ o, x: 0, z: 0, r: 1.5, h: 3, ref: { harvester: this } })); this.on = false;
  }
  update(dt, season, hour, cam) {
    const g = this.g; if (!g) return; const on = working(season, hour);
    if (on !== this.on) { this.on = on; for (const b of this.bodies) on ? movers.add(b) : movers.delete(b); }
    const d = Math.hypot(cam.x - (FIELD.x0 + FIELD.x1) / 2, cam.z - (FIELD.z0 + FIELD.z1) / 2), show = on && d < 280;
    g.root.visible = show; if (g.driver) g.driver.root.visible = show && d < 120; if (!on) return;
    const p0 = sweep(this.t), p = sweep(this.t += dt), roll = Math.hypot(p.x - p0.x, p.z - p0.z);
    g.root.position.set(p.x, 0, p.z); g.root.rotation.set(0, p.a, 0);
    for (const b of this.bodies) { b.x = p.x + Math.sin(p.a) * b.o; b.z = p.z + Math.cos(p.a) * b.o; }
    if (!show) return; if (g.glow) g.glow.visible = lightsOn();
    for (const { w, r } of g.wheels) w.rotation.x += roll / r; if (g.reel) g.reel.rotation.x += dt * 2.2;
    if (g.lo) { const far = d > 60; g.lo.visible = far; g.hi.visible = !far; }
    if (g.driver && d < 120) { g.root.updateMatrixWorld(true); seatRider(g.driver, g.seat, g.root, 0.5); g.driver.updateAt(dt, d); }
  }
}
