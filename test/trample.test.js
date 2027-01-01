import test from 'node:test';
import assert from 'node:assert/strict';
import { Farm, FIELD, YIELD_Q, Wear, trample, soil, sink, PRESS, press, complainOnce } from '../src/farm.js';
const cx = FIELD.x + 10.5, cz = FIELD.z + 10.5;

test('le ruote schiacciano solo il seminato non mietuto e abbassano la resa', () => {
  const f = new Farm();
  assert.equal(trample(f, cx, cz, 0.3), 0);                     // niente semina, niente danno
  f.fillAll('till'); f.fillAll('sow'); f.fillAll('water');
  assert.equal(trample(f, cx, cz, 0.3), 1);                     // almeno la cella sotto la ruota
  assert.equal(trample(f, cx, cz, 0.3), 0);                     // non si conta due volte
  const n = 1 + trample(f, cx + 5, cz, 3);                       // un passaggio largo: ~30 celle
  assert.equal(f.harvest(), Math.round((1 - n * 0.6 / (FIELD.w * FIELD.h)) * YIELD_Q * 10) / 10);
  assert.ok(f.harvest() < YIELD_Q);
  assert.equal(new Farm([...f.cells], [...f.flat]).harvest(), f.harvest());   // salva e ricarica
  f.fillAll('cut'); assert.equal(trample(f, cx + 3, cz, 1), 0);
});
test('Wear: segna, ricresce e si dimentica', () => {
  const w = new Wear();
  assert.ok(w.mark(3.1, 4.1, 0.1, 0.3)); assert.equal(w.at(3.1, 4.1), 0.3); assert.equal(w.at(5, 5), 0);
  w.mark(3.1, 4.1, 0.1, 1); assert.equal(w.at(3.1, 4.1), 1); assert.equal(w.mark(3.1, 4.1, 0.1, 1), false);
  w.mark(-7.3, -2.2, 0.6, 1); assert.ok(w.m.size > 3);
  w.regrow(0.5); assert.equal(w.at(3.1, 4.1), 0.5); w.regrow(0.6); assert.equal(w.m.size, 0);
});
test('attrito: strada asciutta piena presa, fango bagnato poca presa e lento', () => {
  const road = soil(0, 0), tilth = soil(1, 0), mud = soil(1, 1), wetRoad = soil(0, 1);
  assert.deepEqual([road.grip, road.drag, road.wander, road.mud], [1, 1, 0, 0]);
  assert.ok(tilth.drag < 0.7 && tilth.wander > 0 && tilth.mud === 0);
  assert.ok(mud.grip < 0.3 && mud.drag < 0.3 && mud.mud === 1 && wetRoad.grip > 0.6);
});
test('fasna: nel fango si pianta, solo dondolando avanti e indietro esce', () => {
  const s = { depth: 0, stuck: false, last: 0 };
  for (let i = 0; i < 300 && !s.stuck; i++) sink(s, 1, 1, 0.5, 1 / 30);
  assert.ok(s.stuck);
  for (let i = 0; i < 60; i++) sink(s, 1, 1, 0, 1 / 30);        // solo gas: resta fermo
  assert.ok(s.stuck);
  for (let i = 0; i < 6 && s.stuck; i++) sink(s, 1, i % 2 ? 1 : -1, 0, 1 / 30);
  assert.equal(s.stuck, false);
  const dry = { depth: 0, stuck: false, last: 0 };
  for (let i = 0; i < 600; i++) sink(dry, 0.2, 1, 0.5, 1 / 30);
  assert.equal(dry.stuck, false);
});
test('Wear: il coltivatore cancella i solchi delle ruote (celle da 25 cm, coordinate negative)', () => {
  const w = new Wear(0.25); w.mark(-3.1, 2, 0.3, 0.5); const v = w.version;
  assert.ok(w.at(-3.1, 2) > 0);
  assert.ok(w.erase(-3.1, 2, 0.6) && w.version > v && w.at(-3.1, 2) === 0);
  assert.equal(w.erase(-3.1, 2, 0.6), false);
});
test('chi schiaccia la fasal: camion largo e pesante, bici sottile, a piedi quasi niente', () => {
  const [tr, ta] = press('truck'), [cr, ca] = press('cycle'), [, wa] = PRESS.walk, [, ra] = PRESS.run;
  assert.ok(tr > cr * 4 && ta === 1 && ca < 0.5);               // one pass of a truck flattens, a cycle only bends
  assert.ok(wa < ra && ra < 0.3 && PRESS.cow[1] < 0.3 && PRESS.horse[1] >= 0.3);   // feet and cattle never reach a complaint, a ridden horse does
  assert.deepEqual(press('ganna'), PRESS.tractor); assert.deepEqual(press('unknown'), PRESS.car);
  for (const k of ['car', 'jeep', 'suv', 'bus', 'motorcycle', 'rikshaw', 'goat', 'buffalo']) assert.ok(PRESS[k][0] > 0 && PRESS[k][1] > 0 && PRESS[k][1] <= 1);
  const w = new Wear(); w.mark(1, 1, 0.1, 1); w.mark(4, 4, 0.1, 0.5);
  w.regrow(0.6, 1); assert.equal(w.at(1, 1), 1); assert.equal(w.at(4, 4), 0);   // flattened stays down till the season ends, a light path stands back up
  const v = w.version; w.regrow(0.6, 1); assert.equal(w.version, v);            // nothing changed: no vegetation rebuild
});
test('lamentela: una volta per campo al giorno', () => {
  const log = new Map(), a = {}, b = {};
  assert.equal(complainOnce(log, a, 3), true); assert.equal(complainOnce(log, a, 3), false);
  assert.equal(complainOnce(log, b, 3), true); assert.equal(complainOnce(log, a, 4), true);
});
