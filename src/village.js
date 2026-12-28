import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sky } from './weather.js';
import { heightAt } from './ground.js';
import { addBox, addCircle, floorAt as floor } from './physics.js';
import { model, spawn, photoMaterial } from './assets.js';
import { PLACES, POND, KHAAL, CANAL, WORLD, houses, trees, props, parked, poleLines } from './layout.js';

/** Punto locale di un edificio ruotato di `rot` quarti di giro → mondo. */
export function toWorld(place, lx, lz) {
  const r = (place.rot ?? 0) & 3, [x, z] = r === 0 ? [lx, lz] : r === 1 ? [lz, -lx] : r === 2 ? [-lx, -lz] : [-lz, lx];
  return { x: place.x + x, z: place.z + z };
}
/** Pavimento: terreno più tutto ciò su cui si può salire. */
export const floorAt = (x, z, y = 0) => floor(x, z, y, heightAt(x, z));

const tinted = (root, tint) => root.traverse(o => {
  if (!o.isMesh) return;
  const f = m => /tex_(painted_plaster|plastered_wall)/.test(m.name) ? photoMaterial(m.name.slice(4), new THREE.Color(tint), m) : m;
  o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material);
});

function waterNormals() {
  const s = 256, d = new Uint8Array(s * s * 4), H = (x, y) => { let v = 0; for (const [a, b, c] of [[1, 2, 0], [3, -1, 1], [-2, 5, 2], [7, 3, 4], [-5, -8, 1], [11, 6, 3]]) v += Math.sin((x * a + y * b) / s * 2 * Math.PI + c) / Math.hypot(a, b); return v; };
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const n = new THREE.Vector3(H(x - 1, y) - H(x + 1, y), H(x, y - 1) - H(x, y + 1), 0.12).normalize(), k = (y * s + x) * 4;
    d[k] = n.x * 127 + 128; d[k + 1] = n.y * 127 + 128; d[k + 2] = n.z * 127 + 128; d[k + 3] = 255;
  }
  const t = new THREE.DataTexture(d, s, s); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** Fonde gli oggetti fermi in poche mesh per materiale e per zona di 48 m: molte meno chiamate di disegno, il culling resta. */
