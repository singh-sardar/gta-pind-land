import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENGINES, profile, firing, rpmFor, doppler, allocate, chorus, dayness, placeAt } from '../src/audio.js';
import { PLACES } from '../src/layout.js';

test('firing: idle and redline, slowing down below idle', () => {
  const t = ENGINES.tractor; assert.equal(firing(t, 0.2), 750 / 120 * 3); assert.equal(firing(t, 1), 2300 / 120 * 3);
  assert.ok(firing(t, 0.1) < firing(t, 0.2) && firing(t, 0) === 0);
  assert.equal(firing(ENGINES.scooter, 0.2), 1700 / 60);       // two-stroke fires every turn
  assert.ok(firing(ENGINES.bullet, 0.2) < 10);                  // the Bullet's slow "dug dug"
});
test('rpmFor: idle when still, rises within a gear, drops at the shift, stays in range', () => {
  const p = ENGINES.bullet, g = p.top / p.gears;
  assert.equal(rpmFor(p, 0), 0.2);
  assert.ok(rpmFor(p, g * 0.9) > rpmFor(p, g * 0.3));
  assert.ok(rpmFor(p, g * 1.05) < rpmFor(p, g * 0.95));
  for (let s = 0; s < 40; s += 0.7) { const r = rpmFor(p, s, 1); assert.ok(r >= 0.2 && r <= 1, `${s} → ${r}`); }
});
test('profile: aliases and a fallback for unknown vehicles', () => {
  assert.equal(profile('ganna'), ENGINES.tractor); assert.equal(profile('bike'), ENGINES.bullet); assert.equal(profile('ufo'), ENGINES.car);
  for (const k of Object.keys(ENGINES)) assert.ok(profile(k).horn);
});
test('doppler: higher when coming, lower when going, 1 when crossing', () => {
  assert.ok(doppler(20, 0, -15, 0) > 1); assert.ok(doppler(20, 0, 15, 0) < 1); assert.equal(doppler(20, 0, 0, 15), 1);
  assert.equal(doppler(20, 0, 10, 0, 10, 0), 1);                // riding along: no shift
});
test('allocate: nearest win, priority first, held voices stay put', () => {
  const r = (key, d, pri) => ({ key, d, pri });
  let h = allocate(new Map(), [r('a', 50), r('b', 5), r('c', 20), r('me', 80, 2)], 2);
  assert.deepEqual([...h.keys()].sort(), ['b', 'me']);
  const vb = h.get('b'); h = allocate(h, [r('b', 30), r('me', 1, 2), r('c', 2)], 2);
  assert.equal(h.get('b'), undefined); assert.equal(h.size, 2); assert.notEqual(h.get('c'), h.get('me'));
  const vme = h.get('me'); h = allocate(h, [r('me', 1, 2), r('c', 2), r('d', 0.5)], 3);
  assert.equal(h.get('me'), vme); assert.equal(new Set(h.values()).size, 3); assert.ok(vb >= 0);
});
test('chorus: rooster at dawn, owls at night, koel only in summer', () => {
  assert.ok(chorus(6.1, 0).rooster > chorus(13, 0).rooster * 10);
  assert.ok(chorus(1, 0).owl > 0.5 && chorus(13, 0).owl < 0.01);
  assert.equal(chorus(10, 1).koel, 0); assert.ok(chorus(10, 2).koel > 1);
  assert.equal(dayness(2), 0); assert.equal(dayness(12), 1);
});
test('placeAt: gurdwara, mandi, street, fields', () => {
  assert.equal(placeAt(PLACES.gurdwara.x, PLACES.gurdwara.z), 'gurdwara'); assert.equal(placeAt(PLACES.mandi.x, PLACES.mandi.z), 'mandi');
  assert.equal(placeAt(5, 5), 'street'); assert.equal(placeAt(200, -200), 'field');
});
