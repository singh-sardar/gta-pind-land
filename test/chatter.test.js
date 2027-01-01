import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENES, chat, persona, pool } from '../src/chatter.js';

const TYPES = ['kisaan', 'munda', 'kudi', 'chachi', 'sevadar', 'arhtiya', 'yaar', 'bebe', 'bapu', 'taya', 'chacha', 'bibi', 'ustad', 'nihang'];
const GUR = /[\u0A00-\u0A7F]/, LATIN = /[A-Za-z{|}]/;
const text = (l, id) => { assert.equal(l.length, 3, id); assert.ok(l.every(x => x.trim()), id); assert.match(l[2], GUR, id); assert.doesNotMatch(l[2].replace(/\{([^|}]*)\|([^}]*)\}/g, '$1$2'), LATIN, id); assert.doesNotMatch(l[0] + l[1], GUR, id); };

test('chiacchiere: ogni scena ha i tre testi, 2-5 battute e finali completi', () => {
  assert.ok(SCENES.length >= 90, `${SCENES.length}`);
  for (const s of SCENES) {
    const id = s.lines[0][1]; s.lines.forEach(l => text(l, id)); assert.ok([0, 2].includes(s.ends.length), id);
    for (const [c, ...end] of s.ends) { assert.equal(c.length, 2, id); assert.match(c[1], GUR, id); assert.doesNotMatch(c[0], GUR, id); assert.ok(end.length, id); end.forEach(l => text(l, id)); }
    const n = s.lines.length + Math.max(0, ...s.ends.map(e => e.length - 1)); assert.ok(n >= 2 && n <= 5, id); assert.equal(s.lines.length % 2, 1, id);
  }
  assert.equal(new Set(SCENES.map(s => s.lines[0][2])).size, SCENES.length);
});
test('chiacchiere: nessuna ripetizione finché il gruppo non è finito, memoria limitata e salvabile', () => {
  for (const type of TYPES) {
    let memory = {}; const who = { type }, n = pool(who).length, turn = () => { const i = (chat(who, {}, memory), memory.seen.at(-1)); memory = JSON.parse(JSON.stringify(memory)); return i; };
    const first = Array.from({ length: n }, turn); assert.equal(new Set(first).size, n, type); assert.notEqual(turn(), first.at(-1), type);
  }
  const memory = {}; for (let i = 0; i < 3000; i++) chat({ type: TYPES[i % TYPES.length] }, { hour: i % 24, season: i % 3, weather: ['clear', 'dhund', 'storm', 'andhi'][i % 4], trust: i % 50, money: i * 100, wed: 1, sewa: 1, gatka: 1, girl: i % 2 > 0 }, memory);
  assert.ok(memory.seen.length <= SCENES.length); assert.equal(new Set(memory.seen).size, memory.seen.length);
});
test('chiacchiere: tutti rispondono a ogni ora, uomo o donna, e ogni scelta ha un finale', () => {
  for (const type of TYPES) for (let hour = 0; hour < 24; hour++) for (const girl of [true, false]) for (const rnd of [() => 0, () => 0.999]) for (const ctx of [{}, { hour, girl }]) {
    const { lines, ends } = chat({ ...persona(hour, type) }, ctx, {}, rnd); assert.ok(lines.length);
    for (const l of [...lines, ...(ends ?? []).flat()]) { assert.equal(l.who.length, 2); assert.doesNotMatch(l.roman + l.en + l.gur, /[{}|]|undefined/); }
    assert.equal(!!lines.at(-1).choices, !!ends); for (const [, k] of lines.at(-1).choices ?? []) assert.ok(ends[k].length);
  }
});
test('chiacchiere: ogni scena è raggiungibile', () => {
  const base = { hour: 12, season: 2, weather: 'clear', money: 2e5, trust: 50, fields: 3, job: {}, sewa: 1, wed: 1, gatka: 1, girl: true, place: 'sath' }, hit = new Set();
  for (const type of TYPES) for (const hour of [2, 6, 12]) for (const season of [0, 1, 2]) for (const weather of ['clear', 'dhund', 'storm', 'breeze']) for (const x of [{}, { girl: false, trust: 0, money: 0 }, { sp: { backers: [1, 2, 3] } }, { sp: { won: 1 } }, { sp: { lost: 1 } }]) pool({ type }, { ...base, hour, season, weather, ...x }).forEach(i => hit.add(i));
  assert.deepEqual(SCENES.filter((_, i) => !hit.has(i)).map(s => s.lines[0][1]), []);
});
test('chiacchiere: nome e carattere restano gli stessi e i nomi non si ripetono', () => {
  assert.deepEqual(persona(5, 'munda'), persona(5, 'munda')); assert.equal(new Set(Array.from({ length: 24 }, (_, i) => persona(i, 'kudi').name[0])).size, 24);
});
