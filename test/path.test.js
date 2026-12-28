import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { baniAt, reach, sources } from '../src/path.js';

test('path: ogni bani al suo momento, silenzio nel resto del giorno', () => {
  assert.equal(baniAt(5), 'japji'); assert.equal(baniAt(18.5), 'rehras'); assert.equal(baniAt(21.5), 'sohila');
  for (const h of [0, 3, 7.5, 12, 17.9, 20, 23]) assert.equal(baniAt(h), null);
});
test('path: più lontano, più piano e più cupo, ma si sente in tutto il pind', () => {
  let p = reach(0); assert.equal(p.gain, 1); for (const d of [20, 60, 120, 300]) { const r = reach(d); assert.ok(r.gain < p.gain && r.tone < p.tone); p = r; }
  assert.ok(reach(90).gain > 0.2); assert.ok(reach(300).gain < 0.05);
});
test('path: il file libero c’è davvero', () => assert.ok(existsSync('public/' + sources('japji').at(-1))));
