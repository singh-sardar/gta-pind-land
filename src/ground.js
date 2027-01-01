import * as THREE from 'three';
import { ktx2 } from './assets.js';
import { WORLD, POND, KHAAL, CANAL, spots, roads, fields, PLACES, houses, CROPS } from './layout.js';
import { FIELD, KH, LEVEL } from './farm.js';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { Discard, Fn, If, abs, attribute, cameraPosition, distance, floor, fract, int, screenCoordinate, uniformArray, varying, positionGeometry, cameraViewMatrix, clamp, cos, dFdx, dFdy, dot, float, length, max, mix, normalWorldGeometry, normalize, output, positionView, positionWorld, select, sin, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { sky } from './weather.js';
import { h21, vnoise } from './tsl.js';
import { splitGrid } from './meshlets.js';
import { SETTLE, soilStamps, stampTill } from './soil.js';

const LAYERS = [['sparse_grass', 2], ['brown_mud_dry', 2.2], ['worn_brick_floor', 2], ['farm_soil', 2.4], ['road_damaged_clean', 4], ['raked_dirt', 2.4], ['grass_path_2', 2]];
const RES = 3072, PX = RES / WORLD;   // ~38 cm per texel sul mondo da 1160 m
const RW = 512, RC = 0.25, RSNAP = 32;   // solchi delle ruote e impronte: finestra di 128 m attorno alla camera, 25 cm per texel

export function heightAt(x, z) {
  const d = Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz);
  let h = d < 1.15 ? -1.5 * THREE.MathUtils.smoothstep(1.15 - d, 0, 0.45) : 0;
  if (x > KHAAL.x0 && x < KHAAL.x1 && Math.abs(z - KHAAL.z) < 0.5) h = -0.28;
  const c = Math.abs(x - CANAL.x); if (c < CANAL.w / 2 + 1.4) h = Math.min(h, -1.6 * THREE.MathUtils.smoothstep(CANAL.w / 2 + 1.4 - c, 0, 1.6));
  return h;
}

