import test from 'node:test';
import assert from 'node:assert/strict';
import { ringBlend } from '../src/vegetation.js';

test('nested crop rings cross-fade without jumps', () => {
  // fine-only plants vanish before the 12 m ring edge, 1 m plants before 30 m; coarse ones grow to keep the cover
  assert.equal(ringBlend(0.5, 0, 5).v, 1); assert.ok(ringBlend(0.5, 0, 10.6).v < 0.04);
  assert.equal(ringBlend(1, 0, 20).grow, 2); assert.ok(ringBlend(1, 0, 28.6).v < 0.04);
  assert.equal(ringBlend(-2, 4, 50).v, 1); assert.ok(Math.abs(ringBlend(-2, 4, 50).grow - 2.3) < 1e-9);
  for (let d = 0; d < 40; d += 0.25) for (const x of [0.5, 1, 2]) { const a = ringBlend(x, 0, d), b = ringBlend(x, 0, d + 0.25); assert.ok(Math.abs(a.v - b.v) < 0.15 && Math.abs(a.grow - b.grow) < 0.15); }
});
