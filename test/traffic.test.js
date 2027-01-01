import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Traffic, PATHS, TYPES, MAX, IN_PIND, HIDE, density, target, weight } from '../src/traffic.js';
import { roads, houses, trees, spots, PLACES, poleLines, parked, toWorld } from '../src/layout.js';
import { movers } from '../src/physics.js';

test.beforeEach(() => movers.clear());
const seeded = (s = 7) => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
const seg = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * k, z - az - dz * k); };
const LINK = { pts: [[76, -5], [84, -5]], w: 5 };                    // raccordo phirni → raah di levante, non ancora in layout.js
const offRoad = (x, z) => Math.min(...[...roads, LINK].map(r => Math.min(...r.pts.slice(1).map((p, i) => seg(x, z, r.pts[i], p))) - r.w / 2));
const away = { x: 1e4, z: 1e4, dx: 0, dz: 1 };
const clear = t => { for (const v of [...t.list]) t.drop(v); movers.clear(); };
const overlap = (a, b) => { let m = 9; for (const p of a.bodies) for (const q of b.bodies) m = Math.min(m, Math.hypot(p.x - q.x, p.z - q.z) - p.r - q.r); return m; };

test('densità per ora e stagione', () => {
  for (let h = 0; h < 24; h += 0.25) assert.ok(density(h) >= 0 && density(h) <= 1 && target(h) <= MAX);
  assert.ok(target(8) > target(12.5) && target(17.5) > target(12.5) && target(12.5) > 3 && target(2) <= 1 && target(23) <= 1);
  assert.ok(weight('ganna', 1) > weight('ganna', 0) && weight('ganna', 0) > weight('ganna', 2) && weight('grain', 2) > 5 * weight('grain', 1));
});

test('percorsi: sulla strada, a sinistra, senza ostacoli fissi', () => {
  const boxes = JSON.parse(readFileSync(new URL('../public/models/buildings-colliders.json', import.meta.url))), solid = [];
  const put = (name, p) => { for (const c of boxes[name] ?? []) { if ((c.h ?? 3) < 0.33) continue; const q = toWorld(p, c.x, c.z), odd = (p.rot ?? 0) & 1; solid.push([name, q.x, q.z, (odd ? c.d : c.w) / 2, (odd ? c.w : c.d) / 2]); } };
  houses.forEach(h => put(h.kind, h)); spots.forEach(s => s.model && put(s.model, s));
  for (const [n, k] of [['player_haveli', 'haveli'], ['motor_kotha', 'motor'], ['tubewell', 'tubewell'], ['gurdwara', 'gurdwara'], ['langar', 'langar'], ['shop', 'shop'], ['water_tower', 'tower'], ['mandi_shed', 'mandi']]) put(n, PLACES[k]);
  for (const t of trees) if (t.r) solid.push([t.kind, t.x, t.z, t.r, t.r]);
  for (const [x, z] of poleLines.flat()) solid.push(['pole', x, z, 0.26, 0.26]); for (const [n, x, z] of parked) solid.push([n, x, z, 0.5, 0.5]);
  const bad = new Set();
  for (const p of Object.values(PATHS)) {
    const hw = Math.max(...Object.values(TYPES).filter(t => t.routes.includes(p.id)).map(t => t.hw));
    for (let i = 0; i < p.n; i++) {
      if (offRoad(p.x[i], p.z[i]) > 0.1) bad.add(`${p.id} fuori strada ${p.x[i].toFixed(1)},${p.z[i].toFixed(1)}`);
      for (const [n, x, z, w, d] of solid) if (Math.hypot(Math.max(0, Math.abs(p.x[i] - x) - w), Math.max(0, Math.abs(p.z[i] - z) - d)) < hw) bad.add(`${n} ${x.toFixed(1)},${z.toFixed(1)}`);
    }
  }
  assert.deepEqual([...bad], []);
});

