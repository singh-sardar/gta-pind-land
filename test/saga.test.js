import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage = { getItem: () => null, setItem() {} };
const { Quests, steps } = await import('../src/quests.js');
const { saga } = await import('../src/story.js');
const { ui } = await import('../src/ui.js');
const S = await import('../src/saga.js');

/* Fake game: dialogue answers come from `answers` (first enabled choice when empty). */
let answers = [];
Object.assign(ui, {
  say: async lines => { let a; for (const l of lines) if (l.choices) { let want = answers.length ? answers.shift() : l.choices.find(c => !c[2])[1]; if (typeof want === 'function') want = want(l.choices); const c = l.choices.find(x => x[1] === want); assert.ok(c && !c[2], `choice ${want} available`); a = want; } return a; },
  fade: async (_t, during) => { await during?.(); }, toast() {}, quest() {}, progress() {},
});
const P = { x: 0, z: 0 }, MAUJ_AT = steps.findIndex(s => s.on === 'sleep' && s.ch[0] === 'Pind');
function game(over = {}) {
  const g = {
    save: { story: 1, saga: 0, trust: 40, money: 100000, day: 5, clock: 10, season: 0, ...over },
    npc: Object.fromEntries(['bebe', 'bapu', 'taya', 'chacha', 'bibi', 'yaar', 'arhtiya'].map(k => [k, { pos: P }])), spots: { bed: P, gurdwara: P },
    player: { pos: { x: 0, z: 0 } }, health: 1, farm: { clear() {}, fillAll() {}, flat: [], feed: [], fraction: () => 0 }, setSeason() {}, front: 0, fieldChanged() {}, setPump() {}, vine() {},
    trust(n) { g.save.trust = Math.max(0, Math.min(100, g.save.trust + n)); }, refreshStats() {}, persist() {}, quiet: async () => {}, place() {}, side: () => false,
    sleepTo: async () => {}, dance: async () => 1,
    wedding: { jaago: [], people: [{ root: {} }, { root: {} }], startJaago() {}, party() {}, open() {}, spot: () => P, arrived: true, walked: 0 },
  };
  return g;
}
const at = title => saga.findIndex(s => s.title[0] === title);
/** Finishes the current saga step: walks to its place and answers. */
async function play(q, ...a) { answers = a; const s = q.step, p = s.at?.(q.g); if (p) q.g.player.pos = { x: p.x, z: p.z }; if (s.on) { assert.ok(q.emit(s.on), `event ${s.on} for ${s.title[0]}`); while (q.busy) await new Promise(r => setTimeout(r)); } else await q.finish(); assert.equal(answers.length, 0, `answers used in ${s.title[0]}`); }

