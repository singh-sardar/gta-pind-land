import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { float, vertexColor } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { meshesOf } from './assets.js';
import { sky } from './weather.js';

/*  Luci dei mezzi: una mesh sola per mezzo (un draw), geometria condivisa per modello, un solo materiale per tutti.
    - fari: copia del vetro 'headlight' del modello, gonfiata di 1 cm lungo la normale (bianco caldo; se guarda indietro è rosso);
    - fanali posteriori, fari delle bici e catarifrangenti: piccoli ovali messi sulla carrozzeria con un raggio (SPOTS).
    Si accendono da sole col buio (sky.uLamp, la stessa soglia dei lampioni): chi le possiede mette visible ogni fotogramma.
    Niente luci vere e niente materiali nuovi di notte: la mesh è nella scena al riscaldamento, accendere cambia solo visible. */
const HEAD = [1, 0.9, 0.72], TAIL = [1, 0.12, 0.05];
const mat = new MeshBasicNodeMaterial(); mat.colorNode = vertexColor().mul(float(0.35).add(sky.uLamp.mul(12)));   // sopra la soglia del bloom

/** Per modello: tail [x, y] (x specchiato, 0 = uno al centro) cercato da dietro, head [x, y] da davanti (solo chi non ha il vetro), misure [w, h]. */
export const SPOTS = {
  bus: { tail: [1.2, 1.0], s: [0.22, 0.14] }, truck: { tail: [1.2, 1.3], s: [0.22, 0.14] }, combine: { tail: [0.9, 1.2], s: [0.2, 0.12] },
  car: { tail: [0.66, 0.8] }, jeep: { tail: [0.76, 0.85] }, pickup: { tail: [0.78, 0.8] }, tempu: { tail: [0.62, 0.8] },
  sports: { tail: [0.74, 0.8] }, suv: { tail: [0.75, 0.9] }, van: { tail: [0.75, 1.0] }, delivery: { tail: [0.95, 1.0], s: [0.2, 0.12] },
  tractor: { tail: [0.66, 1.2], work: [0, 1.25] }, trolley: { tail: [0.85, 0.8], s: [0.12, 0.12] },
  motorcycle: { tail: [0, 0.8], s: [0.09, 0.06] }, scooter: { tail: [0, 0.75], s: [0.09, 0.06] }, superbike: { tail: [0, 0.75], s: [0.09, 0.05] },
  cycle: { tail: [0, 0.7], head: [0, 0.85], s: [0.06, 0.06] }, rikshaw: { tail: [0.32, 0.6], head: [0, 0.85], s: [0.07, 0.07] },
};
const BOTH = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), cache = new Map(), ray = new THREE.Raycaster(), o = new THREE.Vector3(), d = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion();

function paint(g, rgb) { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(rgb, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
/** Ovale sulla carrozzeria nel punto colpito da un raggio orizzontale (da dietro dir=1, da davanti dir=-1); null se non tocca niente. */
function oval(hits, box, x, y, dir, [w, h], rgb) {
  for (const dy of [0, 0.1, -0.1, 0.2, -0.2]) {
    ray.set(o.set(x, y + dy, dir > 0 ? box.min.z - 1 : box.max.z + 1), d.set(0, 0, dir)); const hit = ray.intersectObjects(hits, false)[0]; if (!hit?.face || Math.abs(hit.point.z - (dir > 0 ? box.min.z : box.max.z)) > 0.8) continue;   // troppo dentro: ha preso una ruota o il telaio
    const n = hit.face.normal.clone(); if (n.z * dir > 0) n.negate(); if (Math.abs(n.z) < 0.35) n.set(0, 0, -dir);   // su un fianco curvo guarda comunque fuori
    const g = new THREE.CircleGeometry(0.5, 12).scale(w, h, 1).applyQuaternion(q.setFromUnitVectors(Z, n)).translate(hit.point.x + n.x * 0.012, hit.point.y + n.y * 0.012, hit.point.z + n.z * 0.012).toNonIndexed();
    g.deleteAttribute('uv'); return paint(g, rgb);
  }
  return null;
}
function build(name) {
  const parts = meshesOf(name), hits = parts.map(p => new THREE.Mesh(p.geometry, BOTH)), box = new THREE.Box3(), out = [], S = SPOTS[name] ?? {}, size = S.s ?? [0.16, 0.09];
  for (const p of parts) { p.geometry.computeBoundingBox(); box.union(p.geometry.boundingBox); }
  for (const p of parts) if (p.material?.name === 'headlight' && p.geometry.attributes.normal) {
    const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone(), P = g.attributes.position, N = g.attributes.normal, c = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { P.setXYZ(i, P.getX(i) + N.getX(i) * 0.01, P.getY(i) + N.getY(i) * 0.01, P.getZ(i) + N.getZ(i) * 0.01); c.set(N.getZ(i) < -0.5 ? TAIL : HEAD, i * 3); }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); out.push(g);
  }
  const both = ([x, y], dir, s, rgb) => { for (const sx of x ? [x, -x] : [0]) { const g = oval(hits, box, sx, y, dir, s, rgb); if (g) out.push(g); } };
  if (S.tail) both(S.tail, 1, size, TAIL);
  if (S.head) both(S.head, -1, size, HEAD);
  if (S.work) both(S.work, 1, [0.14, 0.1], HEAD);   // faro da lavoro dietro, verso l'attrezzo
  for (const p of parts) p.geometry.dispose();
  return out.length ? mergeGeometries(out) : null;
}
/** Aggiunge a obj (stesso spazio di spawn(name)) le luci del modello; visibili finché il proprietario non decide. */
export function addLights(obj, name) {
  if (!cache.has(name)) cache.set(name, build(name));
  const geo = cache.get(name); if (!geo) return null;
  const m = new THREE.Mesh(geo, mat); m.name = 'lights'; m.castShadow = m.receiveShadow = false; m.raycast = () => {}; obj.add(m); return m;
}
/** Col buio i mezzi accesi hanno le luci: stessa soglia delle lampadine del villaggio (nightlights.js). */
export const lightsOn = () => sky.uLamp.value > 0.05;