test('un giorno intero in ogni stagione: niente uscite, urti o blocchi', () => {
  const seen = new Set();
  // Chi cammina nei gali e sulla phirni (come in people.js): si ferma davanti ai mezzi e torna indietro in fondo. Due stanno fermi in corsia.
  const folk = [[38.6, 58, 38.6, 8], [-38.6, 58, -38.6, 6], [68, 0.9, 13, 0.9], [-68, -0.9, -13, -0.9], [74.5, -40, 74.5, 52], [-20, 66.5, -20, 66.5], [2, 230, 2, 230]].map(p => ({ p, u: 0, d: 1, r: 0.28, h: 1.7, x: p[0], z: p[1], ref: {} }));
  const walk = (t, f, dt) => { const [ax, az, bx, bz] = f.p, l = Math.hypot(bx - ax, bz - az); if (!l) return; const u = f.u + f.d * dt * 1.1 / l; if (u > 1 || u < 0) { f.d *= -1; return; } const x = ax + (bx - ax) * u, z = az + (bz - az) * u; if (t.list.some(v => v.bodies.some(b => Math.hypot(b.x - x, b.z - z) < b.r + 0.4))) { if ((f.stuck = (f.stuck ?? 0) + dt) > 2.5) { f.stuck = 0; f.d *= -1; } return; } f.u = u; f.x = x; f.z = z; };
  for (const season of [0, 1, 2]) {
    folk.forEach(f => movers.add(f)); const t = new Traffic(() => true, seeded(season + (Number(process.env.SEED) || 3))), dt = 0.05; let most = 0, trips = 0, before = new Set(); t.gone = () => trips++;
    const me = { x: 5, z: 72, dx: 0, dz: 1 };                         // il giocatore guarda la strada dall'ingresso del pind
    for (let k = 0, h = 5; k < 24 * 60 / dt; k++, h = (h + dt / 60) % 24) {
      t.tick(dt, me, h, season); folk.forEach(f => walk(t, f, dt)); most = Math.max(most, t.list.length);
      const now = new Set(t.list); for (const v of now) if (!before.has(v)) assert.ok(t.hidden(v.pos.x, v.pos.z, me)); for (const v of before) if (!now.has(v)) assert.ok(t.hidden(v.pos.x, v.pos.z, me)); before = now;
      assert.ok(t.list.filter(v => Math.abs(v.pos.x) < 66 && Math.abs(v.pos.z) < 58).length <= IN_PIND);
      for (const v of t.list) for (const b of v.bodies) for (const f of folk) assert.ok(Math.hypot(b.x - f.x, b.z - f.z) > b.r + f.r - 0.05, `${v.kind} ${v.path.id} tocca una persona a ${f.x},${f.z}`);
      if (k % 5) continue;
      t.list.forEach((v, i) => {
        seen.add(v.kind); assert.ok(offRoad(v.pos.x, v.pos.z) < (v.T.f > 3 ? 1.2 : 0.3), `${v.kind} ${v.path.id} fuori strada ${v.pos.x},${v.pos.z}`);
        assert.ok(v.still < 200, `${v.kind} ${v.path.id} bloccato a s=${v.s.toFixed(0)} ${v.pos.x.toFixed(0)},${v.pos.z.toFixed(0)} da ${v.by?.kind}`);
        for (let j = 0; j < i; j++) { const o = t.list[j]; if (Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) < 22) assert.ok(overlap(v, o) > -0.12, `${v.kind} ${v.path.id} s=${v.s.toFixed(0)} / ${o.kind} ${o.path.id} s=${o.s.toFixed(0)}: ${overlap(v, o).toFixed(2)} a ${v.pos.x.toFixed(0)},${v.pos.z.toFixed(0)}`); }
      });
    }
    assert.ok(most <= MAX && most >= 8 && trips > 25, `${most} mezzi, ${trips} viaggi`); clear(t);
  }
  assert.deepEqual([...seen].sort(), Object.keys(TYPES).sort());
});

test('si ferma davanti a una persona, suona, poi riparte', () => {
  const t = new Traffic(() => true, seeded()), v = t.spawn('ganna', 'SE', 20, away), me = { x: v.pos.x, z: v.pos.z - 50, r: 0.3, h: 1.75, ref: {} }; movers.add(me);
  const wall = [-3, -2, -1, 0, 1, 2, 3].map(x => ({ ...me, x })); wall.forEach(b => movers.add(b)); let honks = 0, gap = 99;
  for (let i = 0; i < 700; i++) { t.drive(v, 0.05, me); honks += v.honk; gap = Math.min(gap, ...v.bodies.map(b => Math.hypot(b.x - me.x, b.z - me.z) - b.r - me.r)); }
  assert.ok(v.v === 0 && honks >= 1 && gap > 1, `v=${v.v} gap=${gap}`); const s = v.s; for (const b of [me, ...wall]) movers.delete(b);
  for (let i = 0; i < 100; i++) t.drive(v, 0.05, me); assert.ok(v.s > s + 5); t.stop(v); for (let i = 0; i < 100; i++) t.drive(v, 0.05, me); assert.equal(v.v, 0); clear(t);
});

