import { MeshPhysicalNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { Fn, dot, floor, fract, mix, vec2 } from 'three/tsl';

/** Hash 2D → [0,1) e value noise, condivisi da suolo, chioma e cielo. */
export const h21 = Fn(([q]) => { const p = fract(q.mul(vec2(123.34, 456.21))).toVar(); p.addAssign(dot(p, p.add(45.32))); return fract(p.x.mul(p.y)); }, { q: 'vec2', return: 'float' });
export const vnoise = Fn(([p]) => {
  const i = floor(p).toVar(), f = fract(p).toVar(); f.assign(f.mul(f).mul(f.mul(-2).add(3)));
  return mix(mix(h21(i), h21(i.add(vec2(1, 0))), f.x), mix(h21(i.add(vec2(0, 1))), h21(i.add(vec2(1, 1))), f.x), f.y);
}, { p: 'vec2', return: 'float' });

/** Copia un materiale PBR di three nella versione a nodi, per aggiungergli nodi TSL (WebGPURenderer ignora onBeforeCompile). */
export function toNode(m) {
  if (m.isNodeMaterial || !m.isMeshStandardMaterial) return m;
  const n = new (m.isMeshPhysicalMaterial ? MeshPhysicalNodeMaterial : MeshStandardNodeMaterial)().copy(m);
  n.name = m.name; return n;
}
