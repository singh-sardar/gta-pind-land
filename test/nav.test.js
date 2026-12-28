import test from 'node:test';
import assert from 'node:assert/strict';
import { route } from '../src/nav.js';
import { roads, spots, PLACES } from '../src/layout.js';

const off = ([x, z]) => Math.min(...roads.flatMap(r => r.pts.slice(1).map((b, i) => { const a = r.pts[i], dx = b[0] - a[0], dz = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * k, z - a[1] - dz * k) - r.w / 2; })));
test('dalla haveli alla mandi si va per strada', () => {
  const r = route(PLACES.haveli, PLACES.mandi);
  assert.ok(r.pts.length > 20); assert.ok(r.length < 330, `troppo lungo: ${r.length}`);
  for (const p of r.pts.slice(1, -1)) assert.ok(off(p) < 0.1, `fuori strada in ${p}`);
});
test('ogni luogo si raggiunge e vicino si va dritti', () => {
  for (const s of spots) assert.ok(Number.isFinite(route(PLACES.haveli, s).length), s.id);
  assert.equal(route({ x: 0, z: 30 }, { x: 3, z: 32 }).pts.length <= 3, true);
});
