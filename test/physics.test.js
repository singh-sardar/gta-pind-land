import test from 'node:test';
import assert from 'node:assert/strict';
import { addBox, addCircle, remove, collide, floorAt, movers } from '../src/physics.js';
test('un muro ruotato ferma chi arriva da ogni lato e lascia passare di fianco', () => {
  const b = addBox(200, 200, 6, 0.4, 2, Math.PI / 4), n = [Math.sin(Math.PI / 4), Math.cos(Math.PI / 4)];
  for (const k of [-1, 1]) { const p = { x: 200 + n[0] * 0.1 * k, z: 200 + n[1] * 0.1 * k }; assert.ok(collide(p, 0.3)); assert.ok(Math.abs((p.x - 200) * n[0] + (p.z - 200) * n[1]) > 0.49); }
  assert.equal(collide({ x: 200 + n[0] * 2, z: 200 + n[1] * 2 }, 0.3), null);
  remove(b); assert.equal(collide({ x: 200, z: 200 }, 0.3), null);
});
test('camminando forte non si attraversa un muro sottile', () => {
  const b = addBox(150, 150, 10, 0.25, 2), p = { x: 150, z: 148 };
  for (let i = 0; i < 200; i++) { p.z += 4.7 / 60; collide(p, 0.32); }
  assert.ok(p.z < 150); remove(b);
});
test('gradini, cerchi e corpi mobili', () => {
  addBox(120, 120, 2, 2, 0.3); assert.equal(floorAt(120, 120, 0), 0.3); assert.equal(collide({ x: 120, z: 120 }, 0.3), null);
  const m = { x: 110, z: 110, r: 0.4, h: 1.7, ref: {} }; movers.add(m); const p = { x: 110.1, z: 110 }; assert.equal(collide(p, 0.3), m); assert.ok(p.x > 110.69); assert.equal(collide({ x: 110.1, z: 110 }, 0.3, 0, m.ref), null); movers.delete(m);
  const c = addCircle(100, 100, 0.5); assert.ok(collide({ x: 100.2, z: 100 }, 0.3)); remove(c);
});
