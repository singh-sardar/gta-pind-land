import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { color, float } from 'three/tsl';
import { sky } from './weather.js';
import { houses, poleLines, PLACES, DIM, toWorld } from './layout.js';

/*  Luci della sera: lampadine sulle facciate, sui pali e una fila di lampadine sul portico del gurdwara (emissive, un solo
    InstancedMesh), più due PointLight sempre nella scena che si spostano sulle lampadine più vicine alla telecamera.
    Il numero di luci non cambia mai (spente = intensità 0): se cambiasse, three ricompilerebbe ogni materiale illuminato. */
const WARM = new THREE.Color(1, 0.6, 0.28), POOL = 2;

/** Punti luce: [x, y, z, forza della PointLight]. Puro, testabile senza GPU. */
export function lampSpots() {
  const out = [];
  for (const h of houses) { const [w, d] = DIM[h.kind]; const p = toWorld(h, -w * 0.22, d / 2 + 0.14); out.push([p.x, 2.7, p.z, 1]); }   // sopra la porta, sul fronte verso il gali
  for (const line of poleLines) for (const [x, z] of line) if (Math.hypot(x, z) < 140) out.push([x + 0.2, 6.1, z, 1.6]);   // lampione sul palo, solo nell'abitato
  return out;
}
/** Lampadine del portico del gurdwara (solo emissive, la PointLight usa il centro). */
function gurdwaraString() {
  const g = PLACES.gurdwara, out = [];
  for (let x = -6.5; x <= 6.5; x += 0.33) for (const [y, z] of [[4.62, 5.08], [5.62, 2.5]]) { const p = toWorld(g, x, z); out.push([p.x, y, p.z]); }   // bordo del portico e del tetto della sala
  return out;
}

export function createNightLights(scene) {
  const spots = lampSpots(), string = gurdwaraString(), gp = toWorld(PLACES.gurdwara, 0, 6);
  spots.push([gp.x, 3.4, gp.z, 2.2]);
  const k = float(0.12).add(sky.uLamp.mul(7));
  const mat = new MeshBasicNodeMaterial(); mat.colorNode = color(WARM).mul(k);
  const n = spots.length + string.length, bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), mat, n), m = new THREE.Matrix4();
  spots.forEach(([x, y, z], i) => bulbs.setMatrixAt(i, m.makeScale(0.09, 0.13, 0.09).setPosition(x, y, z)));
  string.forEach(([x, y, z], i) => bulbs.setMatrixAt(spots.length + i, m.makeScale(0.045, 0.045, 0.045).setPosition(x, y, z)));
  bulbs.computeBoundingSphere(); bulbs.castShadow = bulbs.receiveShadow = false; bulbs.raycast = () => {}; scene.add(bulbs);
  const lights = Array.from({ length: POOL }, () => { const l = new THREE.PointLight(WARM, 0, 16, 2); l.at = null; l.k = 0; scene.add(l); return l; });
  let t = 0, near = [];
  return {
    update(dt, cam) {
      if ((t -= dt) < 0) { t = 0.3; near = spots.map(s => [s, (s[0] - cam.x) ** 2 + (s[2] - cam.z) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, POOL).map(a => a[0]); }
      const on = sky.uLamp.value;
      for (const l of lights) {
        if (l.at && !near.includes(l.at)) { l.k = Math.max(0, l.k - dt * 5); if (l.k === 0) l.at = null; }   // spegne, poi si sposta: niente salti
        else if (!l.at) { l.at = near.find(s => !lights.some(o => o.at === s)) ?? null; if (l.at) l.position.set(l.at[0], l.at[1] - 0.15, l.at[2]); }
        else l.k = Math.min(1, l.k + dt * 3);
        l.intensity = on > 0.02 && l.at ? 9 * l.at[3] * on * l.k : 0;
      }
    },
  };
}
