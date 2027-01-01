import test from 'node:test';
import assert from 'node:assert/strict';
import { ringBlend } from '../src/vegetation.js';

test('nested crop rings thin out scattered, without a ring that follows the camera', () => {
  // every plant is gone before its ring edge (12, 30, 58 m less the 1 m snap), whatever its hash
  for (const h of [0, 0.5, 0.999]) { assert.equal(ringBlend(0.5, 0, 5, h).v, 1); assert.equal(ringBlend(0.5, 0, 11, h).v, 0); assert.equal(ringBlend(1, 0, 29, h).v, 0); assert.equal(ringBlend(-2, 4, 57, h).v, 0); }
  assert.equal(ringBlend(-2, 4, 45).v, 1); assert.ok(ringBlend(1, 0, 20).grow > 1.5 && ringBlend(-2, 4, 50).grow > 2);
  // the cover averaged over many plants and each plant's size change smoothly: a 0.6 m rebuild step moves little
  const cover = (x, d) => { let s = 0; for (let i = 0; i < 200; i++) s += ringBlend(x, 0, d, i / 200).v; return s / 200; };
  for (let d = 0; d < 58; d += 0.6) for (const x of [0.5, 1, 2]) { assert.ok(Math.abs(cover(x, d) - cover(x, d + 0.6)) < 0.2); assert.ok(Math.abs(ringBlend(x, 0, d).grow - ringBlend(x, 0, d + 0.6).grow) < 0.07); }
});
