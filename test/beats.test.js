import test from 'node:test';
import assert from 'node:assert/strict';
import { judge, score, STEPS, DISPLAY } from '../src/beats.js';

test('gatka: il colpo vale solo a tempo e con il gesto giusto', () => {
  assert.equal(judge('strike', null, 0.1), null); assert.equal(judge('strike', 'strike', 1.2), null);
  assert.equal(judge('strike', 'strike', 0.1), true); assert.equal(judge('strike', 'strike', -0.2), true);
  assert.equal(judge('strike', 'strike', 0.5), false); assert.equal(judge('guard', 'strike', 0), false); assert.equal(judge('guard', null, -0.4), false);
});
test('gatka: promosso con il 60%, perfetto solo senza errori', () => { assert.ok(!score(7, 12).pass); assert.ok(score(8, 12).pass); assert.ok(!score(11, 12).perfect); assert.ok(score(12, 12).perfect); });
test('gatka: due passi di fila non sono mai sullo stesso cerchio', () => { for (let i = 1; i < STEPS.length; i++) assert.ok(Math.hypot(STEPS[i][0] - STEPS[i - 1][0], STEPS[i][1] - STEPS[i - 1][1]) > 1); assert.ok(DISPLAY.length >= 10); });
