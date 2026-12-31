import test from 'node:test';
import assert from 'node:assert/strict';
import { Farm, FIELD, Khala, KH, LEVEL, BATT } from '../src/farm.js';
import { battanHints } from '../src/hints.js';
import { stepJob, FieldMap } from '../src/fieldmap.js';

const wetRect = (f, x0, x1, z0, z1) => { for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) { const n = f.index(x + 0.5, z + 0.5); if (n >= 0) f.cells[n * 4 + 1] = 255; } };
const cellAt = h => Math.floor((h.z - KH.z) / KH.s) * KH.w + Math.floor((h.x - KH.x) / KH.s);

test('all’inizio il primo nakka è già aperto: niente da fare', () => {
  assert.deepEqual(battanHints(new Khala(() => 1), new Farm()), []);
});
test('prima kiara piena: scava verso quella sotto, il nakka di testa resta aperto', () => {
  const k = new Khala(() => 1), f = new Farm(); wetRect(f, FIELD.x, 101, FIELD.z, FIELD.z + 13);
  const h = battanHints(k, f);
  assert.deepEqual(h.map(x => x.kind), ['dig']);
  assert.equal(Math.floor(cellAt(h[0]) / KH.w), 29);
});
test('colonna piena: chiudi i suoi nakke, scava in testa alla seconda; si scava dove si è cominciato', () => {
  const k = new Khala(() => 1), f = new Farm(); wetRect(f, FIELD.x, 101, FIELD.z, FIELD.z + FIELD.h);
  for (const i of [14, 15]) k.b[29 * KH.w + i] = LEVEL;   // nakka verso la kiara di sotto, aperto
  k.b[3 * KH.w + 30] = BATT - 0.03;                        // un colpo di kahi già dato
  const h = battanHints(k, f);
  assert.deepEqual(h.map(x => x.kind).sort(), ['dig', 'raise', 'raise']);
  assert.equal(cellAt(h.find(x => x.kind === 'dig')), 3 * KH.w + 30);
});
test('una batt rotta fra due kiare va rialzata', () => {
  const k = new Khala(() => 1); k.b[10 * KH.w + 25] = LEVEL - 0.01;
  const h = battanHints(k, new Farm());
  assert.equal(h.length, 1); assert.equal(h[0].kind, 'raise'); assert.equal(cellAt(h[0]), 10 * KH.w + 25);
});
test('il passo di missione apre la mappa nel khet, anche minificato', () => {
  assert.equal(stepJob({ tick: g => g.farm.fraction('till') >= 0.85 }), 'till');
  assert.equal(stepJob({ progress: new Function('e', 'return e.farm.fraction("water")') }), 'khala');
  assert.equal(stepJob({ on: 'bebe' }), null);
  const m = new FieldMap(), f = new Farm();
  assert.equal(m.update(0.1, f, null, FIELD.x + 5, FIELD.z + 5, 'sow').job, 'sow');
  assert.equal(m.update(0.1, f, null, FIELD.x - 40, FIELD.z, 'sow'), null);
});
