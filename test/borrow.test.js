import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage = { getItem: () => null };
const { answer, due, verdict, bump, TAKE, USE, handling, HANDLING, NAMES, LOANS, lends, by, roman, of, Lend } = await import('../src/borrow.js');
const { parked, roads } = await import('../src/layout.js');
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
  assert.equal(due(3, 10, 'yes', 'tomorrow'), 4 * 24 + 19);
  assert.equal(due(3, 10, 'yes', 'three'), 6 * 24 + 19);
  assert.equal(due(3, 22, 'yes', 'week'), 10 * 24 + 19);
  assert.deepEqual(by(3 * 24 + 13, 3).slice(0, 2), ['by 13:00', '13:00 ਤੱਕ']);
  assert.equal(by(12 * 24 + 19, 10)[0], 'by 19:00 on day 12');
});

test('prestiti lunghi: servono più fiducia, rendono più fiducia, il padrone aspetta di più', () => {
  const order = Object.keys(LOANS);
  assert.deepEqual(order, ['today', 'tomorrow', 'three', 'week']);
  for (let i = 1; i < order.length; i++) { const [a, b] = [LOANS[order[i - 1]], LOANS[order[i]]]; assert.ok(b.need > a.need && b.d > a.d && b.forget > a.forget && b.days > a.days); }
  assert.ok(lends(0, 0, 'today') && lends(0, 0.9, 'tomorrow') && !lends(0, 0.9, 'week'));
  assert.ok(lends(50, 0.2, 'week'));
  // Chi si sente dire "solo fino a stasera" non ottiene mai giorni.
  for (let trust = -30; trust <= 100; trust += 5) for (const r of [0, 0.3, 0.7, 0.99]) if (answer(trust, r) !== 'yes') assert.ok(!lends(trust, r, 'tomorrow'));
  const u = { asked: true, dist: USE.m, secs: USE.s, due: 500, now: 499 };
  assert.equal(verdict({ ...u, len: 'today' }).d, 2);
  assert.equal(verdict({ ...u, len: 'week' }).d, 6);
  assert.equal(verdict({ ...u, len: 'week', hits: 2 }).d, 4);
  assert.equal(verdict({ ...u, len: 'week', now: 501 }).d, -2);   // in ritardo resta negativo
  assert.equal(verdict({ ...u, len: 'week', dist: 0 }).d, 0);     // riportato senza usarlo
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

test('nelle righe romanizzate le parole del pind: ghoda, gaddi, con il genere giusto', () => {
  assert.equal(roman('horse'), 'ghoda'); assert.equal(roman('car'), 'gaddi'); assert.equal(roman('tractor'), 'tractor');
  assert.equal(of('car')[0], 'di'); assert.equal(of('horse')[2], 'mera'); assert.equal(of('bus')[1], 'ਦੀ');
});

test('i mezzi parcheggiati stanno fuori dalle strade (il cortile della mandi è un parcheggio)', () => {
  const seg = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * k, z - az - dz * k); };
  for (const [kind, x, z, a] of parked) {
    const T = TYPES[kind], sx = Math.sin(a), cz = Math.cos(a);
    for (const o of [T.f, 0, -T.b]) for (const s of [-T.hw, 0, T.hw]) { const px = x + sx * o + cz * s, pz = z + cz * o - sx * s;
      for (const r of roads) if (r.w < 10) for (let i = 1; i < r.pts.length; i++) assert.ok(seg(px, pz, r.pts[i - 1], r.pts[i]) >= r.w / 2, `${kind} at ${x}, ${z} is on a road`); }
  }
});

test('scendere dal mezzo accanto al padrone non chiude il prestito: si restituisce solo con la scelta apposta', () => {
  const ride = { pos: { x: 1, z: 1 } }; let kept = 0, closed = 0;
  const me = { deal: { ride, owner: { x: 0, z: 0 } }, keep: () => kept++, close: () => closed++ };
  Lend.prototype.parked.call(me, ride);
  assert.equal(kept, 1); assert.equal(closed, 0); assert.ok(me.deal);
  assert.ok(Lend.prototype.home.call(me, ride)); assert.ok(!Lend.prototype.home.call(me, { pos: { x: 20, z: 0 } }));
});
