import test from 'node:test';
import assert from 'node:assert/strict';
import { leanFor } from '../src/bike.js';

test('piega in curva: tan(lean) = v·ω/g, segno della curva, tetto a 35°', () => {
  assert.equal(leanFor(0, 1), 0);
  const v = 10, r = 40, lean = leanFor(v, v / r);   // 36 km/h su un raggio di 40 m
  assert.ok(Math.abs(Math.tan(lean) - v * v / (9.8 * r)) < 1e-9);
  assert.equal(leanFor(v, -v / r), -lean);
  assert.ok(Math.abs(leanFor(19, 3) - 35 * Math.PI / 180) < 1e-9 && Math.abs(leanFor(19, -3) + 35 * Math.PI / 180) < 1e-9);
});
