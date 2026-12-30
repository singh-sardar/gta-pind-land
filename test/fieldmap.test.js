import test from 'node:test';
import assert from 'node:assert/strict';
import { Farm, FIELD } from '../src/farm.js';
import { lanes, next, FieldMap, LANE, LANES } from '../src/fieldmap.js';

const tillLane = (f, l) => { for (let j = l * LANE; j < (l + 1) * LANE; j++) for (let i = 0; i < FIELD.w; i++) f.cells[(j * FIELD.w + i) * 4] = 255; };

test('campo vuoto: il primo checkpoint è all’inizio della prima riga, verso est', () => {
  const f = new Farm(), n = next(f, 'till');
  assert.deepEqual([n.lane, n.east, n.x], [0, true, FIELD.x + 0.5]);
  assert.ok(lanes(f, 'till').every(v => v === 0));
});
test('riga fatta: si passa alla successiva, che va verso ovest', () => {
  const f = new Farm(); tillLane(f, 0);
  assert.equal(lanes(f, 'till')[0], 1);
  const n = next(f, 'till');
  assert.deepEqual([n.lane, n.east, n.x], [1, false, FIELD.x + FIELD.w - 0.5]);
});
test('a metà riga il checkpoint è la prima cella ancora da fare', () => {
  const f = new Farm(); f.work('till', FIELD.x + 2, FIELD.z + 1.5, 2.5);
  const n = next(f, 'till');
  assert.equal(n.lane, 0); assert.ok(n.x > FIELD.x + 0.5);
});
test('campo finito: niente checkpoint', () => {
  const f = new Farm(); f.fillAll('till');
  assert.equal(next(f, 'till'), null);
  assert.equal(lanes(f, 'till').length, LANES);
});
test('il pannello appare lavorando, resta fra le passate, sparisce lontano', () => {
  const m = new FieldMap(), f = new Farm(), x = FIELD.x + 5, z = FIELD.z + 5;
  assert.equal(m.update(0.1, f, null, x, z), null);
  const s = m.update(0.1, f, 'khala', x, z);
  assert.equal(s.ch, 'water'); assert.equal(s.trail.length, 1);
  assert.ok(m.update(2, f, null, x + 1, z));
  assert.equal(m.update(0.1, f, null, FIELD.x - 30, z), null);
});
