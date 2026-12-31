import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { uniform, vec3 } from 'three/tsl';
import { bolt } from './sky.js';

/*  Fulmini del temporale: un nastro rivolto alla camera (HDR, il bloom lo fa brillare), sempre lontano dal pind
    (oltre 500 m: mai vicino a persone o animali), e una luce direzionale senza ombre che resta sempre nella scena
    a intensità 0 (il numero di luci non cambia mai: nessun materiale da ricompilare). Il 60% sono lampi tra le nubi. */
const MAX = 400;   // segmenti: 64 del canale principale + al massimo 3 rami da 32
const v = new THREE.Vector3(), w = new THREE.Vector3(), side = new THREE.Vector3();

export class Lightning {
  constructor(group) {
    const pos = new Float32Array(MAX * 12), idx = [];
    for (let i = 0; i < MAX; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.glow = uniform(0);
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    m.colorNode = vec3(0.75, 0.82, 1).mul(this.glow).mul(40);
    this.mesh = new THREE.Mesh(geo, m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 4; this.mesh.raycast = () => {};
    this.light = new THREE.DirectionalLight(0xc8d4ff, 0); this.light.castShadow = false;
    group.add(this.mesh, this.light, this.light.target);
    this.t = 9; this.pulses = []; this.dir = new THREE.Vector3(0, 1, 0); this.flash = 0;
  }
  /** Un fulmine a `dist` metri in direzione `az` (radianti, 0 = +x) dalla camera; ground: con il canale visibile. */
  strike(camera, az, dist, ground) {
    const c = camera.position, x = c.x + Math.cos(az) * dist, z = c.z + Math.sin(az) * dist, top = 520 + Math.random() * 280;
    this.dir.set(x - c.x, top * 0.6, z - c.z).normalize();
    this.t = 0; this.life = 0.2 + Math.random() * 0.15; this.ground = ground;
    this.pulses = [0, 0.06 + Math.random() * 0.04, 0.14 + Math.random() * 0.08].slice(0, 2 + (Math.random() < 0.5));   // 2-3 ritorni
    this.light.position.copy(this.dir).multiplyScalar(100).add(c); this.light.target.position.copy(c);
    this.mesh.visible = ground;
    if (!ground) return;
    const seg = bolt([x + (Math.random() - 0.5) * 300, top, z + (Math.random() - 0.5) * 300], [x, 0, z], Math.random, 6, dist * 0.0035);
    const p = this.mesh.geometry.attributes.position, a = p.array, n = Math.min(seg.length, MAX);
    for (let i = 0; i < n; i++) {
      const [ax, ay, az2, bx, by, bz, wd] = seg[i];
      v.set(bx - ax, by - ay, bz - az2); w.set((ax + bx) / 2 - c.x, (ay + by) / 2 - c.y, (az2 + bz) / 2 - c.z);
      side.crossVectors(v, w).normalize().multiplyScalar(wd);   // largo verso la camera, sottile nel senso della scarica
      a.set([ax - side.x, ay - side.y, az2 - side.z, ax + side.x, ay + side.y, az2 + side.z, bx - side.x, by - side.y, bz - side.z, bx + side.x, by + side.y, bz + side.z], i * 12);
    }
    p.needsUpdate = true; this.mesh.geometry.setDrawRange(0, n * 6);
  }
  update(dt) {
    this.t += dt; let f = 0;
    for (const p of this.pulses) if (this.t > p) f += Math.exp(-(this.t - p) * 22);
    this.flash = Math.min(1, f) * (this.ground ? 1 : 0.55);
    this.light.intensity = this.flash * 4.5;
    this.glow.value = this.t < this.life ? Math.min(1, f + 0.15) : 0; this.mesh.visible = this.ground && this.t < this.life;
    return this.flash;
  }
}
