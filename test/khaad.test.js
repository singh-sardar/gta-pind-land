import test from 'node:test';
import assert from 'node:assert/strict';
import { Farm, FIELD } from '../src/farm.js';
const cx = FIELD.x + 10, cz = FIELD.z + 10;

test('la khaad va solo sul seminato, una volta per cella', () => {
  const f = new Farm();
  f.work('till', cx, cz, 3);
  assert.equal(f.spread(cx, cz, 2), 0);
  f.work('sow', cx, cz, 3);
  const n = f.spread(cx, cz, 2);
  assert.ok(n > 8);
  assert.equal(f.spread(cx, cz, 2), 0);
  assert.equal(f.fed(), n / (FIELD.w * FIELD.h));
  assert.equal(f.spread(FIELD.x - 5, cz, 2), 0);
});
