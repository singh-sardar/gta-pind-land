import test from 'node:test';
import assert from 'node:assert/strict';
import { CROP_TABLE, DRY, KILLA, WAGES, TASK_HOURS, newPlot, grow, ripe, harvestQ, pay, finish, nextTask, work, wageBill, payday } from '../src/kheti.js';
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
  assert.equal(pay(W, 10), 10 * CROP_TABLE[W].price);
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
