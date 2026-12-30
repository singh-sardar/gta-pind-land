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
  f.fillAll('water');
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

test('khala: acqua dal khaal alla prima kiara, le battan la tengono, la kahi apre il nakka', async () => {
  const { Khala, KH } = await import('../src/farm.js');
  const k = new Khala(() => 1), f = new Farm(), at = (i, j) => k.d[j * KH.w + i];
  for (let s = 0; s < 60 * 30; s++) k.tick(1 / 30, 0.2);
  assert.ok(at(30, 2) > 0.03, 'il khaal porta acqua verso est');
  assert.ok(at(10, 10) > 0.01, 'la prima kiara si allaga dal nakka aperto');
  assert.equal(at(35, 10), 0, 'la batt tiene asciutta la kiara accanto');
  const v = k.volume(); assert.ok(v > 0.2 * 60 * 0.9 && v <= 0.2 * 60 + 1e-3, `massa conservata (${v})`);   // meno quel poco che la terra beve
  assert.ok(k.soak(f) > 0 && f.fraction('water') < 0.5);
  const x = KH.x + 35.5 * KH.s, z = KH.z + 3.5 * KH.s;    // nakka davanti alla seconda kiara
  for (let s = 0; s < 10; s++) k.shape(x, z, false);
  for (let s = 0; s < 30 * 30; s++) k.tick(1 / 30, 0.2);
  assert.ok(at(35, 10) > 0.01, 'aperto il nakka, l\'acqua entra anche lì');
  for (let s = 0; s < 10; s++) k.shape(x, z, true);
  assert.equal(k.b[3 * KH.w + 35], Math.fround(0.22), 'la batt si rifà fino in cima');
});
test('khala: una batt che sta per tracimare cede', async () => {
  const { Khala } = await import('../src/farm.js');
  const k = new Khala(() => 0);
  for (let s = 0; s < 90 * 30; s++) k.tick(1 / 30, 0.3);
  assert.ok(k.broke.length > 0);
});
