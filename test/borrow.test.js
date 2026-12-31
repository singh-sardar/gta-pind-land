import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage = { getItem: () => null };
const { answer, due, verdict, bump, TAKE, USE, handling, HANDLING, NAMES } = await import('../src/borrow.js');
const { TYPES } = await import('../src/traffic.js');

test('la risposta dipende dalla fiducia: chi è stimato riceve un sì, chi ha fama di prendere senza chiedere un no', () => {
  assert.equal(answer(60, 0), 'yes');
  assert.equal(answer(0, 0), 'evening');
  assert.equal(answer(-20, 0.1), 'no');
  assert.equal(answer(30, 0.5, true), 'evening');   // bus e camion si prestano meno
  assert.equal(answer(0, 0.2, true), 'no');
  for (let trust = -30; trust <= 100; trust += 10) for (const r of [0, 0.5, 0.99]) assert.ok(['yes', 'evening', 'no'].includes(answer(trust, r)));
  // Più fiducia non peggiora mai la risposta.
  const rank = { no: 0, evening: 1, yes: 2 };
  for (let trust = -30; trust < 100; trust++) assert.ok(rank[answer(trust + 1, 0.3)] >= rank[answer(trust, 0.3)]);
});

test('scadenza della restituzione', () => {
  assert.equal(due(3, 10, 'yes'), 3 * 24 + 13);
  assert.equal(due(3, 10, 'evening'), 3 * 24 + 19);
  assert.equal(due(3, 18.5, 'evening'), 3 * 24 + 20);    // chiesto tardi: almeno un'ora e mezza
  assert.equal(due(3, 23, 'take'), 4 * 24 + 1);           // passa la mezzanotte
});

test('fiducia alla restituzione: puntuale sale, in ritardo o ammaccato scende un poco', () => {
  const u = { dist: USE.m, secs: USE.s };   // usato davvero
  assert.deepEqual(verdict({ asked: true, due: 50, now: 49, ...u }), { late: false, damaged: false, used: true, d: 2 });
  assert.equal(verdict({ asked: true, due: 50, now: 51, ...u }).d, -2);
  assert.equal(verdict({ asked: true, due: 50, now: 49, hits: 1, ...u }).d, 1);
  assert.equal(verdict({ asked: true, due: 50, now: 49, hits: 9, ...u }).d, -1);   // al massimo -3 per i danni
  assert.equal(verdict({ asked: false, due: 50, now: 49, ...u }).d, 1);            // le scuse recuperano poco: la lamentela costa TAKE
  assert.ok(TAKE + verdict({ asked: false, due: 50, now: 49, ...u }).d < 0);
  assert.equal(bump(0, TAKE), -5); assert.equal(bump(-28, TAKE), -30); assert.equal(bump(98, 5), 100);
});

test('niente fiducia gratis: riportarlo subito o dopo due passi non vale niente, il ritardo e i danni contano lo stesso', () => {
  assert.equal(verdict({ asked: true, due: 50, now: 49 }).d, 0);                                   // chiesto e riportato sul posto
  assert.equal(verdict({ asked: true, due: 50, now: 49, dist: USE.m * 4, secs: 5 }).d, 0);         // troppo poco tempo
  assert.equal(verdict({ asked: true, due: 50, now: 49, dist: 20, secs: USE.s * 5 }).d, 0);        // fermo sul posto
  assert.equal(verdict({ asked: false, due: 50, now: 49 }).d, 0);
  assert.equal(verdict({ asked: true, due: 50, now: 49, hits: 1 }).d, -1);
  assert.equal(verdict({ asked: true, due: 50, now: 51 }).d, -2);
  let trust = 0; for (let i = 0; i < 5; i++) trust = bump(trust, verdict({ asked: true, due: 50, now: 49 }).d); assert.equal(trust, 0);   // non si accumula ripetendo
});

test('ogni mezzo del traffico si può guidare, con nome in due lingue', () => {
  for (const k of Object.keys(TYPES)) { const h = handling(k); assert.ok(h.top > 0 && h.acc > 0 && h.wb > 0 && h.cam > 0, k); assert.equal(NAMES[k].length, 2, k); }
  assert.ok(HANDLING.bus.acc < HANDLING.motorcycle.acc && HANDLING.bus.steer < HANDLING.cycle.steer && HANDLING.rikshaw.top < HANDLING.cycle.top);
});
