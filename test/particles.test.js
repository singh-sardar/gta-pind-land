import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ring, amount, CAP } from '../src/particles.js';

test('ring hands out slots in order, wraps and reports the dirty range once', () => {
  const r = new Ring(4);
  assert.deepEqual([r.take(), r.take(), r.take()], [0, 1, 2]);
  assert.deepEqual(r.flush(), [0, 3]);
  assert.equal(r.flush(), null);
  r.take(); r.take();                         // 3, then wraps to 0
  assert.deepEqual(r.flush(), [0, 4]);        // wrap: upload the whole span
  r.resize(2); assert.ok(r.take() < 2);
});

test('emission follows the quality cap', () => {
  assert.equal(amount(8, 'high', () => 0.9), 8);
  assert.equal(amount(8, 'low', () => 0.9), 2);
  assert.equal(amount(1, 'low', () => 0.1), 1);   // 0.25 chance: fraction decided at random
  assert.equal(amount(1, 'low', () => 0.3), 0);
  assert.ok(CAP.low < CAP.medium && CAP.medium < CAP.high);
});