test('tally: trust, families and choices move the votes; 100 voters', () => {
  const sp = S.fresh(); assert.deepEqual(S.tally(sp, 0), { you: 15, rival: 85, won: false });
  S.back(sp, 'a'); S.back(sp, 'b'); S.back(sp, 'a'); assert.equal(S.tally(sp, 0).you, 23);
  S.oppose(sp, 'a'); assert.deepEqual(sp.backers, ['b']); assert.equal(S.tally(sp, 0).you, 14);
  assert.equal(S.tally({ ...S.fresh(), promise: 'tubewell' }, 0).you - S.tally({ ...S.fresh(), promise: 'honest' }, 0).you, 4);
  assert.ok(S.tally({ ...S.fresh(), backers: ['a', 'b', 'c', 'd', 'e'], doors: 8, built: ['khuh', 'benches', 'lamps'] }, 60).won);
  assert.ok(!S.tally({ ...S.fresh(), backers: ['a'], against: ['b', 'c'], doors: 1 }, 40).won);
  assert.equal(S.tally({ ...S.fresh(), backers: Array(40).fill(0).map((_, i) => i) }, 100).you, 100);
  assert.equal(S.tally(undefined, 50).you + S.tally(undefined, 50).rival, 100);
});
test('every saga step has an act, a title, a text and a way to finish, in both languages', () => {
  for (const s of saga) { assert.ok(S.ACTS[s.act], s.title[0]); assert.equal(s.title.length, 2); assert.equal(s.text.length, 2); assert.match(s.text[1], /[\u0A00-\u0A7F]/); assert.ok(s.on || s.tick || s.year, s.title[0]); }
  for (const c of [...S.CASES, S.PROMISE_CASE, ...S.REQUESTS, ...S.DOORS]) { assert.equal(c.q.length, 3); assert.ok(c.a.length >= 2); for (const [label, e, reply] of c.a) { assert.equal(label.length, 2); assert.equal(typeof e, 'object'); assert.equal(reply.length, 3); assert.match(reply[2], /[\u0A00-\u0A7F]/); } }
});
test('act gating: the saga only runs at "Mauj karo" after chapter one, and a year of kheti runs inside it', async () => {
  const g = game({ story: 0 }), q = new Quests(g, MAUJ_AT); assert.equal(q.inSaga, false);
  g.save.story = 1; assert.equal(q.inSaga, true); assert.equal(q.step, saga[0]);
  q.i = MAUJ_AT + 1; assert.equal(q.inSaga, false); q.i = MAUJ_AT;
  await play(q); await play(q, 1); assert.equal(q.step.title[0], 'Revive the khet'); assert.ok(q.wants('sleep'));
  await play(q); assert.notEqual(q.i, MAUJ_AT, 'the farming year started'); assert.equal(g.save.saga, 3); assert.equal(q.inSaga, false);
  q.i = MAUJ_AT; assert.equal(q.step.title[0], 'The khet speaks');
  await play(q); const help = q.step; assert.equal(help.title[0], 'Hands for the pind'); q.begin();
  q.update(); assert.equal(g.save.saga, 4, 'no jobs yet, no progress');
  g.save.jobsDone = 3; g.save.sewa = { day: 5 }; q.update(); while (q.busy) await new Promise(r => setTimeout(r)); assert.equal(g.save.saga, 5);
});
test('branches: who backs you depends on the choices', async () => {
  const run = async (pension, loan, vatt, water, tractor) => {
    const g = game({ saga: at('Bibi’s pension') }), q = new Quests(g, MAUJ_AT);
    await play(q, pension); if (pension === 1) await play(q); await play(q); await play(q, loan); await play(q, vatt); await play(q, water); await play(q, tractor);
    assert.equal(q.step.title[0], 'The old khuh'); return g;
  };
  const good = await run(1, 2, 1, 1, 1), bad = await run(2, 3, 3, 2, 3);
  assert.deepEqual(good.save.sp.backers.sort(), ['chacha', 'gurmeet', 'jagtar', 'tail', 'women']); assert.deepEqual(good.save.sp.against, ['head']);
  assert.deepEqual(bad.save.sp.backers.sort(), ['head', 'jagtar', 'yaar']); assert.deepEqual(bad.save.sp.against.sort(), ['chacha', 'gurmeet', 'tail']);
  assert.ok(good.save.trust > bad.save.trust);
  assert.ok(S.tally(good.save.sp, good.save.trust).you > S.tally(bad.save.sp, bad.save.trust).you);
});
test('a choice you cannot afford or are not trusted for is disabled, and "not now" keeps the step', async () => {
  const g = game({ saga: at('Masterji’s school'), money: 100, trust: 20 }), q = new Quests(g, MAUJ_AT);
  await assert.rejects(play(q, 2)); await new Promise(r => setTimeout(r, 5)); q.busy = false;   // Bibi's son only after helping Bibi
  await play(q, 0); assert.equal(q.step.title[0], 'Masterji’s school');
  S.back(g.save.sp, 'women'); await play(q, 2); assert.equal(q.step.title[0], 'Lights in the gali'); assert.ok(g.save.sp.built.includes('benches'));
});
test('campaign and election: the elders wait for trust, then the count decides; losing leads back to a new election', async () => {
  const g = game({ saga: at('The elders ask'), trust: 30 }), q = new Quests(g, MAUJ_AT); S.state(g.save);
  await play(q); assert.equal(q.step.title[0], 'The elders ask', 'not trusted enough yet');
  g.save.trust = 45; await play(q, 2); assert.equal(q.step.title[0], 'The elders ask', 'not yet');
  await play(q, 1); await play(q); await play(q);
  for (let i = 0; i < 5; i++) await play(q, 1);   // the worse answer at every door
  await play(q, 1); assert.equal(g.save.sp.promise, 'tubewell');
  assert.equal(q.step.title[0], 'The night before', 'sleep needed'); await play(q); assert.equal(g.save.day, 6);
  Object.assign(g.save.sp, { backers: [], against: ['a', 'b', 'c', 'd'] }); g.save.trust = 0;
  await play(q); assert.equal(g.save.sp.won, 0); assert.equal(g.save.sp.lost, 1); assert.equal(q.step.title[0], 'After the count');
  await play(q, 1); assert.equal(q.step.title[0], 'Serve and wait'); assert.equal(S.standAt(g.save.sp), 55);
  q.update(); assert.equal(q.step.title[0], 'Serve and wait');
  g.save.trust = 55; q.update(); while (q.busy) await new Promise(r => setTimeout(r)); assert.equal(q.step.title[0], 'The elders ask'); assert.equal(g.save.sp.doors, 0);
  assert.equal(g.save.sp.promise, null);
});
test('winning: jaago, jashan, then endless requests and panchayat sittings that fund projects', async () => {
  const g = game({ saga: at('Election day'), trust: 90 }), q = new Quests(g, MAUJ_AT); Object.assign(S.state(g.save), { backers: ['a', 'b', 'c', 'd', 'e'], promise: 'tubewell' });
  await play(q); assert.equal(g.save.sp.won, 1); assert.equal(q.step.title[0], 'Jaago for the win');
  q.update(); while (q.busy) await new Promise(r => setTimeout(r)); await play(q); await play(q); await play(q);
  assert.equal(q.step.title[0], 'Someone needs the sarpanch'); assert.equal(g.save.sp.fund, 20000);
  const high = g.save.sp.high;
  for (let round = 0; round < 6; round++) {
    q.begin(); await play(q, 0); assert.equal(q.step.title[0], 'Panchayat sitting');
    q.update(); assert.equal(q.step.title[0], 'Panchayat sitting', 'waits for the day');
    g.save.day = g.save.sp.next; g.player.pos = { x: 0, z: 0 };
    answers = [0, 0, round === 0 ? '' : cs => cs.find(c => !c[2])[1]];   // first a saved fund, then the first affordable project
    q.update(); while (q.busy) await new Promise(r => setTimeout(r));
    assert.deepEqual(answers, [], `round ${round}`); assert.equal(q.step.title[0], 'Someone needs the sarpanch', 'loops back');
  }
  assert.equal(g.save.sp.cases, 6); assert.ok(g.save.sp.built.length >= 1); assert.equal(g.save.sp.high, high, 'loops do not move progress');
  assert.ok(g.save.sp.asked, 'the empty promise came back');
});
test('cases: the promise case once, then no case repeats within two sittings; projects cost the fund', () => {
  const sp = { ...S.fresh(), promise: 'tubewell' }, r = (() => { let i = 0; return () => (i++ * 0.37) % 1; })();
  const first = S.pickCases(sp, r); assert.equal(first[0].id, 'promise'); assert.equal(first.length, 2);
  let last = first.map(c => c.id); for (let i = 0; i < 20; i++) { const now = S.pickCases(sp, r).map(c => c.id); assert.ok(!now.includes('promise')); assert.ok(!now.some(id => last.includes(id)), `${now} after ${last}`); last = now; }
  sp.fund = 20000; assert.equal(S.build(sp, 'drain'), false); assert.equal(S.build(sp, 'lamps'), true); assert.equal(sp.fund, 2000); assert.equal(S.build(sp, 'lamps'), false);
  assert.ok(!S.openProjects(sp).some(p => p.id === 'lamps'));
  const e = S.apply(sp, { fund: -99999, trust: 3, money: -10, back: 'x', doors: 2, sweets: 1 }); assert.deepEqual(e, { trust: 3, money: -10 }); assert.equal(sp.fund, 0); assert.deepEqual([sp.backers, sp.doors, sp.sweets], [['x'], 2, 1]);
});
