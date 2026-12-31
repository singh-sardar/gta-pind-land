import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, darkness, lowSun, hhmm, moment } from '../src/clock.js';

test('giorno chiaro, notte buia, passaggi continui in ogni stagione', () => {
  for (const s of [0, 1, 2]) {
    assert.equal(darkness(12, s), 0); assert.equal(darkness(2, s), 1); assert.equal(darkness(23.9, s), 1); assert.ok(lowSun(12, s) < 0.05); assert.ok(lowSun(18.4, s) > 0.9);
    for (let h = 0; h < 24; h += 0.05) assert.ok(Math.abs(darkness(h + 0.05, s) - darkness(h, s)) < 0.06, `salto alle ${h}`);
  }
});
test('in aprile le giornate sono più lunghe che a gennaio', () => { assert.ok(darkness(6.2, 2) < darkness(6.2, 1)); assert.ok(darkness(18.3, 2) < darkness(18.3, 1)); });
test('a mezzanotte cambia il giorno', () => { const c = { clock: 23.99, day: 1 }; assert.equal(advance(c, 1), 1); assert.equal(c.day, 2); assert.ok(c.clock < 0.1); });
test('ora e annunci', () => { assert.equal(hhmm(6.99), '06:50'); assert.ok(moment(11.99, 12.01)); assert.equal(moment(12.01, 12.02), undefined); });
