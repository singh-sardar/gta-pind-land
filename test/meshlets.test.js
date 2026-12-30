import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { cluster, pickLod, frustumOf, inView, splitGrid, thinCards } from '../src/meshlets.js';

test('i gruppi contengono tutti gli oggetti e la loro sfera li copre', () => {
  const items = Array.from({ length: 500 }, (_, i) => ({ x: Math.sin(i * 12.9) * 300, z: Math.cos(i * 7.3) * 300 }));
  const ks = cluster(items, 32);
  assert.equal(ks.reduce((n, k) => n + k.items.length, 0), items.length);
  for (const k of ks) for (const t of k.items) assert.ok(Math.hypot(t.x - k.x, t.z - k.z) <= k.r + 1e-9);
});

test('dettaglio per distanza con isteresi', () => {
  const max = [40, 160];
  assert.equal(pickLod(10, max), 0); assert.equal(pickLod(100, max), 1); assert.equal(pickLod(500, max), 2);
  assert.equal(pickLod(42, max, 0), 0, 'appena oltre il confine resta vicino');
  assert.equal(pickLod(45, max, 0), 1, 'fuori dalla fascia cambia');
  assert.equal(pickLod(38, max, 1), 1, 'tornando indietro non sfarfalla');
  assert.equal(pickLod(170, max, 2), 2); assert.equal(pickLod(140, max, 2), 1);
  for (let d = 0, prev = -1, flips = 0; d < 300; d += 0.5) { const i = pickLod(d + Math.sin(d * 9) * 2, max, prev); if (prev >= 0 && i !== prev) flips++; prev = i; if (d === 299.5) assert.equal(flips, 2, 'un solo cambio per confine anche con rumore'); }
});

test('fuori vista si scarta, davanti no', () => {
  const cam = new THREE.PerspectiveCamera(60, 1.6, 0.1, 1000); cam.position.set(0, 2, 0); cam.lookAt(0, 2, 100); cam.updateMatrixWorld();
  const f = frustumOf(cam, new THREE.Frustum());
  assert.ok(inView(f, { x: 0, z: 80, r: 10 }, 0));
  assert.ok(!inView(f, { x: 0, z: -80, r: 10 }, 0));
  assert.ok(inView(f, { x: 0, z: -15, r: 4 }, 22), 'il margine tiene chi è appena dietro');
});

test('terreno a pezzi: stesse superfici, i pezzi piatti con 2 triangoli', () => {
  const geo = new THREE.PlaneGeometry(64, 64, 16, 16).rotateX(-Math.PI / 2), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getX(i) > 20 && p.getZ(i) > 20) p.setY(i, -1);
  const parts = splitGrid(geo, 16, 4), flat = parts.at(-1);
  assert.ok(parts.length > 1 && parts.length < 16);
  assert.equal(flat.index.count, (16 - parts.length + 1) * 6, 'i pezzi piatti: 2 triangoli ciascuno, tutti insieme');
  for (const g of parts.slice(0, -1)) assert.equal(g.index.count, 4 * 4 * 6, 'i pezzi con la buca restano fitti');
  const area = parts.reduce((a, g) => a + g.index.count / 6 * (g === flat ? 16 * 16 : 4 * 4), 0);
  assert.equal(area, 64 * 64, 'nessun buco e nessuna sovrapposizione');
  for (const g of parts) assert.equal(g.attributes.position, p, 'i vertici sono condivisi');
});

test('fogliame diradato: metà delle carte, stessa copertura', () => {
  const pos = [], uv = [], idx = [];
  for (let c = 0; c < 10; c++) { const n = pos.length / 3; pos.push(c, 0, 0, c + 1, 0, 0, c + 1, 1, 0, c, 1, 0); uv.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const t = thinCards(g, 2), p = t.attributes.position;
  assert.equal(t.index.count, 30); assert.equal(p.count, 20); assert.equal(t.attributes.uv.count, 20);
  assert.ok(Math.abs((p.getX(1) - p.getX(0)) * (p.getY(2) - p.getY(1)) - 2) < 1e-6, 'area doppia per carta');
  const solid = new THREE.SphereGeometry(1, 8, 6); assert.equal(thinCards(solid, 2), solid, 'non tocca chi non è fatto di carte');
});
