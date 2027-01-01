import test from 'node:test';
import assert from 'node:assert/strict';
import { sweep, working, FIELD, LANE } from '../src/harvest.js';

test('la combine va su e giù per i filari senza salti e senza uscire dal campo', () => {
  let p = sweep(0);
  for (let t = 0.05; t < 4000; t += 0.05) {
    const q = sweep(t); assert.ok(Math.hypot(q.x - p.x, q.z - p.z) < 0.2, `salto a t=${t.toFixed(2)}`);
    assert.ok(q.x >= FIELD.x0 - 1e-6 && q.x <= FIELD.x1 && q.z >= FIELD.z0 - LANE / 2 - 1e-6 && q.z <= FIELD.z1 + LANE / 2 + 1e-6, `fuori a ${q.x},${q.z}`);
    const a = Math.atan2(q.x - p.x, q.z - p.z); if (Math.hypot(q.x - p.x, q.z - p.z) > 0.01) assert.ok(Math.cos(a - q.a) > 0.9, `verso sbagliato a t=${t.toFixed(2)}`); p = q;
  }
  assert.ok(working(2, 11) && !working(0, 11) && !working(1, 11) && !working(2, 21));
});
