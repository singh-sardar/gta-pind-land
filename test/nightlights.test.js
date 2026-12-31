import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lampSpots } from '../src/nightlights.js';
import { houses } from '../src/layout.js';

test('a lamp on every house front, at door height, and street lamps only in the village', () => {
  const s = lampSpots(), front = s.filter(p => p[1] < 3), poles = s.filter(p => p[1] > 5);
  assert.equal(front.length, houses.length);
  assert.ok(poles.length > 5 && poles.every(p => Math.hypot(p[0], p[2]) < 141));
  for (const [x, , z] of front) assert.ok(houses.some(h => Math.hypot(h.x - x, h.z - z) < 8));
});
