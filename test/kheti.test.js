import test from 'node:test';
import assert from 'node:assert/strict';
import { CROP_TABLE, DRY, KILLA, WAGES, TASK_HOURS, RABI, KHARIF, newPlot, grow, ripe, sown, harvestQ, pay, rate, buys, inSeason, finish, nextTask, work, wageBill, payday } from '../src/kheti.js';
import { CROPS } from '../src/layout.js';

const W = CROPS.wheat, H = CROP_TABLE[W].hours;

test('watered wheat ripens in its hours, dry wheat takes twice as long', () => {
  const p = newPlot(W, 0); finish(p, 'sow', KILLA); finish(p, 'water', KILLA);
  grow(p, H - 1); assert.ok(!ripe(p));
  grow(p, H); assert.ok(ripe(p));
  const d = newPlot(W, 0); finish(d, 'sow', KILLA);
  grow(d, H); assert.equal(d.g, DRY.grow);
  grow(d, H / DRY.grow); assert.ok(ripe(d));
});
test('a bare plot does not grow, and the clock only moves forward', () => {
  const p = newPlot(W, 10); grow(p, 500); assert.equal(p.g, -1);
  finish(p, 'sow', KILLA); grow(p, 400); assert.equal(p.g, 0);
});
test('harvest and mandi pay follow the table', () => {
  const p = newPlot(W, 0); finish(p, 'sow', KILLA); finish(p, 'water', KILLA); grow(p, H);
  assert.equal(harvestQ(p, KILLA), CROP_TABLE[W].q);
  assert.equal(pay(W, 10), 10 * rate(W, 0)); assert.equal(pay(W, 10, 2), 10 * CROP_TABLE[W].price[2]);
  finish(p, 'cut', KILLA); assert.equal(p.heap, CROP_TABLE[W].q); assert.equal(p.g, -1);
  assert.equal(finish(p, 'haul', KILLA), pay(W, CROP_TABLE[W].q)); assert.equal(p.heap, 0);
  const d = newPlot(W, 0); finish(d, 'sow', KILLA); d.g = 1;
  assert.equal(harvestQ(d, KILLA), Math.round(CROP_TABLE[W].q * DRY.yield * 10) / 10);
});
test('hired hands do the whole year on their own', () => {
  const p = newPlot(W, 0), h = { labour: 1, sepi: 1, driver: 1 };
  assert.equal(nextTask(p, h), 'sow'); assert.equal(nextTask(p, { sepi: 1 }), null);
  const done = work(p, h, 0 + TASK_HOURS.sow + TASK_HOURS.water + H + TASK_HOURS.cut + TASK_HOURS.haul, KILLA);
  assert.deepEqual(done.map(d => d.kind), ['sow', 'water', 'cut', 'haul']);
  assert.equal(done.at(-1).money, pay(W, CROP_TABLE[W].q));
  assert.equal(nextTask(p, h), 'sow');
});
test('a half-done task waits, and stops when the player did the work', () => {
  const p = newPlot(W, 0), h = { labour: 1 };
  assert.equal(work(p, h, 1, KILLA).length, 0); assert.equal(p.task.kind, 'sow');
  finish(p, 'sow', KILLA); work(p, h, 2, KILLA); assert.equal(p.task, null);
});
test('wages: paid for each day, everyone goes home when the money runs out', () => {
  const hired = { 0: { labour: 1, sepi: 1 }, 3: { driver: 1 } }, bill = WAGES.labour + WAGES.sepi + WAGES.driver;
  assert.equal(wageBill(hired), bill); assert.equal(wageBill({}), 0);
  assert.deepEqual(payday(hired, bill * 3, 1, 3), { money: bill, paid: 3, days: 2, stopped: false });
  assert.deepEqual(payday(hired, bill * 1.5, 1, 4), { money: bill * 0.5, paid: 4, days: 1, stopped: true });
  assert.equal(payday({}, 5, 1, 9).money, 5);
});
test('a plot with nobody hired still grows', () => {
  const p = newPlot(W, 0); finish(p, 'sow', KILLA); finish(p, 'water', KILLA);
  assert.deepEqual(work(p, undefined, H, KILLA), []); assert.ok(ripe(p));
});

