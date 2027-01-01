import test from 'node:test';
import assert from 'node:assert/strict';
import { spots, plots } from '../src/layout.js';
globalThis.localStorage = { getItem: () => null };
const { progress } = await import('../src/progress.js');

const story = [{}, {}], steps = [{}, {}, {}, {}, ...story, {}], upgrades = [{}, {}, {}], data = { steps, story, spots, plots, upgrades };
const full = { step: 6, story: 1, wed: 1, found: spots.map(s => s.id), land: Object.fromEntries(plots.map(p => [p.id, 0])), house: 3, trust: 100, gatka: 8, sewa: { day: 4, wash: 1 } };
const done = (s, id) => progress(s, data).rows.find(r => r.id === id).done;

test('partita nuova 0, partita finita 100', () => {
  assert.equal(progress({ step: 0, house: 0, land: {}, trust: 0 }, data).percent, 0);
  assert.equal(progress(full, data).percent, 100);
  assert.equal(progress({ ...full, trust: 99.9 }, data).percent, 99);
});
test('salvataggi vecchi, vuoti o fuori misura', () => {
  for (const s of [null, {}, { step: null, found: null, land: null, trust: 'x', house: -2 }]) assert.equal(progress(s, data).percent, 0);
  const r = progress({ ...full, step: 999, house: 9, trust: 500, found: [...full.found, 'via', 'via'] }, data); assert.equal(r.percent, 100); for (const x of r.rows) assert.ok(x.done <= x.total);
});
test('il nuovo anno non toglie le missioni fatte', () => {
  assert.equal(progress({ ...full, step: 3 }, data).percent, 100);
  assert.equal(done({ step: 1, wed: 1 }, 'missions'), 4); assert.equal(done({ step: 1, wed: 1 }, 'story'), 0); assert.equal(done({ step: 5 }, 'story'), 1);
});
