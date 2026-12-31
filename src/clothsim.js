import * as THREE from 'three';
import { StorageBufferAttribute } from 'three/webgpu';
import { Fn, If, abs, cross, select, uv, faceDirection, float, instanceIndex, int, length, max, normalize, sin, storage, transformNormalToView, uniform, uniformArray, varying, vec3, vec4, vertexIndex } from 'three/tsl';
import { sky } from './weather.js';
import { MeshPhysicalNodeMaterial } from 'three/webgpu';
import { toNode } from './tsl.js';

/*  Stoffa libera sulla GPU (solo WebGPU), come l'esempio webgpu_compute_cloth di three: Verlet in un compute shader su
    un unico buffer per tutti i pezzi (griglie nx × ny), vincoli di Jacobi tra vicini (lati, diagonali, salto di due) e un
    vincolo lungo verso il punto fissato della stessa riga o colonna, così niente si allunga. I punti fissati seguono
    un oggetto (asta, filo, trattore). Passo fisso 1/60 s; pezzi lontani (> 30 m) o fuori vista restano fermi.
    In ?webgl non si costruisce: restano le versioni rigide dei modelli. */

const MAXP = 8, NEAR = 30, ITER = 8, STEP = 1 / 60;

export class ClothSim {
  constructor() { this.pieces = []; this.n = 0; this.acc = 0; this.ready = false; }
  /** p = { anchor: Object3D, nx, ny, rest(u, v) → [x, y, z] nello spazio di anchor, pinRow | pinCol, material, mask?(uv) }. */
  add(p) { if (this.pieces.length >= MAXP) return null; p.offset = this.n; this.n += p.nx * p.ny; this.pieces.push(p); return p; }

