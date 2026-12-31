import test from 'node:test';
import assert from 'node:assert/strict';
import { Farm, FIELD, YIELD_Q, Wear, trample, soil, sink } from '../src/farm.js';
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
