import * as THREE from 'three';
import { IndirectStorageBufferAttribute, StorageBufferAttribute } from 'three/webgpu';
import { Fn, If, atomicAdd, atomicStore, dot, float, instanceIndex, int, length, normalLocal, positionLocal, positionPrevious, select, storage, transformNormal, uint, uniform, uniformArray, vec4 } from 'three/tsl';
import { toNode } from './tsl.js';

/* Culling sulla GPU (solo WebGPU): un compute shader prova ogni istanza contro i piani della camera,
   sceglie il livello di dettaglio per distanza con la stessa isteresi di pickLod (meshlets.js) e scrive
   le matrici visibili, compattate, nel tratto del buffer di ogni pool. I disegni sono indiretti: quante
   istanze disegnare lo scrive la GPU, la CPU non tocca più le matrici. Le ombre usano lo stesso insieme. */

const BAND = 0.1, NONE = 1e30;
// v[k] per k dinamico (0..3); oltre: `out`
const at = (v, k, out) => select(k.equal(0), v.x, select(k.equal(1), v.y, select(k.equal(2), v.z, select(k.equal(3), v.w, float(out)))));

/** Materiale che legge la matrice dell'istanza dal buffer storage (base + instanceIndex); il positionNode esistente (vento) lavora dopo. */
export function fromStorage(material, matrices, base) {
  const m = material.isNodeMaterial ? material.clone() : toNode(material), wind = m.positionNode;
  m.positionNode = Fn(() => {
    const w = matrices.element(base.add(instanceIndex)).toVar();
    positionPrevious.assign(w.mul(vec4(positionPrevious, 1)).xyz);   // alberi fermi: niente scie nel motion blur
    normalLocal.assign(transformNormal(normalLocal, w));
    positionLocal.assign(w.mul(vec4(positionLocal, 1)).xyz);
    return wind ?? positionLocal;
  })();
  return m;
}

/**
 * items: [{ matrix: Matrix4, center: Vector3, radius, max: [d0..d3], pools: [p0..p3] }] (pool -1 = nascosto, max mancanti = NONE)
 * poolSizes: capacità di ogni pool. Restituisce { matrices, base(p), indirect(geometry, p), done(), update(frustum, position) }.
 */
export function gpuCuller(renderer, items, poolSizes) {
  const n = items.length, np = poolSizes.length, bases = [], total = poolSizes.reduce((s, c) => (bases.push(s), s + c), 0);
  const W = new Float32Array(n * 16), B = new Float32Array(n * 4), D = new Float32Array(n * 4).fill(NONE), P = new Float32Array(n * 4).fill(-1);
  items.forEach((t, i) => {
    t.matrix.toArray(W, i * 16); B.set([t.center.x, t.center.y, t.center.z, t.radius], i * 4);
    t.max.forEach((d, l) => { D[i * 4 + l] = d; P[i * 4 + l] = t.pools[l]; });
  });
  const buf = (a, size) => new StorageBufferAttribute(a, size), Wa = buf(W, 16), Ba = buf(B, 4);
  const Ws = storage(Wa, 'mat4', n).toReadOnly(), Bs = storage(Ba, 'vec4', n).toReadOnly(), Ds = storage(buf(D, 4), 'vec4', n).toReadOnly(), Ps = storage(buf(P, 4), 'vec4', n).toReadOnly();
  const S = storage(buf(new Int32Array(n).fill(-1), 1), 'int', n), cntAttr = buf(new Uint32Array(np), 1), cnt = storage(cntAttr, 'uint', np).toAtomic(), cntRead = storage(cntAttr, 'uint', np).toReadOnly();
  const baseS = storage(buf(new Uint32Array(bases), 1), 'uint', np).toReadOnly();
  const outAttr = buf(new Float32Array(Math.max(total, 1) * 16), 16), matrices = storage(outAttr, 'mat4', Math.max(total, 1)).toReadOnly(), out = storage(outAttr, 'mat4', Math.max(total, 1));
  const planes = uniformArray([...Array(6)].map(() => new THREE.Vector4()), 'vec4'), cam = uniform(new THREE.Vector3());

  const reset = Fn(() => { If(instanceIndex.lessThan(np), () => { atomicStore(cnt.element(instanceIndex), uint(0)); }); })().compute(np);
  const cull = Fn(() => {
    const i = instanceIndex;
    If(i.lessThan(n), () => {
      const b = Bs.element(i).toVar(), c = b.xyz, inside = float(1).toVar();
      for (let k = 0; k < 6; k++) { const pl = planes.element(k); inside.assign(select(dot(pl.xyz, c).add(pl.w).lessThan(b.w.negate()), 0, inside)); }
      const d = length(c.xz.sub(cam.xz)).toVar(), mx = Ds.element(i).toVar();
      const lv = int(d.greaterThanEqual(mx.x)).add(int(d.greaterThanEqual(mx.y))).add(int(d.greaterThanEqual(mx.z))).add(int(d.greaterThanEqual(mx.w))).toVar();
      const prev = S.element(i).toVar();
      const lo = select(prev.greaterThan(0), at(mx, prev.sub(1), NONE).mul(1 - BAND), 0), hi = at(mx, prev, NONE).mul(1 + BAND);
      const L = select(prev.greaterThanEqual(0).and(prev.notEqual(lv)).and(d.greaterThanEqual(lo)).and(d.lessThan(hi)), prev, lv).toVar();
      S.element(i).assign(L);
      const pool = int(at(Ps.element(i), L, -1)).toVar();
      If(inside.greaterThan(0.5).and(pool.greaterThanEqual(0)), () => {
        const slot = atomicAdd(cnt.element(pool), uint(1)).toVar();
        out.element(baseS.element(pool).add(slot)).assign(Ws.element(i));
      });
    });
  })().compute(n, [64]);

  const parts = [], argsData = [];
  let args, argsS, partPool, writeArgs;
  return {
    matrices, bases, base: p => uniform(bases[p], 'uint'),
    /** Istanze che cambiano (campi): scrive matrice e sfera dello slot i; radius < 0 = vuoto. Poi flush(da, a). */
    W, B, flush(from, to) { if (to <= from) return; Wa.addUpdateRange(from * 16, (to - from) * 16); Ba.addUpdateRange(from * 4, (to - from) * 4); Wa.needsUpdate = Ba.needsUpdate = true; },
    /** Una geometria propria per ogni parte (condivide gli attributi), disegnata con gli argomenti scritti dalla GPU. */
    indirect(geometry, p) {
      const g = new THREE.BufferGeometry(); for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]);
      g.setIndex(geometry.index); parts.push({ g, p }); argsData.push(geometry.index.count, 0, 0, 0, 0);
      return g;
    },
    /** Da chiamare dopo aver creato tutte le parti. */
    done() {
      args = new IndirectStorageBufferAttribute(new Uint32Array(argsData), 1); argsS = storage(args, 'uint', argsData.length);
      partPool = storage(buf(new Uint32Array(parts.map(q => q.p)), 1), 'uint', parts.length).toReadOnly();
      parts.forEach((q, j) => q.g.setIndirect(args, j * 20));
      writeArgs = Fn(() => { If(instanceIndex.lessThan(parts.length), () => { argsS.element(instanceIndex.mul(5).add(1)).assign(cntRead.element(partPool.element(instanceIndex))); }); })().compute(parts.length);
    },
    update(frustum, position) {
      frustum.planes.forEach((p, k) => planes.array[k].set(p.normal.x, p.normal.y, p.normal.z, p.constant));
      cam.value.copy(position);
      renderer.compute([reset, cull, writeArgs]);
    },
  };
}
