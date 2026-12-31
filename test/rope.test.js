import test from 'node:test';
import assert from 'node:assert/strict';
import { ROPE, leash, ropePoints } from '../src/rope.js';

const length = p => p.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - p[i].x, q.y - p[i].y, q.z - p[i].z), 0);
test('rope: the leash never lets the animal go farther than the rope', () => {
  const a = { x: 0, z: 0 };
  assert.deepEqual(leash(a, { x: 1, z: 1 }), { x: 1, z: 1, taut: false });
  const q = leash(a, { x: 6, z: 8 }); assert.ok(q.taut); assert.ok(Math.abs(Math.hypot(q.x, q.z) - ROPE) < 1e-9); assert.ok(Math.abs(q.x / q.z - 0.75) < 1e-9);
});
test('rope: slack it sags to its length, taut it is straight', () => {
  const a = { x: 0, y: 1, z: 0 };
  const slack = ropePoints(a, { x: 1.5, y: 1.1, z: 0 }); assert.ok(Math.abs(length(slack) - ROPE) < 0.1, length(slack)); assert.ok(slack[6].y < 0.95);
  const taut = ropePoints(a, { x: 3, y: 1, z: 0 }); assert.ok(taut.every(p => p.y === 1));
  assert.ok(ropePoints(a, { x: 0.2, y: 1, z: 0 }).every(p => p.y >= 0.02 - 1e-9));   // close together it rests on the ground, not through it
});
