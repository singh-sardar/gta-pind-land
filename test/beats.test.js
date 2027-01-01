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
import { LEVELS, lesson, verdict, greeting } from '../src/beats.js';
test('gatka: almeno 6 livelli, ognuno diverso dal precedente e più stretto di tempo', () => {
  assert.ok(LEVELS.length >= 6);
  const sig = l => JSON.stringify([l.kit, l.partner, l.phases.map(p => p.steps?.length ?? p.beats)]);
  for (let i = 0; i < LEVELS.length; i++) { const a = lesson(i), b = i && lesson(i - 1); assert.equal(a.level, i + 1); if (b) { assert.notEqual(sig(a), sig(b)); assert.ok(a.phases.at(-1).gap <= b.phases.at(-1).gap); } }
  for (const L of LEVELS) for (const k of ['name', 'text']) assert.equal(L[k].length, 2); for (const L of LEVELS) assert.equal(L.intro.length, 3);
});
test('gatka: ripetere un livello dà una variante, non la stessa lezione', () => {
  for (let i = 0; i < LEVELS.length; i++) { const a = lesson(i, 0), b = lesson(i, 1); assert.equal(a.index, b.index); assert.ok(JSON.stringify(a.phases) !== JSON.stringify(b.phases)); assert.ok(b.phases.at(-1).gap < a.phases.at(-1).gap); }
  const top = lesson(LEVELS.length, 0); assert.ok(top.master && top.index < LEVELS.length);
  assert.notEqual(lesson(LEVELS.length, 0).index, lesson(LEVELS.length, 1).index);
});
test('gatka: l\'ustad reagisce al livello e al voto', () => {
  assert.notDeepEqual(greeting(0), greeting(4)); assert.notDeepEqual(greeting(4), greeting(LEVELS.length));
  const s = (pass, perfect) => ({ pass, perfect });
  assert.notDeepEqual(verdict(2, s(false, false), true), verdict(2, s(true, false), true)); assert.notDeepEqual(verdict(2, s(true, true), true), verdict(7, s(true, true), true));
  for (const l of [greeting(0), verdict(1, s(true, false), false)]) assert.equal(l.length, 3);
});
import { holaDay, slot } from '../src/beats.js';
test('chhauni: nitnem all\'alba, rehras la sera, Hola Mohalla solo in Vaisakh e di giorno', () => {
  assert.equal(slot(5), 'nitnem'); assert.equal(slot(7), 'practice'); assert.equal(slot(10), 'horses'); assert.equal(slot(13), 'langar'); assert.equal(slot(18.5), 'rehras'); assert.equal(slot(22), 'night'); assert.equal(slot(2), 'night');
  assert.ok(holaDay(2, 4) && !holaDay(2, 3) && !holaDay(1, 4)); assert.equal(slot(11, true), 'hola'); assert.equal(slot(5, true), 'nitnem');
});
