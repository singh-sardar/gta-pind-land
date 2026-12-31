import test from 'node:test';
import assert from 'node:assert/strict';
import { sunDir, moonDir, elevation, kelvin, sunKelvin, bolt } from '../src/sky.js';

test('il sole sorge a est, a mezzogiorno è a sud, tramonta a ovest', () => {
  const m = sunDir(8, 0), n = sunDir(12, 0), e = sunDir(16, 0);
  assert.ok(m[0] > 0.5 && e[0] < -0.5); assert.ok(n[2] > 0 && Math.abs(n[0]) < 1e-9);
  assert.ok(Math.abs(Math.hypot(...m) - 1) < 1e-9);
  assert.ok(Math.abs(elevation(12, 0) - 40.1) < 0.5); assert.ok(Math.abs(elevation(12, 2) - 69.1) < 0.5);
  assert.ok(elevation(6.2, 1) < 0 && elevation(6.2, 2) > 0);   // gennaio ancora buio, aprile già giorno
});
test('di notte la luna è alta', () => { assert.ok(moonDir(0, 0)[1] > 0.6); assert.ok(moonDir(12, 0)[1] < 0); });
test('sole rosso all\'orizzonte, bianco in alto', () => {
  const lo = kelvin(sunKelvin(0)), hi = kelvin(sunKelvin(60));
  assert.ok(lo[0] === 1 && lo[2] < 0.1); assert.ok(hi[2] > 0.8 && hi[0] === 1);
});
test('fulmine: catena continua dalla nube a terra, al massimo tre rami', () => {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const seg = bolt([0, 600, 0], [100, 0, 50], rnd), main = seg.filter(q => q[6] === 1), side = seg.filter(q => q[6] < 1);
  assert.equal(main.length, 64);
  for (let i = 1; i < main.length; i++) assert.deepEqual(main[i].slice(0, 3), main[i - 1].slice(3, 6));
  assert.deepEqual(main[0].slice(0, 3), [0, 600, 0]); assert.deepEqual(main.at(-1).slice(3, 6), [100, 0, 50]);
  assert.ok(side.length <= 3 * 32);
});
