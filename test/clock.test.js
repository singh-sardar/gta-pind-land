import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, darkness, lowSun, hhmm, moment } from '../src/clock.js';

test('giorno chiaro, notte buia, passaggi continui', () => {
  assert.equal(darkness(12), 0); assert.equal(darkness(2), 1); assert.equal(darkness(23.9), 1); assert.equal(lowSun(12), 0); assert.ok(lowSun(18.4) > 0.9);
  for (let h = 0; h < 24; h += 0.05) assert.ok(Math.abs(darkness(h + 0.05) - darkness(h)) < 0.06, `salto alle ${h}`);
});
test('a mezzanotte cambia il giorno', () => { const c = { clock: 23.99, day: 1 }; assert.equal(advance(c, 1), 1); assert.equal(c.day, 2); assert.ok(c.clock < 0.1); });
test('ora e annunci', () => { assert.equal(hhmm(6.99), '06:50'); assert.ok(moment(11.99, 12.01)); assert.equal(moment(12.01, 12.02), undefined); });