/** Maschere dipinte dalla pianta: A = (sterrato, mattoni, terra coltivata), B = (asfalto, umido, prato vietato). */
function paintMasks() {
  const make = () => { const c = document.createElement('canvas'); c.width = c.height = RES; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, RES, RES); g.setTransform(PX, 0, 0, PX, RES / 2, RES / 2); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round'; return g; };
  const a = make(), b = make();
  const rect = (g, col, x, z, w, d) => { g.fillStyle = col; g.fillRect(x - w / 2, z - d / 2, w, d); };
  for (const f of fields) rect(a, '#00f', (f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2, f.x1 - f.x0, f.z1 - f.z0);
  a.filter = 'blur(2px)';
  // Terra battuta attorno alle case, aia della mandi, riva dello stagno.
  for (const h of houses) rect(a, '#800', h.x, h.z, 15, 15);
  rect(a, '#a00', PLACES.haveli.x, PLACES.haveli.z, 15, 19); rect(a, '#b00', PLACES.mandi.x, PLACES.mandi.z, 34, 40);
  rect(a, '#c00', 85, 24, 9, 17); rect(a, '#a00', 88, 46, 4, 12);
  a.fillStyle = '#c00'; a.beginPath(); a.ellipse(POND.x, POND.z, POND.rx + 4, POND.rz + 4, 0, 0, 7); a.fill();
  a.beginPath(); a.arc(0, 0, 11, 0, 7); a.fill();
  a.beginPath(); a.arc(27, -90, 14, 0, 7); a.fill();
  a.beginPath(); a.arc(-67, -43, 6.8, 0, 7); a.fill();   // chhauni: terra battuta
  rect(a, '#c00', CANAL.x, 0, CANAL.w + 6, WORLD);
  for (const s of spots) if (s.model) { const [w, d] = { akhara: [11, 11], bhatta: [30, 22], kabaddi: [14, 11], dhaba: [16, 15], school: [20, 13], gur: [15, 13], dairy: [20, 11], bus: [8, 7], khuh: [7, 7] }[s.id] ?? [4, 4]; rect(a, s.id === 'akhara' || s.id === 'bhatta' ? '#d00' : '#900', s.x, s.z, s.rot & 1 ? d : w, s.rot & 1 ? w : d); }
  for (const r of roads) {
    const [g, col] = r.kind === 'asphalt' ? [b, '#f00'] : r.kind === 'brick' ? [a, '#0f0'] : [a, '#e00'];
    const line = w => { g.lineWidth = w; g.beginPath(); r.pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.stroke(); };
    g.strokeStyle = col; line(r.w);
    if (r.kind !== 'dirt') { a.strokeStyle = '#600'; a.lineWidth = r.w + 3; a.beginPath(); r.pts.forEach((p, i) => a[i ? 'lineTo' : 'moveTo'](...p)); a.stroke(); }
  }
  a.fillStyle = '#0f0'; a.beginPath(); a.arc(0, 0, 8, 0, 7); a.fill();
  rect(a, '#0f0', PLACES.gurdwara.x, PLACES.gurdwara.z + 9.5, 20, 6); rect(a, '#0f0', PLACES.gurdwara.x - 2.5, PLACES.gurdwara.z, 27, 21);
  b.filter = 'blur(3px)'; b.fillStyle = '#0f0'; b.beginPath(); b.ellipse(POND.x, POND.z, POND.rx + 1, POND.rz + 1, 0, 0, 7); b.fill();
  rect(b, '#0a0', 85.6, 26.6, 5.5, 4);
  return [a, b];
}

/** The 7 layers' KTX2 files (same size and format) stacked level by level into one compressed array texture. */
async function textureArray(kind) {
  const ts = await Promise.all(LAYERS.map(([id]) => ktx2.loadAsync(`textures/${id}/${kind}.ktx2`)));
  const { width, height } = ts[0].image, n = ts.length;
  console.assert(ts.every(t => t.isCompressedTexture && t.format === ts[0].format && t.image.width === width), 'ground layers differ', kind);
  const mips = ts[0].mipmaps.map((m, l) => {
    const data = new Uint8Array(m.data.length * n);
    ts.forEach((t, i) => data.set(t.mipmaps[l].data, i * m.data.length));
    return { data, width: m.width, height: m.height };
  });
  const t = new THREE.CompressedArrayTexture(mips, width, height, n, ts[0].format, ts[0].type);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = ts[0].colorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  ts.forEach(x => x.dispose());
  return t;
}

export async function createGround(farm, uRain = uniform(0)) {
  const [[a, b], diff, nor] = await Promise.all([paintMasks(), textureArray('diff'), textureArray('nor')]);
  const canvasTex = g => { const t = new THREE.CanvasTexture(g.canvas); t.flipY = false; t.anisotropy = 4; return t; }, maskA = canvasTex(a), maskB = canvasTex(b);   // una volta sola: dentro la Fn ogni chiamata caricava due nuove 3072² (48 MB l'una, 16 copie)
  const fieldTex = new THREE.DataTexture(farm.cells, FIELD.w, FIELD.h, THREE.RGBAFormat);
  fieldTex.magFilter = fieldTex.minFilter = THREE.LinearFilter; fieldTex.needsUpdate = true;
  const stamps = soilStamps(farm.cells), ageTex = new THREE.DataTexture(stamps.times, FIELD.w, FIELD.h, THREE.RedFormat, THREE.FloatType);   // R32F: ora dell'aratura per cella
  ageTex.needsUpdate = true;
  const uniforms = { uGreen: uniform(0), uDry: uniform(0) }, { uGreen, uDry } = uniforms, uWet = sky.uWet, uTime = sky.uTime;
  const rutData = new Uint8Array(RW * RW), rutTex = new THREE.DataTexture(rutData, RW, RW, THREE.RedFormat);
  rutTex.magFilter = rutTex.minFilter = THREE.LinearFilter; rutTex.needsUpdate = true;
  const uRut = uniform(new THREE.Vector3(-1e5, -1e5, RW * RC));
  const rutAt = (P, vtx) => { const ru = P.sub(uRut.xy).div(uRut.z), t = texture(rutTex, ru); return select(ru.x.greaterThan(0).and(ru.y.greaterThan(0)).and(ru.x.lessThan(1)).and(ru.y.lessThan(1)), (vtx ? t.level(0) : t).r, float(0)); };
  const uField = uniform(new THREE.Vector4(FIELD.x, FIELD.z, FIELD.w, FIELD.h)), clodH = p => vnoise(p.mul(6.3)).mul(0.65).add(vnoise(p.mul(15.7).add(3.1)).mul(0.35));
  const mat = new MeshStandardNodeMaterial({ roughness: 1 });
  // Tutto il suolo in un'unica funzione TSL: i risultati (albedo, normale, ruvidità, lucido) restano in variabili condivise.
  const out = {};
  const ground = Fn(() => {
    const P = positionWorld.xz.toVar(), dx = dFdx(P).toVar(), dy = dFdy(P).toVar();
    const n1 = vnoise(P.mul(0.9)).toVar(), n2 = vnoise(P.mul(0.13)).toVar(), n3 = vnoise(P.mul(3.7)).toVar(), n4 = vnoise(P.mul(0.021).add(7)).toVar();
    const mu = P.add(vec2(n1, n3).sub(0.5).mul(0.9)).div(WORLD).add(0.5).toVar();
    const inside = mu.x.greaterThan(0).and(mu.y.greaterThan(0)).and(mu.x.lessThan(1)).and(mu.y.lessThan(1));
    const A = select(inside, texture(maskA, mu).rgb, vec3(0, 0, 1)).toVar(), B = select(inside, texture(maskB, mu).rgb, vec3(0)).toVar();
    const brk = smoothstep(0.35, 0.6, A.g.add(n3.sub(0.5).mul(0.25))), asp = smoothstep(0.35, 0.6, B.r.add(n3.sub(0.5).mul(0.3)));
    const dirt = smoothstep(0.2, 0.62, A.r.add(n1.sub(0.5).mul(0.35)).add(n2.sub(0.5).mul(0.2))), soilW = smoothstep(0.4, 0.6, A.b);
    const w = Array.from({ length: 7 }, () => float(0).toVar()), rest = float(1).toVar();
    w[4].assign(asp); rest.subAssign(asp); w[2].assign(brk.mul(rest)); rest.subAssign(w[2]); w[1].assign(dirt.mul(rest)); rest.subAssign(w[1]); w[3].assign(soilW.mul(rest)); rest.subAssign(w[3]);
    w[6].assign(rest.mul(smoothstep(0.45, 0.7, n2.mul(0.6).add(n1.mul(0.4)).add(uDry.mul(0.12))))); w[0].assign(rest.sub(w[6]));
    const fu = P.sub(uField.xy).div(uField.zw), wet = B.g.mul(0.8).toVar(), till = float(0).toVar(), sown = float(0).toVar(), fresh = float(0).toVar(), cut = float(0).toVar(), inF = float(0).toVar();
    If(fu.x.greaterThan(0).and(fu.y.greaterThan(0)).and(fu.x.lessThan(1)).and(fu.y.lessThan(1)), () => {
      const fj = fu.mul(uField.zw).add(vec2(n1, n3).sub(0.5).mul(0.8)).div(uField.zw).toVar(), F = texture(fieldTex, fj).toVar();
      till.assign(smoothstep(0.35, 0.65, F.r)); sown.assign(smoothstep(0.35, 0.65, F.b)); wet.assign(smoothstep(0.3, 0.7, F.g)); cut.assign(smoothstep(0.35, 0.65, F.a)); inF.assign(1);
      fresh.assign(till.mul(sown.oneMinus()).mul(smoothstep(0, SETTLE, uTime.sub(texture(ageTex, fj).r)).oneMinus()));   // zolle appena girate -> terra fine
      for (let i = 0; i < 7; i++) w[i].assign(0); w[5].assign(till.oneMinus()); w[3].assign(till);
    });
    const alb = vec3(0).toVar(), nm = vec3(0).toVar();
    LAYERS.forEach(([, size], i) => If(w[i].greaterThan(0.01), () => {
      const sc = 1 / size, s2 = sc * 0.27;
      let c = texture(diff, P.mul(sc)).depth(i).grad(dx.mul(sc), dy.mul(sc)).rgb;
      const c2 = texture(diff, P.yx.mul(s2).add(0.37)).depth(i).grad(dx.yx.mul(s2), dy.yx.mul(s2)).rgb;   // seconda scala: nasconde la ripetizione
      c = mix(c, c2, i === 2 || i === 4 ? 0.18 : 0.42);
      if (i === 4) c = vec3(dot(c, vec3(0.33))).mul(vec3(1.35, 1.3, 1.22)).mul(1.5);
      if (i === 0) c = mix(c.mul(vec3(1.5, 1.45, 1.3)), c.mul(vec3(1.9, 1.5, 0.95)), clamp(uDry.mul(0.6).add(n2.sub(0.5).mul(0.6)), 0, 1));
      if (i === 1) c = c.mul(0.92); if (i === 5) c = c.mul(vec3(1.45, 1.22, 0.86)); if (i === 6) c = c.mul(vec3(0.62, 0.56, 0.42));
      alb.addAssign(c.mul(w[i]));
      nm.addAssign(texture(nor, P.mul(sc)).depth(i).grad(dx.mul(sc), dy.mul(sc)).xyz.mul(2).sub(1).mul(w[i]));
    }));
    alb.assign(mix(alb, alb.mul(vec3(0.55, 0.95, 0.35)).mul(1.25), w[3].mul(uGreen).mul(till.oneMinus())));
    // Stati della terra: dura/stoppie -> arata a zolle -> assestata e livellata (sohaga) -> file della seminatrice; bagnata = fango.
    const fp = P.y.mul(select(sown.greaterThan(0.5), 31.4, 17.95)).add(n1.sub(0.5).mul(1.6)).toVar();            // solchi lungo x
    const fade = smoothstep(12, 45, length(positionView)).oneMinus().toVar(), rid = sin(fp).mul(0.5).add(0.5).toVar();   // rid: 1 cresta, 0 fondo del solco
    const ra = till.mul(sown.mul(-0.6).add(1)).mul(mix(0.5, 1, fresh)).mul(wet.mul(-0.45).add(1)).toVar();   // altezza dei solchi
    const ca = fresh.mul(1.1).add(till.mul(sown.oneMinus()).mul(0.3)).add(sown.mul(0.1)).mul(fade).toVar(), c0 = float(0.5).toVar();   // zolle
    If(ca.greaterThan(0.01), () => { c0.assign(clodH(P)); const e = 0.04; nm.x.subAssign(clodH(P.add(vec2(e, 0))).sub(c0).div(e).mul(ca).mul(0.05)); nm.y.addAssign(clodH(P.add(vec2(0, e))).sub(c0).div(e).mul(ca).mul(0.05)); });
    nm.y.addAssign(cos(fp).mul(ra).mul(0.75).mul(fade));
    alb.mulAssign(float(1).sub(ra.mul(0.3).mul(rid.oneMinus()).mul(fade.mul(0.6).add(0.4))).sub(ca.mul(0.3).mul(c0.oneMinus())));   // ombra nei solchi e tra le zolle
    alb.mulAssign(mix(1, 0.7, fresh.mul(wet.oneMinus())));                                       // terra appena girata: scura e umida
    alb.assign(mix(alb, alb.mul(1.2).add(0.02), till.mul(fresh.oneMinus()).mul(wet.oneMinus()).mul(rid).mul(0.35)));   // polvere sulle creste
    const hard = inF.mul(till.oneMinus()), ck = smoothstep(0.05, 0, abs(vnoise(P.mul(1.7)).sub(0.5))).add(smoothstep(0.04, 0, abs(vnoise(P.mul(4.3).add(9)).sub(0.5))).mul(0.6));
    alb.mulAssign(hard.mul(0.08).add(1).mul(float(1).sub(hard.mul(wet.mul(-0.7).add(1)).mul(ck).mul(0.35).mul(fade))));   // crosta crepata della terra non lavorata
    const stalk = smoothstep(0.72, 0.95, sin(P.y.mul(31.4).add(n1)).mul(0.5).add(0.5)).mul(smoothstep(0.35, 0.6, vnoise(P.mul(vec2(3, 9)))));
    alb.assign(mix(alb, vec3(0.55, 0.46, 0.28).mul(n3.mul(0.5).add(0.75)), cut.mul(stalk.mul(0.45).mul(fade).add(0.25))));   // stoppie dopo la mietitura
    alb.mulAssign(n2.mul(0.3).add(0.82).add(n4.sub(0.5).mul(0.14)));
    wet.assign(max(wet, uWet.mul(w[1].add(w[2]).add(w[3]).add(w[4]).add(w[5]).mul(0.45).add(0.55))));
    // Solchi delle ruote e impronte (Wear): terra pressata, liscia e scura; le pareti del solco prendono luce dal gradiente.
    const rut = rutAt(P).toVar();
    If(rut.greaterThan(0.01), () => {
      const e = RC * 0.7, rx = rutAt(P.add(vec2(e, 0))).sub(rut).div(e), rz = rutAt(P.add(vec2(0, e))).sub(rut).div(e);
      nm.assign(mix(nm, vec3(0, 0, 1), rut.mul(0.65)));
      nm.addAssign(vec3(rx.mul(0.09), rz.mul(-0.09), 0).add(vec3(vnoise(P.mul(23)).sub(0.5), vnoise(P.mul(23).add(5)).sub(0.5), 0).mul(rut.mul(0.35))));
      alb.mulAssign(rut.mul(-0.2).add(1)); wet.assign(max(wet, rut.mul(0.3).mul(wet.mul(2).add(0.3))));
    });
    alb.assign(mix(alb, alb.mul(vec3(0.62, 1.22, 0.5)), w[0].add(w[6]).mul(uDry.oneMinus()).mul(0.62).mul(n2.mul(0.5).add(0.5))));   // prato vivo
    alb.mulAssign(wet.mul(-0.5).add(1));
    const puddle = wet.mul(smoothstep(0.42, 0.62, mix(n1.mul(0.45).add(n2.mul(0.55)).add(wet.mul(0.13)), n2.mul(0.6).add(rid.oneMinus().mul(ra).mul(0.7)).sub(0.05), inF))).toVar();   // nel khet l'acqua resta nei solchi
    puddle.assign(max(puddle, smoothstep(0.35, 0.7, rut).mul(smoothstep(0.45, 0.8, wet))));   // dopo la pioggia l'acqua resta nei solchi delle ruote
    nm.assign(mix(nm, vec3(0, 0, 1), puddle.mul(0.94)));
    // Pioggia sulle pozze: anelli che si allargano, uno per cella da 0.4 m e per strato, quanti ne vuole la pioggia.
    If(puddle.greaterThan(0.05).and(uRain.greaterThan(0.02)), () => {
      for (const [sc, off] of [[2.5, 0], [2.5, 0.5]]) {
        const q = P.mul(sc).add(off), id = floor(q), h = h21(id), t = fract(uTime.mul(1.3).add(h.mul(7.3))).toVar();
        const c = id.add(0.5).add(vec2(h21(id.add(17)), h21(id.add(31))).sub(0.5).mul(0.5)), d = q.sub(c), r = length(d);
        const ring = sin(r.sub(t.mul(0.45)).mul(48)).mul(smoothstep(0.08, 0, abs(r.sub(t.mul(0.45))))).mul(t.oneMinus().mul(t.oneMinus())).mul(select(h.lessThan(uRain), 1, 0));
        nm.addAssign(vec3(d.x, d.y.negate(), 0).div(max(r, 1e-3)).mul(ring).mul(puddle).mul(0.5));
      }
    });
    nm.assign(normalize(nm.add(vec3(0, 0, 1e-3)))); const wn = normalize(vec3(nm.x, nm.z.mul(1.15), nm.y.negate())), gN = normalWorldGeometry;
    out.normal.assign(cameraViewMatrix.mul(vec4(normalize(wn.add(vec3(gN.x, 0, gN.z).mul(1.5))), 0)).xyz.normalize());
    out.rough.assign(mix(mix(0.96, 0.55, wet), 0.07, puddle)); out.shine.assign(max(puddle, wet.mul(w[4]).mul(0.55)));
    return vec4(alb, 1);
  });
  out.normal = vec3(0, 0, 1).toVar('gNormal'); out.rough = float(1).toVar('gRough'); out.shine = float(0).toVar('gShine');
  mat.colorNode = ground(); mat.normalNode = out.normal; mat.roughnessNode = out.rough; mat.outputNode = vec4(output.rgb, out.shine.mul(-0.9).add(1));
  // Zona vicina con vertici fitti (stagno, canaletta), più una cornice piatta fino all'orizzonte.
  const SEG = 725, geo = new THREE.PlaneGeometry(WORLD, WORLD, SEG, SEG).rotateX(-Math.PI / 2);   // vertici ogni 1.6 m
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();
  const near = splitGrid(geo, SEG, 29).map(g => { const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m; });   // pezzi da 40 m: fuori vista non si disegnano; quelli piatti uniti in uno
  const far = new THREE.Mesh(new THREE.RingGeometry(WORLD / 2, 2600, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2), mat);
  const outer = new THREE.Shape([[-2600, -2600], [2600, -2600], [2600, 2600], [-2600, 2600]].map(q => new THREE.Vector2(...q)));
  const half = WORLD / 2; outer.holes.push(new THREE.Path([[-half, -half], [-half, half], [half, half], [half, -half]].map(q => new THREE.Vector2(...q))));
  far.geometry = new THREE.ShapeGeometry(outer).rotateX(-Math.PI / 2);
  // Solchi veri vicino alla camera: una griglia fitta sul campo, alzata come le creste dello shader (svanisce a 25 m).
  // Siede sul piano della khala (LEVEL, in pendenza verso sud come la simulazione); le battan più alte la coprono.
  const fg = new THREE.PlaneGeometry(FIELD.w, FIELD.h, FIELD.w * 4, FIELD.h * 20).rotateX(-Math.PI / 2).translate(FIELD.x + FIELD.w / 2, 0, FIELD.z + FIELD.h / 2), fpz = fg.attributes.position;
  for (let i = 0; i < fpz.count; i++) fpz.setY(i, LEVEL - Math.floor((fpz.getZ(i) - KH.z) / KH.s) * 0.0004 + 0.012);
  const furrowMat = mat.clone(); furrowMat.polygonOffset = true; furrowMat.polygonOffsetFactor = furrowMat.polygonOffsetUnits = -4;
  furrowMat.positionNode = Fn(() => {
    const P = positionGeometry.xz, n1 = vnoise(P.mul(0.9)), n3 = vnoise(P.mul(3.7)), fj = P.sub(uField.xy).add(vec2(n1, n3).sub(0.5).mul(0.8)).div(uField.zw);
    const F = texture(fieldTex, fj).level(0), till = smoothstep(0.35, 0.65, F.r), sown = smoothstep(0.35, 0.65, F.b), wt = smoothstep(0.3, 0.7, F.g);
    const fresh = till.mul(sown.oneMinus()).mul(smoothstep(0, SETTLE, uTime.sub(texture(ageTex, fj).level(0).r)).oneMinus());
    const ra = till.mul(sown.mul(-0.6).add(1)).mul(mix(0.5, 1, fresh)).mul(wt.mul(-0.45).add(1)).mul(rutAt(P, true).oneMinus());
    const rid = sin(P.y.mul(select(sown.greaterThan(0.5), 31.4, 17.95)).add(n1.sub(0.5).mul(1.6))).mul(0.5).add(0.5);
    return positionGeometry.add(vec3(0, rid.mul(ra).mul(0.08).mul(smoothstep(12, 25, distance(P, cameraPosition.xz)).oneMinus()), 0));
  })();
  const furrows = new THREE.Mesh(fg, furrowMat); furrows.receiveShadow = true;
  const group = new THREE.Group(); group.add(...near, far, furrows);

  const da = a.getImageData(0, 0, RES, RES).data, db = b.getImageData(0, 0, RES, RES).data;
  /** Quanta erba può crescere in un punto (0-1). */
  function grassAt(x, z) {
    const i = Math.floor((x + WORLD / 2) * PX), j = Math.floor((z + WORLD / 2) * PX);
    if (i < 0 || j < 0 || i >= RES || j >= RES) return 0;
    const k = (j * RES + i) * 4;
    if (x > FIELD.x - 0.3 && x < FIELD.x + FIELD.w + 0.3 && z > FIELD.z && z < FIELD.z + FIELD.h) return 0;
    return Math.max(0, 1 - (da[k] * 1.3 + da[k + 1] * 3 + da[k + 2] * 3 + db[k] * 3 + db[k + 1] * 2) / 255);
  }
  /** Superficie sotto i piedi, per il suono dei passi. */
  function surfaceAt(x, z) {
    const i = Math.floor((x + WORLD / 2) * PX), j = Math.floor((z + WORLD / 2) * PX), k = (j * RES + i) * 4;
    if (sky.uWet.value > 0.5) return 'wet';
    return da[k + 1] > 90 || db[k] > 90 ? 'hard' : da[k] > 90 || da[k + 2] > 90 ? 'soil' : 'grass';
  }
  /** Quanto è terra smossa o sterrato (0-1): dove si alza la polvere e restano solchi e impronte. */
  function softAt(x, z) {
    const i = Math.floor((x + WORLD / 2) * PX), j = Math.floor((z + WORLD / 2) * PX);
    if (i < 0 || j < 0 || i >= RES || j >= RES) return 0;
    const k = (j * RES + i) * 4; return da[k + 1] > 90 || db[k] > 90 ? 0 : Math.min(1, Math.max(da[k], da[k + 2]) / 160);
  }
  let rutVer = -1, rutT = 0;
  /** Ridisegna la finestra dei solchi quando la Wear cambia (al più 5 volte al secondo) o la camera esce dal riquadro. */
  function updateRuts(wear, cam, dt) {
    furrows.visible = Math.hypot(cam.x - FIELD.x - FIELD.w / 2, cam.z - FIELD.z - FIELD.h / 2) < 70;
    const x0 = Math.round(cam.x / RSNAP) * RSNAP - RW * RC / 2, z0 = Math.round(cam.z / RSNAP) * RSNAP - RW * RC / 2, u = uRut.value;
    rutT += dt; if (x0 === u.x && z0 === u.y && (wear.version === rutVer || rutT < 0.2)) return;
    rutT = 0; rutVer = wear.version; u.x = x0; u.y = z0; rutData.fill(0);
    const c = wear.cell, n = Math.max(1, Math.round(c / RC));
    for (const [key, v] of wear.m) {
      const i = Math.round(key / 65536), j = key - i * 65536, tx = Math.floor((i * c - x0) / RC), tz = Math.floor((j * c - z0) / RC);
      if (tx < 0 || tz < 0 || tx + n > RW || tz + n > RW) continue;
      for (let b = 0; b < n; b++) rutData.fill(v * 255, (tz + b) * RW + tx, (tz + b) * RW + tx + n);
    }
    rutTex.needsUpdate = true;
  }
  return { group, uniforms, grassAt, surfaceAt, softAt, updateRuts, updateField: () => { fieldTex.needsUpdate = true; if (stampTill(farm.cells, stamps, sky.uTime.value)) ageTex.needsUpdate = true; } };
}

/* Chioma dei campi lontani: una lastra all'altezza delle spighe che appare dove finiscono le piante vere. */
export function createCanopy() {
  const cols = Array.from({ length: 8 }, () => new THREE.Color()), hs = new Array(8).fill(0), uCol = uniformArray(cols, 'color'), uH = uniformArray(hs, 'float');
  const mat = new MeshStandardNodeMaterial({ roughness: 1 }), cropA = attribute('crop', 'float');
  mat.positionNode = vec3(positionGeometry.x, positionGeometry.y.mul(uH.element(int(cropA.add(0.5)))), positionGeometry.z);
  const vC = varying(cropA), vT = varying(positionGeometry.y), q = positionWorld.xz;
  mat.colorNode = Fn(() => {
    const ci = int(vC.add(0.5)); If(uH.element(ci).lessThan(0.12), () => { Discard(); });
    If(length(positionView).lessThan(h21(screenCoordinate.xy.mul(0.37)).mul(34).add(24)), () => { Discard(); });
    const nn = vnoise(q.mul(vec2(1.1, 5))).mul(0.5).add(vnoise(q.mul(vec2(6, 9))).mul(0.3)).add(vnoise(q.mul(0.09)).mul(0.45)).toVar();
    If(vT.lessThan(0.999), () => { const e = q.x.add(q.y); nn.assign(vnoise(vec2(e.mul(13), vT.mul(3))).mul(0.7).add(vnoise(vec2(e.mul(31), vT.mul(7))).mul(0.5))); If(vT.greaterThan(vnoise(vec2(e.mul(17), 3)).mul(0.4).add(0.72)), () => { Discard(); }); });
    return uCol.element(ci).mul(nn.mul(0.72).add(0.55)).mul(mix(0.4, 1, vT));
  })();
  mat.normalNode = cameraViewMatrix.mul(vec4(normalize(vec3(vnoise(q.mul(7)).sub(0.5).mul(1.3), 1, vnoise(q.mul(7).add(31)).sub(0.5).mul(1.3))), 0)).xyz;
  const pos = [], nor = [], crop = [], idx = [];
  const all = [...fields];
  // Campi oltre il mondo esplorabile, fino alla foschia.
  for (let x = -1448; x < 1440; x += 62) for (let z = -1454; z < 1440; z += 69) {
    if (x + 62 > -582 && x < 582 && z + 69 > -559 && z < 559) continue;
    const h = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
    all.push({ x0: x + 1.5, x1: x + 60.5, z0: z + 1.5, z1: z + 67.5, crop: h < 0.68 ? CROPS.wheat : h < 0.85 ? CROPS.mustard : CROPS.fodder });
  }
  for (const f of all) {
    const n = pos.length / 3, c = [[f.x0, f.z0], [f.x1, f.z0], [f.x1, f.z1], [f.x0, f.z1]];
    for (const y of [0, 1]) for (const [x, z] of c) { pos.push(x, y, z); nor.push(0, 1, 0); crop.push(f.crop); }
    idx.push(n + 4, n + 6, n + 5, n + 4, n + 7, n + 6);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; idx.push(n + i, n + 4 + i, n + 4 + j, n + i, n + 4 + j, n + j); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('crop', new THREE.Float32BufferAttribute(crop, 1)); g.setIndex(idx);
  mat.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.frustumCulled = false;
  return { mesh, set(c, heights) { c.forEach((x, i) => cols[i].set(x)); heights.forEach((h, i) => { hs[i] = h; }); }, recrop(f) { const i = fields.indexOf(f) * 8; for (let k = 0; k < 8; k++) g.attributes.crop.setX(i + k, f.crop); g.attributes.crop.needsUpdate = true; } };
}
