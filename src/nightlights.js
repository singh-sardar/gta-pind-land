import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { color, float, vec3, mix, attribute } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sky } from './weather.js';
import { houses, poleLines, PLACES, toWorld } from './layout.js';

/*  Luci della sera: lampadine sulle facciate, sui pali e una fila di lampadine sul portico del gurdwara (emissive, un solo
    InstancedMesh), più due PointLight sempre nella scena che si spostano sulle lampadine più vicine alla telecamera.
    Il numero di luci non cambia mai (spente = intensità 0): se cambiasse, three ricompilerebbe ogni materiale illuminato. */
const WARM = new THREE.Color(1, 0.6, 0.28), POOL = 2;

/* Lampadina sulla facciata vera di ogni tipo di casa, nel sistema del modello: [x, y, z della lampadina] (muro a z - 0.14).
   Molte case hanno la facciata arretrata dietro un cortile o un portico: questi punti vengono dai raggi sulla geometria di buildings.glb. */
export const DOOR_LAMP = { house_a: [-2.2, 2.7, 1.759], house_b: [-2.65, 2.7, 2.741], house_c: [-1.75, 2.5, 2.547], house_d: [-2, 2.3, -0.047], house_e: [-2.05, 2.7, 2.642], house_f: [-2.45, 2.7, 2.377], house_g: [-3.7, 2.7, 2.656], house_h: [-2.9, 2.7, -0.644] };
const POLE_Y = 6.1, POLE_HALF = 0.09 - 0.03 * POLE_Y / 8;   // power_pole: mezza larghezza del fusto (lato piatto, asse x del palo) a quell'altezza
/** Punti luce: [x, y, z, forza della PointLight, yaw del muro o palo verso la lampadina]. Puro, testabile senza GPU. */
export function lampSpots() {
  const out = [], seen = new Set();
  for (const h of houses) { const [x, y, z] = DOOR_LAMP[h.kind], p = toWorld(h, x, z); out.push([p.x, y, p.z, 1, ((h.rot ?? 0) & 3) * Math.PI / 2]); }   // sulla facciata, verso il gali
  for (const line of poleLines) line.forEach(([x, z], i) => {
    const key = x + ',' + z; if (Math.hypot(x, z) >= 140 || seen.has(key)) return; seen.add(key);   // solo nell'abitato; un palo condiviso da due linee ha una lampada sola
    const n = line[i + 1] ?? line[i - 1], r = Math.atan2(n[0] - x, n[1] - z) + (line[i + 1] ? 0 : Math.PI), k = POLE_HALF + 0.14;   // stessa rotazione del palo in village.js
    out.push([x + Math.cos(r) * k, POLE_Y, z - Math.sin(r) * k, 1.6, r + Math.PI / 2]);   // sul fianco del palo, il braccio tocca il fusto
  });
  return out;
}
/** Lampadine del portico del gurdwara (solo emissive, la PointLight usa il centro). */
function gurdwaraString() {
  const g = PLACES.gurdwara, out = [];
  for (let x = -6.5; x <= 6.5; x += 0.33) for (const [y, z] of [[4.62, 5.08], [5.62, 2.5]]) { const p = toWorld(g, x, z); out.push([p.x, y, p.z]); }   // bordo del portico e del tetto della sala
  return out;
}

export function createNightLights(scene) {
  const spots = lampSpots(), string = gurdwaraString(), gp = toWorld(PLACES.gurdwara, 0, 4.5);   // sotto il soffitto del portico (a z = 6 era fuori, appesa al nulla)
  spots.push([gp.x, 4.3, gp.z, 2.2]);
  const k = float(0.12).add(sky.uLamp.mul(7));
  // glass 1 = vetro della lampadina (chiaro di giorno, caldo la sera), 0 = staffa e portalampada di ferro scuro
  const mat = new MeshBasicNodeMaterial(); mat.colorNode = mix(vec3(0.1, 0.095, 0.09), mix(vec3(0.62, 0.62, 0.58), color(WARM).mul(k), sky.uLamp.min(1)), attribute('glass', 'float'));
  const part = (g, glass) => { g = g.toNonIndexed(); g.deleteAttribute('uv'); g.setAttribute('glass', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(glass), 1)); return g; };
  // In metri, muro a z = -0.14, lampadina all'origine: piastrina sul muro, braccio, portalampada, bulbo appeso.
  const fixture = mergeGeometries([
    part(new THREE.BoxGeometry(0.07, 0.07, 0.02).translate(0, 0.11, -0.13), 0), part(new THREE.BoxGeometry(0.022, 0.022, 0.14).translate(0, 0.11, -0.06), 0),
    part(new THREE.CylinderGeometry(0.026, 0.03, 0.055, 8).translate(0, 0.072, 0), 0), part(new THREE.SphereGeometry(1, 8, 6).scale(0.05, 0.062, 0.05), 1)]);
  const m = new THREE.Matrix4(), e = new THREE.Euler(), add = (geo, list, set) => { const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((s, i) => im.setMatrixAt(i, set(s))); im.computeBoundingSphere(); im.castShadow = im.receiveShadow = false; im.raycast = () => {}; scene.add(im); };
  add(fixture, spots.slice(0, -1), ([x, y, z, , yaw]) => m.makeRotationFromEuler(e.set(0, yaw, 0)).setPosition(x, y, z));
  add(part(new THREE.SphereGeometry(1, 8, 6), 1), [...string.map(p => [...p, 0.045]), [gp.x, 4.43, gp.z, 0.07]], ([x, y, z, r]) => m.makeScale(r, r, r).setPosition(x, y, z));   // fila del portico e la lampada al centro: solo bulbi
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