function bake(scene, roots) {
  const cells = new Map();
  for (const root of roots) {
    root.updateMatrixWorld(true); const cell = `${Math.floor(root.position.x / 48)},${Math.floor(root.position.z / 48)}`;
    root.traverse(o => {
      if (!o.isMesh) return; const k = `${cell}|${o.material.uuid}`, g = new THREE.BufferGeometry(), src = o.geometry, n = src.attributes.position.count;
      for (const a of ['position', 'normal', 'uv']) g.setAttribute(a, src.attributes[a]?.clone() ?? new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      if (o.material.vertexColors) { const c = src.attributes.color, d = new Float32Array(n * 4).fill(1); if (c) for (let i = 0; i < n; i++) { d[i * 4] = c.getX(i); d[i * 4 + 1] = c.getY(i); d[i * 4 + 2] = c.getZ(i); if (c.itemSize > 3) d[i * 4 + 3] = c.getW(i); } g.setAttribute('color', new THREE.BufferAttribute(d, 4)); }
      g.setIndex(src.index ? [...src.index.array] : Array.from({ length: n }, (_, i) => i)); g.applyMatrix4(o.matrixWorld);
      if (!cells.has(k)) cells.set(k, { material: o.material, list: [] }); cells.get(k).list.push(g);
    });
    scene.remove(root);
  }
  for (const { material, list } of cells.values()) { const m = new THREE.Mesh(mergeGeometries(list), material); m.receiveShadow = true; m.castShadow = !/^(grime|crack)/.test(material.name); m.matrixAutoUpdate = false; scene.add(m); }
}

export function createVillage(scene, colliders, camera) {
  const animated = [], still = [];
  const put = (name, place, tint) => {
    const o = spawn(name); o.position.set(place.x, 0, place.z); o.rotation.y = (place.rot ?? 0) * Math.PI / 2;
    if (tint) tinted(o, tint);
    scene.add(o); if (name !== 'nishan_sahib') still.push(o);
    for (const c of colliders[name] ?? []) {
      const p = toWorld(place, c.x, c.z), odd = (place.rot ?? 0) & 1;
      addBox(p.x, p.z, odd ? c.d : c.w, odd ? c.w : c.d, c.h ?? 3);
    }
    return o;
  };
  for (const h of houses) put(h.kind, h, h.tint);
  put('player_haveli', PLACES.haveli); put('motor_kotha', PLACES.motor); put('gurdwara', PLACES.gurdwara); put('shop', PLACES.shop);
  put('water_tower', PLACES.tower); put('mandi_shed', PLACES.mandi); put('sath_platform', PLACES.sath);
  const tubewell = put('tubewell', PLACES.tubewell);
  const nishan = put('nishan_sahib', PLACES.nishan);
  const flag = nishan.getObjectByName('flag');

  for (const [name, x, z, a] of [...props, ...parked]) {
    const o = spawn(name); o.position.set(x, 0, z); o.rotation.y = a; scene.add(o); still.push(o);
    // Solido vero: il rettangolo del modello, ruotato con lui. Tondi solo i mucchi.
    o.rotation.y = 0; const b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3()), ct = b.getCenter(new THREE.Vector3()).sub(o.position); o.rotation.y = a; o.updateMatrixWorld(true);
    const cx = x + ct.x * Math.cos(a) + ct.z * Math.sin(a), cz = z - ct.x * Math.sin(a) + ct.z * Math.cos(a);
    if (/gohara|tuuri|heap|nalka/.test(name)) addCircle(cx, cz, Math.min(sz.x, sz.z) * 0.46, sz.y); else if (sz.y > 0.2) addBox(cx, cz, Math.max(0.2, sz.x * 0.92), Math.max(0.2, sz.z * 0.92), name === 'manji' ? 0.46 : sz.y, a);
  }
  for (const t of trees) if (t.kind === 'hedge') addBox(t.x, t.z, 2.1, 0.6, 0.9, t.a); else if (/pot$/.test(t.kind)) addCircle(t.x, t.z, 0.2, 0.5); else if (t.r) addCircle(t.x, t.z, t.kind === 'bohar' ? t.r : t.r * Math.max(0.8, t.s), 6);

  /* Cartello d'ingresso (nome inventato) */
  const board = document.createElement('canvas'); board.width = 1024; board.height = 512; const bg = board.getContext('2d');
  bg.fillStyle = '#0f5a34'; bg.fillRect(0, 0, 1024, 512); bg.strokeStyle = bg.fillStyle = '#f6f3e8'; bg.lineWidth = 12; bg.strokeRect(24, 24, 976, 464); bg.textAlign = 'center';
  bg.font = '700 140px "Gurmukhi MN","Mukta Mahee",sans-serif'; bg.fillText('ਖੁਸ਼ਹਾਲਪੁਰ', 512, 215); bg.font = '600 84px "Avenir Next",sans-serif'; bg.fillText('KHUSHHALPUR', 512, 330); bg.font = '600 50px "Avenir Next","Gurmukhi MN",sans-serif'; bg.fillText('DOABA  ·  ਦੁਆਬਾ', 512, 425);
  const boardTex = new THREE.CanvasTexture(board); boardTex.colorSpace = THREE.SRGBColorSpace; boardTex.flipY = false; boardTex.anisotropy = 8;
  scene.traverse(o => { if (o.isMesh) for (const m of [o.material].flat()) if (m.name === 'sign_face') { m.map = boardTex; m.color.set(0xffffff); m.needsUpdate = true; } });

  /* Specchio sotto la veranda */
  const mirror = new THREE.Group(); mirror.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.03), new THREE.MeshStandardMaterial({ color: 0x5a3217, roughness: 0.6 })));
  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.62), new THREE.MeshStandardMaterial({ color: 0xdfe6ea, metalness: 1, roughness: 0.04 })); glassPane.position.z = 0.017; mirror.add(glassPane);
  const mp = toWorld(PLACES.haveli, -3.4, -2.56); mirror.position.set(mp.x, 1.75, mp.z); mirror.rotation.y = Math.PI / 2; scene.add(mirror);

  /* Almirah d'acciaio per i vestiti, accanto allo specchio */
  const steel = new THREE.MeshStandardMaterial({ color: 0x5f7a72, metalness: 0.35, roughness: 0.5 }), chrome = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 1, roughness: 0.25 }), alm = new THREE.Group(), slab = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; alm.add(b); };
  slab(0.95, 1.86, 0.44, 0, 0.99, 0, steel); for (const k of [-1, 1]) { slab(0.455, 1.76, 0.02, k * 0.235, 1, 0.225, steel); slab(0.02, 0.16, 0.03, k * 0.05, 1.02, 0.25, chrome); }
  const al = toWorld(PLACES.haveli, -5, -2.3); alm.position.set(al.x, 0, al.z); alm.rotation.y = Math.PI / 2; scene.add(alm); addBox(al.x, al.z, 0.46, 0.95, 1.9);

  /* Pali e cavi */
  const wire = [], v = new THREE.Vector3();
  for (const line of poleLines) {
    let prev = null;
    line.forEach(([x, z], i) => {
      const o = spawn('power_pole'), n = line[i + 1] ?? line[i - 1]; o.position.set(x, 0, z);
      o.rotation.y = Math.atan2(n[0] - x, n[1] - z) + (line[i + 1] ? 0 : Math.PI); scene.add(o); still.push(o); o.updateMatrixWorld(true);
      addCircle(x, z, 0.26, 8);
      const tips = ['wire_a', 'wire_b', 'wire_c'].map(k => o.getObjectByName(k)?.getWorldPosition(new THREE.Vector3())).filter(Boolean);
      if (prev) tips.forEach((t, k) => { const a = prev[k]; for (let s = 0; s < 14; s++) for (const u of [s / 14, (s + 1) / 14]) { v.lerpVectors(a, t, u); wire.push(v.x, v.y - 4 * 0.7 * u * (1 - u), v.z); } });
      prev = tips;
    });
  }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x15130f })));

  /* Acqua: stagno, vasca, canaletta, getto */
  const nm = waterNormals();
  const water = (color, rep) => { const t = nm.clone(); t.repeat.set(...rep); animated.push(t); return new THREE.MeshStandardMaterial({ color, roughness: 0.06, metalness: 0, normalMap: t, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.3 }); };
  // Stagno: riflesso planare vero (la scena ridisegnata allo specchio), increspato dal vento e dalla pioggia.
  const pond = new Reflector(new THREE.CircleGeometry(1, 64), { textureWidth: 1024, textureHeight: 768, multisample: 2, clipBias: 0.002, shader: {
    name: 'pond', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
    vertexShader: 'uniform mat4 textureMatrix; varying vec4 vR; varying vec3 vW; void main(){ vR=textureMatrix*vec4(position,1.); vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }',
    fragmentShader: /* glsl */`uniform sampler2D tDiffuse,tN; uniform vec3 color,uFogC; uniform float uTime,uWind,uRain,uFogD,uLight; varying vec4 vR; varying vec3 vW;
      vec2 ring(vec2 p){ vec2 c=floor(p), f=fract(p)-.5; float h=fract(sin(dot(c,vec2(12.98,78.2)))*43758.5), t=fract(uTime*1.3+h); float d=length(f); return d<1e-3?vec2(0.):f/d*sin(28.*(d-t*.5))*smoothstep(.1,0.,abs(d-t*.5))*(1.-t); }
      void main(){ vec2 p=vW.xz; float t=uTime*(.03+.05*uWind); vec2 n=(texture2D(tN,p*.11+vec2(t,t*.6)).xy+texture2D(tN,p*.27-vec2(t*.8,t)).xy-1.)*(.35+.7*uWind); n+=(ring(p*1.6)+ring(p*2.3+4.))*uRain*1.2;
        vec3 v=cameraPosition-vW; float d=length(v); v/=d; float f=.04+.96*pow(1.-clamp(dot(v,normalize(vec3(n.x*.12,1.,n.y*.12))),0.,1.),4.);
        vec3 r=texture2D(tDiffuse,vR.xy/vR.w+n*.028).rgb; vec3 c=mix(color*uLight*(.8+.4*texture2D(tN,p*.03).x),r,clamp(f*1.15+.08,0.,.94));
        gl_FragColor=vec4(mix(uFogC,c,exp(-d*d*uFogD*uFogD)),1.); }` } });
  const pu = pond.material.uniforms; Object.assign(pu, { tN: { value: nm }, uTime: sky.uTime, uWind: sky.uWind, uRain: { value: 0 }, uFogC: { value: scene.fog.color }, uFogD: { value: 0 }, uLight: { value: 1 } }); pu.color.value.set(0x2c3a18);
  pond.rotation.x = -Math.PI / 2; pond.scale.set(POND.rx * 1.08, POND.rz * 1.08, 1); pond.position.set(POND.x, -0.32, POND.z); scene.add(pond);

  // Nehr: acqua che scorre verso sud.
  const nehr = new THREE.Mesh(new THREE.PlaneGeometry(CANAL.w + 1.2, WORLD).rotateX(-Math.PI / 2), water(0x4a5636, [2, 150])); nehr.position.set(CANAL.x, -0.55, 0); nehr.material.normalScale.set(0.25, 0.25); scene.add(nehr); const nehrMap = animated.pop();

  tubewell.updateMatrixWorld(true);
  const level = tubewell.getObjectByName('water_level')?.getWorldPosition(new THREE.Vector3()) ?? new THREE.Vector3(PLACES.tubewell.x, 0.85, PLACES.tubewell.z);
  const mouth = tubewell.getObjectByName('pipe_mouth')?.getWorldPosition(new THREE.Vector3()) ?? level.clone().add(new THREE.Vector3(-1, 0.6, 0));
  const tank = new THREE.Mesh(new THREE.PlaneGeometry(2.56, 1.56).rotateX(-Math.PI / 2), water(0x35564a, [1.2, 2])); tank.position.copy(level); scene.add(tank);
  const khaal = new THREE.Mesh(new THREE.PlaneGeometry(KHAAL.x1 - KHAAL.x0, 0.9).rotateX(-Math.PI / 2), water(0x4b5238, [16, 0.6]));
  khaal.position.set((KHAAL.x0 + KHAAL.x1) / 2, -0.12, KHAAL.z); khaal.visible = false; scene.add(khaal);
  const dir = level.clone().sub(mouth).setY(0); if (dir.lengthSq() < 0.01) dir.set(1, 0, 0); dir.normalize();
  const drop = Math.max(0.15, mouth.y - level.y), pts = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(mouth.clone().addScaledVector(dir, t * 0.62).add(new THREE.Vector3(0, -drop * t * t, 0))); }
  const jet = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.075, 10), Object.assign(water(0xdfeaea, [6, 1]), { transparent: true, opacity: 0.82, roughness: 0.18, emissive: new THREE.Color(0x3a4444) }));
  const foam = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(140 * 3), 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 0.045, transparent: true, opacity: 0.75 }));
  foam.frustumCulled = false;
  jet.visible = foam.visible = false; scene.add(jet, foam);
  const drops = Array.from({ length: 140 }, () => ({ t: Math.random() }));

  // Tutte le lampadine (lamp_glow) si accendono con il buio.
  const lamps = new Set();
  const findLamps = root => root.traverse(o => { if (o.isMesh) for (const m of [o.material].flat()) if (/lamp_glow|headlight/.test(m.name)) { m.emissive.set(m.name.startsWith('lamp') ? (m.color.r + m.color.g + m.color.b > 0.3 ? m.color : 0xffb45a) : 0xfff0cc); lamps.add(m); } }); findLamps(scene);

  bake(scene, still);

  let on = false, amp = 0;
  return {
    tankCenter: level, findLamps,
    setPump(v) { on = v; },
    setKhaal(v) { khaal.visible = v; },
    update(dt, t, rain, light) {
      pond.visible = Math.hypot(camera.position.x - POND.x, camera.position.z - POND.z) < 125; pu.uRain.value = rain; pu.uFogD.value = scene.fog.density; pu.uLight.value = light;
      animated.forEach((x, i) => { x.offset.x += dt * (i === 2 ? 1.6 : i === 1 ? (on ? 0.35 : 0.02) : on ? 0.25 : 0.012); x.offset.y += dt * 0.015; });
      nehrMap.offset.y += dt * 0.35;
      amp += ((on ? 1 : 0) - amp) * Math.min(1, dt * 2);
      jet.visible = foam.visible = amp > 0.05;
      jet.scale.setScalar(1); jet.material.opacity = 0.82 * amp;
      if (foam.visible) {
        const p = foam.geometry.attributes.position, e = pts[10];
        drops.forEach((d, i) => { d.t += dt * 2.2; if (d.t > 1 || !d.v) { d.t = 0; const a = Math.random() * 6.28, s = Math.random() * 0.8; d.v = [Math.cos(a) * s, 0.6 + Math.random() * 1.3, Math.sin(a) * s]; } p.setXYZ(i, e.x + d.v[0] * d.t * 0.5, e.y + d.v[1] * d.t * 0.5 - 1.3 * d.t * d.t * 0.5, e.z + d.v[2] * d.t * 0.5); });
        p.needsUpdate = true;
      }
      const w = sky.uWind.value; if (flag) flag.rotation.y = Math.sin(t * (0.7 + w * 0.5)) * (0.12 + 0.2 * w) + Math.sin(t * (2.3 + w)) * 0.06;
      for (const m of lamps) m.emissiveIntensity = 0.15 + sky.uLamp.value * 5;
    },
  };
}
