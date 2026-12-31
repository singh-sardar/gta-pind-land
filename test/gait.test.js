import test from 'node:test';
import assert from 'node:assert/strict';
import { gaitScale } from '../src/gait.js';

test('passo: timeScale = v / (velocità della clip · scala), così un piede fermo resta fermo', () => {
  assert.equal(gaitScale(1.386, 1.386), 1);                  // walk alla sua velocità
  assert.ok(Math.abs(gaitScale(1.05, 1.304, 0.95) - 1.05 / (1.304 * 0.95)) < 1e-12);   // walk_f, donna più bassa: passo più corto, gambe più svelte
  assert.ok(gaitScale(1, 1.386, 1.1) < gaitScale(1, 1.386, 0.9));   // chi è più alto fa meno passi
  assert.equal(gaitScale(0, 1.386), 0);
  assert.equal(gaitScale(1.2, 0), 1);                         // clip senza avanzamento (idle, carry): velocità normale
  // in un ciclo la clip avanza di speed·durata·scala metri: a timeScale k il corpo deve fare lo stesso tragitto
  const speed = 1.304, dur = 1.0667, scale = 0.93, v = 0.9, k = gaitScale(v, speed, scale);
  assert.ok(Math.abs(speed * dur * scale - v * dur / k) < 1e-9);
});
