import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage = { getItem: () => null };
const { GAITS, FALLS, nextGait, crossed, arc } = await import('../src/horse.js');
const { stroke, side, STROKE, SHY } = await import('../src/pet.js');

test('W asks for one gait more per press, S one less; held keys do nothing more; crops cap at walk', () => {
  assert.equal(nextGait(0, 1, 0), 1); assert.equal(nextGait(1, 1, 1), 1);          // held: no change
  assert.equal(nextGait(2, 1, 0), 3); assert.equal(nextGait(3, 1, 0), 3);          // canter is the top
  assert.equal(nextGait(2, -1, 0), 1); assert.equal(nextGait(0, -1, 0), 0);
  assert.equal(nextGait(3, 0, 0, true), 1); assert.equal(nextGait(1, 1, 0, true), 1);
  assert.deepEqual(GAITS.map(g => g.v), [0, 1.5, 3.4, 6]);                           // the speeds the clips were made at
});

test('hoofbeats fire once per footfall, also across the clip wrap', () => {
  assert.ok(crossed(0.2, 0.3, FALLS.walk)); assert.ok(!crossed(0.3, 0.45, FALLS.walk));
  assert.ok(crossed(0.9, 0.05, FALLS.trot)); assert.ok(!crossed(0.55, 0.9, FALLS.trot));
  let n = 0, a = 0; for (let i = 1; i <= 60; i++) { const b = (i / 20) % 1; if (crossed(a, b, FALLS.canter)) n++; a = b; } assert.equal(n, 9);   // three cycles, three beats each
});

test('the mount arc starts beside the horse on the ground and ends in the saddle', () => {
  const [s0, u0] = arc(0), [s1, u1] = arc(1); assert.ok(s0 < -0.5 && u0 < -0.9); assert.ok(Math.abs(s1) < 1e-9 && Math.abs(u1) < 1e-9);
  assert.ok(arc(0.5)[1] > u0 && arc(0.5)[1] < 0.3);
});

test('a stroke runs along the fur, then the hand lifts and comes back', () => {
  assert.deepEqual(stroke(0), [0, 0]); assert.deepEqual(stroke(0.35), [0.5, 0]);
  const [k, lift] = stroke(0.85); assert.ok(k > 0 && k < 1 && lift > 0.05);
  assert.ok(Math.abs(stroke(1)[0]) < 1e-9 && Math.abs(stroke(1)[1]) < 1e-9);
  assert.equal(side(0, 0, 0, 2, 0), 1); assert.equal(side(0, 0, 0, -2, 0), -1); assert.equal(side(0, 0, Math.PI, 2, 0), -1);
  for (const k of ['horse', 'cow', 'buffalo', 'goat', 'dog']) assert.ok(STROKE[k]); assert.ok(SHY.has('peacock') && SHY.has('egret'));
});
