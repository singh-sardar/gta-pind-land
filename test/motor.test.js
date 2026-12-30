import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { dry } from '../src/cloth.js';
import { reach } from '../src/motor.js';

test('i vestiti bagnati asciugano in pochi minuti di gioco al sole, più piano di notte, e la pioggia li bagna', () => {
  const minutes = (sun, wind) => { let w = 1, n = 0; while (w > 0 && n < 3600) { w = dry(w, 1, sun, wind, 0); n++; } return n / 60; };
  const day = minutes(1, 0.3), night = minutes(0, 0.1);
  assert.ok(day >= 2 && day <= 6, `sole: ${day}`); assert.ok(night > day * 1.8);
  assert.ok(dry(0.2, 10, 1, 0.3, 0.8) > 0.2); assert.equal(dry(0.99, 60, 1, 0, 1), 1); assert.equal(dry(0.01, 60, 1, 2, 0), 0);
});

test('IK a due ossa: la mano arriva sul bersaglio raggiungibile', () => {
  const root = new THREE.Object3D(), up = new THREE.Bone(), lo = new THREE.Bone(), hand = new THREE.Bone();
  root.add(up); up.add(lo); lo.add(hand); up.position.set(0, 1.4, 0); lo.position.set(0, -0.3, 0); hand.position.set(0, -0.28, 0); root.updateMatrixWorld(true);
  const target = new THREE.Vector3(0.25, 1.5, 0.3);
  reach(up, lo, hand, target, new THREE.Vector3(0, 0.5, -1));
  assert.ok(hand.getWorldPosition(new THREE.Vector3()).distanceTo(target) < 0.01);
});
