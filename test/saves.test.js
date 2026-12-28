import test from 'node:test';
import assert from 'node:assert/strict';
const m = new Map();
globalThis.localStorage = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) };
const { read, write, erase } = await import('../src/saves.js');

test('sovrascrive e cancella solo la casella scelta', () => {
  m.set('pind-save-1', 'auto'); write(1, { save: { money: 1 } }); write(2, { save: { money: 2 } }); write(1, { save: { money: 5 } });
  assert.equal(read(1).save.money, 5); assert.equal(read(2).save.money, 2);
  erase(1); assert.equal(read(1), null); assert.equal(read(2).save.money, 2); assert.equal(m.get('pind-save-1'), 'auto');
  m.set('pind-slot-3', '{rotto'); assert.equal(read(3), null);
});
