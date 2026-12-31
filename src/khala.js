import * as THREE from 'three';
import { KH, WET } from './farm.js';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { abs, attribute, cameraViewMatrix, fract, length, materialColor, min, mix, normalize, positionWorld, smoothstep, texture, vec3, vec4 } from 'three/tsl';
import { sky } from './weather.js';

/* Vista della khala: un heightfield di terra (battan, nakke, khala scavate) con lo stesso materiale del suolo,
   e sopra una superficie d'acqua che segue profondità e flusso della simulazione (flow map a due fasi, fresnel dal PBR). */
const NX = KH.w + 2, NZ = KH.h + 2;   // un vertice al centro di ogni cella, più il bordo a quota 0

function grid() {
  const pos = new Float32Array(NX * NZ * 3), idx = [];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const v = (j * NX + i) * 3, c = (n, m) => n === 0 ? 0 : n === m - 1 ? (m - 2) * KH.s : (n - 0.5) * KH.s;
    pos[v] = KH.x + c(i, NX); pos[v + 2] = KH.z + c(j, NZ);
    if (i < NX - 1 && j < NZ - 1) { const a = j * NX + i, b = a + NX; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  g.boundingBox = new THREE.Box3(new THREE.Vector3(KH.x, -0.1, KH.z), new THREE.Vector3(KH.x + KH.w * KH.s, 0.6, KH.z + KH.h * KH.s)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}
function ripples() {   // normali d'acqua procedurali, ripetibili
  const s = 128, d = new Uint8Array(s * s * 4), H = (x, y) => { let v = 0; for (const [a, b, c] of [[1, 2, 0], [3, -1, 1], [-2, 5, 2], [7, 3, 4], [-5, -8, 1]]) v += Math.sin((x * a + y * b) / s * 2 * Math.PI + c) / Math.hypot(a, b); return v; };
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const n = new THREE.Vector3(H(x - 1, y) - H(x + 1, y), H(x, y - 1) - H(x, y + 1), 0.15).normalize(), k = (y * s + x) * 4; d[k] = n.x * 127 + 128; d[k + 1] = n.y * 127 + 128; d[k + 2] = n.z * 127 + 128; d[k + 3] = 255; }
  const t = new THREE.DataTexture(d, s, s); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export function createKhala(scene, groundMat, sim) {
  // Terra: stesso shader del suolo (coordinate di mondo, quindi senza cuciture); polygonOffset vince dove coincide col piano.
  const earthMat = groundMat.clone(); earthMat.polygonOffset = true; earthMat.polygonOffsetFactor = earthMat.polygonOffsetUnits = -2;
  const earth = new THREE.Mesh(grid(), earthMat); earth.receiveShadow = true;
  const wg = grid(), n = NX * NZ, flow = new THREE.BufferAttribute(new Float32Array(n * 2), 2), depth = new THREE.BufferAttribute(new Float32Array(n), 1);
  wg.setAttribute('aFlow', flow); wg.setAttribute('aDepth', depth);
  const tR = ripples(), T = sky.uTime, vFlow = attribute('aFlow', 'vec2'), vDepth = attribute('aDepth', 'float'), pw = positionWorld;
  const waterMat = new MeshStandardNodeMaterial({ color: 0x5e4c31, roughness: 0.06, metalness: 0, transparent: true, envMapIntensity: 1.2 });
  const dp = smoothstep(0, 0.06, vDepth);
  waterMat.colorNode = vec4(mix(materialColor.rgb.mul(1.25), materialColor.rgb.mul(0.72), dp), dp.mul(0.45).add(0.32));   // basso: si vede la terra; fondo: acqua torbida
  // flow map a due fasi (Vlachos 2010): le increspature scorrono col flusso senza stirarsi
  const p0 = fract(T.mul(0.45)), p1 = fract(T.mul(0.45).add(0.5)), wt = abs(p0.mul(2).sub(1)), uvw = pw.xz.mul(1.6), fl = vFlow.mul(0.9);
  const n0 = texture(tR, uvw.sub(fl.mul(p0))).xyz.mul(2).sub(1), n1 = texture(tR, uvw.mul(1.3).sub(fl.mul(p1)).add(0.37)).xyz.mul(2).sub(1), n2 = texture(tR, pw.zx.mul(0.23).add(T.mul(0.02))).xyz.mul(2).sub(1);
  const rn = mix(n0.xy, n1.xy, wt).mul(min(length(vFlow), 1).mul(0.35).add(0.08)).add(n2.xy.mul(sky.uWet.mul(0.3).add(0.04)));
  waterMat.normalNode = cameraViewMatrix.mul(vec4(normalize(vec3(rn.x, 1, rn.y)), 0)).xyz;
  for (let v = 0; v < n; v++) wg.attributes.position.setY(v, -0.05);   // il bordo resta sotto terra
  const water = new THREE.Mesh(wg, waterMat); water.renderOrder = 1; water.visible = false;
  scene.add(earth, water);

  const ep = earth.geometry.attributes.position, wp = wg.attributes.position, { b, d, f, solid } = sim, w = KH.w;
  const vtx = (i, j) => j * NX + i;   // vertice della cella (i-1, j-1)
  return {
    earth, water,
    /** Ridisegna: terra solo se la kahi o una batt rotta l'ha cambiata, acqua quando c'è. */
    update() {
      if (sim.edited) {
        sim.edited = false;
        for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { const k = (j - 1) * w + i - 1; ep.setY(vtx(i, j), solid[k] && j > 3 ? 0 : b[k]); }   // fuori dal campo resta il piano del suolo
        ep.needsUpdate = true; earth.geometry.computeVertexNormals();
      }
      water.visible = sim.volume() > 0.01;
      if (!water.visible) return;
      for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) {
        const k = (j - 1) * w + i - 1, v = vtx(i, j), h = d[k], wet = h > WET * 0.3;
        wp.setY(v, wet ? b[k] + h + 0.004 : b[k] - 0.03); depth.setX(v, h);
        if (!wet) { flow.setXY(v, 0, 0); continue; }
        const q = k * 4, A = KH.s * Math.max(h, 0.02);   // portata netta / sezione = velocità (m/s)
        const vx = (f[q] - f[q + 1] + (k % w ? f[q - 4] : 0) - (k % w < w - 1 ? f[q + 5] : 0)) / 2 / A;
        const vz = (f[q + 2] - f[q + 3] + (k >= w ? f[q - w * 4 + 2] : 0) - (k + w < b.length ? f[q + w * 4 + 3] : 0)) / 2 / A;
        const l = Math.hypot(vx, vz), c = l > 1.2 ? 1.2 / l : 1; flow.setXY(v, vx * c, vz * c);
      }
      wp.needsUpdate = flow.needsUpdate = depth.needsUpdate = true;
    },
  };
}
