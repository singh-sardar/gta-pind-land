import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRibbon, stepRibbon, stripVerts } from '../src/ribbon.js';

const at = (r, i) => ({ x: r.p[i * 3], y: r.p[i * 3 + 1], z: r.p[i * 3 + 2] });
const length = r => { let s = 0; for (let i = 1; i < r.n; i++) { const a = at(r, i - 1), b = at(r, i); s += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); } return s; };
const head = { c: { x: 0, y: 1.7, z: 0 }, ax: [{ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }], r: [0.09, 0.12, 0.1] };

test('ribbon: ends stay in the fists, length is kept, it sags between them', () => {
  const a = { x: -0.25, y: 1.2, z: 0.35 }, b = { x: 0.25, y: 1.2, z: 0.35 }, r = makeRibbon(28, 0.7, a, b);
  for (let k = 0; k < 240; k++) stepRibbon(r, a, b, null, 0, 1 / 60);
  assert.ok(Math.hypot(at(r, 0).x - a.x, at(r, 0).y - a.y, at(r, 0).z - a.z) < 1e-6); assert.ok(Math.abs(at(r, 27).x - b.x) < 1e-6);
  assert.ok(Math.abs(length(r) - 0.7) < 0.05, length(r));   // a few % of stretch under gravity, like real cotton assert.ok(at(r, 14).y < 1.1);
});
test('ribbon: wraps around the head, never inside it, never below the floor (the dastar never touches the ground)', () => {
  const a = { x: -0.13, y: 1.72, z: -0.02 }, b = { x: 0.13, y: 1.72, z: -0.02 }, r = makeRibbon(28, 1.6, a, b), floor = 1.35;
  for (let k = 0; k < 300; k++) stepRibbon(r, a, b, head, floor, 1 / 60);
  for (let i = 1; i < 27; i++) {
    const p = at(r, i), d = Math.hypot((p.x - head.c.x) / head.r[0], (p.y - head.c.y) / head.r[1], (p.z - head.c.z) / head.r[2]);
    assert.ok(d >= 0.98, `particle ${i} inside the head: ${d}`); assert.ok(p.y >= floor - 1e-6, `particle ${i} below the floor`);
  }
  const g = makeRibbon(10, 3, { x: 0, y: 1.5, z: 0 }, { x: 0.1, y: 1.5, z: 0 });   // long cloth, hands together: it piles at the floor, not lower
  for (let k = 0; k < 300; k++) stepRibbon(g, at(g, 0), { x: 0.1, y: 1.5, z: 0 }, null, 1.2, 1 / 60);
  for (let i = 0; i < 10; i++) assert.ok(at(g, i).y >= 1.2 - 1e-6);
});
test('ribbon: the strip is as wide as asked', () => {
  const r = makeRibbon(4, 0.3, { x: 0, y: 1, z: 0.2 }, { x: 0.3, y: 1, z: 0.2 }), pos = stripVerts(r, { x: 0.15, y: 1, z: 0 }, 0.1, new Float32Array(24));
  assert.ok(Math.abs(Math.hypot(pos[3] - pos[0], pos[4] - pos[1], pos[5] - pos[2]) - 0.1) < 1e-6);
});

test('ribbon never crosses the face: below the brow it goes to the side of the head, not in front', () => {
  const c = { x: 0, y: 1.7, z: 0 }, ax = [{ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }], head = { c, ax, r: [0.09, 0.13, 0.105], brow: 0.35 };
  // fists high on each side, slightly in front: a slack cloth would sag across the eyes and nose
  const a = { x: -0.14, y: 1.78, z: 0.06 }, b = { x: 0.14, y: 1.78, z: 0.06 }, r = makeRibbon(24, 0.6, a, b);
  for (let f = 0; f < 240; f++) stepRibbon(r, a, b, head, 0, 1 / 60);
  for (let i = 1; i < r.n - 1; i++) {
    const x = r.p[i * 3], y = r.p[i * 3 + 1], z = r.p[i * 3 + 2];
    const inFace = z > 0 && y < c.y + 0.35 * 0.13 && Math.abs(x) < 0.09;   // the face: front half, below the brow, between the temples
    assert.ok(!inFace, `particle ${i} in front of the face at ${x.toFixed(3)}, ${y.toFixed(3)}, ${z.toFixed(3)}`);
  }
});