test('at least 10 crops, each sown in its own season like in Punjab', () => {
  const all = Object.keys(CROP_TABLE).map(Number);
  assert.ok(all.length >= 10);
  assert.ok(inSeason(W, 0) && !inSeason(W, 2));
  assert.ok(inSeason(CROPS.jhona, 2) && !inSeason(CROPS.jhona, 0));
  for (const c of [CROPS.jhona, CROPS.narma, CROPS.makki]) assert.deepEqual(CROP_TABLE[c].sow, KHARIF);
  assert.ok(CROP_TABLE[CROPS.ganna].sow.some(s => RABI.includes(s)) && CROP_TABLE[CROPS.ganna].sow.some(s => KHARIF.includes(s)));
  for (const s of [0, 1, 2]) assert.ok(all.filter(c => inSeason(c, s)).length >= 3, `season ${s} offers a choice`);
  for (const c of all) { assert.equal(CROP_TABLE[c].price.length, 3); assert.ok(['dana', 'sabzi'].includes(CROP_TABLE[c].mandi)); }
});
test('seasonal mandi rates, and each mandi buys its own crops', () => {
  assert.notEqual(rate(W, 0), rate(W, 2));
  assert.equal(rate(CROPS.aloo, 1), CROP_TABLE[CROPS.aloo].price[1]);
  assert.ok(buys('dana').includes(W) && buys('dana').includes(CROPS.narma) && !buys('dana').includes(CROPS.aloo));
  assert.ok(buys('sabzi').includes(CROPS.gobhi) && buys('sabzi').includes(CROPS.genda));
  assert.equal(buys('dana').length + buys('sabzi').length, Object.keys(CROP_TABLE).length);
  const p = newPlot(W, 0); finish(p, 'sow', KILLA); p.g = 1; finish(p, 'cut', KILLA);
  const q = p.heap; assert.equal(finish({ ...p }, 'haul', KILLA, 0), Math.round(q * rate(W, 0)));
  assert.equal(finish(p, 'haul', KILLA, 2), Math.round(q * rate(W, 2)));
});
test('paddy: one flooding stands a day, then it grows as if dry until flooded again', () => {
  const J = CROPS.jhona, c = CROP_TABLE[J], p = newPlot(J, 0); finish(p, 'sow', KILLA); finish(p, 'water', KILLA);
  grow(p, c.dries); assert.equal(p.water, false); assert.ok(Math.abs(p.g - c.dries / c.hours) < 1e-9);
  grow(p, c.dries * 2); assert.ok(Math.abs(p.g - c.dries * (1 + DRY.grow) / c.hours) < 1e-9);
  assert.equal(nextTask(p, { sepi: 1 }), 'water');
  const h = newPlot(J, 0), hands = { labour: 1, sepi: 1, driver: 1 };   // a sepi keeps it flooded: it ripens in its hours, plus the work
  const done = work(h, hands, c.hours + 40, KILLA, 2);
  assert.ok(done.filter(d => d.kind === 'water').length >= Math.floor(c.hours / c.dries));
  assert.ok(done.some(d => d.kind === 'cut'));
  assert.equal(harvestQ({ crop: J, water: false }, KILLA), c.q);      // its water always dries: missed floods cost time, not grain
});
test('cotton is picked in several pickings, berseem cut several times', () => {
  for (const crop of [CROPS.narma, CROPS.fodder]) {
    const c = CROP_TABLE[crop], p = newPlot(crop, 0); finish(p, 'sow', KILLA); finish(p, 'water', KILLA);
    for (let i = 1; i <= c.rounds; i++) {
      grow(p, p.t + 1000); assert.ok(ripe(p)); finish(p, 'cut', KILLA);
      assert.equal(p.heap, Math.round(c.q * i * 10) / 10);
      if (i < c.rounds) { assert.equal(p.g, c.regrow); assert.ok(sown(p)); } else assert.ok(!sown(p));
    }
  }
});
test('old saves: plots from the 7-crop table still grow and harvest', () => {
  const old = { crop: CROPS.mustard, g: 0.5, t: 10, water: true, heap: 0, task: null };   // no round, no wet
  grow(old, 10 + CROP_TABLE[CROPS.mustard].hours); assert.ok(ripe(old));
  finish(old, 'cut', KILLA); assert.equal(old.g, -1); assert.equal(old.heap, CROP_TABLE[CROPS.mustard].q);
  const gobhi = { crop: CROPS.gobhi, g: 1, t: 0, water: false, heap: 0, task: null };
  assert.equal(nextTask(gobhi, { labour: 1 }), 'cut');
});
