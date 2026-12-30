import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOTHES, buy, garment, price } from '../src/shop.js';

test('clothes shop: pay once, keep it, no debt', () => {
  const save = { money: 2000, season: 0 }, loi = garment('wear_loi');
  assert.equal(buy(save, loi), 'ok'); assert.equal(save.money, 500); assert.deepEqual(save.wardrobe, ['wear_loi']);
  assert.equal(buy(save, loi), 'owned'); assert.equal(save.money, 500);
  assert.equal(buy(save, garment('wear_jacket')), 'poor'); assert.equal(save.money, 500); assert.equal(save.wardrobe.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(save)).wardrobe, ['wear_loi']);   // survives the localStorage round trip
});
test('winter wear is cheaper in Vaisakh', () => { assert.equal(price(garment('wear_sweater'), 2), 630); assert.equal(price(garment('wear_sweater'), 1), 900); });
test('every garment has a unique key, a base outfit and both languages', () => {
  const all = [...CLOTHES.m, ...CLOTHES.f]; assert.equal(new Set(all.map(c => c.k)).size, all.length);
  for (const c of all) { assert.match(c.base, /^outfit_/); assert.equal(c.name.length, 2); assert.ok(['shawl', 'sweater', 'jacket'].includes(c.layer)); }
});