  build(scene) {
    const N = this.n, P = this.pieces; if (!N) return;
    const rest = new Float32Array(N * 4), meta = new Float32Array(N * 4), start = new Float32Array(N * 4), V = new THREE.Vector3();
    P.forEach((p, k) => {
      p.anchor.updateWorldMatrix(true, false);
      const at = (i, j) => new THREE.Vector3(...p.rest(i / (p.nx - 1), j / (p.ny - 1)));
      p.dx = at(0, 0).distanceTo(at(1, 0)); p.dy = at(0, 0).distanceTo(at(0, 1));
      for (let j = 0; j < p.ny; j++) for (let i = 0; i < p.nx; i++) {
        const q = (p.offset + j * p.nx + i) * 4, r = at(i, j), pin = p.pinRow === j || p.pinCol === i;
        rest.set([r.x, r.y, r.z, pin ? 1 : 0], q); meta.set([k, i, j, 0], q);
        V.copy(r).applyMatrix4(p.anchor.matrixWorld); start.set([V.x, V.y, V.z, 1], q);
      }
    });
    const buf = (a, type) => storage(new StorageBufferAttribute(a, 4), type, N);
    const pos = buf(start, 'vec4'); this.posAttr = pos.value; const prev = buf(start.slice(), 'vec4'), tmp = buf(start.slice(), 'vec4'), restB = buf(rest, 'vec4').toReadOnly(), metaB = buf(meta, 'vec4').toReadOnly();
    this.mats = P.map(() => new THREE.Matrix4()); this.par = P.map(p => new THREE.Vector4(p.nx, p.ny, p.offset, 0)); this.len = P.map(p => new THREE.Vector4(p.dx, p.dy, p.pinRow ?? -1, p.pinCol ?? -1));
    const uMat = uniformArray(this.mats), uPar = uniformArray(this.par), uLen = uniformArray(this.len), uDt = this.uDt = uniform(STEP), uWind = this.uWind = uniform(new THREE.Vector3(1, 0, 0)), uT = this.uT = uniform(0);

    // Verlet: gravità, vento con raffiche che corrono sulla stoffa, smorzamento; i punti fissati seguono l'ancora.
    this.integrate = Fn(() => {
      const m = metaB.element(instanceIndex), k = int(m.x), par = uPar.element(k);
      If(par.w.greaterThan(0.5), () => {
        const r = restB.element(instanceIndex), p = pos.element(instanceIndex), q = prev.element(instanceIndex);
        If(r.w.greaterThan(0.5), () => { const w = uMat.element(k).mul(vec4(r.xyz, 1)); p.assign(w); q.assign(w); }).Else(() => {
          const x = p.xyz.toVar(), g = sin(uT.mul(5.3).add(x.x.mul(1.7)).add(x.z.mul(1.3))).mul(0.5).add(sin(uT.mul(11.7).sub(x.y.mul(3.1)).add(m.y.mul(0.9))).mul(0.35)).add(1);
          const f = vec3(0, -9.8, 0).add(uWind.mul(g)), v = x.sub(q.xyz).mul(0.985);
          q.assign(vec4(x, 1)); p.assign(vec4(x.add(v).add(f.mul(uDt.mul(uDt))), 1));
        });
      });
    })().compute(N, [64]);

    // Jacobi: ogni punto si corregge verso le distanze a riposo dei vicini (metà correzione, i vicini fanno l'altra metà).
    const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]];
    const solve = (src, dst) => Fn(() => {
      const m = metaB.element(instanceIndex), k = int(m.x), par = uPar.element(k), L = uLen.element(k), p = src.element(instanceIndex).xyz;
      dst.element(instanceIndex).assign(vec4(p, 1));
      If(par.w.greaterThan(0.5).and(restB.element(instanceIndex).w.lessThan(0.5)), () => {
        const sum = vec3(0).toVar(), cnt = float(0).toVar(), i = int(m.y), j = int(m.z), nx = int(par.x), ny = int(par.y);
        for (const [di, dj] of NB) {
          const a = i.add(di), b = j.add(dj);
          If(a.greaterThanEqual(0).and(a.lessThan(nx)).and(b.greaterThanEqual(0)).and(b.lessThan(ny)), () => {
            const o = src.element(int(par.z).add(b.mul(nx)).add(a)).xyz, d = p.sub(o), l = max(length(d), 1e-6), want = vec3(L.x.mul(di), L.y.mul(dj), 0).length();
            const wt = Math.abs(di) + Math.abs(dj) > 1 && (di === 0 || dj === 0) ? 0.12 : 1;   // salto di due: solo un filo di rigidezza a flessione
            sum.addAssign(d.mul(want.sub(l).div(l)).mul(0.5 * wt)); cnt.addAssign(wt);
          });
        }
        const np = p.add(sum.div(max(cnt, 1)).mul(1.6)).toVar();   // sovrarilassamento: converge in meno passi
        // vincolo lungo: mai più lontano dal punto fissato della stessa colonna (o riga) della lunghezza di stoffa che li separa
        const pr = int(L.z), pc = int(L.w), useRow = pr.greaterThanEqual(0), ai = select(useRow, i, pc), bj = select(useRow, pr, j);
        const anchor = src.element(int(par.z).add(bj.mul(nx)).add(ai)).xyz, reach = select(useRow, float(j.sub(pr)).abs().mul(L.y), float(i.sub(pc)).abs().mul(L.x)), dd = np.sub(anchor), dl = length(dd);
        If(dl.greaterThan(reach), () => { np.assign(anchor.add(dd.mul(reach.div(dl)))); });
        dst.element(instanceIndex).assign(vec4(np, 1));
      });
    })().compute(N, [64]);
    this.passes = [this.integrate]; for (let k = 0; k < ITER; k++) this.passes.push(solve(pos, tmp), solve(tmp, pos));

    // Disegno: ogni pezzo legge le sue posizioni (già nel mondo) e calcola la normale dai vicini.
    for (const [k, p] of P.entries()) {
      const geo = new THREE.PlaneGeometry(1, 1, p.nx - 1, p.ny - 1), uv = geo.attributes.uv;
      for (let j = 0; j < p.ny; j++) for (let i = 0; i < p.nx; i++) uv.setXY(j * p.nx + i, i / (p.nx - 1), j / (p.ny - 1));   // stesso ordine del buffer
      const idx = []; for (let j = 0; j < p.ny - 1; j++) for (let i = 0; i < p.nx - 1; i++) { const a = j * p.nx + i; idx.push(a, a + 1, a + p.nx, a + 1, a + p.nx + 1, a + p.nx); }
      geo.setIndex(idx);
      const m = p.material, at = (di, dj) => { const v = int(vertexIndex), i = v.mod(p.nx), j = v.div(p.nx); return pos.element(int(p.offset).add(j.add(dj).clamp(0, p.ny - 1).mul(p.nx)).add(i.add(di).clamp(0, p.nx - 1))).xyz; };
      m.positionNode = at(0, 0);
      m.normalNode = transformNormalToView(normalize(varying(cross(at(1, 0).sub(at(-1, 0)), at(0, 1).sub(at(0, -1)))))).mul(faceDirection);
      if (p.mask) m.maskNode = p.mask;
      m.side = THREE.DoubleSide;
      const mesh = p.mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh);
      p.sphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(p.dx * p.nx, p.dy * p.ny) + 0.5); p.k = k;
    }
    this.ready = true;
  }

  /** Prima del gioco: compila i compute (e li fa girare un po', così la stoffa è già appesa quando si guarda). */
  async warm(renderer) {
    if (!this.ready) return;
    this.sync(null, true); for (let i = 0; i < 90; i++) renderer.compute(this.passes); await renderer.computeAsync?.(this.integrate);
  }

  sync(camera, all) {
    const F = this.frustum ??= new THREE.Frustum(), M = new THREE.Matrix4(); if (camera) F.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let any = false;
    for (const p of this.pieces) {
      p.anchor.updateWorldMatrix(true, false); this.mats[p.k].copy(p.anchor.matrixWorld); p.sphere.center.setFromMatrixPosition(p.anchor.matrixWorld);
      const on = all || (camera && p.sphere.center.distanceTo(camera.position) < NEAR && F.intersectsSphere(p.sphere) && p.anchor.visible !== false && p.mesh.visible);
      this.par[p.k].w = on ? 1 : 0; any ||= on;
    }
    return any;
  }

  update(renderer, dt, camera) {
    if (!this.ready) return;
    this.acc = Math.min(this.acc + dt, STEP * 2);
    if (this.acc < STEP || !this.sync(camera)) return;
    const w = sky.uWind.value; this.uWind.value.set(1, 0, 0.25).normalize().multiplyScalar(1.5 + 9 * w);   // il vento spinge verso +x, come l'erba e cloth.js
    for (; this.acc >= STEP; this.acc -= STEP) { this.uT.value += STEP; renderer.compute(this.passes); }
  }
}