test('gira attorno a chi resta fermo, senza toccarlo', () => {
  const t = new Traffic(() => true, seeded()), v = t.spawn('motorcycle', 'SE', 20, away), me = { x: v.pos.x, z: v.pos.z - 40, r: 0.3, h: 1.75, ref: {} }; movers.add(me); let gap = 99;
  for (let i = 0; i < 800; i++) { t.drive(v, 0.05, me); gap = Math.min(gap, ...v.bodies.map(b => Math.hypot(b.x - me.x, b.z - me.z) - b.r - me.r)); }
  assert.ok(v.pos.z < me.z - 10 && gap > 0, `z=${v.pos.z} gap=${gap}`); clear(t);
});

test('sparisce solo lontano dagli occhi', () => { const t = new Traffic(); assert.ok(t.hidden(0, HIDE + 1, { x: 0, z: 0, dx: 0, dz: 1 }) && !t.hidden(0, 80, { x: 0, z: 0, dx: 0, dz: 1 }) && t.hidden(0, 80, { x: 0, z: 0, dx: 0, dz: -1 })); });

test('i mezzi del traffico non entrano nei khet', async () => {
  const { fieldAt } = await import('../src/layout.js'), { FIELD } = await import('../src/farm.js');
  for (const p of Object.values(PATHS)) for (let i = 0; i < p.n; i++) {
    const x = p.x[i], z = p.z[i];
    assert.equal(fieldAt(x, z), null, `${p.id} @ ${x.toFixed(1)},${z.toFixed(1)}`);
    assert.ok(!(x > FIELD.x && x < FIELD.x + FIELD.w && z > FIELD.z && z < FIELD.z + FIELD.h));
  }
});

test('sorpasso alla punjabi: suona, gira attorno a chi è fermo da un lato o dall\'altro, non resta in fila, rientra', () => {
  for (const kind of ['car', 'motorcycle', 'truck']) {
    const t = new Traffic(() => true, seeded()), stop = t.spawn('tractor', 'SS', 140, away), v = t.spawn(kind, 'SS', 60, away); t.stop(stop);
    let honks = 0, queued = 0, most = 0, gap = 9;
    for (let i = 0; i < 900 && v.s < stop.s + 20; i++) { t.drive(stop, 0.05, away); t.drive(v, 0.05, away); honks += v.honk; queued = v.v < 0.3 && v.by === stop ? queued + 0.05 : 0; most = Math.max(most, queued); gap = Math.min(gap, overlap(v, stop)); }
    assert.ok(v.s > stop.s + 10 && honks >= 1 && most < 4 && gap > 0, `${kind}: s=${v.s.toFixed(0)}/${stop.s.toFixed(0)} honks=${honks} in fila ${most.toFixed(1)} s gap=${gap.toFixed(2)}`);
    for (let i = 0; i < 300; i++) t.drive(v, 0.05, away); assert.ok(Math.abs(v.off) < 0.05 && !v.offT, `${kind} rientra: off=${v.off}`); clear(t);
  }
});

test('sorpasso: non si esce nella corsia di chi arriva di fronte, si aspetta la fila a un incrocio', () => {
  const t = new Traffic(() => true, seeded()), v = t.spawn('car', 'SS', 60, away), p = PATHS.SS;
  let k = p.n - 1; while (Math.hypot(p.x[k] + v.pos.x, p.z[k] - (v.pos.z - 36)) > 0.8) k--;   // chi torna verso sud sulla stessa strada, 36 m davanti
  const o = t.spawn('car', 'SS', k, away); o.v = 12;
  assert.ok(Math.cos(o.a - v.a) < -0.9 && t.crowded(v, -3) && !t.crowded(v, 0.6), 'di fronte, nella corsia di destra');
  assert.ok(!t.dodge(v, o) || -3 - v.offT < -(v.T.hw + o.T.hw + 0.5), `non verso chi arriva: ${v.offT}`);
  clear(t);
  const u = new Traffic(() => true, seeded()), a = u.spawn('car', 'SS', 200, away), b = u.spawn('car', 'SS', 140, away); a.jam = true; a.v = 0;
  for (let i = 0; i < 400; i++) { a.v = 0; u.drive(b, 0.05, away); } assert.ok(b.jam && !b.offT && b.s < a.s, 'dietro a chi aspetta a un incrocio si aspetta'); clear(u);
});
