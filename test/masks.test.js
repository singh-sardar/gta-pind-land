import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { MASKS_KEY, PLANES, RES, PX } from '../src/masks.js';
import { fields, houses } from '../src/layout.js';

const raw = gunzipSync(readFileSync(new URL('../public/ground-masks.bin', import.meta.url)));
const at = (p, x, z) => raw[4 + p * RES * RES + Math.floor((z + RES / PX / 2) * PX) * RES + Math.floor((x + RES / PX / 2) * PX)];

test('ground-masks.bin was painted from the current map plan (else run: node tools/masks.mjs)', () => {
  assert.equal(raw.length, 4 + PLANES.length * RES * RES);
  assert.equal(raw.readUInt32LE(0), MASKS_KEY);
});

test('the baked masks put tilled soil in the fields and beaten earth around the houses', () => {
  for (const f of fields) assert.ok(at(2, (f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2) > 200, `field ${f.x0},${f.z0}`);   // A.b
  for (const h of houses.slice(0, 20)) assert.ok(at(0, h.x + 6, h.z + 6) > 100, `house ${h.x},${h.z}`);   // A.r, inside the 15 m square
});