const tri = () => abs(uv().y.sub(0.5)).lessThan(uv().x.oneMinus().mul(0.5));   // il triangolo della bandiera nel quadrato delle UV
const cotton = (color, name) => { const m = new MeshPhysicalNodeMaterial({ name, color, roughness: 0.85, sheen: 0.5, sheenRoughness: 0.7 }); m.sheenColor.setScalar(0.6); return m; };

/*  I pezzi del pind: il Nishan Sahib (la sua stoffa, con il khanda, prende il posto di quella rigida e resta sempre
    in alto, rispettosamente: si muove solo col vento), una bandierina kesri sul trattore, il filo dei panni in cortile.
    line = [a, b] punti del mondo per il filo (pali compresi). Restituisce null in WebGL o se non c'è niente. */
export function hangCloth(scene, renderer, { tractor, line }) {
  if (!renderer.backend?.isWebGPUBackend) return null;
  const sim = new ClothSim();
  let flag = null; scene.traverse(o => { if (!flag && o.isMesh && o.name === 'flag' && o.material?.name === 'flag_cloth') flag = o; });
  if (flag) {
    flag.geometry.boundingBox ?? flag.geometry.computeBoundingBox(); const b = flag.geometry.boundingBox, x0 = Math.max(0.05, b.min.x), W = b.max.x - x0, h = 2.0, top = b.max.y;
    const mat = toNode(flag.material.clone()); flag.visible = false;   // la rigida resta nel modello (WebGL)
    sim.add({ anchor: flag, nx: 24, ny: 12, pinCol: 0, rest: (u, v) => [x0 + u * W, top - h + v * h, 0], material: mat, mask: tri() });
    if (tractor) {   // bandierina su un'asta alla ruota posteriore sinistra
      const r = tractor.rotation.y; tractor.rotation.y = 0; tractor.updateMatrixWorld(true); const tb = new THREE.Box3().setFromObject(tractor); tractor.rotation.y = r; tractor.updateMatrixWorld(true);
      const lo = tb.min.clone().sub(tractor.position), hi = tb.max.clone().sub(tractor.position), base = new THREE.Vector3(hi.x - 0.18, hi.y * 0.55, lo.z + 0.45), len = hi.y * 0.45 + 0.55;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, len, 6).translate(0, len / 2, 0), new THREE.MeshStandardMaterial({ color: 0x8c8f93, metalness: 0.7, roughness: 0.4 }));
      pole.position.copy(base); pole.castShadow = true; tractor.add(pole);
      const tip = new THREE.Object3D(); tip.position.set(0, len - 0.02, 0); pole.add(tip);
      sim.add({ anchor: tip, nx: 10, ny: 7, pinCol: 0, rest: (u, v) => [0.012 + u * 0.46, (v - 1) * 0.3, 0], material: toNode(flag.material.clone()), mask: tri() });
    }
  }
  if (line) {   // filo dei panni: due pali di bambù, una corda, tre capi appesi
    const [a, b] = line, mid = a.clone().lerp(b, 0.5), L = a.distanceTo(b), H = 1.85, wood = new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 0.9 });
    const holder = new THREE.Object3D(); holder.position.set(mid.x, mid.y + H, mid.z); holder.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x); scene.add(holder);
    for (const p of [a, b]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, H + 0.1, 7).translate(0, (H + 0.1) / 2, 0), wood); post.position.copy(p); post.castShadow = true; scene.add(post); }
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, L, 4).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd8cfb8, roughness: 0.9 })); holder.add(rope);
    const at = x => { const o = new THREE.Object3D(); o.position.set(x, 0, 0); holder.add(o); return o; };
    sim.add({ anchor: at(-L * 0.36), nx: 12, ny: 14, pinRow: 13, rest: (u, v) => [(u - 0.5) * 0.72, (v - 1) * 0.95, 0], material: cotton(0xece4d2, 'cloth_washing_kurta') });
    sim.add({ anchor: at(0.02), nx: 9, ny: 23, pinRow: 11, rest: (u, v) => [(u - 0.5) * 0.5, -Math.abs(v - 0.5) * 1.5, v < 0.5 ? 0.012 : -0.012], material: cotton(0xc4517a, 'cloth_washing_chunni') });   // piegata sul filo
    sim.add({ anchor: at(L * 0.33), nx: 10, ny: 11, pinRow: 10, rest: (u, v) => [(u - 0.5) * 0.55, (v - 1) * 0.75, 0], material: cotton(0xd98a2b, 'cloth_washing_parna') });
  }
  sim.build(scene); return sim.ready ? sim : null;
}
