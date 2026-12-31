import test from 'node:test';
import assert from 'node:assert/strict';
import { Farm, FIELD } from '../src/farm.js';
import { soilStamps, stampTill } from '../src/soil.js';

test('la terra arata prima del caricamento è già assestata, quella nuova prende l’ora', () => {
  const f = new Farm(); f.work('till', FIELD.x + 3, FIELD.z + 3, 1.5);
  const s = soilStamps(f.cells);
  assert.ok(s.times.every(t => t < -1000));
  const n = f.work('till', FIELD.x + 15, FIELD.z + 10, 2);
  assert.equal(stampTill(f.cells, s, 42), n);
  assert.equal(s.times[f.index(FIELD.x + 15, FIELD.z + 10)], 42);
  assert.ok(s.times[f.index(FIELD.x + 3, FIELD.z + 3)] < -1000);
  assert.equal(stampTill(f.cells, s, 50), 0, 'arare di nuovo non ringiovanisce');
  f.clear('till'); stampTill(f.cells, s, 60); f.fillAll('till');
  assert.equal(stampTill(f.cells, s, 70), FIELD.w * FIELD.h, 'nuovo anno: tutto fresco');
});
