import test from 'node:test';
import assert from 'node:assert/strict';
import { milkRound, parcel, deliver, target } from '../src/jobs.js';
import { PLACES } from '../src/layout.js';

test('giro del latte: quattro porte, paga a ogni porta e premio solo se in tempo', () => {
  const run = left => { const j = milkRound(); j.left = left; let sum = 0, r; assert.equal(j.stops.length, 4); while (target(j)) { r = deliver(j); sum += r.money; } assert.ok(r.over); return sum; };
  assert.equal(run(10), 340); assert.equal(run(0), 240);
});
test('consegna: paga e tempo crescono con la strada', () => {
  for (let i = 0; i < 60; i++) { const j = parcel(PLACES.shop); assert.ok(j.pay >= 80 && j.pay < 650, `paga ${j.pay}`); assert.ok(j.left > 60); assert.equal(deliver(j).over, true); }
});
