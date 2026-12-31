import test from 'node:test';
import assert from 'node:assert/strict';
import { looseness, sway, cottonKind, bounce, BOUNCE, MAX } from '../src/cloth.js';
test('la stoffa è ferma sopra il bacino e libera all’orlo', () => {
  assert.equal(looseness(1.2, 1, 0.5), 0); assert.equal(looseness(0.5, 1, 0.5), 1); assert.equal(looseness(0.2, 1, 0.5), 1);
  assert.ok(Math.abs(looseness(0.75, 1, 0.5) - 0.25) < 1e-9);
});
test('il vento spinge l’orlo sottovento e si ferma, senza superare il limite', () => {
  const s = { x: 0, z: 0, vx: 0, vz: 0 }; for (let i = 0; i < 600; i++) sway(s, 0, 0, 4, 0, 1 / 60);
  assert.ok(s.x > 0.05 && s.x <= MAX && Math.abs(s.z) < 1e-6 && Math.abs(s.vx) < 1e-3);
  for (let i = 0; i < 600; i++) sway(s, 0, 0, 40, 0, 0.07); assert.ok(Math.hypot(s.x, s.z) <= MAX + 1e-9);
});
test('partendo di scatto l’orlo resta indietro, poi torna a posto', () => {
  const s = { x: 0, z: 0, vx: 0, vz: 0 }; let min = 0;
  for (let i = 0; i < 20; i++) { sway(s, 0, 6, 0, 0, 1 / 60); min = Math.min(min, s.z); }
  assert.ok(min < -0.03);
  for (let i = 0; i < 400; i++) sway(s, 0, 0, 0, 0, 1 / 60); assert.ok(Math.abs(s.z) < 0.005);
});
test('il cotone degli abitanti: pantaloni fermi, kurta all’orlo, chunni dalle spalle', () => {
  const hip = 0.85, neck = 1.4;
  assert.equal(cottonKind(0.04, 0.83, hip, neck), null);            // pajama
  assert.equal(cottonKind(0.94, 1.52, hip + 0.1, neck), null);      // vest sopra il bacino
  assert.equal(cottonKind(0.29, 1.37, hip, neck)[1], 'hem');        // kameez
  assert.equal(cottonKind(0.61, 1.60, hip, neck)[1], 'shawl');      // chunni sulla testa
});
test('a ogni passo l’orlo sobbalza al contrario del bacino e si ferma, entro il limite', () => {
  const s = { y: 0, vy: 0 }; for (let i = 0; i < 6; i++) bounce(s, 20, 1 / 60); assert.ok(s.y < -0.002);
  for (let i = 0; i < 300; i++) bounce(s, 0, 1 / 60); assert.ok(Math.abs(s.y) < 1e-3);
  for (let i = 0; i < 100; i++) bounce(s, 1e4, 0.05); assert.ok(Math.abs(s.y) <= BOUNCE);
  const f = { x: 0, z: 0, vx: 0, vz: 0 }, b = { x: 0, z: 0, vx: 0, vz: 0 }; for (let i = 0; i < 300; i++) { sway(f, 0, 0, 4, 0, 1 / 60); sway(b, 0, 0, 4, 0, 1 / 60, 35); }
  assert.ok(b.x < f.x && b.x > 0);   // il lembo dietro, più rigido, si sposta meno
});
