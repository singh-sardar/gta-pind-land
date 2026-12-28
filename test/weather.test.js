import test from 'node:test';
import assert from 'node:assert/strict';
import { Weather, KINDS, forecast } from '../src/weather.js';

const isStorm = p => p.some(b => b.kind === 'storm');

test('forecast: deterministic, covers 24 h, first day pleasant', () => {
  for (const s of [0, 1, 2]) for (let d = 1; d <= 200; d++) {
    const p = forecast(d, s);
    assert.deepEqual(p, forecast(d, s));
    assert.equal(p[0].from, 0); assert.equal(p.at(-1).to, 24);
    p.forEach((b, i) => { assert.ok(b.to > b.from && KINDS[b.kind] && b.strength > 0 && b.strength <= 1); if (i) assert.equal(b.from, p[i - 1].to); });
  }
  for (const s of [0, 1, 2]) assert.ok(forecast(1, s).every(b => b.kind === 'clear'));
});

test('forecast: never two storm days in a row, even across a season change', () => {
  for (let d = 1; d < 2000; d++) for (const a of [0, 1, 2]) for (const b of [0, 1, 2]) assert.ok(!(isStorm(forecast(d, a)) && isStorm(forecast(d + 1, b))), `day ${d}`);
});

test('forecast: seasonal distribution over 200 days', () => {
  const days = (s, kind) => Array.from({ length: 200 }, (_, i) => forecast(i + 1, s)).filter(p => p.some(b => b.kind === kind)).length;
  assert.equal(days(1, 'storm'), 0);
  assert.ok(days(1, 'dhund') > 60 && days(0, 'dhund') < 25 && days(2, 'dhund') === 0);
  assert.ok(days(2, 'storm') > 15 && days(2, 'storm') < 50 && days(0, 'storm') < 15);
  for (const s of [0, 1, 2]) assert.ok(Array.from({ length: 200 }, (_, i) => forecast(i + 1, s)).filter(p => p.some(b => ['storm', 'andhi', 'drizzle'].includes(b.kind))).length < 90, 'most days calm');
});

test('Weather follows the plan; a forced kind holds, then the plan returns', () => {
  const w = new Weather({ add() {} }, { thunder() {} });
  w.setSeason(1);
  let d = 2; while (!forecast(d, 1).some(b => b.kind === 'dhund')) d++;
  w.update(0.05, 600, d, 6);
  assert.equal(w.kind, 'dhund'); assert.ok(w.now.fog > 0.8);
  w.go('storm'); w.update(1, 600, d, 6);
  assert.equal(w.kind, 'storm');
  w.update(200, 600, d, 13);
  assert.equal(w.kind, forecast(d, 1).find(b => 13 < b.to).kind);
});
