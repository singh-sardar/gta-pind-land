import test from 'node:test';
import assert from 'node:assert/strict';
import { strayField, CROPS } from '../src/layout.js';

const shed = { x: 59.7, z: 34 }, seeded = s => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296;

test('Rani runs to a liked khet 40–120 m from the shed, random but repeatable from a seed', () => {
  const picks = Array.from({ length: 40 }, (_, i) => strayField(shed, seeded(i + 1)));
  for (const p of picks) {
    const d = Math.hypot(p.x - shed.x, p.z - shed.z); assert.ok(d >= 40 && d <= 120, `${d}`);
    assert.ok([CROPS.wheat, CROPS.mustard, CROPS.fodder].includes(p.crop)); assert.ok('nsew'.includes(p.dir));
  }
  assert.ok(new Set(picks.map(p => `${p.x},${p.z}`)).size > 1, 'always the same khet');
  assert.deepEqual(strayField(shed, seeded(7)), strayField(shed, seeded(7)));
});
