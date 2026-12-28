import test from 'node:test';
import assert from 'node:assert/strict';
import { Farm, FIELD, YIELD_Q } from '../src/farm.js';
const cx = FIELD.x + 10, cz = FIELD.z + 10;

test('si semina solo dove è arato e non si conta due volte', () => {
  const f = new Farm();
  assert.equal(f.work('sow', cx, cz, 2), 0);
  const n = f.work('till', cx, cz, 2);
  assert.ok(n > 8);
  assert.equal(f.work('till', cx, cz, 2), 0);
  assert.equal(f.work('sow', cx, cz, 2), n);
});
test('fuori dal campo non succede nulla', () => {
  const f = new Farm();
  assert.equal(f.work('till', FIELD.x - 5, cz, 2), 0);
  assert.equal(f.has('till', FIELD.x - 1, cz), false);
});
test("l'acqua arriva ovunque e il raccolto pieno è YIELD_Q", () => {
  const f = new Farm();
  f.fillAll('till'); f.fillAll('sow');
  assert.equal(f.harvest(), YIELD_Q / 2);
  f.flood(5); assert.ok(f.fraction('water') < 0.3);
  f.flood(FIELD.h + 6); assert.equal(f.fraction('water'), 1);
  assert.equal(f.harvest(), YIELD_Q);
});
test('salva e ricarica', () => {
  const f = new Farm(); f.work('till', cx, cz, 3);
  assert.equal(new Farm([...f.cells]).fraction('till'), f.fraction('till'));
});
test('meteo: la pioggia invernale aiuta, il temporale di aprile danneggia, sempre entro i limiti', async () => {
  const { cropHealth } = await import('../src/farm.js'), rain = { rain: 0.4, wind: 0.4 }, storm = { rain: 1, wind: 1.6 };
  assert.ok(cropHealth(1, 1, rain, 60) > 1);
  assert.ok(cropHealth(1, 2, storm, 60) < 1);
  assert.equal(cropHealth(1, 2, storm, 1e6), 0.6);
  assert.equal(cropHealth(1, 1, rain, 1e6), 1.2);
});
test('i terreni in vendita sono campi veri, distinti, con un prezzo', async () => {
  const { plots } = await import('../src/layout.js');
  assert.equal(new Set(plots.map(p => p.field)).size, plots.length);
  for (const p of plots) assert.ok(p.price > 1000);
});
