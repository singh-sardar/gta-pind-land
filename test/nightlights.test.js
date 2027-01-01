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

test('no floating lamps: door bulbs inside the house footprint (on the real facade), one lamp per pole, right on its side', async () => {
  const { DOOR_LAMP } = await import('../src/nightlights.js'), { DIM, poleLines } = await import('../src/layout.js');
  for (const [k, [x, y, z]] of Object.entries(DOOR_LAMP)) { const [w, d] = DIM[k]; assert.ok(Math.abs(x) < w / 2 && Math.abs(z) < d / 2 && y > 2 && y < 3, k); }
  const poles = lampSpots().filter(p => p[1] > 5), pts = poleLines.flat();
  assert.equal(new Set(poles.map(p => `${p[0].toFixed(2)},${p[2].toFixed(2)}`)).size, poles.length);
  for (const [x, , z, , yaw] of poles) {
    const d = Math.min(...pts.map(([px, pz]) => Math.hypot(px - x, pz - z))), [px, pz] = pts.find(([a, b]) => Math.hypot(a - x, b - z) === d);
    assert.ok(Math.abs(d - 0.207) < 0.01, `lamp ${d.toFixed(3)} m from the pole`);
    assert.ok(Math.hypot(x - Math.sin(yaw) * d - px, z - Math.cos(yaw) * d - pz) < 0.01, 'the arm points at the pole');
  }
});
